"""Editorial espacial: numera las seis cartas de planetas y ajusta el ancho de sus barras al dato que muestran.

python tools/corregir-cartas.py [--originales="D:/BACK UP/FACULTAD"]

Parte de la animación publicada y solo usa recortes del mismo escaneo: el papel y la trama de cada carta. Lo único dibujado es la cifra
que reemplaza a la «x», en la tipografía original. La Tierra es la base: cada barra se mide contra la suya."""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

RAIZ = Path(__file__).resolve().parent.parent
ORIGINALES = Path(next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--originales=')), 'D:/BACK UP/FACULTAD'))
LETRA = next(p for p in (Path.home() / 'AppData/Local/Microsoft/Windows/Fonts/HelveticaNeueLTStd-Roman.otf', Path('C:/Windows/Fonts/arial.ttf')) if p.exists())
SALIDA = RAIZ / 'assets/presentation/espacial-cartas.gif'

BARRAS = [(254, 410), (512, 671), (773, 932), (1034, 1193), (1293, 1452), (1555, 1713)]  # Tierra, Venus, Proxima b, Mercurio, Marte, Saturno
DATOS = [(1, 6371, 365, 14.05), (.815, 6051.8, 225, 453), (1.27, 7008, 11, -39), (.055, 2439.7, 88, 166), (.107, 3389.5, 687, -80), (95.16, 58232, 10585, -176)]
ANTES = (.255, .51, .885, .635)  # el mismo ancho en las seis


def ancho(k, r):
    v, t = DATOS[k][r], DATOS[0][r]
    if r == 0:  # masa: va de 0,055 a 95 veces la Tierra; escala logarítmica, con lugar para el número en la más chica
        return .45 + .15 * math.log10(v)
    if r == 3:
        v, t = v + 273.15, t + 273.15
    p = .7 if r == 1 else 1
    return v ** p / (v ** p + t ** p * (1 - ANTES[r]) / ANTES[r])


def corregir(o, k):
    n, (x0, x1), L = o.copy(), BARRAS[k], o.mean(2)
    W = x1 - x0
    filas, s = [], None
    for y, v in enumerate(L[345:460, x0 + 4:x1 - 4].mean(1)):
        if v > 70 and s is None:
            s = y
        if v <= 70 and s is not None:
            if y - s > 12:
                filas.append((s + 345, y + 345))
            s = None
    assert len(filas) == 4, (k, filas)
    H = 22
    corte = lambda r: o[filas[r][0] - 1:filas[r][0] - 1 + H, x0:x1]
    e = int(ANTES[0] * W) + 4
    trama = corte(0)[2:18, e:W - 2]
    papel = corte(2)[2:18, int(.36 * W):int(.86 * W)] if k != 3 else corte(2)[2:18, int(.18 * W):int(.42 * W)]  # la de Mercurio tiene una raya
    papel = np.concatenate([papel, papel[:, ::-1]] * 4, 1)
    medio = trama.mean((0, 1))
    for r in range(4) if k else (0,):
        R = n[filas[r][0] - 1:filas[r][0] - 1 + H, x0:x1]
        ori, G = R.copy(), R.mean(2)
        viejo = min(range(int((ANTES[r] - .03) * W), int((ANTES[r] + .035) * W)), key=lambda i: G[4:17, i:i + 4].mean() - G[4:17, i - 4:i].mean())
        nuevo = min(W, round(ancho(k, r) * W))
        negro = np.array([18, 16, 17.])
        def borde(a, b):  # cuánto cubre la barra en cada renglón: conserva sus bordes de arriba y de abajo
            c = ori[:, a:b].mean((1, 2))
            c = np.clip((c - c[[0, -1]].min()) / (np.median(c[4:17]) - c[[0, -1]].min()), 0, 1)
            c[3:17] = 1
            return c[:, None, None]
        alto = np.pad(np.arange(16), (2, 4), 'symmetric')
        if nuevo > viejo:
            tono = np.median(ori[4:17, viejo - 16:viejo - 3], (0, 1)) / np.median(papel[3:14, 5:5 + nuevo - viejo + 1], (0, 1))
            c = borde(int(.03 * W), viejo - 3) if r else borde(viejo + 4, W - 3)
            R[:, viejo - 1:nuevo] = negro + c * (papel[alto][:, 5:5 + nuevo - viejo + 1] * tono - negro)
        elif nuevo < viejo:
            q, m = viejo + 3 - nuevo, min(7, W - viejo - 5)  # el tramo de trama que mejor calza con la que ya está a la derecha
            junta = ori[3:17, viejo + 3:viejo + 3 + m]
            largo = np.concatenate([trama] + [trama[:, d:] for d in (11, 22)], 1) if q + m > trama.shape[1] - 12 else trama
            dx = min(range(largo.shape[1] - q - m), key=lambda d: np.abs(largo[alto][3:17, d + q:d + q + m] - junta).mean())
            c = borde(viejo + 4, W - 3) if W - viejo > 14 else borde(3, viejo - 3)
            R[:, nuevo:viejo + 3] = negro + c * (largo[alto][:, dx:dx + q] - negro)
        if nuevo != viejo and nuevo < W - 1:
            R[2:19, nuevo] = R[2:19, nuevo - 1] * .45 + R[2:19, min(nuevo + 1, W - 1)] * .55
    # «0x»: queda el cero del escaneo y la x pasa a ser la cifra
    zona = L[130:165, x1 - 32:x1 + 3]
    claro = zona > 120
    lineas = [i for i in range(35) if claro[:, i].sum() >= 17]
    renglones = [i for i in range(35) if claro[i].sum() >= 22]
    a, b = min(lineas) + 2, max(lineas) - 1
    t, u = min(renglones) + 2, max(renglones) - 1
    dentro = zona[t:u, a:b] > 105
    cols = np.where(dentro[2:-2].sum(0) > 1)[0]
    grupos = np.split(cols, np.where(np.diff(cols) > 1)[0] + 1)
    grupos = [g for g in grupos if len(g) >= 4]
    if len(grupos) == 1:
        g = grupos[0]
        grupos = [g[:len(g) // 2], g[len(g) // 2:]]
    cero, equis = grupos[0], grupos[-1]
    if '--ver' in sys.argv:
        print(k + 1, [(int(g[0]), int(g[-1])) for g in grupos])
    ys = np.where((zona[t:u, a:b][:, cero[0]:cero[-1] + 1] > 120).sum(1) > 0)[0]
    X, Y = x1 - 32 + a, 130 + t
    arriba, abajo = Y + ys[0], Y + ys[-1] + 1
    xa, xb = X + equis[0] - 1, min(X + equis[-1] + 2, X + (b - a))
    fondo = o[Y:Y + (u - t), X - 28:X - 28 + xb - xa] if k != 2 else o[Y:Y + (u - t), X - 18:X - 18 + xb - xa]
    n[Y:Y + (u - t), xa:xb] = fondo
    E = 16
    f = ImageFont.truetype(str(LETRA), 100)
    caja0 = f.getbbox('0')
    f = ImageFont.truetype(str(LETRA), round(100 * (abajo - arriba - .3) * E / (caja0[3] - caja0[1])))
    c0, cd = f.getbbox('0'), f.getbbox(str(k + 1))
    paso = f.getlength('0')
    lienzo = Image.new('L', (40 * E, 40 * E))
    ox = (X + cero[0] - (x1 - 32)) * E - c0[0] + paso
    oy = (arriba - 130) * E - c0[1] + .15 * E
    ImageDraw.Draw(lienzo).text((ox, oy), str(k + 1), fill=255, font=f)
    m = np.asarray(lienzo.filter(ImageFilter.GaussianBlur(E * .3)).resize((40, 40), Image.BOX)).astype(float)[..., None] / 255
    grano = 1 + (papel[alto][:, :40].mean(2) / papel.mean() - 1)[:, :, None] * 1.2
    grano = np.concatenate([grano, grano], 0)[:40]
    tinta = np.percentile(o[arriba:abajo, X + cero[0]:X + cero[-1] + 1].reshape(-1, 3), 97, axis=0) * 1.04
    Z = n[130:170, x1 - 32:x1 + 8]
    Z[:] = Z * (1 - m) + tinta * grano * m
    return n


if __name__ == '__main__':
    g = Image.open(ORIGINALES / 'MORFO LONGI 2/TP03/BEHANCE TP03 MORFO/gif todo libro/cartas gif.gif')
    cuadros = []
    for i in range(g.n_frames):
        g.seek(i)
        cuadros.append(np.asarray(g.convert('RGB')).astype(float))
    listos = [c.copy() for c in cuadros]
    for k, (x0, x1) in enumerate(BARRAS):
        base = cuadros[1 if k != 1 else 0]
        n = corregir(base, k)
        tocado = np.abs(n - base).max(2) > 0
        for i, c in enumerate(listos):
            if i != k:  # en el cuadro k esa carta está dada vuelta
                c[tocado] = n[tocado]
    salida = []
    for i, c in enumerate(listos):  # cada cuadro conserva su paleta: lo que no se tocó queda idéntico
        g.seek(i)
        colores = np.unique(cuadros[i].reshape(-1, 3), axis=0)
        p = Image.new('P', (1, 1))
        p.putpalette(np.resize(colores, (256, 3)).astype('uint8').tobytes())
        cambio = np.abs(c - cuadros[i]).max(2) > 0
        px = c[cambio]
        c[cambio] = colores[np.concatenate([((b[:, None] - colores[None]) ** 2).sum(2).argmin(1) for b in np.array_split(px, 20)])]
        indice = {tuple(v): q for q, v in enumerate(colores)}
        plano, inversa = np.unique(c.reshape(-1, 3), axis=0, return_inverse=True)
        im = Image.fromarray(np.array([indice[tuple(v)] for v in plano], 'uint8')[inversa.reshape(-1)].reshape(c.shape[:2]), 'P')
        im.putpalette(p.getpalette())
        salida.append(im)
    salida[0].save(SALIDA, save_all=True, append_images=salida[1:], duration=500, loop=0, optimize=False)
    print(SALIDA.name, round(SALIDA.stat().st_size / 1e6, 1), 'MB')
