{
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const CLAVE = 'mapa-proyectos-etiquetas-v1';
const quieto = matchMedia('(prefers-reduced-motion:reduce)').matches;
const separar = s => s.split('·').map(x => x.trim()).filter(Boolean);
const cat = Object.fromEntries(CATEGORIAS.map(c => [c.id, c])), TODAS = CATEGORIAS.map(c => c.id);

// Etiquetas originales + correcciones guardadas en este navegador
const originales = () => Object.fromEntries(PROYECTOS.map(p => [p.id, Object.fromEntries(CATEGORIAS.map(c => [c.id, separar(p[c.id] || '')]))]));
let etiquetas = originales(), cambios = {};
try { cambios = JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch {}
for (const id in cambios) { // las categorías que ya no existen se descartan
  if (!etiquetas[id]) { delete cambios[id]; continue; }
  for (const c in cambios[id]) if (cat[c]) etiquetas[id][c] = [...cambios[id][c]]; else delete cambios[id][c];
  if (!Object.keys(cambios[id]).length) delete cambios[id];
}

let orden = 'diseno', sel = null, editando = false, idx = {};
const pro = Object.fromEntries(PROYECTOS.map(p => [p.id, p]));
const claveTag = (c, t) => c + '|' + t;

function indexar() {
  idx = {};
  for (const p of PROYECTOS) for (const c of CATEGORIAS) for (const t of etiquetas[p.id][c.id])
    (idx[claveTag(c.id, t)] ??= { cat: c.id, nombre: t, proyectos: [] }).proyectos.push(p.id);
  $('#opciones').innerHTML = [...PROYECTOS.map(p => p.nombre), ...new Set(Object.values(idx).map(t => t.nombre))].map(n => `<option value="${esc(n)}">`).join('');
}
// Una coincidencia poco común vale más que una que comparten casi todos.
const peso = t => Math.log(PROYECTOS.length / t.proyectos.length) + .15;
function comunes(a, b, cs = TODAS) {
  const r = [];
  for (const c of cs) for (const t of etiquetas[a][c]) if (etiquetas[b][c].includes(t)) r.push(idx[claveTag(c, t)]);
  return r.sort((x, y) => peso(y) - peso(x));
}
const puntaje = ts => ts.reduce((s, t) => s + peso(t), 0);
function parecidos(id, cs) {
  return PROYECTOS.filter(p => p.id !== id).map(p => { const ts = comunes(id, p.id, cs); return { id: p.id, ts, v: puntaje(ts) }; })
    .filter(x => x.ts.length).sort((a, b) => b.v - a.v);
}

/* ---------- grafo ---------- */
// Nodos: proyectos y etiquetas, ubicados en el espacio por sus conexiones. Alrededor de cada proyecto,
// hay un punto por cada imagen o video (piezas.js): de cerca, o al elegir el proyecto, se abre y muestra esa pieza. El color es el grupo en la categoría elegida.
const COLORES = ['#ff6f4e', '#5a8dff', '#f7c948', '#3fcf9b', '#e27be6', '#7fd4ff', '#b9ea4f', '#ff5c8a', '#a48cff', '#f0a978', '#35c1c9', '#d8cfae', '#8fae5a', '#c98ba0'];
const GRIS = [128, 128, 128], rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lienzo = $('#lienzo'), tela = $('#grafo'), cx = tela.getContext('2d'), globo = $('#globo');
const fotos = {}; for (const p of PROYECTOS) { const i = new Image(); i.onload = () => pedir(); i.src = `img/${p.id}.webp`; fotos[p.id] = i; }
const objetos = crearObjetos(() => pedir()), piezas = {}; // las miniaturas se decodifican recién cuando se abren
function pieza(id, i) { const k = id + i; if (!piezas[k]) { const m = piezas[k] = new Image(); m.onload = () => pedir(); m.src = 'data:image/webp;base64,' + PIEZAS[id][i]; } return piezas[k]; }
const chico = () => innerWidth <= 860, ancho = () => lienzo.clientWidth, alto = () => lienzo.clientHeight;
const largo = (x, y, z) => Math.hypot(x, y, z) || 1e-6;
function fib(i, n, giro = 0) { const y = n === 1 ? 0 : 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996 + giro; return [Math.cos(a) * r, y, Math.sin(a) * r]; }
let nodos = [], lazos = [], grupos = [], puntos = [], R = 600;

// El tamaño sale del lugar en IMPORTANCIA: baja rápido al principio y se empareja al final.
function medidas(id) { const i = IMPORTANCIA.indexOf(id), u = i < 0 ? 0 : 1 - i / (IMPORTANCIA.length - 1), t = Math.pow(u, 1.5); return { t, r: 46 + 92 * t, foto: 34 + 84 * t }; }
function armar() {
  const antes = new Map(nodos.map(n => [n.id, n]));
  const P = PROYECTOS.map((p, i) => { const n = (PIEZAS[p.id] || []).length; return { id: p.id, tipo: 'p', nombre: p.nombre, n, ...medidas(p.id), grupo: etiquetas[p.id][orden][0] || '' }; });
  const T = Object.entries(idx).map(([id, t]) => ({ id, tipo: 't', nombre: t.nombre, cat: t.cat, n: t.proyectos.length, r: 8 }));
  const de = new Map([...P, ...T].map(n => [n.id, n])), cuenta = {};
  for (const p of P) (cuenta[p.grupo] ??= []).push(p);
  grupos = Object.keys(cuenta).sort((a, b) => !a - !b || cuenta[b].length - cuenta[a].length || a.localeCompare(b, 'es'))
    .map((g, i) => ({ nombre: g || 'Sin completar', ps: cuenta[g], tag: g ? claveTag(orden, g) : null, color: g ? rgb(COLORES[i % COLORES.length]) : GRIS }));
  lazos = [];
  for (const p of P) for (const c of TODAS) etiquetas[p.id][c].forEach((t, i) => lazos.push({ a: p, b: de.get(claveTag(c, t)), propio: c === orden && !i, activo: c === orden }));
  grupos.forEach((g, i) => { // cada grupo arranca en su propia dirección del espacio
    const d = fib(i, grupos.length, .6), hub = g.tag && de.get(g.tag); g.hub = hub; if (hub) hub.jefe = true;
    [hub, ...g.ps].forEach((n, j) => { if (!n) return; const e = fib(j, g.ps.length + 1, i); n.color = g.color; n.x = d[0] * 700 + e[0] * 130; n.y = d[1] * 600 + e[1] * 130; n.z = d[2] * 700 + e[2] * 130; });
  });
  for (const t of T) if (t.x == null) { const ps = idx[t.id].proyectos.map(id => de.get(id)); t.color = t.cat === orden ? [190, 190, 190] : GRIS; const e = fib(T.indexOf(t), T.length); ['x', 'y', 'z'].forEach((k, i) => t[k] = ps.reduce((s, p) => s + p[k], 0) / ps.length + e[i] * 60); }
  nodos = [...P, ...T]; simular();
  R = Math.max(...nodos.map(n => largo(n.x, n.y, n.z) + (n.tipo === 'p' ? n.r : 0)));
  puntos = [];
  for (const p of P) for (let i = 0; i < p.n; i++) { const e = fib(i, p.n, p.n), h = Math.sin(i * 12.9898 + p.n) * 43758.5453, u = h - Math.floor(h), r = p.r * (.86 + .28 * u); puntos.push({ p, i, dx: e[0] * r, dy: e[1] * r, dz: e[2] * r, s: (1.2 + 1.5 * u * u) * (.9 + .4 * p.t), luz: .72 + .28 * u }); }
  for (const n of nodos) { const v = antes.get(n.id); n.a = [n.x, n.y, n.z, ...n.color]; n.de = v ? [v.x, v.y, v.z, ...v.c] : quieto || !antes.size ? n.a : [0, 0, 0, ...n.color]; n.c = [...n.color]; n.v = v ? v.v : 1; n.ab = v?.ab || 0; if (n.tipo === 'p') n.ra = Math.max(n.r * 1.25, n.foto * 1.25, 24 * Math.sqrt(n.n)); }
  mudanza = antes.size && !quieto ? performance.now() : 0; if (mudanza) mudar(0);
  resaltar(); guia(); pedir();
}
function simular() {
  for (const n of nodos) n.vx = n.vy = n.vz = 0;
  for (let paso = 0; paso < 420; paso++) {
    const f = 1 - paso / 420;
    for (const l of lazos) {
      const { a, b } = l, d = largo(b.x - a.x, b.y - a.y, b.z - a.z), k = (l.propio ? .16 : l.activo ? .006 : .004) * (d - (a.r + (l.propio ? 55 : 110))) / d, ma = b.jefe ? .5 : .25;
      for (const e of ['x', 'y', 'z']) { const v = (b[e] - a[e]) * k * f; a['v' + e] += v * ma; b['v' + e] -= v * (1 - ma) * (l.propio ? .5 : 1); }
    }
    for (let i = 0; i < nodos.length; i++) for (let j = i + 1; j < nodos.length; j++) {
      const a = nodos[i], b = nodos[j], d = largo(b.x - a.x, b.y - a.y, b.z - a.z), libre = a.tipo === 'p' && b.tipo === 'p', toca = a.r + b.r + (libre ? 34 : 26);
      let k = (libre && a.grupo !== b.grupo ? 90000 : a.jefe && b.jefe ? 160000 : 5000) / (d * d) * f; if (d < toca) k += (toca - d) * .35;
      for (const e of ['x', 'y', 'z']) { const v = (b[e] - a[e]) / d * k; a['v' + e] -= v; b['v' + e] += v; }
    }
    for (const n of nodos) for (const e of ['x', 'y', 'z']) { n['v' + e] = (n['v' + e] - n[e] * .011 * f) * .55; n[e] += Math.max(-40, Math.min(40, n['v' + e])); }
  }
  for (const e of ['x', 'y', 'z']) { const m = nodos.reduce((s, n) => s + n[e], 0) / nodos.length; for (const n of nodos) n[e] -= m; }
}

/* cámara: gira alrededor de un punto y se acerca de verdad, así lo cercano crece y lo lejano se pierde */
const cam = { yaw: .5, pitch: .28, d: 2000, x: 0, y: 0, z: 0 };
let vuelo = null, mudanza = 0, girando = !quieto, inercia = [0, 0], pendiente = false, ultimo = 0, foco = null, sobre = null, cy, sy, cp, sp, F, ox, oy, cerca = 1, lejos = 1;
const suave = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const libre = () => { const i = chico() ? 0 : 248, d = chico() || !sel ? 0 : 320; return [i, ancho() - i - d]; };
const foc = () => Math.min(alto(), libre()[1]) * 1.05;
const entra = r => { const m = Math.min(alto(), libre()[1]) / 2 * .97; return r * Math.sqrt(1 + (foc() / m) ** 2) * .95; };
function proyectar(x, y, z) {
  x -= cam.x; y -= cam.y; z -= cam.z;
  const x1 = x * cy + z * sy, z1 = z * cy - x * sy, y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp, h = cam.d + z2, k = h > 40 ? F / h : 0;
  return { x: ox + x1 * k, y: oy + y2 * k, k, h };
}
const niebla = h => { const t = Math.max(0, Math.min(1, (h - cerca) / (lejos - cerca))); return 1 - .86 * Math.pow(t, .8); };
const color = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;

function volar(a, dur = 1100) {
  if (a.yaw != null) a.yaw = cam.yaw + Math.atan2(Math.sin(a.yaw - cam.yaw), Math.cos(a.yaw - cam.yaw));
  inercia = [0, 0]; if (quieto) Object.assign(cam, a); else vuelo = { t0: performance.now(), dur, de: { ...cam }, a }; pedir();
}
// La vista general arranca del lado donde están los proyectos más importantes.
function frente() { const c = [0, 1, 2].map(i => nodos.reduce((s, n) => s + n.a[i] * (n.t || 0) ** 2, 0)); return { yaw: Math.atan2(c[0], -c[2]) + .25, pitch: .22 }; }
function encuadrar() {
  if (!foco) return volar({ x: 0, y: 0, z: 0, d: entra(R), ...frente() });
  const ns = nodos.filter(n => foco.has(n.id)), m = [0, 1, 2].map(i => ns.reduce((s, n) => s + n.a[i], 0) / ns.length), yo = sel.tipo === 'p' && ns.find(n => n.id === sel.id), c = yo ? yo.a.slice(0, 3) : m;
  // un proyecto se mira de cerca, con sus piezas abiertas; un grupo o un hilo, entero
  const r = yo ? yo.ra * 1.3 : Math.max(110, ...ns.map(n => largo(n.a[0] - c[0], n.a[1] - c[1], n.a[2] - c[2]) + (n.tipo === 'p' ? n.r : 0))), l = largo(...c);
  volar({ x: c[0], y: c[1], z: c[2], d: Math.min(entra(R), entra(r)), ...(l > 80 ? { yaw: Math.atan2(c[0], -c[2]), pitch: Math.max(-.7, Math.min(.7, Math.asin(-c[1] / l) * .6)) } : {}) });
}
function mudar(t) { const s = suave(t); for (const n of nodos) { const v = n.de.map((d, i) => d + (n.a[i] - d) * s); [n.x, n.y, n.z] = v; n.c = v.slice(3); } }

function pedir() { if (!pendiente) { pendiente = true; requestAnimationFrame(cuadro); } }
function cuadro(t) {
  pendiente = false; const dt = Math.min(50, t - ultimo); ultimo = t; let sigue = false; if (lentos <= 40) lentos = dt > 34 ? lentos + 1 : Math.max(0, lentos - .5);
  if (mudanza) { const u = Math.max(0, Math.min(1, (t - mudanza) / 1400)); mudar(u); if (u < 1) sigue = true; else mudanza = 0; }
  if (vuelo) { const u = Math.max(0, Math.min(1, (t - vuelo.t0) / vuelo.dur)), s = suave(u); for (const e in vuelo.a) cam[e] = vuelo.de[e] + (vuelo.a[e] - vuelo.de[e]) * s; if (u < 1) sigue = true; else vuelo = null; }
  if (!dedos.size) {
    if (Math.abs(inercia[0]) + Math.abs(inercia[1]) > .00002) { cam.yaw += inercia[0] * dt; cam.pitch = tope(cam.pitch + inercia[1] * dt); const e = Math.exp(-dt / 320); inercia = inercia.map(v => v * e); sigue = true; }
    if (girando && !sel && !sobre && !vuelo) { cam.yaw -= dt * .00009; sigue = true; } else if (girando && !sel) sigue = sigue || !!vuelo;
  }
  const s = quieto ? 1 : 1 - Math.exp(-dt / 130);
  const luz = sobre && !sel ? vecinos(sobre) : foco;
  for (const n of nodos) { if (n.tipo === 'p') { const b = sel?.id === n.id ? 1 : 0; if (Math.abs(b - n.ab) > .004) { n.ab += (b - n.ab) * (quieto ? 1 : 1 - Math.exp(-dt / 260)); sigue = true; } else n.ab = b; } const a = !luz || luz.has(n.id) ? 1 : .07; if (Math.abs(a - n.v) > .01) { n.v += (a - n.v) * s; sigue = true; } else n.v = a; }
  dibujar(luz); if (sigue && !document.hidden) pedir();
}
const tope = p => Math.max(-1.45, Math.min(1.45, p));

function dibujar(luz) {
  const W = ancho(), H = alto(), dpr = Math.min(2, devicePixelRatio || 1);
  if (tela.width !== Math.round(W * dpr) || tela.height !== Math.round(H * dpr)) { tela.width = Math.round(W * dpr); tela.height = Math.round(H * dpr); }
  cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
  const [izq, util] = libre(), meta = izq + util / 2; ox = ox == null || quieto ? meta : ox + (meta - ox) * .12; if (Math.abs(ox - meta) > .5) pedir();
  oy = H / 2; F = foc(); cy = Math.cos(cam.yaw); sy = Math.sin(cam.yaw); cp = Math.cos(cam.pitch); sp = Math.sin(cam.pitch);
  for (const n of nodos) { n.q = proyectar(n.x, n.y, n.z); }
  const hs = nodos.map(n => n.q.h); cerca = Math.max(60, Math.min(...hs)); lejos = Math.max(cerca + 1, Math.max(...hs));
  const cosas = [];
  // conexiones: curvas que se abren hacia afuera del conjunto
  for (const l of lazos) {
    const { a, b } = l; if (!a.q.k || !b.q.k) continue;
    const e = l.propio ? 1.02 : 1.14, m = proyectar((a.x + b.x) / 2 * e, (a.y + b.y) / 2 * e, (a.z + b.z) / 2 * e); if (!m.k) continue;
    const viva = luz ? Math.min(a.v, b.v) : 1, f = niebla(m.h), si = luz && viva > .5, al = (l.propio ? .75 : l.activo ? .3 : si ? .4 : .13) * f * viva;
    if (al < .008) continue;
    cx.strokeStyle = color(l.propio || si || l.activo ? a.c : [170, 170, 170], al); cx.lineWidth = Math.max(.5, Math.min(1.6, m.k * (l.propio ? 1.5 : .9)));
    cx.beginPath(); cx.moveTo(a.q.x, a.q.y); cx.quadraticCurveTo(2 * m.x - (a.q.x + b.q.x) / 2, 2 * m.y - (a.q.y + b.q.y) / 2, b.q.x, b.q.y); cx.stroke();
  }
  for (const o of puntos) { const { p } = o; const e = 1 + (p.ra / p.r - 1) * p.ab; o.q = proyectar(p.x + o.dx * e, p.y + o.dy * e, p.z + o.dz * e); o.caja = null; if (o.q.k) cosas.push(o); }
  for (const n of nodos) if (n.q.k) cosas.push(n);
  cosas.sort((a, b) => b.q.h - a.q.h); visibles = cosas;
  const laminas = objetos ? objetos.pintar(nodos.filter(n => n.tipo === 'p' && n.q.k && n.v > .02).map(n => ({ id: n.id, x: n.q.x, y: n.q.y, h: n.q.h, r: n.foto * .92, rs: n.foto * .92 * n.q.k * 1.12, luz: Math.min(1.05, .2 + .45 * n.t + niebla(n.q.h)),
    giro: .5 * Math.sin(cam.yaw + n.foto * 7) - .5, inclina: cam.pitch * .45 })), { W, H, F, ox, oy, dpr: lentos > 40 ? 1 : dpr }) : {};
  for (const o of cosas) {
    const q = o.q, f = niebla(q.h);
    if (o.p) { // una imagen o un video, unido a su proyecto
      const v = o.p.v, al = f * v; if (al < .01) continue; const c = o.p.c.map(x => x * o.luz + 255 * (1 - o.luz) * .35);
      cx.strokeStyle = color(o.p.c, al * .34); cx.lineWidth = Math.max(.4, Math.min(1, q.k * .8)); cx.beginPath(); cx.moveTo(o.p.q.x, o.p.q.y); cx.lineTo(q.x, q.y); cx.stroke();
      const ab = Math.max(o.p.ab, Math.min(1, Math.max(0, (q.k - 1.5) / .8))) * v;
      if (ab > .02) { const m = pieza(o.p.id, o.i); if (m.naturalWidth) { const s = 27 * q.k * (.25 + .75 * ab), a = Math.sqrt(m.naturalWidth / m.naturalHeight), w = s * a, h = s / a, yo = sel?.id === o.p.id && sel.pieza === o.i; o.caja = [q.x - w / 2, q.y - h / 2, w, h]; cx.fillStyle = '#0a0a0a'; cx.globalAlpha = ab; cx.fillRect(...o.caja); cx.globalAlpha = ab * Math.min(1, f + .35); cx.drawImage(m, ...o.caja); cx.globalAlpha = 1; if (yo || o === senalado) { cx.strokeStyle = '#fff'; cx.lineWidth = 1.5; cx.strokeRect(...o.caja); } if (ab > .6) continue; } }
      cx.fillStyle = color(c, Math.min(1, al * 1.1)); cx.beginPath(); cx.arc(q.x, q.y, Math.max(.8, o.s * q.k * 1.25), 0, 7); cx.fill();
    } else if (o.tipo === 't') {
      const r = Math.max(1, (o.jefe ? 4.5 + o.n * .3 : 1.7 + o.n * .16) * q.k); cx.fillStyle = color(o.jefe ? o.c : o.c.map(x => x * .8), f * o.v); cx.beginPath(); cx.arc(q.x, q.y, r, 0, 7); cx.fill(); o.rp = r;
    } else {
      const t = laminas[o.id], s = o.foto * q.k; o.caja = [q.x - s * .62, q.y - s * .62, s * 1.24, s * 1.24];
      if (t) { cx.globalAlpha = o.v; cx.drawImage(objetos.lienzo, t.px, t.py, t.pw, t.ph, t.x, t.y, t.pw / t.e, t.ph / t.e); cx.globalAlpha = 1; continue; }
      if (objetos?.tiene(o.id)) continue;
      const i = fotos[o.id]; if (!i.naturalWidth) continue; const a = Math.sqrt(i.naturalWidth / i.naturalHeight), w = s * a, h = s / a; o.caja = [q.x - w / 2, q.y - h / 2, w, h];
      cx.fillStyle = '#0a0a0a'; cx.globalAlpha = Math.min(1, o.v * 1.5); cx.fillRect(...o.caja); cx.globalAlpha = o.v * Math.min(1, .16 + .4 * o.t + f); cx.drawImage(i, ...o.caja); cx.globalAlpha = 1;
    }
  }
  nombrar(luz, W, H);
}
let visibles = [], senalado = null, lentos = 0; // con muchos cuadros lentos, los objetos bajan de resolución
// Nombres: un solo tamaño, al lado de su punto y solo donde hay lugar.
const letreros = new Map();
function nombrar(luz, W, H) {
  const quiero = nodos.filter(n => n.tipo === 't' && n.q.k && (luz ? n.v > .5 && luz.has(n.id) : n.jefe)).sort((a, b) => !!b.jefe - !!a.jefe || a.q.h - b.q.h), ocupado = [], van = new Set();
  const fotosQ = [...nodos, ...puntos].filter(n => n.caja && n.q.k && (n.p || n).v > .5), izq = libre()[0], der = izq + libre()[1];
  for (const n of quiero) {
    let e = letreros.get(n.id);
    if (!e) { e = document.createElement('span'); e.textContent = n.nombre; $('#nombres').append(e); letreros.set(n.id, e); e.w = e.offsetWidth; }
    const w = e.w, r = (n.rp || 3) + 7, { x, y } = n.q, lugares = [[x + r, y - 9], [x - r - w, y - 9], [x - w / 2, y + r - 2], [x - w / 2, y - r - 17]];
    const cabe = ([a, b], todo) => a > izq + 4 && a + w < der - 4 && b > 4 && b < H - 22 && ![...ocupado, ...fotosQ.filter(f => todo !== 'texto' || (sel?.tipo === 'p' && (f.p || f).id === sel.id) || f.q.h < n.q.h).map(f => f.caja)].some(([c, d, u, v]) => a < c + u + 5 && a + w + 5 > c && b < d + v + 2 && b + 20 > d);
    let i = cabe(lugares[e.i ?? 0]) ? e.i ?? 0 : lugares.findIndex(l => cabe(l)); if (i < 0 && (n.jefe || sel)) i = lugares.findIndex(l => cabe(l, 'texto')); if (i < 0) continue;
    e.i = i; ocupado.push([...lugares[i], w, 18]); van.add(n.id);
    e.style.transform = `translate(${lugares[i][0].toFixed(1)}px,${lugares[i][1].toFixed(1)}px)`; e.style.opacity = Math.max(.45, Math.min(1, niebla(n.q.h) * 1.3));
  }
  for (const [id, e] of letreros) if (!van.has(id)) e.style.opacity = 0;
}

/* qué queda encendido */
function vecinos(id) {
  const s = new Set([id]); for (const l of lazos) if (l.a.id === id) s.add(l.b.id); else if (l.b.id === id) s.add(l.a.id); return s;
}
function resaltar() {
  if (!sel) foco = null;
  else if (sel.tipo === 'g') foco = new Set(grupos.find(g => !g.tag)?.ps.map(p => p.id));
  else if (sel.tipo === 'h') { const ids = HILOS.find(h => h.id === sel.id).proyectos; foco = new Set(ids); for (const l of lazos) if (foco.has(l.a.id) && idx[l.b.id].proyectos.filter(p => ids.includes(p)).length > 2) foco.add(l.b.id); }
  else foco = vecinos(sel.id);
  pedir();
}

/* gestos: arrastrar gira, dos dedos o Mayús desplazan, rueda o pellizco acercan */
const dedos = new Map(); let movio = false, inicio = null, previo = 0;
const limitar = d => Math.max(140, Math.min(entra(R) * 1.8, d));
function desplazar(dx, dy) { const k = cam.d / F, a = -dx * k, b = -dy * k; cam.x += a * cy + b * sp * sy; cam.y += b * cp; cam.z += a * sy - b * sp * cy; }
lienzo.addEventListener('pointerdown', e => { dedos.set(e.pointerId, [e.clientX, e.clientY]); if (dedos.size === 1) { movio = false; inicio = [e.clientX, e.clientY]; } vuelo = null; inercia = [0, 0]; previo = e.timeStamp; });
lienzo.addEventListener('pointermove', e => {
  const d = dedos.get(e.pointerId); if (!d) { if (e.pointerType === 'mouse') senalar(e); return; }
  const dx = e.clientX - d[0], dy = e.clientY - d[1];
  if (!movio && Math.hypot(e.clientX - inicio[0], e.clientY - inicio[1]) < 5) return;
  if (!movio) { movio = true; senalar(null); try { lienzo.setPointerCapture(e.pointerId); } catch {} lienzo.classList.add('girando'); }
  if (dedos.size === 2) { const o = [...dedos].find(([i]) => i !== e.pointerId)[1], a = Math.hypot(d[0] - o[0], d[1] - o[1]), b = Math.hypot(e.clientX - o[0], e.clientY - o[1]); cam.d = limitar(cam.d * a / Math.max(1, b)); desplazar(dx / 2, dy / 2); }
  else if (e.shiftKey) desplazar(dx, dy);
  else { const y = -dx * .005, p = dy * .005, t = Math.max(4, e.timeStamp - previo); cam.yaw += y; cam.pitch = tope(cam.pitch + p); inercia = quieto ? [0, 0] : [y / t, p / t]; }
  previo = e.timeStamp; dedos.set(e.pointerId, [e.clientX, e.clientY]); pedir();
});
for (const t of ['pointerup', 'pointercancel']) lienzo.addEventListener(t, e => { if (e.timeStamp - previo > 80) inercia = [0, 0]; dedos.delete(e.pointerId); lienzo.classList.remove('girando'); pedir(); });
lienzo.addEventListener('pointerleave', () => senalar(null));
lienzo.addEventListener('wheel', e => { e.preventDefault(); vuelo = null; cam.d = limitar(cam.d * Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .003)); pedir(); }, { passive: false });
lienzo.addEventListener('click', e => { if (movio) return; const o = tocar(e), n = o && (o.p || o); if (n) elegir({ tipo: n.tipo, id: n.id, pieza: o.p ? o.i : null }, sel?.id === n.id); else if (sel) elegir(null); });
function tocar(e) { // de adelante hacia atrás; un punto lleva a su proyecto
  const b = lienzo.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, m = e.pointerType === 'touch' ? 14 : 6;
  for (let i = visibles.length; i--;) {
    const o = visibles[i], n = o.p || o; if (n.v < .3) continue;
    if (o.caja && (o.p || n.tipo === 'p')) { const c = o.caja; if (x >= c[0] && x <= c[0] + c[2] && y >= c[1] && y <= c[1] + c[3]) return o; }
    else if (Math.hypot(o.q.x - x, o.q.y - y) < Math.max(m, (o.rp || 0) + 3)) return o;
  }
}
function senalar(e) {
  const o = e && tocar(e), n = o && (o.p || o), id = n ? n.id : null; lienzo.classList.toggle('sobre', !!n); globo.style.opacity = n ? 1 : 0;
  if (n) { const b = lienzo.getBoundingClientRect(); const que = o.p ? n.id + o.i : n.id; if (globo.dataset.que !== que) { globo.dataset.que = que; globo.textContent = o.p ? `${n.nombre}, pieza ${o.i + 1} de ${n.n}` : n.nombre; if (o.p) globo.prepend(pieza(n.id, o.i).cloneNode()); } const x = e.clientX - b.left + 14; globo.style.transform = `translate(${Math.min(x, ancho() - globo.offsetWidth - 8)}px,${Math.min(e.clientY - b.top + 16, alto() - globo.offsetHeight - 8)}px)`; }
  if ((o || null) !== senalado) { senalado = o || null; pedir(); }
  if (id !== sobre) { sobre = id; pedir(); }
}
lienzo.addEventListener('keydown', e => {
  const g = { ArrowLeft: [.12, 0], ArrowRight: [-.12, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12] }[e.key];
  if (g) { cam.yaw += g[0]; cam.pitch = tope(cam.pitch + g[1]); } else if (e.key === '+') cam.d = limitar(cam.d * .85); else if (e.key === '-') cam.d = limitar(cam.d * 1.18); else return;
  e.preventDefault(); vuelo = null; pedir();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) pedir(); });

