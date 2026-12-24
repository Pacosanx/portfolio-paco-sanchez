# Genera spline-<id>.js: los objetos 3D originales de las escenas de Spline, livianos y agrupados por material.
# Uso: blender -b --factory-startup -P mapa/spline.py -- carpeta
# La carpeta tiene un <id>.json por escena: M = [[ruta del objeto, triángulos], …] y P = sus vértices ya ubicados (float32 en base64, 3 por triángulo).
import base64, json, pathlib, re, sys
import bpy, numpy as np

origen = pathlib.Path(sys.argv[-1]); raiz = pathlib.Path(__file__).resolve().parent
LADO = np.array([[.4227, 0, -.9063], [0, 1, 0], [.9063, 0, .4227]]) # en Plantas las letras están en diagonal: se endereza su renglón
# escena: giro y partes {material: (qué objetos, triángulos por objeto o None, quiebre en radianes, engorde)}. De lo que está duplicado en el mismo lugar va una sola copia.
ESCENAS = {
    'plantas': (LADO, {'letras': (r'/Group/Text/', None, .5), 'metal': (r'/Group/model_0$', 22000, 3)}),
    'tienda': (None, {'cromo': (r'/estirado/', 1900, 3)}),
    'metaverso': (None, {'letras': (r'/Group/', None, .5, .7)}),
    'warp': (None, {'letras': (r'/PREPARE FOR WARP SPEED/', None, .5)}),
    'gates': (None, {'luz': (r'/Group', None, .5)}),
}
# Metaverse está hecho de tiras con ranuras más finas que un píxel, que titilan: cada tira se engorda hacia los costados hasta cerrarlas
def engorda(u, f, d):
    n = np.cross(u[f[:, 1]] - u[f[:, 0]], u[f[:, 2]] - u[f[:, 0]]).astype(float); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; lados = {}
    for t, x in zip(f, n):
        if abs(x[2]) < .5:
            for k in t:
                L = lados.setdefault(k, [])
                if not any(x[:2] @ y > .999 for y in L): L.append(x[:2])
    r = u.astype(float).copy()
    for k, L in lados.items(): s = np.sum(L, 0); r[k, :2] += d * s / max(np.mean([s @ y for y in L]), .5)
    return r
def malla(v, tope, quiebre, gordo=0):
    n = len(v) // 3; u, inv = np.unique((v * 500).round().astype('i8'), axis=0, return_inverse=True); f = inv.reshape(-1, 3)
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    u = u / 500
    if gordo: u = engorda(u, f, gordo)
    m = bpy.data.meshes.new('m'); m.from_pydata(u.tolist(), [], f.tolist()); m.update(); o = bpy.data.objects.new('o', m); bpy.context.scene.collection.objects.link(o)
    if tope and len(f) > tope: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tope / len(f)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = e.to_mesh(); m.shade_smooth(); m.set_sharp_from_angle(angle=quiebre); m.calc_loop_triangles()
    nt = len(m.loop_triangles); li = np.empty(nt * 3, 'i'); m.loop_triangles.foreach_get('loops', li); vi = np.empty(len(m.loops), 'i'); m.loops.foreach_get('vertex_index', vi)
    c = np.empty(len(m.vertices) * 3, 'f'); m.vertices.foreach_get('co', c); cn = np.empty(len(m.loops) * 3, 'f'); m.corner_normals.foreach_get('vector', cn)
    r = c.reshape(-1, 3)[vi[li]], cn.reshape(-1, 3)[li]; e.to_mesh_clear(); bpy.data.objects.remove(o); return r
for i, (giro, partes) in ESCENAS.items():
    d = json.loads((origen / f'{i}.json').read_text()); T = {}
    for p, m in zip(d['P'], d['M']):
        for k, (que, *ajuste) in partes.items():
            if re.search(que, m[0]): v = np.frombuffer(base64.b64decode(p), '<f4').reshape(-1, 3); T.setdefault(k, []).append((v @ giro.T if giro is not None else v, *ajuste))
    todo = np.concatenate([v for L in T.values() for v, *_ in L]); centro = (todo.max(0) + todo.min(0)) / 2; lado = float((todo.max(0) - todo.min(0)).max()); sale = {}
    for k, L in T.items():
        R = [malla(*x) for x in L]; V, N = (np.concatenate([r[j] for r in R]) for j in (0, 1))
        a = np.concatenate([(V - centro) / lado * 65000, N * 120], 1).round().astype('i'); u, inv = np.unique(a, axis=0, return_inverse=True)
        b64 = lambda a, t: base64.b64encode(a.astype(t).tobytes()).decode(); sale[k] = {'v': b64(u[:, :3], '<i2'), 'n': b64(u[:, 3:], 'i1'), 'i': b64(inv.ravel(), '<u4')}; print(i, k, len(L), 'objetos', len(inv) // 3, 'triángulos', len(u), 'vértices')
    (raiz / f'spline-{i}.js').write_text(f'// Generado por spline.py\n(window.SPLINE ??= {{}}).{i} = {json.dumps(sale)};\n', encoding='utf8')
