# Genera miniaturas/ (una por cada imagen, video o interactivo de cada proyecto; se ven en la ficha del mapa) y texturas/ (las imágenes de los objetos 3D).
# Baja lo que está en Behance y Adobe Portfolio a una carpeta temporal. Uso: python3 mapa/imagenes.py [carpeta] [--libros] [--texturas]
# --libros rehace solo las páginas chicas de los editoriales, a partir de assets/libros.
# --texturas rehace solo las imágenes de los objetos. Necesita numpy. En Windows, con PYTHONUTF8=1.
import hashlib, io, json, math, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageStat
raiz = Path(__file__).resolve().parent.parent
args = [a for a in sys.argv[1:] if not a.startswith('--')]
cache = Path(args[0] if args else tempfile.mkdtemp()); cache.mkdir(exist_ok=True)
rutas = dict(re.findall(r"(?m)^  \{ id: '(\w+)',.*?ruta: '([^']+)'", (raiz / 'mapa/datos.mjs').read_text(encoding='utf8')))
def de_bloques(p):
    r = []
    for b in p.get('blocks', []):
        if b['type'] == 'gallery': r += [i.get('url') or i.get('src') for i in b['images']]
        elif b['type'] == 'image': r.append(b.get('url') or b.get('src'))
        elif b['type'] in ('video', 'embed', 'interactive', 'experience'): r.append(b.get('poster') or b.get('preview') or (b.get('url') if b['type'] == 'video' else '') or '')
    return r
por_ruta = {p['ruta'].strip('/'): de_bloques(p) for p in json.loads((raiz / 'content.json').read_text())['projects'] if 'ruta' in p}
def archivos(d): # un video y su imagen con el mismo nombre cuentan una vez
    fs = {}
    for f in sorted((raiz / d).rglob('*'), key=lambda f: f.suffix != '.webp'):
        if f.suffix in ('.webp', '.png', '.jpg', '.gif', '.mp4'): fs.setdefault(f.stem, '/' + f.relative_to(raiz).as_posix())
    return list(fs.values())