/* ---------- guía y ficha ---------- */
const plural = n => `${n} ${n === 1 ? 'proyecto' : 'proyectos'}`;
function guia() {
  $('#orden').innerHTML = CATEGORIAS.map(c => `<button type="button" data-orden="${c.id}" aria-pressed="${orden === c.id}">${c.nombre}</button>`).join('');
  $('#grupos').innerHTML = grupos.map(g => `<li><button type="button" ${g.tag ? `data-t="${esc(g.tag)}"` : 'data-g'} aria-pressed="${sel ? (g.tag ? sel.id === g.tag : sel.tipo === 'g') : false}"><i style="--c:rgb(${g.color})"></i><span>${esc(g.nombre)}</span><em>${g.ps.length}</em></button></li>`).join('');
  $('#hilos').innerHTML = HILOS.map(h => `<li><button type="button" data-h="${h.id}" aria-pressed="${sel?.id === h.id}"><span>${esc(h.nombre)}</span><em>${h.proyectos.length}</em></button></li>`).join('');
  $('#giro').textContent = girando ? 'Pausar' : 'Girar';
}
function elegir(s, conservar) {
  if (s?.tipo === 't' && !idx[s.id]) s = null; if (s?.tipo === 'g' && !grupos.some(g => !g.tag)) s = null;
  sel = s; if (!conservar) editando = false; globo.style.opacity = 0; sobre = null; document.body.classList.toggle('elegido', !!sel);
  const f = document.activeElement?.closest?.('#guia button'), k = f && Object.entries(f.dataset)[0];
  resaltar(); guia(); panel(); if (!conservar) { encuadrar(); $('#panel').scrollTop = 0; }
  if (k) [...document.querySelectorAll('#guia button')].find(b => b.dataset[k[0]] === k[1])?.focus({ preventScroll: true });
}
const filaP = (id, extra) => `<li><button type="button" class="fila" data-p="${id}"><img src="img/${id}.webp" alt=""><span><b>${esc(pro[id].nombre)}</b><span>${esc(extra)}</span></span></button></li>`;
const separarOriginales = c => PROYECTOS.flatMap(p => separar(p[c] || ''));
const hayCambios = () => Object.keys(cambios).length;
const botonesCambios = () => !hayCambios() ? '' : `<h3>Tus correcciones</h3><p class="nota">${hayCambios() === 1 ? '1 proyecto corregido' : `${hayCambios()} proyectos corregidos`}. Se guardan solo en este navegador; copialas para pasarlas a datos.js.</p>
  <div class="acciones" style="margin-top:0"><button type="button" data-copiar>Copiar correcciones</button><button type="button" data-original>Volver al original</button></div>`;
