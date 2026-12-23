# Genera imagenes.js (y texturas.js, las imágenes de los objetos 3D): una miniatura por cada imagen, video o interactivo de cada proyecto. Se ven en la ficha del mapa.
# Baja lo que está en Behance y Adobe Portfolio a una carpeta temporal. Uso: python3 mapa/imagenes.py [carpeta] [originales] [--libros]
# originales es la carpeta de la facultad, de donde salen las páginas de Maradona, el espacial y Dillom (solo se lee); sin ella, esos libros quedan
# como están. --libros rehace solo los editoriales. En Windows, con PYTHONUTF8=1.
import base64, hashlib, io, json, math, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image, ImageOps, ImageChops, ImageFilter, ImageStat
raiz = Path(__file__).resolve().parent.parent
args = [a for a in sys.argv[1:] if not a.startswith('--')]
cache = Path(args[0] if args else tempfile.mkdtemp()); cache.mkdir(exist_ok=True)
ORIGINALES = Path(args[1] if len(args) > 1 else 'D:/BACK UP/FACULTAD')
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
    
    'sonidos_web': 'assets/inmson/dibujo-denso.jpg', 'pericarion_demo': ('assets/previews/pericarion/demo-3d.jpg', 0, 'claro'), 'metaphex_video': G + 'metaphex-video.webp',
    'maradona_web': ('maradona', 6, None), 'maradona_vr': ('maradona', 2, None), 'dillom_afiche': ('dillom', 28, (34/237, 80/355, 168/237, 65/355, 203/237, 270/355, 56/237, 292/355)),
    'mutar1_t1': ('mutar1', 5, (.717, .058, .881, .46)), 'mutar1_t2': ('mutar1', 5, (.717, .538, .881, .94)), 'mutar1_remeras': ('mutar1', 10, (.34, .07, .69, .55), 'lima'), 'mutar1_bolsa': ('mutar1', 10, (.065, .33, .35, .96), 'lima'), 'mutar1_pin': ('mutar1', 10, (.838, .543, .939, .726)), 'mutar1_pin2': ('mutar1', 10, (.838, .315, .939, .49)),
    'mutar2_a': ('mutar2', 7, (.09, .158, .63, .7)), 'mutar2_b': ('mutar2', 7, (.645, .325, .915, .572)), 'mutar2_t1': ('mutar2', 5, (.081, .125, .344, .815)), 'mutar2_t2': ('mutar2', 5, (.366, .13, .635, .81)), 'mutar2_t3': ('mutar2', 5, (.65, .13, .918, .81)),
    'mutar2_remeras': ('mutar2', 10, (.335, .075, .745, .505), 'lima'), 'mutar2_bolsa': ('mutar2', 10, (.03, .355, .31, .915), 'lima'), 'mutar2_pin': ('mutar2', 10, (.855, .109, .958, .277)), 'mutar2_pin2': ('mutar2', 10, (.855, .521, .958, .69)),
    'afiche': ('afiche', 0, None), 
    'esquematica': ('esquematica', 2, None), 'maldad': ('maldad', 2, None),
    'mutar1_a': ('mutar1', 7, (.1, .195, .605, .695)), 'mutar1_b': ('mutar1', 5, (.115, .615, .279, .949)), 'mutar1_c': ('mutar1', 5, (.287, .615, .449, .949)),
    'lenguajes_a': ('lenguajes', 5, None), 'lenguajes_b': ('lenguajes', 2, None), 'lenguajes_c': ('lenguajes', 6, None), 'lenguajes_d': ('lenguajes', 1, None),
    'ilustracion_a': G + 'ilustracion.webp', 'ilustracion_b': ('ilustracion', 2, None), 'ilustracion_c': ('ilustracion', 4, None),
    'historias_a': ('historias', 0, None), 'historias_b': ('historias', 2, None), 'historias_c': ('historias', 3, None), 'nexo_a': ('nexo', 1, None), 'nexo_b': ('nexo', 3, None), 'filtros': G + 'filtros.webp',
    'metaphex': G + 'metaphex.webp', 'fachada': G + 'fachada.webp', 'espora': G + 'espora.webp', 'pericarion': 'assets/development/pericarion/web-cerca.jpg', 'pericarion_vr': 'assets/previews/pericarion/vr-1.jpg',
    'sonidos': G + 'sonidos.webp', 'pesadilla': ('pesadilla', 1, 'claro'), 'micromundos': ('micromundos', 2, None), 'motion': G + 'motion.webp', 'cinetica': G + 'cinetica.webp', 'darkside': G + 'darkside.webp',
}
def textura(t, medida=(640, 640), calidad=78):
    ruta, n, corte, *mas = (t, 0, None) if isinstance(t, str) else t
    im = abrir('/' + ruta if '/' in ruta else piezas(ruta)[n]); w, h = im.size
    if corte == 'borde':
        d = ImageChops.difference(im, Image.new('RGB', im.size, im.getpixel((5, 5)))).convert('L').point(lambda v: 255 if v > 26 else 0)
        fila = [x for x in range(w) if d.crop((x, 0, x + 1, h)).histogram()[255] > h * .2]; col = [y for y in range(h) if d.crop((0, y, w, y + 1)).histogram()[255] > w * .12]
        im = im.crop((fila[0] + 2, col[0] + 2, fila[-1] - 1, col[-1] - 1))
    elif corte == 'claro': im = im.point(lambda v: min(255, int(255 * (v / 255) ** .55)))
    elif corte and len(corte) == 4: im = im.crop([int(v * (w, h)[k % 2]) for k, v in enumerate(corte)])
    elif corte:
        q = [(corte[k] * w, corte[k + 1] * h) for k in range(0, 8, 2)]; lados = [math.dist(q[0], q[1]), math.dist(q[0], q[3])]; im = im.transform([int(v * 900 / max(lados)) for v in lados], Image.QUAD, [*q[0], *q[3], *q[2], *q[1]], Image.BICUBIC)
    if mas: # quita el fondo verde lima
        c = im.convert('RGB').split(); mx = ImageChops.lighter(c[0], c[1]); fondo = ImageChops.multiply(mx.point(lambda v: 255 if v > 62 else 0), ImageChops.subtract(mx, c[2]).point(lambda v: 255 if v > 45 else 0)); im = im.convert('RGBA'); im.putalpha(ImageChops.invert(fondo).filter(ImageFilter.MedianFilter(7)))
    im.thumbnail(medida if im.height < im.width * 3 else (300, 1160), Image.LANCZOS); b = io.BytesIO(); im.save(b, 'WEBP', quality=calidad); return base64.b64encode(b.getvalue()).decode()

