{
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const CLAVE = 'mapa-proyectos-etiquetas-v1';
const quieto = matchMedia('(prefers-reduced-motion:reduce)').matches;
const separar = s => s.split('·').map(x => x.trim()).filter(Boolean);
const cat = Object.fromEntries(CATEGORIAS.map(c => [c.id, c]));

// Etiquetas originales + correcciones guardadas en este navegador
const originales = () => Object.fromEntries(PROYECTOS.map(p => [p.id, Object.fromEntries(CATEGORIAS.map(c => [c.id, separar(p[c.id] || '')]))]));
let etiquetas = originales(), cambios = {};
try { cambios = JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch {}
for (const id in cambios) if (etiquetas[id]) for (const c in cambios[id]) if (cat[c]) etiquetas[id][c] = cambios[id][c];

let capas = new Set(['tema']), vista = 'etiquetas', sel = null, editando = false;
let nodos = [], lazos = [], idx = {};
const lugar = new Map(); // última posición de cada nodo, para que el mapa no salte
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
function comunes(a, b, cs = capas) {
  const r = [];
  for (const c of cs) for (const t of etiquetas[a][c]) if (etiquetas[b][c].includes(t)) r.push(idx[claveTag(c, t)]);
  return r.sort((x, y) => peso(y) - peso(x));
}
const puntaje = ts => ts.reduce((s, t) => s + peso(t), 0);
function parecidos(id, cs) {
  return PROYECTOS.filter(p => p.id !== id).map(p => { const ts = comunes(id, p.id, cs); return { id: p.id, ts, v: puntaje(ts) }; })
    .filter(x => x.ts.length).sort((a, b) => b.v - a.v);
}

/* ---------- mapa 3D ---------- */
// Cada categoría activa ocupa una esfera propia; los proyectos quedan en el centro,
// tironeados por sus etiquetas. El dibujo son partículas (particulas.js); encima van botones
// HTML invisibles con los nombres. Sin WebGL 2 se dibujan miniaturas y líneas.
const lienzo = $('#lienzo'), tela = $('#hilos'), motor = crearParticulas(tela), ctx = motor ? null : tela.getContext('2d'), capaN = $('#nodos');
const tam = {}, medida = id => tam[id] || [84, 62];
const ancho = () => lienzo.clientWidth || 800, alto = () => lienzo.clientHeight || 600;
let focal = 1500, topeK = 1; const INCLINA = 1.25;
const letra = document.createElement('canvas').getContext('2d');
const mide = (t, f) => { letra.font = f; return letra.measureText(t).width; };
const imagenes = {}; let ruido = .55, reloj = 0, sucio = true, aLaVista = true;
if (motor) lienzo.classList.add('particulas');
let zonas = [], radio = 500, foco = null, encima = null;
const cam = { yaw: .5, pitch: -.22, k: .6, x: 0, y: 0, z: 0 };
let vuelo = null, mudanza = null, girando = !quieto, pendiente = false, ultimo = 0;

// Las categorías rodean a los proyectos en ronda; desde cuatro, alternan arriba y abajo para no taparse.
function direcciones(n) {
  return [...Array(n)].map((_, i) => { const t = i * 2 * Math.PI / n + Math.PI / 2; return [Math.sin(t), n > 3 ? (i % 2 ? .42 : -.42) : 0, Math.cos(t)]; });
}

function armar() {
  const P = PROYECTOS.map(p => ({ id: p.id, tipo: 'p', nombre: p.nombre }));
  let T = []; lazos = [];
  if (vista === 'etiquetas') {
    T = Object.entries(idx).filter(([, t]) => capas.has(t.cat) && t.proyectos.length > 1)
      .map(([k, t]) => ({ id: k, tipo: 't', nombre: t.nombre, cat: t.cat, color: cat[t.cat].color, n: t.proyectos.length, r: 9 + 5.5 * Math.sqrt(t.proyectos.length) }));
    for (const t of T) for (const p of idx[t.id].proyectos) lazos.push({ a: p, b: t.id, color: cat[t.cat].color, g: 1.3 });
  } else {
    const vistos = new Map();
    for (const p of PROYECTOS) for (const x of parecidos(p.id).slice(0, 3)) {
      const k = [p.id, x.id].sort().join('|');
      if (!vistos.has(k)) vistos.set(k, { a: p.id, b: x.id, color: '#b8b8b8', v: x.v });
    }
    lazos = [...vistos.values()];
    const max = Math.max(1, ...lazos.map(l => l.v));
    for (const l of lazos) l.g = .8 + 5 * l.v / max;
  }
  nodos = [...T, ...P];
  const por = Object.fromEntries(nodos.map(n => [n.id, n]));
  for (const l of lazos) { l.a = por[l.a]; l.b = por[l.b]; }
  const activas = vista === 'etiquetas' ? CATEGORIAS.filter(c => capas.has(c.id)) : [];
  const conZonas = activas.length > 1, dirs = conZonas ? direcciones(activas.length) : [];
  zonas = conZonas ? activas.map((c, i) => ({ c, d: dirs[i], nodos: T.filter(t => t.cat === c.id) })).filter(z => z.nodos.length) : [];
  simular(conZonas);
  const conectados = new Set(lazos.flatMap(l => [l.a.id, l.b.id]));
  const sueltos = PROYECTOS.filter(p => !conectados.has(p.id));
  $('#estado').textContent = (vista === 'etiquetas' ? `${T.length} etiquetas compartidas.` : 'Cada proyecto con los tres más afines.') +
    (sueltos.length ? ` Sin conexión en esta vista: ${sueltos.map(p => p.nombre).join(', ')}.` : '');
  crear(); medirTope(); enfocar(sel); if (!sel) encuadrar(undefined, true);
}

function simular(conZonas) {
  const N = nodos.length, R = zonas.length > 4 ? 1150 : 950;
  const zona = {}; for (const z of zonas) zona[z.c.id] = z.d;
  nodos.forEach((n, i) => { // arranque determinista: espiral sobre una esfera
    const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), t = i * 2.39996, d = n.tipo === 't' && zona[n.cat];
    n.x = Math.cos(t) * r * 400 + (d ? d[0] * R : 0); n.y = y * 400 + (d ? d[1] * R : 0); n.z = Math.sin(t) * r * 400 + (d ? d[2] * R : 0);
    n.vx = n.vy = n.vz = 0;
  });
  const grado = new Map(); for (const l of lazos) for (const n of [l.a, l.b]) grado.set(n, (grado.get(n) || 0) + 1);
  const largo = vista === 'proyectos' ? 330 : 230;
  for (let paso = 0; paso < 320; paso++) {
    const alfa = Math.pow(.985, paso);
    for (let i = 0; i < N; i++) {
      const A = nodos[i];
      for (let j = i + 1; j < N; j++) {
        const B = nodos[j]; let dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z; const d2 = dx * dx + dy * dy + dz * dz + 1, d = Math.sqrt(d2);
        const mismos = A.tipo === B.tipo, min = A.tipo === 'p' && mismos ? 330 : mismos ? 190 : 210;
        let f = alfa * (!conZonas ? 230000 : A.tipo === 'p' && mismos ? 800000 : 42000) / d2; if (d < min) f += (min - d) * .16;
        f /= d; dx *= f; dy *= f; dz *= f;
        A.vx -= dx; A.vy -= dy; A.vz -= dz; B.vx += dx; B.vy += dy; B.vz += dz;
      }
    }
    for (const l of lazos) {
      const { a, b } = l, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      const f = alfa * (d - largo) / d * (conZonas ? .1 : .42), fa = f / grado.get(a), fb = conZonas ? 0 : f / grado.get(b);
      a.vx += dx * fa; a.vy += dy * fa; a.vz += dz * fa; b.vx -= dx * fb; b.vy -= dy * fb; b.vz -= dz * fb;
    }
    for (const n of nodos) {
      const d = n.tipo === 't' && zona[n.cat], g = alfa * (d ? .13 : conZonas ? .02 : .035);
      n.vx += ((d ? d[0] * R : 0) - n.x) * g; n.vy += ((d ? d[1] * R : 0) - n.y) * g; n.vz += ((d ? d[2] * R : 0) - n.z) * g;
      n.x += n.vx *= .6; n.y += n.vy *= .6; n.z += n.vz *= .6;
    }
  }
  // Más ancha que alta, como la pantalla.
  const asp = ancho() / alto(), ax = Math.max(1, Math.min(1.4, asp)), ay = Math.min(1, Math.max(.72, 1.1 / asp));
  if (!conZonas) for (const n of nodos) { n.x *= ax; n.z *= ax; n.y *= ay; }
  for (const z of zonas) {
    for (const e of ['x', 'y', 'z']) z[e] = z.nodos.reduce((s, n) => s + n[e], 0) / z.nodos.length;
    z.r = Math.max(...z.nodos.map(n => Math.hypot(n.x - z.x, n.y - z.y, n.z - z.z))) + 45;
  }
  radio = Math.max(...nodos.map(n => Math.hypot(n.x, n.y, n.z) + (n.tipo === 'p' ? 50 : 20)), ...zonas.map(z => Math.hypot(z.x, z.y, z.z) + z.r));
  focal = Math.max(1500, radio * 2.8);
}

function crear() {
  const previos = new Map([...capaN.children].map(e => [e.dataset.id, e]));
  for (const n of nodos) {
    let e = previos.get(n.id);
    if (!e) {
      e = document.createElement('button'); e.type = 'button'; e.dataset.id = n.id; e.dataset.tipo = n.tipo; e.className = 'nodo ' + (n.tipo === 'p' ? 'pro' : 'tag');
      const f = document.createElement(n.tipo === 'p' ? 'img' : 'i'), t = document.createElement('span'); t.textContent = n.nombre;
      if (n.tipo === 'p') { f.src = `img/${n.id}.webp`; f.alt = ''; f.draggable = false; } else f.style.background = cat[n.cat].color;
      const caja = document.createElement('div'); caja.className = 'fig'; caja.append(f); e.append(caja, t); capaN.append(e);
    }
    previos.delete(n.id);
    n.el = e; n.fig = e.firstChild; n.txt = e.lastChild; [n.w, n.h] = n.tipo === 'p' ? medida(n.id) : [2 * n.r, 2 * n.r];
    n.fig.style.cssText = `width:${n.w}px;height:${n.h}px;margin:${-n.h / 2}px 0 0 ${-n.w / 2}px`;
    n.tw = mide(n.nombre, n.tipo === 'p' ? '13px Inter,Arial' : '500 14px Inter,Arial');
    e.setAttribute('aria-label', n.tipo === 'p' ? `Proyecto: ${n.nombre}` : `${cat[n.cat].nombre}: ${n.nombre}, ${n.n} proyectos`);
    const a = lugar.get(n.id) || { x: 0, y: 0, z: 0 }; n.de = a; n.a = { x: n.x, y: n.y, z: n.z };
  }
  previos.forEach(e => e.remove());
  for (const z of zonas) {
    z.el = document.createElement('button'); z.el.type = 'button'; z.el.className = 'zona'; z.el.dataset.id = 'zona-' + z.c.id; z.el.dataset.tipo = 'c'; z.el.dataset.cat = z.c.id;
    z.el.style.setProperty('--c', z.c.color); z.el.innerHTML = `<i class="punto"></i>${z.c.nombre}`; capaN.append(z.el); z.tw = mide(z.c.nombre, '500 16px Inter,Arial') + 40;
  }
  const estado = new Map((crear.previos || []).map(n => [n.id, n]));
  for (const n of nodos) { const e = estado.get(n.id); n.vivo = e ? e.vivo : 0; n.nitido = e ? e.nitido : 0; }
  for (const l of lazos) l.vivo = l.fuerte = 0;
  for (const z of zonas) z.vivo = 0;
  crear.previos = nodos; motor?.armar(nodos, zonas, lazos, imagenes);
  mudanza = quieto || !lugar.size ? null : { t0: performance.now(), dur: 900 };
  for (const n of nodos) lugar.set(n.id, n.a);
  pedir();
}

// Punto del espacio → pantalla. «p» es la escala por perspectiva; «f», la cercanía de 0 a 1.
let cy, sy, cp, sp;
function proyectar(o, r) {
  const x = o.x - cam.x, y = o.y - cam.y, z = o.z - cam.z;
  const x1 = x * cy + z * sy, z1 = z * cy - x * sy, y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
  const p = focal / Math.max(200, focal + z2);
  r.sx = ancho2 + x1 * p * cam.k; r.sy = alto2 + y2 * p * cam.k; r.p = p * cam.k; r.f = Math.max(0, Math.min(1, .5 - z2 / (2 * radio))); r.zz = z2;
}
let ancho2 = 0, alto2 = 0;
const suave = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

function pedir() { sucio = true; seguir(); }
function seguir() { if (!pendiente) { pendiente = true; requestAnimationFrame(cuadro); } }
function cuadro(ahora) {
  pendiente = false; let sigue = false;
  const dt = Math.min(50, ahora - ultimo); ultimo = ahora;
  if (mudanza) {
    const t = Math.max(0, Math.min(1, (ahora - mudanza.t0) / mudanza.dur)), s = suave(t);
    for (const n of nodos) for (const e of ['x', 'y', 'z']) n[e] = n.de[e] + (n.a[e] - n.de[e]) * s;
    if (t < 1) sigue = true; else mudanza = null;
  }
  if (vuelo) {
    const t = Math.max(0, Math.min(1, (ahora - vuelo.t0) / vuelo.dur)), s = suave(t);
    for (const e in vuelo.a) cam[e] = vuelo.de[e] + (vuelo.a[e] - vuelo.de[e]) * s;
    if (t < 1) sigue = true; else vuelo = null;
  } else if (girando && !sel && !encima && !dedos.size) { cam.yaw += dt * .00012; sigue = true; }
  else if (girando) sigue = false;
  if (sigue) sucio = true;
  lentos = dt > 40 ? lentos + 1 : Math.max(0, lentos - 1); // en equipos lentos, menos resolución
  if (lentos > 30 && topeDpr > 1) { topeDpr = 1; sucio = true; }
  if (motor) { if (!quieto) reloj += dt / 1000; if (transicion(quieto ? 1e4 : dt)) sigue = true; }
  if (sucio) pintar();
  if (motor) motor.pintar(nodos, zonas, lazos, { cy, sy, cp, sp, cam, focal, radio, W: ancho(), H: alto(), dpr: DPR(), t: reloj + 40,
    ruido: ruido * 1.6 + (mudanza ? 1.5 * Math.sin(Math.PI * Math.min(1, (ahora - mudanza.t0) / mudanza.dur)) : 0) });
  sucio = false;
  if ((sigue || (motor && !quieto)) && !document.hidden && aLaVista) seguir();
}
let topeDpr = 2, lentos = 0;
const DPR = () => Math.min(topeDpr, devicePixelRatio || 1);
// Lo señalado se ordena hasta volverse imagen; el resto se deshace. Devuelve si algo sigue cambiando.
function transicion(dt) {
  const s = 1 - Math.exp(-dt / 170); let cambia = false;
  const ir = (o, e, a) => { const d = a - o[e]; if (Math.abs(d) > .004) { o[e] += d * s; cambia = true; } else o[e] = a; };
  const v = foco?.nodos, densos = Math.min(1, 150 / Math.max(1, lazos.length));
  for (const n of nodos) { const si = !v || v.has(n.id); ir(n, 'vivo', si ? 1 : 0); ir(n, 'nitido', n.id === encima || n.id === sel?.id ? 1 : v && si ? (foco.cat && foco.nodos.size > 12 ? .4 : .8) : 0); }
  for (const l of lazos) { const si = foco?.lazos.has(l); ir(l, 'vivo', foco ? (si ? 1 : .03) : .42 + .3 * densos); ir(l, 'fuerte', si ? 1 : 0); }
  for (const z of zonas) ir(z, 'vivo', !foco || foco.cat === z.c.id ? 1 : .3);
  return cambia;
}

function pintar() {
  const W = ancho(), H = alto(), dpr = DPR();
  if (tela.width !== Math.round(W * dpr) || tela.height !== Math.round(H * dpr)) { tela.width = Math.round(W * dpr); tela.height = Math.round(H * dpr); }
  ancho2 = W / 2; alto2 = H / 2 - 14; cy = Math.cos(cam.yaw); sy = Math.sin(cam.yaw); cp = Math.cos(cam.pitch); sp = Math.sin(cam.pitch);
  for (const n of nodos) proyectar(n, n);
  for (const z of zonas) proyectar(z, z);
  if (ctx) pintarPlano(W, H, dpr);
  ubicarNombres();
}
// Respaldo sin WebGL 2
function pintarPlano(W, H, dpr) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  const quietas = mudanza ? .25 : 1;
  for (const z of zonas) {
    const r = z.r * z.p, apagada = foco && !(foco.cat === z.c.id) ? .3 : 1;
    ctx.beginPath(); ctx.arc(z.sx, z.sy, r, 0, 7); ctx.fillStyle = z.c.color; ctx.globalAlpha = (.05 + .07 * z.f) * apagada * quietas; ctx.fill();
    ctx.strokeStyle = z.c.color; ctx.lineWidth = 1; ctx.globalAlpha = (.15 + .4 * z.f) * apagada * quietas; ctx.stroke();
  }
  const densos = lazos.length > 160 ? .55 : 1;
  for (const l of lazos) {
    const vivo = foco?.lazos.has(l), f = (l.a.f + l.b.f) / 2;
    ctx.globalAlpha = foco ? (vivo ? .45 + .5 * f : .035) : (.14 + .6 * f) * densos;
    ctx.strokeStyle = l.color; ctx.lineWidth = l.g * (.6 + .9 * f) * (vivo ? 1.3 : 1);
    ctx.beginPath(); ctx.moveTo(l.a.sx, l.a.sy); ctx.lineTo(l.b.sx, l.b.sy); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
function ubicarNombres() {
  // Nombres: primero lo destacado y lo cercano; el que se pisaría con otro se oculta.
  const cajas = [];
  const ocupa = (x0, y0, x1, y1, f) => cajas.push([x0, y0, x1, y1, f]);
  for (const z of zonas) {
    const x = z.sx, y = z.sy - z.r * z.p - 14, v = !foco || foco.cat === z.c.id;
    z.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; z.el.style.opacity = v ? .45 + .55 * z.f : .2; z.el.style.zIndex = Math.round(z.f * 900) + (foco && v ? 1100 : 0);
    z.caja = [x - z.tw / 2, y - 14, x + z.tw / 2, y + 14];
  }
  const vivos = foco?.nodos;
  for (const n of nodos) {
    const v = !vivos || vivos.has(n.id), s = n.p, st = n.el.style;
    st.transform = `translate(${n.sx}px,${n.sy}px)`; st.zIndex = Math.round(n.f * 900) + (vivos && v ? 1000 : 0);
    n.fig.style.transform = `scale(${s})`; n.fig.style.opacity = v ? 1 : .13; n.fig.firstChild.style.opacity = .35 + .65 * Math.min(1, n.f * 1.4);
    if (n.tipo === 'p' && v) ocupa(n.sx - n.w * s / 2, n.sy - n.h * s / 2, n.sx + n.w * s / 2, n.sy + n.h * s / 2, n.f + (vivos ? 1 : 0));
  }
  for (const z of zonas) { // un título de atrás no se escribe encima de una pieza de adelante
    const [a, b, c, d] = z.caja, tapado = z.f < .6 && cajas.some(q => q[4] > z.f && q[0] < c && q[2] > a && q[1] < d && q[3] > b);
    if (tapado) z.el.style.opacity = 0; else ocupa(a, b, c, d, 9);
    z.el.style.pointerEvents = tapado ? 'none' : '';
  }
  const orden = nodos.map(n => ({ n, o: (n.id === encima || n.id === sel?.id ? 9 : 0) + (n.tipo === 't' ? .25 : 0) + n.f })).sort((a, b) => b.o - a.o);
  for (const { n, o } of orden) {
    const elegido = o >= 9, v = !vivos || vivos.has(n.id), g = .8 + .28 * n.f, w = n.tw * g / 2 + 3, y = n.sy + n.h * n.p / 2 + 3, h = 18 * g, x0 = n.sx - w, x1 = n.sx + w;
    const mio = n.f + (vivos ? 1 : 0);
    const libre = v && (elegido || !cajas.some(c => c[4] >= mio - .02 && c[0] < x1 && c[2] > x0 && c[1] < y + h && c[3] > y));
    n.txt.style.opacity = libre ? (elegido ? 1 : Math.min(1, (motor ? .62 : .4) + .6 * n.f)) : 0;
    n.txt.style.transform = `translate(-50%,${n.h * n.p / 2 + 3}px) scale(${g})`;
    if (libre) ocupa(x0, y, x1, y + h, 9);
  }
}

/* cámara */
function volar(a, dur = 900) {
  if (a.yaw != null) a.yaw = cam.yaw + Math.atan2(Math.sin(a.yaw - cam.yaw), Math.cos(a.yaw - cam.yaw)); // por el camino corto
  if (quieto || !dur) { Object.assign(cam, a); vuelo = null; } else vuelo = { t0: performance.now(), dur, de: { ...cam }, a };
  pedir();
}
// La escala que deja todo adentro en una vuelta completa, con la perspectiva incluida.
function medirTope(pitch = -.42) {
  const cq = Math.cos(pitch), sq = Math.sin(pitch), W = ancho() / 2 - 12, H = alto() / 2; let k = 9;
  const cosas = [...nodos.map(n => ({ ...n.a, r: n.tipo === 'p' ? 40 : 14, extra: 30 })), ...zonas.map(z => ({ x: z.x, y: z.y, z: z.z, r: z.r, extra: 30 }))];
  for (let i = 0; i < 16; i++) { const c = Math.cos(i * Math.PI / 8), s = Math.sin(i * Math.PI / 8);
    for (const n of cosas) {
      const z1 = n.z * c - n.x * s, z2 = n.y * sq + z1 * cq, p = focal / Math.max(200, focal + z2);
      k = Math.min(k, W / ((Math.abs(n.x * c + n.z * s) + n.r) * p), (H - n.extra - 14) / ((Math.abs(n.y * cq - z1 * sq) + n.r) * p));
    } }
  topeK = Math.max(.1, k * (zonas.length || ancho() < 600 ? .98 : 1.14)); // sin esferas, un poco más cerca
}
const kTodo = () => topeK;
function encuadrar(dur, buscarAngulo) { const g = buscarAngulo ? angulo(nodos) : {}; medirTope(Math.max(-.42, Math.min(.42, g.pitch ?? cam.pitch))); volar({ x: 0, y: 0, z: 0, k: topeK, ...g }, dur ?? (ultimo ? 900 : 0)); }
// Prueba ángulos y se queda con el que separa mejor un grupo en pantalla, con lo elegido adelante.
function angulo(g, propio) {
  let mejor = null;
  for (let i = 0; i < 30; i++) for (const pitch of [-.42, -.2, .2]) {
    const yaw = cam.yaw + i * Math.PI / 15, c = Math.cos(yaw), s = Math.sin(yaw), cq = Math.cos(pitch), sq = Math.sin(pitch);
    const q = g.map(({ a: n }) => { const z1 = n.z * c - n.x * s; return [n.x * c + n.z * s, n.y * cq - z1 * sq, n.y * sq + z1 * cq]; });
    let v = -Math.min(i, 30 - i) * .002 * g.length;
    for (let a = 0; a < q.length; a++) for (let b = a + 1; b < q.length; b++) v += Math.min(1, Math.hypot((q[a][0] - q[b][0]) / 150, (q[a][1] - q[b][1]) / 95)) * 2 / q.length;
    if (propio) { const j = g.indexOf(propio); v -= q[j][2] / radio * 1.5; }
    if (!mejor || v > mejor.v) mejor = { v, yaw, pitch, q };
  }
  return { yaw: mejor.yaw, pitch: mejor.pitch };
}
function mirar(ids, propio) {
  const g = nodos.filter(n => ids.has(n.id)); if (!g.length) return encuadrar();
  const { yaw, pitch } = angulo(g, propio), c = Math.cos(yaw), s = Math.sin(yaw), cq = Math.cos(pitch), sq = Math.sin(pitch);
  const q = g.map(({ a: n }) => { const z1 = n.z * c - n.x * s; return [n.x * c + n.z * s, n.y * cq - z1 * sq, n.y * sq + z1 * cq]; });
  const ext = i => [Math.min(...q.map(p => p[i])), Math.max(...q.map(p => p[i]))], [x0, x1] = ext(0), [y0, y1] = ext(1), [z0, z1] = ext(2);
  const u = (x0 + x1) / 2, w = (y0 + y1) / 2, d = (z0 + z1) / 2, m = w * -sq + d * cq; // del plano de la pantalla al espacio
  const k = Math.min(kTodo() * 1.8, (ancho() - 60) / ((x1 - x0) * 1.32 + 260), (alto() - 100) / ((y1 - y0) * 1.15 + 170));
  volar({ yaw, pitch, x: u * c - m * s, y: w * cq + d * sq, z: u * s + m * c, k });
}

function calcularFoco(s) {
  if (!s) return null;
  const n = new Set(), ls = new Set();
  if (s.tipo === 'h') {
    const set = new Set(HILOS.find(x => x.id === s.id).proyectos); set.forEach(p => n.add(p));
    if (vista === 'etiquetas') for (const [k, t] of Object.entries(idx)) if (t.proyectos.filter(p => set.has(p)).length > 1) n.add(k);
    for (const l of lazos) if (n.has(l.a.id) && n.has(l.b.id)) ls.add(l);
  } else if (s.tipo === 'c') {
    for (const l of lazos) if (l.b.cat === s.id) { ls.add(l); n.add(l.a.id); n.add(l.b.id); }
  } else {
    n.add(s.id); if (s.tipo === 't') idx[s.id]?.proyectos.forEach(p => n.add(p));
    for (const l of lazos) if (l.a.id === s.id || l.b.id === s.id) { ls.add(l); n.add(l.a.id); n.add(l.b.id); }
    if (s.tipo === 't' && vista === 'proyectos') for (const l of lazos) if (n.has(l.a.id) && n.has(l.b.id)) ls.add(l);
  }
  return { nodos: n, lazos: ls, cat: s.tipo === 'c' ? s.id : s.tipo === 't' ? idx[s.id]?.cat : null };
}
function resaltar(s) {
  foco = calcularFoco(s);
  for (const n of nodos) { n.el.classList.toggle('sel', !!sel && n.id === sel.id); n.el.setAttribute('aria-pressed', !!sel && n.id === sel.id); }
  pedir();
}
function enfocar(s) {
  resaltar(s); if (!s) return;
  mirar(foco.nodos, nodos.find(n => n.id === s.id));
}

/* gestos: arrastrar gira, dos dedos o Mayús desplazan, rueda o pellizco acercan */
const dedos = new Map(); let movio = false, paso = null;
const limitarK = k => Math.max(kTodo() * .5, Math.min(kTodo() * 6, k));
function desplazar(dx, dy) { // en el plano de la pantalla
  const a = -dx / cam.k, b = -dy / cam.k; cam.x += a * cy + b * sp * sy; cam.y += b * cp; cam.z += a * sy - b * sp * cy;
}
lienzo.addEventListener('pointerdown', e => {
  if (e.target.closest('.mando')) return;
  dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (dedos.size === 1) { movio = false; paso = { x: e.clientX, y: e.clientY }; } vuelo = null;
});
addEventListener('pointermove', e => {
  const d = dedos.get(e.pointerId); if (!d) return;
  if (!movio && dedos.size === 1 && Math.hypot(e.clientX - paso.x, e.clientY - paso.y) < 6) return;
  if (!movio) { movio = true; lienzo.classList.add('girando'); pararGiro(); }
  const dx = e.clientX - d.x, dy = e.clientY - d.y;
  if (dedos.size >= 2) {
    const o = [...dedos.entries()].find(([i]) => i !== e.pointerId)[1], antes = Math.hypot(d.x - o.x, d.y - o.y), ahora = Math.hypot(e.clientX - o.x, e.clientY - o.y);
    if (antes > 10) cam.k = limitarK(cam.k * ahora / antes); desplazar(dx / 2, dy / 2);
  } else if (e.shiftKey || e.buttons & 6) desplazar(dx, dy);
  else { cam.yaw -= dx * .006; cam.pitch = Math.max(-INCLINA, Math.min(INCLINA, cam.pitch + dy * .006)); }
  d.x = e.clientX; d.y = e.clientY; pedir();
});
const soltar = e => { if (dedos.delete(e.pointerId) && !dedos.size) { lienzo.classList.remove('girando'); setTimeout(() => { movio = false; }, 0); pedir(); } };
addEventListener('pointerup', soltar); addEventListener('pointercancel', soltar);
lienzo.addEventListener('contextmenu', e => { if (!e.target.closest('.mando')) e.preventDefault(); });
lienzo.addEventListener('wheel', e => { e.preventDefault(); vuelo = null; cam.k = limitarK(cam.k * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0014))); pedir(); }, { passive: false });
lienzo.addEventListener('click', e => {
  if (movio || e.target.closest('.mando')) return;
  const b = e.target.closest('[data-id]'); if (!b) return sel && elegir(null);
  elegir(b.dataset.tipo === 'c' ? { tipo: 'c', id: b.dataset.cat } : { tipo: b.dataset.tipo, id: b.dataset.id });
});
capaN.addEventListener('pointerover', e => {
  const b = e.target.closest('[data-id]'); if (!b || e.pointerType !== 'mouse' || dedos.size) return;
  encima = b.dataset.id; if (!sel) resaltar(b.dataset.tipo === 'c' ? { tipo: 'c', id: b.dataset.cat } : { tipo: b.dataset.tipo, id: b.dataset.id }); else pedir();
});
capaN.addEventListener('pointerout', e => { if (e.relatedTarget?.closest?.('[data-id]') === e.target.closest('[data-id]')) return; encima = null; if (!dedos.size) resaltar(sel); });
lienzo.addEventListener('keydown', e => {
  const g = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, .12], ArrowDown: [0, -.12] }[e.key]; if (!g) return;
  e.preventDefault(); pararGiro(); vuelo = null; cam.yaw += g[0]; cam.pitch = Math.max(-INCLINA, Math.min(INCLINA, cam.pitch + g[1])); pedir();
});
function pararGiro() { girando = false; $('#giro').setAttribute('aria-pressed', 'false'); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) pedir(); });
new IntersectionObserver(([e]) => { aLaVista = e.isIntersecting; if (aLaVista && nodos.length) pedir(); }).observe(lienzo);
tela.addEventListener('webglcontextlost', e => { e.preventDefault(); lienzo.classList.remove('particulas'); });
tela.addEventListener('webglcontextrestored', () => location.reload());
$('#ruido').addEventListener('input', e => { ruido = e.target.value / 100; pedir(); });