sueltos = {'ilustracion': 'assets/presentation/ilustracion-2021', 'espora': 'assets/development/espora', 'micromundos': 'assets/development/micromundos'}
def abrir(u):
    if not u: return None
    try:
        if u.startswith('http'):
            f = cache / hashlib.md5(u.encode()).hexdigest()
            if not f.exists(): subprocess.run(['curl', '-sSfL', '-m', '40', '--retry', '2', '-o', str(f), u], check=True, capture_output=True)
        else:
            f = raiz / u.split('?')[0].lstrip('/')
            if not f.exists(): return abrir('https://pacosanx.github.io/portfolio-paco-sanchez' + u) # está solo en el sitio publicado
            if f.suffix in ('.mp4', '.webm'):
                g = cache / (hashlib.md5(u.encode()).hexdigest() + '.png')
                if not g.exists(): subprocess.run(['ffmpeg', '-v', 'error', '-ss', '1', '-i', str(f), '-frames:v', '1', str(g)], check=True)
                f = g
        im = Image.open(f); n = getattr(im, 'n_frames', 1); mejor = None
        for k in sorted({n // 2, 0, n // 4, 3 * n // 4, n - 1}, key=lambda k: abs(k - n // 2)): # de un gif, el primer cuadro que no sea negro
            im.seek(k); c = im.convert('RGBA'); c = Image.alpha_composite(Image.new('RGBA', c.size, '#0a0a0a'), c).convert('RGB'); v = ImageStat.Stat(c.convert('L')).stddev[0]
            if not mejor or v > mejor[0]: mejor = (v, c)
            if v > 12: break
        return mejor[1]
    except Exception as e: print('sin imagen:', u[:110], str(e)[:80]); return None
def mini(im):
    im = im.copy(); im.thumbnail((220, 220)); b = io.BytesIO(); im.save(b, 'WEBP', quality=60); return b.getvalue()

# Lo que no tiene imagen propia (videos e interactivos embebidos) toma sus vistas previas
vistas = {'pericarion': ['development/pericarion/web-cerca.jpg', 'previews/pericarion/demo-3d.jpg', 'previews/pericarion/vr-1.jpg', 'previews/pericarion/vr-2.jpg']}
for i, n in {'filtros': 'filtros-instagram', 'cinetica': 'video-cinetica-dg2-gabriele', 'darkside': 'demo-youtube-darksidesports', 'pirana': 'pirana-modelado-3d', 'sonidos': 'instalacion-vr'}.items():
    vistas[i] = [f'previews/{f.name}' for f in sorted((raiz / 'assets/previews').glob(n + '-*.webp')) if '-v2-' in f.name]
def piezas(i): return por_ruta.get(rutas[i].strip('/')) or (archivos(sueltos[i]) if i in sueltos else [])
def vacia(im): return ImageStat.Stat(im.convert('L')).stddev[0] < 3

# Exploraciones del inicio que están en el mapa, en el orden de sus miniaturas
LAB = {'plantas': '7f12c271-74f7-4edb-ae97-8b707b80e30d.jpg', 'tienda': '27394b5f-0f8b-42c0-bfb3-672198ee0fee.jpg', 'metaverso': 'd3705c2c-6885-4ee1-9dd6-52e10fcfdfcc.jpg', 'warp': '717e0ceb-4e8e-4ab3-84c2-0e928f4d3943.jpg', 'gates': '277ff95f-aa50-4fee-b238-9f14700d61b4.jpg', 'touch': 'touchdesigner-movieout-011111.mp4'}
vistas['exploraciones'] = [f'spline/{f}' for f in LAB.values()]
# Una figura luminosa sobre negro, recortada: la transparencia sale de su brillo
def luminosa(im):
    a = np.asarray(im.convert('RGB').filter(ImageFilter.MedianFilter(3))).astype(np.float32); v = a.max(2); alfa = np.clip((v - 16) / 44, 0, 1)
    y, x = [np.flatnonzero((v > 60).sum(e) > 3) for e in (1, 0)]; c = (x[0], y[0], x[-1] + 1, y[-1] + 1); m = int(max(c[2] - c[0], c[3] - c[1]) * .04)
    r = Image.fromarray(np.dstack([np.clip(a / np.maximum(alfa, .35)[..., None], 0, 255), alfa * 255]).astype(np.uint8), 'RGBA'); return r.crop((c[0] - m, c[1] - m, c[2] + m, c[3] + m))

# Texturas: proyecto, pieza (número, o ruta en el repo) y recorte: 'borde' quita el fondo liso, 4 fracciones recortan, 8 enderezan
G = 'mapa/img/'
TEXTURAS = {
    'pericarion_demo': ('assets/previews/pericarion/demo-3d.jpg', 0, 'claro'), 'metaphex_video': G + 'metaphex-video.webp',
    'maradona_web': ('maradona', 6, None), 'maradona_vr': ('maradona', 2, None),
    'mutar1_t1': ('mutar1', 5, (.717, .058, .881, .46)), 'mutar1_t2': ('mutar1', 5, (.717, .538, .881, .94)), 'mutar2_t1': ('mutar2', 5, (.081, .125, .344, .815)), 'mutar2_t2': ('mutar2', 5, (.366, .13, .635, .81)), 'mutar2_t3': ('mutar2', 5, (.65, .13, .918, .81)),
    # Indumentaria y objetos: recorte y, después, qué puntos del fondo verde se ven (además del borde), o 'pin': el círculo justo
    'mutar1_remeras': ('mutar1', 10, (.34, .07, .69, .55), []), 'mutar1_bolsa': ('mutar1', 10, (.065, .33, .35, .96), [(.44, .3)]), 'mutar1_pin': ('mutar1', 10, (0.8391, 0.5501, 0.9384, 0.7239), 'pin'), 'mutar1_pin2': ('mutar1', 10, (0.8392, 0.3079, 0.9399, 0.4841), 'pin'),
    'mutar2_remeras': ('mutar2', 10, (.335, .075, .745, .505), []), 'mutar2_bolsa': ('mutar2', 10, (.03, .355, .31, .915), [(.44, .3)]), 'mutar2_pin': ('mutar2', 10, (0.8539, 0.1076, 0.9601, 0.2776), 'pin'), 'mutar2_pin2': ('mutar2', 10, (0.8512, 0.5222, 0.9582, 0.6933), 'pin'),
    'afiche': ('afiche', 0, None), 
    'esquematica': ('esquematica', 2, None), 'maldad': ('maldad', 2, None),
    'lenguajes_a': ('lenguajes', 5, None), 'lenguajes_b': ('lenguajes', 2, None), 'lenguajes_c': ('lenguajes', 6, None), 'lenguajes_d': ('lenguajes', 1, None),
    'ilustracion_a': G + 'ilustracion.webp', 'ilustracion_b': ('ilustracion', 2, None), 'ilustracion_c': ('ilustracion', 4, None),
    'historias_a': ('historias', 0, None), 'historias_b': ('historias', 2, None), 'historias_c': ('historias', 3, None), 'nexo_a': ('nexo', 1, None), 'nexo_b': ('nexo', 3, None), 'filtros': G + 'filtros.webp',
    'metaphex': G + 'metaphex.webp', 'fachada': G + 'fachada.webp', 'espora': G + 'espora.webp', 'pericarion': 'assets/development/pericarion/web-cerca.jpg', 'pericarion_vr': 'assets/previews/pericarion/vr-1.jpg',
    'sonidos': G + 'sonidos.webp', 'pesadilla': ('pesadilla', 1, 'claro'), 'micromundos': ('micromundos', 2, None), 'motion': G + 'motion.webp', 'cinetica': G + 'cinetica.webp', 'darkside': G + 'darkside.webp',
    **{f'lab_{k}': ('assets/spline/' + f, 0, None if f.endswith('.mp4') else 'luz') for k, f in LAB.items()},
}
# Recorta una pieza del fondo verde lima. El fondo es lo verde que llega hasta el borde, así no se pierde el verde impreso; la sombra se va con él.
# Las telas y el metal son grises: el verde que se cuela en el contorno se cambia por el color de adentro.
def sin_fondo(im, huecos):
    a = np.asarray(im.convert('RGB')).astype(np.float32); verde = a[..., 1] - a[..., 2]; w, h = im.size
    m = Image.fromarray(np.where(verde > 34, 255, 0).astype(np.uint8)); m = ImageChops.multiply(m, Image.new('L', m.size, 255)); borde = Image.new('L', (w + 2, h + 2), 255); borde.paste(m, (1, 1))
    for p in [(0, 0), *((int(x * w), int(y * h)) for x, y in huecos)]: ImageDraw.floodfill(borde, p, 128)
    fondo = borde.crop((1, 1, w + 1, h + 1)).point(lambda v: 255 if v == 128 else 0)
    pieza = ImageChops.invert(fondo).filter(ImageFilter.MedianFilter(5)); dentro = np.asarray(pieza.filter(ImageFilter.MinFilter(9))) > 0
    color, peso = np.where(dentro[..., None], a, 0), dentro.astype(np.float32) # el color de adentro se estira hacia afuera
    def ancho(x, r): # promedio en una ventana cuadrada
        for e in (0, 1): c = np.cumsum(np.pad(x, [(r + 1, r) if k == e else (0, 0) for k in range(x.ndim)]), e, dtype=np.float64); n = c.shape[e]; x = np.take(c, range(2 * r + 1, n), e) - np.take(c, range(n - 2 * r - 1), e)
        return x
    lleno, sale = dentro.copy(), color.copy()
    for r in (3, 6, 12, 40):
        q = ancho(peso, r); faltan = ~lleno & (q > .5); sale[faltan] = (ancho(color, r)[faltan] / q[faltan][:, None]); lleno |= faltan
    alfa = pieza.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1))
    r = Image.fromarray(np.clip(sale, 0, 255).astype(np.uint8)).convert('RGBA'); r.putalpha(alfa); return r
