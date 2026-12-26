# Genera livianos.js: los modelos de pirana.js y spline-*.js con muchos menos triángulos, para verlos a distancia. El modelo completo se pide recién al acercarse.
# Uso: blender -b --factory-startup -P mapa/livianos.py
import base64, json, math, pathlib, re, sys
import bpy, numpy as np
raiz = pathlib.Path(__file__).resolve().parent; sys.path.insert(0, str(raiz))
from empacar import empacar
# modelo y parte: triángulos que quedan, escala de las normales, ángulo desde el que un borde es filo; sin ángulo, la parte es de color plano y no usa normales
PARTES = {('pirana', ''): (4000, 40, 50), ('plantas', 'letras'): (900, 120, None), ('plantas', 'metal'): (2600, 120, 60), ('tienda', 'cromo'): (3600, 120, 60),
          ('metaverso', 'letras'): (2400, 120, 30), ('warp', 'letras'): (2800, 120, None), ('gates', 'luz'): (3400, 120, None)}
PASO = np.array([64, 64, 64, 4, 4, 4]) # posiciones en unos mil pasos y normales en treinta: a distancia no se nota y pesa la mitad

def desarmar(m): # el camino inverso de empacar(): lo mismo que hace geometria() en objetos.js
    v, t = m['v'], m['t']; b = np.frombuffer(base64.b64decode(m['d']), 'u1').astype('i8'); paso = lambda u: np.where(u & 1, -(u >> 1) - 1, u >> 1)
    P = np.cumsum(paso(b[:3 * v] | b[3 * v:6 * v] << 8).reshape(3, v), 1); P = ((P + 32768) % 65536 - 32768).T
    falta = (b[9 * v:9 * v + 3 * t] | b[9 * v + 3 * t:] << 8).reshape(3, t).T.ravel(); I = np.empty(3 * t, 'i8'); sigue = 0
    for k, f in enumerate(falta): I[k] = sigue - f; sigue += f == 0
    return P, I.reshape(-1, 3)

def vecinos(I): # los triángulos, cada uno al lado del anterior: las diferencias quedan chicas y comprimen mejor
    de = {}; [de.setdefault(v, []).append(k) for k, t in enumerate(I.tolist()) for v in t]; falta = set(range(len(I))); sale = []; k = 0
    while falta:
        if k is None: k = min(falta)
        falta.discard(k); sale.append(k); cerca = {}
        for v in I[k].tolist():
            for q in de[v]:
                if q in falta: cerca[q] = cerca.get(q, 0) + 1
        k = max(cerca, key=lambda q: (cerca[q], -sum(o in falta for v in I[q].tolist() for o in de[v]))) if cerca else None
    return I[sale]

def aligerar(m, tope, normal, filo):
    P, I = desarmar(m); u, inv = np.unique(P, axis=0, return_inverse=True); f = inv.ravel()[I]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    m = bpy.data.meshes.new('m'); m.from_pydata((u / 65000).tolist(), [], f.tolist()); m.validate(); m.update(); o = bpy.data.objects.new('o', m); bpy.context.scene.collection.objects.link(o)
    if len(f) > tope: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tope / len(f)
    m = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); m.shade_smooth()
    if filo: m.set_sharp_from_angle(angle=math.radians(filo))
    m.calc_loop_triangles(); li = np.array([t.loops[:] for t in m.loop_triangles]).ravel(); vi = np.array([l.vertex_index for l in m.loops]); c = np.array([x.co[:] for x in m.vertices]); n = np.array([x.vector[:] for x in m.corner_normals])
    a = np.concatenate([c[vi[li]] * 65000, n[li] * (normal if filo else 0)], 1); a = (np.round(a / PASO) * PASO).astype('i'); u, inv = np.unique(a, axis=0, return_inverse=True); print(len(f), '->', len(li) // 3, 'triángulos,', len(u), 'vértices')
    return empacar(u[:, :3], u[:, 3:], vecinos(inv.reshape(-1, 3)))

sale = {}
for (id, parte), ajuste in PARTES.items():
    s = (raiz / ('pirana.js' if not parte else f'spline-{id}.js')).read_text(encoding='utf8'); d = json.loads(re.search(r'^(?:const|\(window).*? = (.*);$', s, re.M)[1]); print(id, parte, end=' ')
    if parte: sale.setdefault(id, {})[parte] = aligerar(d[parte], *ajuste)
    else: sale[id] = aligerar(d, *ajuste)
(raiz / 'livianos.js').write_text(f'// Generado por livianos.py\nconst LIVIANOS = {json.dumps(sale)};\n', encoding='utf8', newline='\n')