/* ---------- selección y panel ---------- */
function elegir(s, conservarEdicion) {
  if (s?.tipo === 't' && !idx[s.id]) s = null;
  sel = s; if (!conservarEdicion) editando = false;
  if (s?.tipo === 't' && !capas.has(idx[s.id].cat)) { capas.add(idx[s.id].cat); controles(); armar(); }
  if (s?.tipo === 'h') { capas = new Set(HILOS.find(h => h.id === s.id).capas); controles(); armar(); }
  if (!s) { resaltar(null); encuadrar(); } else if (!conservarEdicion) enfocar(sel); else resaltar(sel);
  panel(); if (!conservarEdicion) $('#panel').scrollTop = 0;
}
const filaP = (id, extra) => `<li><button type="button" class="fila" data-p="${id}"><img src="img/${id}.webp" alt=""><span><b>${esc(pro[id].nombre)}</b>${esc(extra)}</span></button></li>`;
const chip = (c, t, si) => `<button type="button" class="${si ? 'si' : ''}" data-t="${esc(claveTag(c, t))}">${esc(t)}</button>`;
const lista = ts => ts.map(t => t.nombre).join(', ');
const volver = '<button type="button" class="volver" data-nada>Volver al inicio</button>';
const hayCambios = () => Object.keys(cambios).length;

