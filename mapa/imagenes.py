# Genera imagenes.js (y texturas.js, las imágenes de los objetos 3D): una miniatura por cada imagen, video o interactivo de cada proyecto. Se ven en la ficha del mapa.
# Baja lo que está en Behance y Adobe Portfolio a una carpeta temporal. Uso: python3 mapa/imagenes.py [carpeta] [--libros] [--texturas]
# Los editoriales son los del visor del portfolio (assets/libros y content.json): --libros los copia a paginas.js y su código a libros.js.
# --texturas rehace solo las imágenes de los objetos. Necesita numpy. En Windows, con PYTHONUTF8=1.
import base64, hashlib, io, json, math, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageStat
raiz = Path(__file__).resolve().parent.parent
args = [a for a in sys.argv[1:] if not a.startswith('--')]
cache = Path(args[0] if args else tempfile.mkdtemp()); cache.mkdir(exist_ok=True)
rutas = dict(re.findall(r"id: '(\w+)', nombre: '[^']+', anio.*?ruta: '([^']+)'", (raiz / 'mapa/datos.js').read_text()))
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
    if not im: return ''
    im = im.copy(); im.thumbnail((220, 220)); b = io.BytesIO(); im.save(b, 'WEBP', quality=60); return base64.b64encode(b.getvalue()).decode()

# Lo que no tiene imagen propia (videos e interactivos embebidos) toma sus vistas previas
vistas = {'pericarion': ['development/pericarion/web-cerca.jpg', 'previews/pericarion/demo-3d.jpg', 'previews/pericarion/vr-1.jpg', 'previews/pericarion/vr-2.jpg']}
for i, n in {'filtros': 'filtros-instagram', 'cinetica': 'video-cinetica-dg2-gabriele', 'darkside': 'demo-youtube-darksidesports', 'pirana': 'pirana-modelado-3d', 'sonidos': 'instalacion-vr'}.items():
    vistas[i] = [f'previews/{f.name}' for f in sorted((raiz / 'assets/previews').glob(n + '-*.webp')) if '-v2-' in f.name]
def piezas(i): return por_ruta.get(rutas[i].strip('/')) or (archivos(sueltos[i]) if i in sueltos else [])
def vacia(im): return ImageStat.Stat(im.convert('L')).stddev[0] < 3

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
    elif corte == 'claro': im = im.point(lambda v: min(255, int(255 * (v / 255) ** .55)))
    elif corte and len(corte) == 4: im = im.crop([int(v * (w, h)[k % 2]) for k, v in enumerate(corte)])
    elif corte:
        q = [(corte[k] * w, corte[k + 1] * h) for k in range(0, 8, 2)]; lados = [math.dist(q[0], q[1]), math.dist(q[0], q[3])]; im = im.transform([int(v * 900 / max(lados)) for v in lados], Image.QUAD, [*q[0], *q[3], *q[2], *q[1]], Image.BICUBIC)
    if mas and mas[0] != 'pin': im = sin_fondo(im, mas[0])
    im.thumbnail(medida if im.height < im.width * 3 else (300, 1160), Image.LANCZOS); b = io.BytesIO(); im.save(b, 'WEBP', quality=calidad, exact=True); return base64.b64encode(b.getvalue()).decode()

# Editoriales y plegables: las páginas y la configuración del visor del portfolio (tapa, dorso, pN dobles, sN solapas de un desplegable, vN inserto
# abierto). Las aN no se usan: son para ampliar.
def libros():
    r = {}
    for p in json.loads((raiz / 'content.json').read_text(encoding='utf8'))['projects']:
        for b in p.get('blocks', []):
            if b['type'] != 'book': continue
            d = raiz / b['source'].lstrip('/'); r[d.name] = {k: b[k] for k in ('spreads', 'flaps', 'foldouts', 'cuts', 'spine', 'boards', 'matte', 'unfold') if k in b}
            r[d.name]['paginas'] = {f.stem: webp(Image.open(f)) for f in sorted(d.glob('*.webp')) if f.stem[0] != 'a'}
    return r
def webp(im):
    im = im.convert('RGB'); im.thumbnail((1280, 1280) if im.width > im.height else (900, 1000), Image.LANCZOS); b = io.BytesIO(); im.save(b, 'WEBP', quality=70, method=6); return base64.b64encode(b.getvalue()).decode()
def codigo(): # el libro y el plegable del visor, sin la parte de la página
    s = (raiz / 'assets/libros/libro.js').read_text(encoding='utf8'); s = s[s.index('  const limitar = '):s.index('  class BookViewer')]
    return '// Generado por imagenes.py a partir de assets/libros/libro.js: no editar acá\nconst VISOR = (() => {\n' + s.rstrip() + '\n\n  return { crearLibro, crearPlegable, cosido };\n})();\n'

if __name__ == '__main__':
    def guardar(n, nombre, d): (raiz / 'mapa' / n).write_text(f'// Generado por imagenes.py\nconst {nombre} = ' + json.dumps(d, indent=0) + ';\n', newline='\n')
    solo = [a for a in sys.argv if a.startswith('--')]
    if not solo or '--libros' in solo: guardar('paginas.js', 'LIBROS', libros()); (raiz / 'mapa/libros.js').write_text(codigo(), encoding='utf8', newline='\n')
    if not solo or '--texturas' in solo: guardar('texturas.js', 'TEXTURAS', {k: textura(t) for k, t in TEXTURAS.items()})
    if solo: sys.exit()
    salida = {}
    for i in rutas:
        with ThreadPoolExecutor(8) as ex: ims = [im for im in ex.map(abrir, piezas(i)) if im and not vacia(im)]
        ims += [im for im in map(lambda r: abrir('/assets/' + r), vistas.get(i, [])) if im]
        salida[i] = [mini(im) for im in ims]; print(i, len(piezas(i)), len(ims))
    guardar('imagenes.js', 'IMAGENES', salida)
