# Genera piezas.js: cuántas imágenes, videos e interactivos tiene cada proyecto. Cada uno es un punto del mapa.
import json, os, re
from pathlib import Path
raiz = Path(__file__).resolve().parent.parent
rutas = dict(re.findall(r"id: '(\w+)'.*?ruta: '([^']+)'", (raiz / 'mapa/datos.js').read_text()))
def contar(p):
    n = 0
    for b in p.get('blocks', []):
        if b['type'] == 'gallery': n += len(b['images'])
        elif b['type'] in ('image', 'video', 'embed', 'interactive', 'experience'): n += 1
    return n
por_ruta = {p['ruta'].strip('/'): contar(p) for p in json.loads((raiz / 'content.json').read_text())['projects']}
def archivos(d, *ext): return len({f.stem for f in (raiz / d).rglob('*') if f.suffix in ext})
# Los que no están en content.json se cuentan por sus archivos
sueltos = {'ilustracion': archivos('assets/presentation/ilustracion-2021', '.webp', '.png', '.jpg', '.gif', '.mp4'),
           'espora': archivos('assets/development/espora', '.webp', '.mp4'), 'micromundos': archivos('assets/development/micromundos', '.webp', '.mp4'), 'pirana': 1}
salida = {i: max(1, por_ruta.get(r.strip('/'), 0) or sueltos.get(i, 0)) for i, r in rutas.items()}
(raiz / 'mapa/piezas.js').write_text('// Generado por piezas.py\nconst PIEZAS = ' + json.dumps(salida, indent=1) + ';\n')
print(sum(salida.values()), salida)