def textura(t, medida=(640, 640), calidad=78):
    ruta, n, corte, *mas = (t, 0, None) if isinstance(t, str) else t
    u = '/' + ruta if '/' in ruta else piezas(ruta)[n]
    if mas: medida, calidad, u = (900, 900) if mas[0] != 'pin' else (360, 360), 84, re.sub(r'/project_modules/[^/]+/', '/project_modules/source/', u)
    im = abrir(u); w, h = im.size
    if corte == 'borde':
        d = ImageChops.difference(im, Image.new('RGB', im.size, im.getpixel((5, 5)))).convert('L').point(lambda v: 255 if v > 26 else 0)
        fila = [x for x in range(w) if d.crop((x, 0, x + 1, h)).histogram()[255] > h * .2]; col = [y for y in range(h) if d.crop((0, y, w, y + 1)).histogram()[255] > w * .12]
        im = im.crop((fila[0] + 2, col[0] + 2, fila[-1] - 1, col[-1] - 1))
    elif corte == 'luz': im = luminosa(im)
    elif corte == 'claro': im = im.point(lambda v: min(255, int(255 * (v / 255) ** .55)))
    elif corte and len(corte) == 4: im = im.crop([int(v * (w, h)[k % 2]) for k, v in enumerate(corte)])
    elif corte:
        q = [(corte[k] * w, corte[k + 1] * h) for k in range(0, 8, 2)]; lados = [math.dist(q[0], q[1]), math.dist(q[0], q[3])]; im = im.transform([int(v * 900 / max(lados)) for v in lados], Image.QUAD, [*q[0], *q[3], *q[2], *q[1]], Image.BICUBIC)
    if mas and mas[0] != 'pin': im = sin_fondo(im, mas[0])
    im.thumbnail(medida if im.height < im.width * 3 else (300, 1160), Image.LANCZOS); b = io.BytesIO(); im.save(b, 'WEBP', quality=calidad, exact=True); return b.getvalue()

