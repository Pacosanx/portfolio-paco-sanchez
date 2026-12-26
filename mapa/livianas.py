# Genera livianas.bin: todas las imágenes de texturas/ en chico, pegadas en un solo archivo, para que las piezas aparezcan enseguida también con mal internet.
# Lleva el largo del índice (4 bytes), el índice en JSON y las imágenes. Cada renglón del índice: nombre, ancho y alto de la original, bytes de la chica y bytes de la original.
# El orden es el de las piezas en objetos.js: las que llegan antes, aparecen antes. Rehacerlo al cambiar texturas/ (verify.mjs avisa). Uso: python3 mapa/livianas.py
import io, json, re, struct
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image
LADO, CALIDAD = 192, 68 # en reposo, la pieza más grande ocupa unos 250 px en las pantallas más nítidas; al acercarse llega la original
raiz = Path(__file__).resolve().parent; archivos = {f.stem: f for f in sorted((raiz / 'texturas').glob('*.webp'))}
formas = re.search(r'const FORMAS = \{(.*?)\n\};', (raiz / 'objetos.js').read_text(encoding='utf8'), re.S)[1]; orden = []
for palabra in re.findall(r"'([\w.]+)'", formas): orden += [n for n in archivos if n not in orden and re.fullmatch(re.escape(palabra) + r'(_(tapa|dorso|p\d+))?', n)]
assert set(orden) == set(archivos), set(archivos) - set(orden)
def chica(n):
    i = Image.open(archivos[n]); w, h = i.size; i = i.convert('RGBA' if 'A' in i.getbands() else 'RGB'); k = min(1, LADO / max(w, h)); o = io.BytesIO()
    i.resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS).save(o, 'WEBP', quality=CALIDAD, method=6); return [n, w, h, o.tell(), archivos[n].stat().st_size], o.getvalue()
with ThreadPoolExecutor() as e: todas = list(e.map(chica, orden))
indice = json.dumps([d for d, _ in todas], separators=(',', ':')).encode()
(raiz / 'livianas.bin').write_bytes(struct.pack('<I', len(indice)) + indice + b''.join(b for _, b in todas))
print(len(todas), 'imágenes,', (raiz / 'livianas.bin').stat().st_size // 1024, 'KB')
