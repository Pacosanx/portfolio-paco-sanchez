"""Exporta las páginas de los editoriales para el visor del portfolio (assets/libros/<id>/).

python tools/exportar-libro.py <id> [<id>…] [--originales="D:/BACK UP/FACULTAD"]

Los originales solo se leen; no están en el repo. El tipográfico se baja de Behance, en su versión más grande. Genera tapa.webp, dorso.webp, una
doble página por archivo (p0, p1…), las solapas de cada desplegable (s6…) y el desplegable abierto, para ampliar (a6…), y las dobles con las ventanas abiertas (v6…). Requiere Pillow y numpy.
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
    proyecto = next(p for p in json.loads((RAIZ / 'content.json').read_text('utf8'))['projects'] if p['ruta'].endswith('editorial-tipografico-2023'))
    urls = [i['url'] for b in proyecto['blocks'] for i in b.get('images', [b] if b['type'] == 'image' else [])]
    cache = {}

    def pieza(n, x0, x1):
        if n not in cache:
            url = re.sub(r'/project_modules/[^/]+/', '/project_modules/source/', urls[n])
            pedido = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            cache[n] = Image.open(io.BytesIO(urllib.request.urlopen(pedido, timeout=60).read())).convert('RGB')
        return cache[n].crop((x0, 232, x1, 2719))
    doble = lambda n, x: pieza(n, x, x + 3513)
    return aclarar(pieza(0, 6395, 8152)), aclarar(pieza(7, 660, 2417)), [
        *(doble(n, x) for n, x in ((1, 660), (1, 4639), (2, 660), (2, 4639), (3, 660))), (pieza(4, 893, 7919), 'ambas'),
        *(doble(n, x) for n, x in ((5, 660), (5, 4639), (6, 660), (6, 4639)))]


def maradona():
    """Los escaneos completos (3491 × 4944) con el encuadre y los niveles de las páginas recortadas por Paco, que son más chicas (1160 × 826 la
    doble). Las dobles con ventanas de papel (flaps en content.json) se exportan dos veces: cerradas, del escaneo, y abiertas, de su versión."""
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
            y0, y1 = min(y0, v.get('to', y0)), max(y1, v.get('to', y1))
            caja = tuple(round(n * m) for n, m in zip((x0, y0, x1, y1), (W * 2, H, W * 2, H)))
            abiertas[i].paste(abierta.crop(caja), caja[:2])
    return hoja(0), hoja(27), paginas, abiertas


def vaiven():
    v = lambda n: abrir(f'DG2/TP03 FANZINE/CLASE 26 - ENTREGA/ENTREGA/MIRO/texto1-PacoSanchez-{n}.jpg')
    return v('tapa'), v('contratapa'), [v(f'doble{n}') for n in ('1', '2', '3', '4a', '4b', '5')]


def dillom():
    d = lambda n: abrir(f'DG1/TP5/ENTREGA DIGITAL/jpgs/JPEG/{n}.jpg')
    return d('TAPA'), d('CONTRA'), [d(f'DOBLE {n}') for n in range(1, 6)]


def brochure():
    b = lambda n: abrir(f'DG1/TP4/CLASE 7 - ENTREGA/BEHANCE/SANCHEZ_FRANCISCO_TP4_{n}.jpg')
    return b('TAPA'), b('CONTRA'), [b('EDITORIAL')]


def registros():
    q = 11586 / 3840
    r = lambda n, *corte: abrir(f'MORFO LONGI 2/TP02/BEHANCE/PROCESO ARMADO DIGITAL/dobles tp02 morfo-{n:02}.png', [round(v * q) for v in corte])

    def azul(im):  # la versión digital es negro sobre negro: se ve como en las fotos, tinta clara sobre papel azul
        v = np.asarray(im.convert('L'), float)
        papel = max(1, np.percentile(v, 75))
        tinta = Image.fromarray((np.clip((papel - v) / papel, 0, 1) * 255).astype('uint8'))
        return ImageOps.colorize(tinta, (40, 54, 116), (146, 176, 208))
    return azul(r(1, 2776, 60, 3565, 616)), azul(r(9, 274, 60, 1063, 616)), [r(n, x, 57, x + 1591, 619) for n in range(2, 9) for x in (271, 1977)]


LIBROS = {f.__name__: f for f in (espacial, tipografico, maradona, vaiven, dillom, brochure, registros)}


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
        guardar(im, f'p{i}')
    print(nombre, len(paginas), 'dobles páginas,', tapa.size, round(sum(f.stat().st_size for f in salida.iterdir()) / 1e6, 1), 'MB')


for nombre in ids or LIBROS:
    exportar(nombre)
