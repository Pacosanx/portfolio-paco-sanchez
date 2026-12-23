"""Exporta las páginas de los editoriales para el visor del portfolio (assets/libros/<id>/).

python tools/exportar-libro.py <id> [<id>…] [--originales="D:/BACK UP/FACULTAD"]

Los originales solo se leen; no están en el repo. El tipográfico se baja de Behance, en su versión más grande. Genera tapa.webp, dorso.webp, una
doble página por archivo (p0, p1…), las solapas de cada desplegable (s6…) y el desplegable abierto, para ampliar (a6…), y las dobles con los insertos abiertos (v6…). Requiere Pillow y numpy.
"""
import io
import json
import re
import sys
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter, ImageOps

Image.MAX_IMAGE_PIXELS = None
RAIZ = Path(__file__).resolve().parent.parent
ids = [a for a in sys.argv[1:] if not a.startswith('--')]
ORIGINALES = Path(next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--originales=')), 'D:/BACK UP/FACULTAD'))
MEDIDA = (2160, 1400)  # máximo de una doble página


def abrir(ruta, corte=None):
    im = Image.open(ORIGINALES / ruta)
    if corte:
        im = im.crop(corte)
    return im.convert('RGB')


def pegar(*ims):
    w, h = ims[0].size
    im = Image.new('RGB', (w * len(ims), h))
    for i, x in enumerate(ims):
        im.paste(x, (w * i, 0))
    return im


def niveles(im, negro, ganancia):
    return im.point([max(0, min(255, round((v - negro) * g))) for g in ganancia for v in range(256)])


def aclarar(im):  # las tapas negras se pierden sobre el fondo del sitio
    return im.point(lambda v: round(255 * (v / 255) ** .72))


def fotos(ruta):
    proyecto = next(p for p in json.loads((RAIZ / 'content.json').read_text('utf8'))['projects'] if p['ruta'].endswith(ruta))
    return [i['url'] for b in proyecto['blocks'] for i in b.get('images', [b] if b['type'] == 'image' else [])]


def bajar(url):
    pedido = urllib.request.Request(re.sub(r'/project_modules/[^/]+/', '/project_modules/source/', url), headers={'User-Agent': 'Mozilla/5.0'})
    return Image.open(io.BytesIO(urllib.request.urlopen(pedido, timeout=60).read())).convert('RGB')


def fibra(foto, corte, alto, semilla, escala=1):
    """Textura de papel sacada de una foto del libro: toma un sector liso (corte, de 0 a 1), le quita la luz general y extiende su grano
    al tamaño de una doble página, sin repetirlo. Devuelve valores alrededor de 0, con desvío 1."""
    W, H = foto.size
    m = foto.crop([round(v * q) for v, q in zip(corte, (W, H, W, H))]).convert('L')
    m = m.resize((max(64, round(m.width * escala)), max(64, round(m.height * escala))), Image.LANCZOS)
    v = np.asarray(m, float)
    v = v / np.maximum(1, np.asarray(m.filter(ImageFilter.GaussianBlur(min(m.size) / 7)), float)) - 1
    lim = 3 * v.std()
    v = np.clip(v, -lim, lim)
    v = (v - v.mean()) * np.outer(np.hanning(v.shape[0]), np.hanning(v.shape[1]))
    lado = (alto, alto * 2)
    lienzo = np.zeros(lado)
    lienzo[:min(alto, v.shape[0]), :min(alto * 2, v.shape[1])] = v[:alto, :alto * 2]
    ruido = np.random.default_rng(semilla).standard_normal(lado)
    s = np.fft.irfft2(np.fft.rfft2(lienzo) * np.fft.rfft2(ruido), lado)
    return (s - s.mean()) / s.std()


def sobre_papel(im, grano, blanco=(255, 255, 255), tinta=(0, 0, 0), fuerza=(5, .03), pliegue=0, luz=.05):
    """Imprime la imagen sobre papel: blanco y tinta son los tonos del papel y del negro impreso; fuerza, cuánto se nota la fibra
    (fijo, y proporcional a lo claro); pliegue, la sombra junto al lomo; luz, la caída de la luz de una esquina a la otra."""
    v = np.asarray(im.filter(ImageFilter.GaussianBlur(im.height / 3500)), float) / 255
    h, w = v.shape[:2]
    v = np.array(tinta) + v * (np.array(blanco, float) - np.array(tinta))
    k = np.asarray(Image.fromarray(grano.astype('float32')).resize((round(grano.shape[1] * h / grano.shape[0]), h), Image.BICUBIC))
    k = np.concatenate([k] * (w // k.shape[1] + 1), 1)[:, :w, None]
    y, x = np.mgrid[0:1:h * 1j, 0:1:w * 1j]
    v = v + k * (fuerza[0] + fuerza[1] * v)
    v *= (1 + luz * (.5 - (x + y) / 2) * 2)[..., None]
    if pliegue:
        d = np.abs(x - .5) * w / h
        v *= (1 - pliegue * np.exp(-d / .035) - pliegue * .35 * np.exp(-d / .16) + pliegue * .22 * np.exp(-((d - .2) / .1) ** 2))[..., None]
    return Image.fromarray(v.clip(0, 255).astype('uint8'))


# Cada libro devuelve tapa, contratapa y dobles páginas, en orden de lectura. Una tupla (imagen, 'ambas') o (imagen, 'derecha') es un desplegable
# con solapas a los dos lados o solo a la derecha: ese dato va también en content.json (foldouts).
def espacial():
    def hojas(*ns):  # * = girada 180°. El escaneo es más lavado que lo impreso: mismos negros y blancos que en la presentación
        ims = [abrir(f"MORFO LONGI 2/TP03/BEHANCE TP03 MORFO/escaneos jpg/{n.rstrip('*')}.jpg").rotate(180 if n.endswith('*') else 0) for n in ns]
        return niveles(pegar(*ims), 40, (1.43, 1.455, 1.49))
    return hojas('0tapa'), hojas('xcontratapa'), [
        *(hojas(f'{n:02}', f'{n + 1:02}') for n in range(1, 12, 2)), (hojas('10a', '10b*', '10c*', '10d'), 'ambas'),
        hojas('13', '14'), hojas('15', '16'), (hojas('15', '16a', '16b'), 'derecha'), *(hojas(f'{n}', f'{n + 1}') for n in (17, 19, 21))]


def tipografico():
    urls = fotos('editorial-tipografico-2023')
    cache = {}

    def pieza(n, x0, x1):
        if n not in cache:
            cache[n] = bajar(urls[n])
        return cache[n].crop((x0, 232, x1, 2719))
    doble = lambda n, x: pieza(n, x, x + 3513)
    # impreso en papel ahuesado, con tapas de cartulina gris oscura: el grano sale de las fotos de la contratapa y del interior
    cartulina = fibra(bajar(urls[22]), (.36, .3, .58, .62), 1400, 1)
    hoja = fibra(bajar(urls[14]), (.12, .6, .42, .95), 1400, 2, .5)
    tapa = lambda im: sobre_papel(aclarar(im), cartulina, (255, 249, 236), (6, 5, 3), (3.4, .035), luz=.16)
    def interior(im, oscura=None):
        r = sobre_papel(im, hoja, (243, 236, 222), (24, 22, 20), (1, .014), .16, .06)
        if oscura:  # el reverso de la tapa es la misma cartulina
            w, h = im.size
            caja = (0, 0, w // 2, h) if oscura == 'izquierda' else (w // 2, 0, w, h)
            r.paste(tapa(im.crop(caja)), caja[:2])
        return r
    dobles = [interior(doble(n, x), {(1, 660): 'izquierda', (6, 4639): 'derecha'}.get((n, x))) for n, x in ((1, 660), (1, 4639), (2, 660), (2, 4639), (3, 660), (5, 660), (5, 4639), (6, 660), (6, 4639))]
    return tapa(pieza(0, 6395, 8152)), tapa(pieza(7, 660, 2417)), [*dobles[:5], (interior(pieza(4, 893, 7919)), 'ambas'), *dobles[5:]]


def maradona():
    """Los escaneos completos (3491 × 4944) con el encuadre y los niveles de las páginas recortadas por Paco, que son más chicas (1160 × 826 la
    doble). Las dobles con insertos (flaps en content.json) se exportan dos veces: cerrados, del escaneo, y abiertos, de su versión."""
    carpeta = ORIGINALES / 'TYPO LONGI 2/TP04/PROYECTO TERMINADO - FOTOS/BEHANCE'
    W, H = 952, 1350

    def elegida(k):  # media página de la versión recortada, sin los 9 px de borde
        d = (k - 1) // 2
        n = '0014_tapa' if k == 0 else '0000_contratapa' if k == 27 else f'{13 - d:04}_{2 * d + 1:02}-{2 * d + 2:02}'
        im = Image.open(carpeta / f'paginas editorial/editorial_{n}.png').convert('RGB')
        im = im.crop((9, 9, im.width - 9, im.height - 9))
        w = im.width // 2
        return im if k in (0, 27) else im.crop((0, 0, w, im.height) if k % 2 else (im.width - w, 0, im.width, im.height))

    def recorte(im, k):  # sin los bordes del papel que tomó el escáner
        x0, x1 = {0: (31, W - 7), 2: (7, 925)}.get(k, (7, W - 7))
        return im.crop((x0, 9, x1, H - 9)).resize((W, H), Image.LANCZOS)

    def hoja(k, abierta=False):
        final = elegida(k).resize((W, H), Image.LANCZOS)
        if abierta and k != 8:
            return recorte(final, k)
        a = np.asarray(final, float)
        mejor = None
        for f in carpeta.glob(f'{k:02}*scan*.jpg'):
            im = Image.open(f)
            im.draft('RGB', (W * 2, H * 2))
            im = im.convert('RGB').resize((W, H), Image.LANCZOS)
            b = np.asarray(im, float)
            error = np.abs(b - a).mean()
            if not mejor or (error < mejor[0]) != (k == 8 and not abierta):  # de la 8 hay un escaneo de cada estado
                mejor = error, b
        b = mejor[1]
        borroso = lambda x, r: np.asarray(Image.fromarray(np.clip(x, 0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r)), float)
        ba, bb = borroso(a, 5), borroso(b, 5)
        igual = np.abs(ba - bb).mean(2) < 24
        for c in range(3):  # mismos niveles que la versión recortada
            if ba[..., c][igual].std() > 12:
                g, o = np.polyfit(bb[..., c][igual], ba[..., c][igual], 1)
            else:
                g, o = 1, np.median(ba[..., c][igual] - bb[..., c][igual])
            b[..., c] = b[..., c] * g + o
        return recorte(Image.fromarray(np.clip(b, 0, 255).astype('uint8')), k)
    paginas = [pegar(hoja(k), hoja(k + 1)) for k in range(1, 27, 2)]
    proyecto = next(p for p in json.loads((RAIZ / 'content.json').read_text('utf8'))['projects'] if p['ruta'].endswith('maradona-alien'))
    abiertas = {}
    for i, ventanas in next(b for b in proyecto['blocks'] if b['type'] == 'book')['flaps'].items():
        i = int(i)
        abierta, abiertas[i] = pegar(hoja(2 * i + 1, True), hoja(2 * i + 2, True)), paginas[i].copy()
        for v in ventanas:
            x0, y0, x1, y1 = v['area']
            caja = tuple(round(n * m) for n, m in zip((x0, y0, x1, y1), (W * 2, H, W * 2, H)))
            abiertas[i].paste(abierta.crop(caja), caja[:2])
    return hoja(0), hoja(27), paginas, abiertas


def vaiven():
    v = lambda n: abrir(f'DG2/TP03 FANZINE/CLASE 26 - ENTREGA/ENTREGA/MIRO/texto1-PacoSanchez-{n}.jpg')
    # papel ilustración mate: apenas fibra, negros que no llegan a cero y sombra en el pliegue
    grano = fibra(bajar(fotos('editorial-tipografico-2023')[14]), (.12, .6, .42, .95), 1400, 3, .5)
    papel = lambda im, pliegue=0: sobre_papel(im, grano, (250, 246, 238), (15, 13, 12), (1.7, .012), pliegue, .09)
    return papel(v('tapa')), papel(v('contratapa')), [papel(v(f'doble{n}'), .3) for n in ('1', '2', '3', '4a', '5')], {3: papel(v('doble4b'), .3)}  # la 4 tiene un inserto cosido


def dillom():
    d = lambda n: abrir(f'DG1/TP5/ENTREGA DIGITAL/jpgs/JPEG/{n}.jpg')
    return d('TAPA'), d('CONTRA'), [d(f'DOBLE {n}') for n in range(1, 6)]


def brochure():
    b = lambda n: abrir(f'DG1/TP4/CLASE 7 - ENTREGA/BEHANCE/SANCHEZ_FRANCISCO_TP4_{n}.jpg')
    return b('TAPA'), b('CONTRA'), [b('EDITORIAL'), a_medida(b('AFICHE'), 4816 / 6850)]


# Las hojas plegadas (unfold en content.json) llevan dos «dobles páginas»: el interior y el afiche.
def a_medida(im, razon):  # recorta parejo lo que sobra, para que el afiche mida lo mismo que su reverso
    w, h = im.size
    x, y = max(0, w - h * razon) / 2, max(0, h - w / razon) / 2
    return im.crop((round(x), round(y), round(w - x), round(h - y)))


def limbo():
    d = lambda n: abrir(f'DG1/TP5/ENTREGA DIGITAL/jpgs/JPEG/{n}.jpg').reduce(2)
    r = d('AFICHETA')  # el reverso entero: a la izquierda, tapa (impresa al revés) y contratapa; a la derecha, el interior
    w, h = r.width // 2, r.height // 2
    return r.crop((0, 0, w, h)).rotate(180), r.crop((0, h, w, h * 2)), [r.crop((w, 0, w * 2, h * 2)), d('AFICHE')]


def mutar_v1():
    papel = lambda im: sobre_papel(im, papel_mutar(), (249, 248, 244), (17, 16, 16), (1.6, .012), 0, .05)
    psd = lambda n: papel(Image.open(ORIGINALES / f'DG2/TP04 SISTEMA FESTIVAL/{n}.psd').convert('RGB'))
    r = psd('CLASE 16 14-10/desplegable/TAPA Y CONTRA')  # contratapa y tapa
    w, h = r.width // 2, r.height
    afiche = psd('CLASE 15 10-10/cambio total de sistema/desplegable/afiche/AFICHE desplegable')
    return r.crop((w, 0, w * 2, h)), r.crop((0, 0, w, h)), [psd('CLASE 16 14-10/desplegable/INTERIOR'), afiche]


def papel_mutar():
    return fibra(bajar(fotos('editorial-tipografico-2023')[14]), (.12, .6, .42, .95), 1400, 5, .5)


def mutar():
    import pypdfium2
    grano = papel_mutar()
    def ai(n):
        pag = pypdfium2.PdfDocument(ORIGINALES / f'DG2/TP04 SISTEMA FESTIVAL/CLASE 18 24-10 ENTREGA/DESPLEGABLE/{n}.ai')[0]
        return sobre_papel(pag.render(scale=2800 / pag.get_height()).to_pil().convert('RGB'), grano, (249, 248, 244), (17, 16, 16), (1.6, .012), 0, .05)
    r = ai('desplegable entero')  # arriba, el interior impreso al revés; abajo, contratapa y tapa
    w, h = r.width // 2, r.height // 2
    return r.crop((w, h, w * 2, h * 2)), r.crop((0, h, w, h * 2)), [r.crop((0, 0, w * 2, h)).rotate(180), ai('AFICHE/proceso afiche viejo')]


def registros():
    q = 11586 / 3840
    r = lambda n, *corte: abrir(f'MORFO LONGI 2/TP02/BEHANCE/PROCESO ARMADO DIGITAL/dobles tp02 morfo-{n:02}.png', [round(v * q) for v in corte])

    grano = fibra(bajar(fotos('editorial-registros')[42]), (.02, .5, .24, .95), 1400, 4, .8)

    def negra(im, tinta_clara=(84, 92, 108)):  # negro sobre negro: la cartulina tiene el tono del reverso de la tapa y la tinta se ve por el brillo, como en las fotos
        v = np.asarray(im.convert('L'), float)
        papel = max(1, np.percentile(v, 75))
        tinta = Image.fromarray((np.clip((papel - v) / papel, 0, 1) * 255).astype('uint8'))
        return sobre_papel(ImageOps.colorize(tinta, (14, 8, 15), tinta_clara), grano, fuerza=(2.2, .06), luz=.1)
    return negra(r(1, 2776, 60, 3565, 616)), negra(r(9, 274, 60, 1063, 616), (118, 128, 144)), [r(n, x, 57, x + 1591, 619) for n in range(2, 9) for x in (271, 1977)]


LIBROS = {f.__name__: f for f in (espacial, tipografico, maradona, vaiven, dillom, brochure, registros, limbo, mutar, mutar_v1)}


def exportar(nombre):
    salida = RAIZ / 'assets/libros' / nombre
    salida.mkdir(parents=True, exist_ok=True)

    def guardar(im, archivo, medida=MEDIDA):
        im = im.copy()
        im.thumbnail(medida, Image.LANCZOS)
        im.save(salida / f'{archivo}.webp', 'WEBP', quality=72, method=6)
    tapa, dorso, paginas, *abiertas = LIBROS[nombre]()
    for i, im in (abiertas[0] if abiertas else {}).items():
        guardar(im, f'v{i}')
    guardar(tapa, 'tapa', (1080, 1400))
    guardar(dorso, 'dorso', (1080, 1400))
    for i, im in enumerate(paginas):
        if isinstance(im, tuple):
            im, solapas = im
            guardar(im, f'a{i}', (4320, 1400))
            w, h = im.size
            q = w // (4 if solapas == 'ambas' else 3)
            s = Image.new('RGB', (q * 2, h))
            s.paste(im.crop((w - q, 0, w, h)), (q, 0))
            if solapas == 'ambas':
                s.paste(im.crop((0, 0, q, h)), (0, 0))
            guardar(s, f's{i}')
            im = im.crop((q, 0, q * 3, h) if solapas == 'ambas' else (0, 0, q * 2, h))
        guardar(im, f'p{i}', (2160, 2400) if im.height > im.width else MEDIDA)
    print(nombre, len(paginas), 'dobles páginas,', tapa.size, round(sum(f.stat().st_size for f in salida.iterdir()) / 1e6, 1), 'MB')


for nombre in ids or LIBROS:
    exportar(nombre)