# Editoriales completos, en el orden de lectura: tapa, contratapa y dobles páginas. Cada imagen es (pieza, versión en Behance, recorte): el recorte va en
# px de esa versión y 'borde' quita el fondo liso. Un texto es un archivo de ORIGINALES y una lista, páginas sueltas que van una al lado de la otra.
# Los desplegables llevan un cuarto valor: 'ambas' (cuatro páginas, se abre a los dos lados) o 'derecha' (tres).
def maradona(n): return (f'TYPO LONGI 2/TP04/PROYECTO TERMINADO - FOTOS/BEHANCE/paginas editorial/editorial_{n}.png', None, 9) # 9 px de borde del escaneo
def escaneo(*ps): return ([f'MORFO LONGI 2/TP03/BEHANCE TP03 MORFO/escaneos jpg/{p}.jpg' for p in ps], None, None)
def dillom(n): return (f'DG1/TP5/ENTREGA DIGITAL/jpgs/JPEG/{n}.jpg', None, None)
LIBROS = {
    'maradona': (maradona('0014_tapa'), maradona('0000_contratapa'), [maradona(f'{13 - k:04}_{2 * k + 1:02}-{2 * k + 2:02}') for k in range(13)]),
    'espacial': (escaneo('0tapa'), escaneo('xcontratapa'), [*(escaneo(f'{n:02}', f'{n + 1:02}') for n in (1, 3, 5, 7, 9, 11)), (*escaneo('10a', '10b*', '10c*', '10d'), 'ambas'), # * va girada
        escaneo('13', '14'), escaneo('15', '16'), (*escaneo('15', '16a', '16b'), 'derecha'), *(escaneo(f'{n}', f'{n + 1}') for n in (17, 19, 21))]),
    'tipografico': ((0, 'source', (6395, 232, 8152, 2719)), (7, 'source', (660, 232, 2417, 2719)), [*((n, 'source', (x, 232, x + 3513, 2719)) for n, x in ((1, 660), (1, 4639), (2, 660), (2, 4639), (3, 660))), (4, 'source', (893, 232, 7919, 2719), 'ambas'), *((n, 'source', (x, 232, x + 3513, 2719)) for n, x in ((5, 660), (5, 4639), (6, 660), (6, 4639)))]),
    'registros': ((1, 'max_3840', (2776, 60, 3565, 616)), (9, 'max_3840', (274, 60, 1063, 616)), [(n, 'max_3840', (x, 57, x + 1591, 619)) for n in range(2, 9) for x in (271, 1977)]),
    'vaiven': ((1, None, 'borde'), (8, None, 'borde'), [(n, None, 'borde') for n in (2, 3, 4, 6, 5, 7)]), # en Behance, el inserto está mostrado al revés que en el PDF de la entrega
    'dillom': (dillom('TAPA'), dillom('CONTRA'), [dillom(f'DOBLE {n}') for n in range(1, 6)]),
    'afiche': ((1, None, None), (2, None, None), [(3, None, None)]),
}
MEDIDA = (1080, 1080)
def imagen(i, n, version, corte):
    if isinstance(n, str): im = Image.open(ORIGINALES / n).convert('RGB'); return im.crop((corte, corte, im.width - corte, im.height - corte)) if corte else im
    if isinstance(n, list):
        ps = [Image.open(ORIGINALES / p.replace('*', '')).convert('RGB').rotate(180 if '*' in p else 0) for p in n]; w, h = ps[0].size; im = Image.new('RGB', (w * len(ps), h))
        for k, p in enumerate(ps): im.paste(p, (w * k, 0))
        # el escaneo es más lavado que lo impreso: mismos negros y blancos que en la presentación
        return im.point([max(0, min(255, round((v - 40) * g))) for g in (1.43, 1.455, 1.49) for v in range(256)])
    if not version: return Image.open(io.BytesIO(base64.b64decode(textura((i, n, corte), (1200, 1200), 92)))).convert('RGB')
    return abrir(re.sub(r'/project_modules/[^/]+/', f'/project_modules/{version}/', piezas(i)[n])).convert('RGB').crop(corte)