function panel() {
  const P = $('#panel'); P.hidden = !sel; if (!sel) return;
  const v = '<button type="button" class="volver" data-nada>Cerrar</button>', lista = ids => `<ul>${ids.map(id => filaP(id, pro[id].anio)).join('')}</ul>`;
  if (sel.tipo === 'h') { const h = HILOS.find(x => x.id === sel.id); P.innerHTML = `${v}<h2>${esc(h.nombre)}</h2><p>${esc(h.texto)}</p>${lista(h.proyectos)}`; }
  else if (sel.tipo === 'g') { const g = grupos.find(g => !g.tag); P.innerHTML = `${v}<h2>Sin completar</h2><p>Les falta la etiqueta de ${cat[orden].nombre.toLowerCase()}. Entrá a cada uno para agregarla.</p>${lista(g.ps.map(p => p.id))}${botonesCambios()}`; }
  else if (sel.tipo === 't') { const t = idx[sel.id]; P.innerHTML = `${v}<h2>${esc(t.nombre)}</h2><p class="nota">${cat[t.cat].nombre}, ${plural(t.proyectos.length)}</p>${lista(t.proyectos)}`; }
  else {
    const p = pro[sel.id], e = etiquetas[p.id], ps = PIEZAS[p.id] || [], n = ps.length, img = i => 'data:image/webp;base64,' + ps[i];
    P.innerHTML = `${v}<img class="foto" src="${sel.pieza != null ? img(sel.pieza) : `img/${p.id}.webp`}" alt="${sel.pieza != null ? `Pieza ${sel.pieza + 1} de ${esc(p.nombre)}` : esc(p.nombre)}"><h2>${esc(p.nombre)}</h2><p>${esc(p.texto)}</p>
      <p class="nota">${p.anio}, ${n === 1 ? '1 pieza' : `${n} piezas`}. <a href="${SITIO + p.ruta}" target="_blank" rel="noopener">Ver en el portfolio</a></p>` +
      (editando ? `<p>Tocá una etiqueta para ponerla o sacarla. La primera que elijas es la principal y define su grupo.</p>` + CATEGORIAS.map(c => {
          const todas = [...new Set([...Object.values(idx).filter(t => t.cat === c.id).map(t => t.nombre), ...separarOriginales(c.id)])].sort((a, b) => a.localeCompare(b, 'es'));
          return `<h3>${c.nombre}${e[c.id][0] ? `. Principal: ${esc(e[c.id][0])}` : ''}</h3><div class="chips editar">${todas.map(t => `<button type="button" aria-pressed="${e[c.id].includes(t)}" class="${e[c.id].includes(t) ? 'si' : ''}" data-pon="${esc(claveTag(c.id, t))}">${esc(t)}</button>`).join('')}</div>
            <form class="sumar" data-c="${c.id}"><input id="nueva-${c.id}" aria-label="Nueva etiqueta de ${c.nombre}" placeholder="Nueva etiqueta" maxlength="40"><button>Agregar</button></form>`;
        }).join('') + `<div class="acciones"><button type="button" data-editar>Listo</button></div>${botonesCambios()}`
      : `<h3>Piezas</h3><div class="piezas">${ps.map((_, i) => `<button type="button" data-pieza="${i}" aria-pressed="${sel.pieza === i}" aria-label="Pieza ${i + 1}"><img src="${img(i)}" alt="" loading="lazy"></button>`).join('')}</div>` + CATEGORIAS.map(c => `<h3>${c.nombre}</h3>` + (e[c.id].length ? `<div class="chips">${e[c.id].map(t => `<button type="button" data-t="${esc(claveTag(c.id, t))}">${esc(t)}</button>`).join('')}</div>` : '<p class="nota">Falta completar.</p>')).join('') +
        `<h3>Los más afines</h3><ul>${parecidos(p.id).slice(0, 5).map(x => filaP(x.id, x.ts.slice(0, 3).map(t => t.nombre).join(', '))).join('')}</ul><div class="acciones"><button type="button" data-editar>Corregir etiquetas</button></div>`);
  }
}