function panel() {
  const P = $('#panel');
  if (!sel) {
    const pares = [];
    PROYECTOS.forEach((a, i) => PROYECTOS.slice(i + 1).forEach(b => { const ts = comunes(a.id, b.id); if (ts.length) pares.push({ a, b, ts, v: puntaje(ts) }); }));
    pares.sort((x, y) => y.v - x.v);
    P.innerHTML = `<h2>Hilos entre proyectos</h2><p>Seis lecturas posibles que cruzan más de una categoría. También podés tocar cualquier nodo del mapa.</p>
      <ul>${HILOS.map(h => `<li><button type="button" class="fila" data-h="${h.id}"><span><b>${esc(h.nombre)}</b>${h.proyectos.length} proyectos</span></button></li>`).join('')}</ul>
      <h3>Pares con más en común en estas capas</h3>
      <ul>${pares.slice(0, 6).map(x => `<li><button type="button" class="fila" data-p="${x.a.id}"><span><b>${esc(x.a.nombre)} y ${esc(x.b.nombre)}</b>${esc(lista(x.ts))}</span></button></li>`).join('')}</ul>
      <h3>Qué pregunta cada capa</h3>
      ${CATEGORIAS.map(c => `<p class="nota"><i class="punto" style="--c:${c.color}"></i> ${c.nombre}. ${c.pregunta}</p>`).join('')}
      ${hayCambios() ? botonesCambios() : ''}`;
  } else if (sel.tipo === 'h') {
    const h = HILOS.find(x => x.id === sel.id);
    P.innerHTML = `${volver}<h2>${esc(h.nombre)}</h2><p>${esc(h.texto)}</p>
      <ul>${h.proyectos.map(id => filaP(id, pro[id].anio)).join('')}</ul>`;
  } else if (sel.tipo === 'c') {
    const c = cat[sel.id], ts = Object.entries(idx).filter(([, t]) => t.cat === c.id).sort((a, b) => b[1].proyectos.length - a[1].proyectos.length);
    P.innerHTML = `${volver}<h2>${c.nombre}</h2><p>${c.pregunta}</p>
      <ul>${ts.map(([k, t]) => `<li><button type="button" class="fila" data-t="${esc(k)}"><span><b>${esc(t.nombre)}</b>${t.proyectos.map(id => esc(pro[id].nombre)).join(', ')}</span></button></li>`).join('')}</ul>`;
  } else if (sel.tipo === 't') {
    const t = idx[sel.id], c = cat[t.cat];
    P.innerHTML = `${volver}<h3 style="margin-top:0"><i class="punto" style="--c:${c.color}"></i>${c.nombre}</h3><h2>${esc(t.nombre)}</h2>
      <p>${t.proyectos.length === 1 ? 'La usa un solo proyecto, así que todavía no conecta nada.' : `Conecta ${t.proyectos.length} proyectos.`}</p>
      <ul>${t.proyectos.map(id => filaP(id, pro[id].anio)).join('')}</ul>`;
  } else {
    const p = pro[sel.id], e = etiquetas[p.id], af = parecidos(p.id, CATEGORIAS.map(c => c.id)).slice(0, 5);
    P.innerHTML = `${volver}<img class="foto" src="img/${p.id}.webp" alt="${esc(p.nombre)}"><h2>${esc(p.nombre)}</h2>
      <p>${esc(p.texto)}</p><p class="nota">${p.anio} · <a href="${SITIO + p.ruta}" target="_blank" rel="noopener">Ver en el portfolio</a></p>` +
      (editando
        ? `<p>Tocá una etiqueta para ponerla o sacarla.</p>` + CATEGORIAS.map(c => {
            const todas = [...new Set([...Object.values(idx).filter(t => t.cat === c.id).map(t => t.nombre), ...separarOriginales(c.id)])].sort((a, b) => a.localeCompare(b, 'es'));
            return `<h3><i class="punto" style="--c:${c.color}"></i>${c.nombre}</h3><div class="chips" style="--c:${c.color}">${todas.map(t => `<button type="button" aria-pressed="${e[c.id].includes(t)}" class="${e[c.id].includes(t) ? 'si' : ''}" data-pon="${esc(claveTag(c.id, t))}">${esc(t)}</button>`).join('')}</div>
              <form class="sumar" data-c="${c.id}"><input id="nueva-${c.id}" aria-label="Nueva etiqueta de ${c.nombre}" placeholder="Nueva etiqueta" maxlength="40"><button>Agregar</button></form>`;
          }).join('') + `<div class="acciones"><button type="button" data-editar>Listo</button></div>${botonesCambios()}`
        : `<h3>Los más afines, contando todas las capas</h3><ul>${af.map(x => filaP(x.id, lista(x.ts.slice(0, 4)) + (x.ts.length > 4 ? ` y ${x.ts.length - 4} más` : ''))).join('')}</ul>` +
          CATEGORIAS.map(c => `<h3><i class="punto" style="--c:${c.color}"></i>${c.nombre}</h3>` + (e[c.id].length ? `<div class="chips" style="--c:${c.color}">${e[c.id].map(t => chip(c.id, t, idx[claveTag(c.id, t)].proyectos.length > 1)).join('')}</div>` : '<p class="nota">Falta completar.</p>')).join('') +
          `<div class="acciones"><button type="button" data-editar>Corregir etiquetas</button></div>`);
  }
}
const separarOriginales = c => PROYECTOS.flatMap(p => separar(p[c] || ''));
const botonesCambios = () => `<h3>Tus correcciones</h3><p class="nota">${hayCambios() ? `${hayCambios()} ${hayCambios() === 1 ? 'proyecto corregido' : 'proyectos corregidos'}. Se guardan solo en este navegador; copialas para pasarlas a datos.js.` : 'Todavía no hay cambios.'}</p>
  ${hayCambios() ? '<div class="acciones" style="margin-top:0"><button type="button" data-copiar>Copiar correcciones</button><button type="button" data-original>Volver al original</button></div>' : ''}`;

