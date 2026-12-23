# Genera piezas.js (y texturas.js, las imágenes de los objetos 3D): una miniatura por cada imagen, video o interactivo de cada proyecto. Cada una es un punto del mapa.
# Baja lo que está en Behance y Adobe Portfolio a una carpeta temporal. Uso: python3 mapa/piezas.py [carpeta]
import base64, hashlib, io, json, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageStat
raiz = Path(__file__).resolve().parent.parent
cache = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp()); cache.mkdir(exist_ok=True)
rutas = dict(re.findall(r"id: '(\w+)', nombre.*?ruta: '([^']+)'", (raiz / 'mapa/datos.js').read_text()))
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
        if f.suffix in ('.webp', '.png', '.jpg', '.gif', '.mp4'): fs.setdefault(f.stem, '/' + str(f.relative_to(raiz)))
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
    'maradona': ('maradona', 22, 'borde'), 'maradona_tapa': ('maradona', 32, 'borde'), 'espacial': ('espacial', 3, (.255, .164, .745, .82)), 'tipografico': ('tipografico', 1, (.527, .085, .924, .915)),
    'registros': ('registros', 0, 'borde'), 'vaiven': ('vaiven', 1, 'borde'), 'vaiven_dorso': ('vaiven', 8, 'borde'),
    'dillom': ('dillom', 2, (67/325, 96/209, 211/325, 42/209, 257/325, 112/209, 114/325, 175/209)), 'afiche': ('afiche', 0, None), 'afiche_tapa': ('afiche', 1, None), 'afiche_dorso': ('afiche', 2, None),
    'esquematica': ('esquematica', 2, None), 'maldad': ('maldad', 2, None),
    'mutar1_a': ('mutar1', 7, (.1, .195, .605, .695)), 'mutar1_b': ('mutar1', 5, (.115, .615, .279, .949)), 'mutar1_c': ('mutar1', 5, (.287, .615, .449, .949)),
    'mutar2': G + 'mutar2.webp', 'mutar2_col': ('mutar2', 0, None), 'mutar2_lema': ('mutar2', 2, None),
    'lenguajes_a': ('lenguajes', 5, None), 'lenguajes_b': ('lenguajes', 2, None), 'lenguajes_c': ('lenguajes', 6, None), 'lenguajes_d': ('lenguajes', 1, None),
    'ilustracion_a': G + 'ilustracion.webp', 'ilustracion_b': ('ilustracion', 2, None), 'ilustracion_c': ('ilustracion', 4, None),
    'historias_a': ('historias', 0, None), 'historias_b': ('historias', 2, None), 'historias_c': ('historias', 3, None), 'nexo_a': ('nexo', 1, None), 'nexo_b': ('nexo', 3, None), 'filtros': G + 'filtros.webp',
    'metaphex': G + 'metaphex.webp', 'fachada': G + 'fachada.webp', 'espora': G + 'espora.webp', 'pericarion': 'assets/development/pericarion/web-cerca.jpg', 'pericarion_vr': 'assets/previews/pericarion/vr-1.jpg',
    'sonidos': G + 'sonidos.webp', 'pesadilla': ('pesadilla', 1, 'claro'), 'micromundos': ('micromundos', 2, None), 'motion': G + 'motion.webp', 'cinetica': G + 'cinetica.webp', 'darkside': G + 'darkside.webp', 'pirana': (G + 'pirana.webp', 0, 'silueta'),
}
def textura(t):
    ruta, n, corte = (t, 0, None) if isinstance(t, str) else t
    im = abrir('/' + ruta if '/' in ruta else piezas(ruta)[n]); w, h = im.size
    if corte == 'borde':
        d = ImageChops.difference(im, Image.new('RGB', im.size, im.getpixel((5, 5)))).convert('L').point(lambda v: 255 if v > 26 else 0)
        fila = [x for x in range(w) if d.crop((x, 0, x + 1, h)).histogram()[255] > h * .2]; col = [y for y in range(h) if d.crop((0, y, w, y + 1)).histogram()[255] > w * .12]
        im = im.crop((fila[0] + 2, col[0] + 2, fila[-1] - 1, col[-1] - 1))
    elif corte == 'claro': im = im.point(lambda v: min(255, int(255 * (v / 255) ** .55)))
    elif corte == 'silueta':
        m = Image.new('L', (w + 2, h + 2), 0); m.paste(im.convert('L'), (1, 1)); ImageDraw.floodfill(m, (0, 0), 255, thresh=16)
        borde = Image.new('L', (w + 2, h + 2), 0); borde.paste(im.convert('L'), (1, 1)); im = im.convert('RGBA'); im.putalpha(ImageChops.difference(m, borde).crop((1, 1, w + 1, h + 1)).point(lambda v: 0 if v > 0 else 255).filter(ImageFilter.MedianFilter(5)))
    elif corte and len(corte) == 4: im = im.crop([int(v * (w, h)[k % 2]) for k, v in enumerate(corte)])
    elif corte:
        q = [(corte[k] * w, corte[k + 1] * h) for k in range(0, 8, 2)]; im = im.transform((900, 520), Image.QUAD, [*q[0], *q[3], *q[2], *q[1]], Image.BICUBIC)
    im.thumbnail((640, 640) if im.height < im.width * 3 else (300, 1160), Image.LANCZOS); b = io.BytesIO(); im.save(b, 'WEBP', quality=78); return base64.b64encode(b.getvalue()).decode()

if __name__ == '__main__':
    salida = {}
    for i in rutas:
        with ThreadPoolExecutor(8) as ex: ims = [im for im in ex.map(abrir, piezas(i)) if im and not vacia(im)]
        ims += [im for im in map(lambda r: abrir('/assets/' + r), vistas.get(i, [])) if im]
        salida[i] = [mini(im) for im in ims]; print(i, len(piezas(i)), len(ims))
    (raiz / 'mapa/piezas.js').write_text('// Generado por piezas.py\nconst PIEZAS = ' + json.dumps(salida, indent=0) + ';\n')
    (raiz / 'mapa/texturas.js').write_text('// Generado por piezas.py\nconst TEXTURAS = ' + json.dumps({k: textura(t) for k, t in TEXTURAS.items()}, indent=0) + ';\n')