function guardar(pid, c) {
  const orig = separar(pro[pid][c] || ''), act = etiquetas[pid][c];
  const igual = orig.length === act.length && orig.every((t, i) => act[i] === t);
  if (igual) { if (cambios[pid]) { delete cambios[pid][c]; if (!Object.keys(cambios[pid]).length) delete cambios[pid]; } }
  else (cambios[pid] ??= {})[c] = [...act];
  try { localStorage.setItem(CLAVE, JSON.stringify(cambios)); } catch {}
  indexar(); armar(); elegir(sel, true);
}
$('#panel').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.p) elegir({ tipo: 'p', id: d.p });
  else if (d.t) elegir({ tipo: 't', id: d.t });
  else if (d.h) elegir({ tipo: 'h', id: d.h });
  else if (d.pieza) { elegir({ ...sel, pieza: +d.pieza }, true); $('#panel').scrollTop = 0; $(`[data-pieza="${d.pieza}"]`)?.focus({ preventScroll: true }); }
  else if ('nada' in d) elegir(null);
  else if ('editar' in d) { editando = !editando; panel(); $('#panel').scrollTop = 0; }
  else if (d.pon) {
    const i = d.pon.indexOf('|'), c = d.pon.slice(0, i), t = d.pon.slice(i + 1), l = etiquetas[sel.id][c];
    l.includes(t) ? l.splice(l.indexOf(t), 1) : l.push(t); guardar(sel.id, c);
    [...document.querySelectorAll('[data-pon]')].find(x => x.dataset.pon === d.pon)?.focus({ preventScroll: true });
  } else if ('copiar' in d) {
    const txt = Object.entries(cambios).map(([id, cs]) => `${pro[id].nombre} (${id})\n` + Object.entries(cs).map(([c, ts]) => `  ${c}: '${ts.join(' · ')}'`).join('\n')).join('\n\n');
    try { await navigator.clipboard.writeText(txt); b.textContent = 'Copiadas'; }
    catch { const a = document.createElement('textarea'); a.value = txt; a.readOnly = true; a.rows = 8; a.style.width = '100%'; b.parentNode.before(a); a.select(); }
  } else if ('original' in d) {
    if (!d.seguro) { d.seguro = 1; b.textContent = '¿Borrar las correcciones?'; return; }
    cambios = {}; etiquetas = originales(); try { localStorage.removeItem(CLAVE); } catch {}
    indexar(); armar(); elegir(sel, true);
  }
});
$('#panel').addEventListener('submit', e => {
  e.preventDefault(); const c = e.target.dataset.c, t = e.target.querySelector('input').value.replace(/·/g, ' ').trim(); if (!t) return;
  const ya = Object.values(idx).find(x => x.cat === c && x.nombre.toLowerCase() === t.toLowerCase())?.nombre || t;
  if (!etiquetas[sel.id][c].includes(ya)) etiquetas[sel.id][c].push(ya);
  guardar(sel.id, c); $('#nueva-' + c)?.focus({ preventScroll: true });
});