function guardar(pid, c) {
  const orig = separar(pro[pid][c] || ''), act = etiquetas[pid][c];
  const igual = orig.length === act.length && orig.every(t => act.includes(t));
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
function controles() {
  const todas = capas.size === CATEGORIAS.length;
  $('#capas').innerHTML = CATEGORIAS.map(c => `<button type="button" data-capa="${c.id}" aria-pressed="${capas.has(c.id)}" style="--c:${c.color}"><i></i>${c.nombre}</button>`).join('') + `<button type="button" data-todas>${todas ? 'Solo temática' : 'Todas'}</button>`;
  document.querySelectorAll('[data-vista]').forEach(b => b.setAttribute('aria-pressed', b.dataset.vista === vista));
}
$('#capas').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const c = b.dataset.capa, x = $('#capas').scrollLeft;
  if (c) { if (capas.has(c)) { if (capas.size > 1) capas.delete(c); } else capas.add(c); }
  else capas = new Set(capas.size === CATEGORIAS.length ? ['tema'] : CATEGORIAS.map(k => k.id));
  if (sel?.tipo === 'h' || (sel?.tipo === 'c' && (capas.size < 2 || !capas.has(sel.id))) || (sel?.tipo === 't' && !capas.has(idx[sel.id].cat))) sel = null;
  controles(); $('#capas').scrollLeft = x; (c ? $(`[data-capa="${c}"]`) : $('[data-todas]')).focus({ preventScroll: true }); armar(); panel();
});
$('.vista').addEventListener('click', e => { const v = e.target.dataset.vista; if (v && v !== vista) { vista = v; if (sel?.tipo === 'c') sel = null; controles(); armar(); panel(); } });
$('#zoom').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'giro') { girando = !girando; b.setAttribute('aria-pressed', girando); if (girando && sel) elegir(null); return pedir(); }
  const z = +b.dataset.z; z ? volar({ k: limitarK(cam.k * z) }, 220) : encuadrar(500);
});
const buscar = () => {
  const v = $('#q').value.trim().toLowerCase(); if (!v) return false;
  const p = PROYECTOS.find(x => x.nombre.toLowerCase() === v), t = Object.entries(idx).find(([, x]) => x.nombre.toLowerCase() === v);
  if (p) elegir({ tipo: 'p', id: p.id }); else if (t) elegir({ tipo: 't', id: t[0] });
  return !!(p || t);
};
$('#q').addEventListener('input', buscar);
$('#buscar').addEventListener('submit', e => {
  e.preventDefault(); if (buscar()) return; const v = $('#q').value.trim().toLowerCase(); if (!v) return;
  const p = PROYECTOS.find(x => x.nombre.toLowerCase().includes(v)), t = Object.entries(idx).find(([, x]) => x.nombre.toLowerCase().includes(v));
  if (p) elegir({ tipo: 'p', id: p.id }); else if (t) elegir({ tipo: 't', id: t[0] }); else $('#estado').textContent = `No hay proyectos ni etiquetas con “${$('#q').value.trim()}”.`;
});
addEventListener('keydown', e => { if (e.key === 'Escape' && sel) elegir(null); });
let anchoPrevio = 0;
new ResizeObserver(() => { const w = ancho(); if (anchoPrevio && Math.abs(w - anchoPrevio) > 2 && nodos.length) encuadrar(0); else if (nodos.length) pedir(); anchoPrevio = w; }).observe($('#lienzo'));