# Editoriales y plegables: en reposo se ven con copias chicas de sus páginas. Las grandes son las del visor del portfolio (assets/libros) y se piden al abrirlos.
def reposo(): # {libro: página en la que descansa}, de objetos.js
    return {l: int(n) for l, n in re.findall(r"\['libro', '(\w+)', (-?\d+)\]", (raiz / 'mapa/objetos.js').read_text(encoding='utf8'))}
def libros():
    for l, n in reposo().items():
        d = raiz / 'assets/libros' / l; plegable = not (d / 'p2.webp').exists() and (d / 'p1.webp').exists() and not (d / 'p3.webp').exists()
        for p in {'tapa', 'dorso', *(('p0', 'p1') if plegable else (f'p{i}' for i in (n - 1, n) if i >= 0))}:
            im = Image.open(d / f'{p}.webp').convert('RGB'); im.thumbnail((900, 520), Image.LANCZOS); im.save(raiz / f'mapa/texturas/{l}_{p}.webp', quality=72, method=6)

if __name__ == '__main__':
    solo = [a for a in sys.argv if a.startswith('--')]
    if not solo or '--libros' in solo: libros()
    if not solo or '--texturas' in solo:
        for k, t in TEXTURAS.items(): (raiz / f'mapa/texturas/{k}.webp').write_bytes(textura(t))
    if solo: sys.exit()
    for i in rutas:
        with ThreadPoolExecutor(8) as ex: ims = [im for im in ex.map(abrir, piezas(i)) if im and not vacia(im)]
        ims += [im for im in map(lambda r: abrir('/assets/' + r), vistas.get(i, [])) if im]
        for f in (raiz / 'mapa/miniaturas').glob(f'{i}-*.webp'): f.unlink()
        for k, im in enumerate(ims): (raiz / f'mapa/miniaturas/{i}-{k}.webp').write_bytes(mini(im))
        print(i, len(piezas(i)), len(ims))