def completo(i): # ¿están los originales que usa este libro?
    t, c, vistas = LIBROS[i]; return all((ORIGINALES / p.replace('*', '')).exists() for v in (t, c, *vistas) for p in (v[0] if isinstance(v[0], list) else [v[0]]) if isinstance(p, str))
def webp(im, medida=MEDIDA):
    im = im.copy(); im.thumbnail(medida, Image.LANCZOS); b = io.BytesIO(); im.save(b, 'WEBP', quality=68); return base64.b64encode(b.getvalue()).decode()
def tapa(i, t):
    im = imagen(i, *t)
    if i == 'registros': # impresa en tinta clara sobre papel azul, como en las fotos: la versión digital es negro sobre negro
        m = ImageOps.invert(ImageOps.autocontrast(im.convert('L'), cutoff=(1, 40))); im = ImageOps.colorize(m, (40, 54, 116), (146, 176, 208))
    if i in ('tipografico', 'espacial'): im = im.point(lambda v: round(255 * (v / 255) ** .72))
    return webp(im, (640, 640))
def libro(i):
    t, c, vistas = LIBROS[i]; r = {'tapa': tapa(i, t), 'dorso': tapa(i, c), 'paginas': [], 'solapas': {}}
    for k, (n, version, corte, *d) in enumerate(vistas):
        im = imagen(i, n, version, corte)
        if d: # el centro va como doble página y las solapas, aparte
            w, h = im.size; q = w // (4 if d[0] == 'ambas' else 3); s = Image.new('RGB', (q * 2, h)); s.paste(im.crop((w - q, 0, w, h)), (q, 0))
            if d[0] == 'ambas': s.paste(im.crop((0, 0, q, h)), (0, 0))
            r['solapas'][k] = [d[0], webp(s)]; im = im.crop((q, 0, q * 3, h) if d[0] == 'ambas' else (0, 0, q * 2, h))
        r['paginas'].append(webp(im))
    return r

if __name__ == '__main__':
    actual = raiz / 'mapa/paginas.js'; antes = json.loads(actual.read_text().split('const LIBROS = ')[1].rstrip(';\n')) if actual.exists() else {}
    for i in LIBROS:
        if completo(i): antes[i] = libro(i); print('libro', i)
        else: print('sin originales, queda como estaba:', i)
    actual.write_text('// Generado por imagenes.py\nconst LIBROS = ' + json.dumps({i: antes[i] for i in LIBROS if i in antes}, indent=0) + ';\n')
    if '--libros' in sys.argv: sys.exit()
    salida = {}
    for i in rutas:
        with ThreadPoolExecutor(8) as ex: ims = [im for im in ex.map(abrir, piezas(i)) if im and not vacia(im)]
        ims += [im for im in map(lambda r: abrir('/assets/' + r), vistas.get(i, [])) if im]
        salida[i] = [mini(im) for im in ims]; print(i, len(piezas(i)), len(ims))
    (raiz / 'mapa/imagenes.js').write_text('// Generado por piezas.py\nconst IMAGENES = ' + json.dumps(salida, indent=0) + ';\n')
    (raiz / 'mapa/texturas.js').write_text('// Generado por piezas.py\nconst TEXTURAS = ' + json.dumps({k: textura(t) for k, t in TEXTURAS.items()}, indent=0) + ';\n')
