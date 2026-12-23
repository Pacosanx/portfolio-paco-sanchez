"""Exporta las páginas de un editorial para el visor del portfolio (assets/libros/<id>/).

python tools/exportar-libro.py espacial ["D:/BACK UP/FACULTAD"]

Los originales solo se leen; no están en el repo. Genera tapa.webp, dorso.webp, una doble página por archivo (p0, p1…), las solapas de cada
desplegable (s6…) y el desplegable abierto, para ampliar (a6…). Requiere Pillow.
"""
import sys
from pathlib import Path
from PIL import Image

ORIGINALES = Path(sys.argv[2] if len(sys.argv) > 2 else 'D:/BACK UP/FACULTAD')
# paginas: cada elemento es una doble página, con sus hojas de izquierda a derecha (* = girada 180°). Con «ambas» o «derecha» al final, es un
# desplegable con solapas a los dos lados o solo a la derecha: ese dato va también en content.json (foldouts).
LIBROS = {
    'espacial': {
        'carpeta': 'MORFO LONGI 2/TP03/BEHANCE TP03 MORFO/escaneos jpg', 'tapa': '0tapa', 'dorso': 'xcontratapa',
        # el escaneo es más lavado que lo impreso: mismos negros y blancos que en la presentación
        'niveles': (40, (1.43, 1.455, 1.49)),
        'paginas': [('01', '02'), ('03', '04'), ('05', '06'), ('07', '08'), ('09', '10'), ('11', '12'), ('10a', '10b*', '10c*', '10d', 'ambas'),
                    ('13', '14'), ('15', '16'), ('15', '16a', '16b', 'derecha'), ('17', '18'), ('19', '20'), ('21', '22')],
    },
}

nombre = sys.argv[1]
libro = LIBROS[nombre]
salida = Path(__file__).resolve().parent.parent / 'assets/libros' / nombre
salida.mkdir(parents=True, exist_ok=True)


def tira(hojas):
    ims = [Image.open(ORIGINALES / libro['carpeta'] / f"{h.rstrip('*')}.jpg").convert('RGB').rotate(180 if h.endswith('*') else 0) for h in hojas]
    w, h = ims[0].size
    im = Image.new('RGB', (w * len(ims), h))
    for i, hoja in enumerate(ims):
        im.paste(hoja, (w * i, 0))
    negro, ganancia = libro['niveles']
    return im.point([max(0, min(255, round((v - negro) * g))) for g in ganancia for v in range(256)])


def guardar(im, archivo):
    im.save(salida / f'{archivo}.webp', 'WEBP', quality=72, method=6)


guardar(tira([libro['tapa']]), 'tapa')
guardar(tira([libro['dorso']]), 'dorso')
for i, hojas in enumerate(libro['paginas']):
    solapas = hojas[-1] if hojas[-1] in ('ambas', 'derecha') else None
    im = tira(hojas[:-1] if solapas else hojas)
    if solapas:
        guardar(im, f'a{i}')
        w, h = im.size
        q = w // (4 if solapas == 'ambas' else 3)
        s = Image.new('RGB', (q * 2, h))
        s.paste(im.crop((w - q, 0, w, h)), (q, 0))
        if solapas == 'ambas':
            s.paste(im.crop((0, 0, q, h)), (0, 0))
        guardar(s, f's{i}')
        im = im.crop((q, 0, q * 3, h) if solapas == 'ambas' else (0, 0, q * 2, h))
    guardar(im, f'p{i}')