/* ---------- controles ---------- */
$('#guia').addEventListener('click', e => {
  const b = e.target.closest('button'), d = b?.dataset; if (!d) return;
  if (d.orden) { if (d.orden === orden) return; orden = d.orden; sel = null; document.body.classList.remove('elegido'); armar(); panel(); encuadrar(); $(`[data-orden="${orden}"]`).focus({ preventScroll: true }); }
  else { const s = d.t ? { tipo: 't', id: d.t } : d.h ? { tipo: 'h', id: d.h } : 'g' in d ? { tipo: 'g', id: 'g' } : null; if (s) elegir(sel?.id === s.id ? null : s); }
});
$('#guia').addEventListener('pointerover', e => { const b = e.target.closest('[data-t]'); if (e.pointerType === 'mouse' && !sel && (b?.dataset.t || null) !== sobre) { sobre = b?.dataset.t || null; pedir(); } });
$('#guia').addEventListener('pointerleave', () => { if (sobre) { sobre = null; pedir(); } });
$('#zoom').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'giro') { girando = !girando; if (girando && sel) elegir(null); guia(); return pedir(); }
  +b.dataset.z ? volar({ d: limitar(cam.d * b.dataset.z) }, 300) : sel ? elegir(null) : encuadrar();
});
const buscar = () => {
  const v = $('#q').value.trim().toLowerCase(); if (!v) return false;
  const p = PROYECTOS.find(x => x.nombre.toLowerCase() === v), t = Object.entries(idx).find(([, x]) => x.nombre.toLowerCase() === v);
  if (p) elegir({ tipo: 'p', id: p.id }); else if (t) elegir({ tipo: 't', id: t[0] });
  return !!(p || t);
};
$('#q').addEventListener('input', () => { $('#estado').textContent = ''; buscar(); });
$('#buscar').addEventListener('submit', e => {
  e.preventDefault(); if (buscar()) return; const v = $('#q').value.trim().toLowerCase(); if (!v) return;
  const p = PROYECTOS.find(x => x.nombre.toLowerCase().includes(v)), t = Object.entries(idx).find(([, x]) => x.nombre.toLowerCase().includes(v));
  if (p) elegir({ tipo: 'p', id: p.id }); else if (t) elegir({ tipo: 't', id: t[0] }); else $('#estado').textContent = `No hay proyectos ni etiquetas con “${$('#q').value.trim()}”.`;
});
addEventListener('keydown', e => { if (e.key === 'Escape' && sel) elegir(null); });
new ResizeObserver(() => { if (nodos.length) { ox = null; if (!foco && !vuelo) cam.d = entra(R); pedir(); } }).observe(lienzo);
document.fonts?.ready.then(() => { for (const e of letreros.values()) e.w = e.offsetWidth; pedir(); });

const h = window.claude?.hot;
h?.snapshot?.(() => ({ orden, sel }));
const iniciar = d => { if (d && cat[d.orden]) orden = d.orden; indexar(); armar(); Object.assign(cam, frente(), { d: entra(R) }); if (d?.sel) elegir(d.sel); };
h?.ready ? h.ready(iniciar) : iniciar(h?.data);
}
