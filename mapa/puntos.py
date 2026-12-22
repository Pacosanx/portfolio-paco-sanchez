# Genera puntos.js: cada miniatura de img/ reducida a la grilla que se convierte en partículas.
# Va embebida para que el navegador pueda leer los colores también al abrir index.html desde el disco.
import base64, glob, io, json, os
from PIL import Image, ImageOps
os.chdir(os.path.dirname(os.path.abspath(__file__)))
salida = {}
for f in sorted(glob.glob('img/*.webp')):
    im = Image.open(f).convert('RGB'); a = im.width / im.height
    im = ImageOps.autocontrast(im.resize((round((4200 * a) ** .5), round((4200 / a) ** .5)), Image.LANCZOS), cutoff=(0, 1), preserve_tone=True)
    b = io.BytesIO(); im.save(b, 'WEBP', quality=88)
    salida[os.path.basename(f)[:-5]] = 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
open('puntos.js', 'w').write('// Generado por puntos.py\nconst PUNTOS = ' + json.dumps(salida, indent=1) + ';\n')
