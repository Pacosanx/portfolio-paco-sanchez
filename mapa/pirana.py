# Genera pirana.js a partir del .blend de Piraña: malla liviana y texturas de sus materiales (color, metal y rugosidad).
# Uso: python3 mapa/pirana.py modelo.blend carpeta_temporal   (necesita: pip install bpy pillow numpy)
import base64, io, json, pathlib, sys
import bpy, numpy as np
from PIL import Image

modelo, tmp = sys.argv[-2:]
tmp = pathlib.Path(tmp); raiz = pathlib.Path(__file__).resolve().parent
bpy.ops.wm.open_mainfile(filepath=modelo, load_ui=False, use_scripts=False)
escena = bpy.context.scene
curvas = [o for o in bpy.data.objects if o.type == 'CURVE']
def mallas():
    dg = bpy.context.evaluated_depsgraph_get()
    for o in curvas:
        e = o.evaluated_get(dg); m = e.to_mesh(); m.calc_loop_triangles(); w = np.array(o.matrix_world)
        v = np.empty(len(m.vertices) * 3, 'f'); m.vertices.foreach_get('co', v); v = v.reshape(-1, 3) @ w[:3, :3].T + w[:3, 3]
        yield o, m, v; e.to_mesh_clear()

# 1. Texturas: cada canal del material se mira desde arriba como luz propia, con el modelo original
cajas = [(v.min(0), v.max(0)) for _, _, v in mallas()]; lo = np.min([a for a, _ in cajas], 0); hi = np.max([b for _, b in cajas], 0)
centro = (lo + hi) / 2; lado = float(max(hi[:2] - lo[:2])) * 1.01
cam = bpy.data.objects.new('arriba', bpy.data.cameras.new('arriba')); escena.collection.objects.link(cam); cam.data.type = 'ORTHO'; cam.data.ortho_scale = lado; cam.location = (centro[0], centro[1], hi[2] + 1); cam.data.clip_start = .001
escena.camera = cam; r = escena.render; r.resolution_x = r.resolution_y = 1024; r.resolution_percentage = 100; r.film_transparent = True
escena.cycles.samples = 8; escena.cycles.use_denoising = False; escena.cycles.device = 'CPU'; escena.cycles.max_bounces = 0
r.image_settings.media_type = 'IMAGE'; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; escena.view_settings.look = 'None'; escena.view_settings.exposure = 0; escena.view_settings.gamma = 1
def canal(nombre, vista):
    for m in {s.material for o in curvas for s in o.material_slots}:
        t = m.node_tree; p = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); e = t.nodes.get('canal') or t.nodes.new('ShaderNodeEmission'); e.name = 'canal'
        for l in list(e.inputs['Color'].links): t.links.remove(l)
        i = p.inputs[nombre]
        if i.links: t.links.new(i.links[0].from_socket, e.inputs['Color'])
        else: v = i.default_value; e.inputs['Color'].default_value = tuple(v) if hasattr(v, '__len__') else (v, v, v, 1)
        t.links.new(e.outputs[0], next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output).inputs['Surface'])
    escena.view_settings.view_transform = vista; r.filepath = str(tmp / f'{nombre}.png'); bpy.ops.render.render(write_still=True); return Image.open(r.filepath)
def relleno(im): # extiende el color fuera del borde, para los cantos
    a = np.array(im.convert('RGBA')).astype('f'); ok = a[..., 3] > 250; c = a[..., :3] * ok[..., None]
    for _ in range(14):
        s = sum(np.roll(c, d, (0, 1)) for d in ((1, 0), (-1, 0), (0, 1), (0, -1))); n = sum(np.roll(ok, d, (0, 1)).astype('f') for d in ((1, 0), (-1, 0), (0, 1), (0, -1))); f = ~ok & (n > 0); c[f] = (s / np.maximum(n, 1)[..., None])[f]; ok = ok | f
    return Image.fromarray(c.clip(0, 255).astype('u1'))
def codificar(im, q): b = io.BytesIO(); im.save(b, 'WEBP', quality=q); return b.getvalue()
color, metal, rug = (relleno(canal(n, v)) for n, v in (('Base Color', 'Standard'), ('Metallic', 'Raw'), ('Roughness', 'Raw')))
orm = Image.merge('RGB', (Image.new('L', color.size, 255), rug.getchannel('G'), metal.getchannel('G')))

# 2. Malla: menos segmentos por curva y por bisel
for o in curvas:
    n = sum(len(x.bezier_points) for x in o.data.splines); o.data.resolution_u = 10 if n < 40 else 7 if n < 100 or n > 300 else 4
    for m in o.modifiers:
        if m.type == 'BEVEL': m.segments = 2; m.width = .0022; m.use_clamp_overlap = True
bpy.context.view_layer.update(); V, N, I = [], [], []; base = 0
for o, m, v in mallas():
    m.shade_smooth(); m.set_sharp_from_angle(angle=.6); nt = len(m.loop_triangles); li = np.empty(nt * 3, 'i'); m.loop_triangles.foreach_get('loops', li); vi = np.empty(len(m.loops), 'i'); m.loops.foreach_get('vertex_index', vi)
    cn = np.empty(len(m.loops) * 3, 'f'); m.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3) @ np.linalg.inv(np.array(o.matrix_world)[:3, :3]); cn /= np.linalg.norm(cn, axis=1, keepdims=True) + 1e-9
    tn = np.empty(nt * 3, 'f'); m.loop_triangles.foreach_get('normal', tn); esq = cn[li]; plano = np.repeat(np.abs(tn.reshape(-1, 3)[:, 2]) > .99, 3); esq[plano] = np.repeat(tn.reshape(-1, 3), 3, 0)[plano] # las caras planas no toman la curva del bisel
    k = np.concatenate([(v[vi[li]] - centro) / lado * 65000, esq * 40], 1).round().astype('i'); u, inv = np.unique(k, axis=0, return_inverse=True); V.append(u[:, :3]); N.append(u[:, 3:]); I.append(inv.ravel() + base); base += len(u); print(o.name, len(u), nt)
b64 = lambda a, t: base64.b64encode(np.concatenate(a).astype(t).tobytes()).decode()
(raiz / 'pirana.js').write_text('// Generado por pirana.py\nconst PIRANA = ' + json.dumps({'v': b64(V, '<i2'), 'n': b64(N, 'i1'), 'i': b64(I, '<u4')}, indent=0) + ';\n'); (raiz / 'texturas/pirana.webp').write_bytes(codificar(color, 86)); (raiz / 'texturas/pirana_orm.webp').write_bytes(codificar(orm, 80)); print('vertices', base)