// Miniaturas con la proporción de cada pieza y la misma superficie
Promise.all(PROYECTOS.map(p => new Promise(r => { const i = new Image(); i.onload = () => { if (motor) { const c = document.createElement('canvas'), x = (c.width = i.width, c.height = i.height, c.getContext('2d')); x.drawImage(i, 0, 0); imagenes[p.id] = x.getImageData(0, 0, i.width, i.height); } const a = i.width / i.height, s = motor ? 11500 : 7000; tam[p.id] = [Math.sqrt(s * a), Math.sqrt(s / a)]; r(); }; i.onerror = r; i.src = motor && PUNTOS[p.id] || `img/${p.id}.webp`; }))).then(() => {
  const h = window.claude?.hot;
  h?.snapshot?.(() => ({ capas: [...capas], vista, sel, ruido }));
  const iniciar = d => { if (d?.capas) { capas = new Set(d.capas.filter(c => cat[c])); if (!capas.size) capas.add('tema'); vista = d.vista; sel = d.sel; ruido = d.ruido ?? ruido; $('#ruido').value = ruido * 100; } indexar(); if (sel?.tipo === 't' && !idx[sel.id]) sel = null; controles(); $('#giro').setAttribute('aria-pressed', girando); armar(); panel(); };
  h?.ready ? h.ready(iniciar) : iniciar(h?.data);
});
}
