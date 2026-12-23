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

const VISTAS = {
  grupos: 'Cada proyecto rodea a su etiqueta principal.',
  esfera: 'Los proyectos parecidos quedan cerca, contando las cuatro categorías.',
  tiempo: 'Los proyectos por año. Las corrientes unen a los que comparten etiqueta.'
};
let orden = 'diseno', vista = 'grupos', sel = null, editando = false;
let nodos = [], base = [], lazos = [], idx = {};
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

/* ---------- mapa ---------- */
// El dibujo son partículas (particulas.js) y encima van botones HTML: los de los proyectos son
// invisibles y los de los grupos muestran su nombre. Sin WebGL 2 se ven las miniaturas.
// Cada nodo tiene un centro en el espacio (x, y, z) y un corrimiento en pantalla (ox, oy):
// así un grupo gira con el conjunto, pero sus piezas nunca se tapan entre ellas.
const lienzo = $('#lienzo'), tela = $('#hilos'), motor = crearParticulas(tela), capaN = $('#nodos');
const tam = {}, medida = id => tam[id] || [120, 90];
const ancho = () => lienzo.clientWidth || 800, alto = () => lienzo.clientHeight || 600;
const angosto = () => ancho() < 600;
let focal = 2400, topeK = 1; const INCLINA = 1.25;
const letra = document.createElement('canvas').getContext('2d');
const mide = (t, f) => { letra.font = f; return letra.measureText(t).width; };
const imagenes = {}; let ruido = .4, reloj = 0, sucio = true, aLaVista = true;
if (motor) lienzo.classList.add('particulas');
let radio = 500, foco = null, encima = null;
const cam = { yaw: 0, pitch: 0, k: .6, x: 0, y: 0, z: 0 };
let vuelo = null, mudanza = null, girando = !quieto, pendiente = false, ultimo = 0, vaiven = [0, 0], fase = 0;
const EJES = ['x', 'y', 'z', 'ox', 'oy'];

function partir(nombre) { // nombres largos en líneas parejas
  const ls = []; for (const w of nombre.split(' ')) { const u = ls.length - 1; if (u >= 0 && (ls[u] + ' ' + w).length <= 14) ls[u] += ' ' + w; else ls.push(w); }
  return ls;
}
function crearGrupo(id, nombre, ids, tag) {
  const cuerpo = (angosto() ? 58 : 32) + Math.min(14, ids.length * 1.8), lineas = partir(nombre);
  const g = { id, tipo: 'g', tag, nombre, lineas, cuerpo, ids, ox: 0, oy: 0, x: 0, y: 0, z: 0 };
  g.w = Math.max(...lineas.map(l => mide(l, `500 ${cuerpo}px Inter,Arial`))); g.h = lineas.length * cuerpo * 1.08;
  g.rx = g.w / 2 + 34; g.ry = g.h / 2 + 26;
  return g;
}
const pisa = (a, b, m) => Math.abs(a.ox - b.ox) < (a.w + b.w) / 2 + m && Math.abs(a.oy - b.oy) < (a.h + b.h) / 2 + m;
// Piezas en ronda alrededor de la palabra, lo más cerca posible sin tocarse.
function rosetón(g, ps) {
  const n = ps.length, centro = { ox: 0, oy: 0, w: g.rx * 2, h: g.ry * 2 }, a0 = n === 1 ? Math.PI / 2 : n === 2 ? Math.PI : n % 2 ? -Math.PI / 2 : -Math.PI / 2 + Math.PI / n;
  for (let s = 70; s < 1500; s += 6) {
    ps.forEach((p, i) => { const a = a0 + i * 2 * Math.PI / n, e = angosto() ? 1 : 1.32; p.ox = Math.cos(a) * s * e; p.oy = Math.sin(a) * s; });
    if (ps.every((p, i) => !pisa(p, centro, 10) && ps.every((q, j) => j <= i || !pisa(p, q, 26)))) break;
  }
}
function contorno(g, ps) { const t = [g, ...ps], c = (e, s, m) => m(...t.map(n => n[e] + s * n[e === 'ox' ? 'w' : 'h'] / 2)); g.caja = [c('ox', -1, Math.min), c('oy', -1, Math.min), c('ox', 1, Math.max), c('oy', 1, Math.max)]; }

function armarGrupos(P) {
  const mapa = new Map();
  for (const p of P) { const t = etiquetas[p.id][orden][0] || ''; if (!mapa.has(t)) mapa.set(t, []); mapa.get(t).push(p); }
  const G = [...mapa].map(([t, ps]) => { const g = crearGrupo('g|' + orden + '|' + t, t || 'Sin completar', ps.map(p => p.id), t ? claveTag(orden, t) : null); rosetón(g, ps); contorno(g, ps); g.ps = ps; return g; }).sort((a, b) => b.ps.length - a.ps.length);
  // Ubicación: los grupos que comparten proyectos se acercan; ninguno se superpone.
  const asp = ancho() / alto(), aire = angosto() ? 90 : 130;
  G.forEach(g => { const [a, b, c, d] = g.caja; g.W = c - a + aire; g.H = d - b + aire; g.mx = (a + c) / 2; g.my = (b + d) / 2; });
  const lazo = (a, b) => (a.tag && b.tag) ? a.ids.filter(p => etiquetas[p][orden].includes(b.nombre)).length + b.ids.filter(p => etiquetas[p][orden].includes(a.nombre)).length : 0;
  // Prueba varios repartos y se queda con el que más grande entra en la pantalla, con los afines cerca.
  const [mw, mh] = margenes(); let mejor = -1, plano;
  for (let intento = 0; intento < 60; intento++) {
   G.forEach((g, i) => { const a = i * 2.4 + intento * 1.7, d = 300 * Math.sqrt((i * (1 + intento % 7)) % G.length); g.X = Math.cos(a) * d * asp; g.Y = Math.sin(a) * d; });
   for (let paso = 0; paso < 500; paso++) {
    const f = Math.max(0, 1 - paso / 380);
    for (const g of G) { g.X *= 1 - .012 * f / asp; g.Y *= 1 - .012 * f * asp; }
    for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) {
      const a = G[i], b = G[j], l = lazo(a, b) * .0015 * f, dx = b.X - a.X, dy = b.Y - a.Y;
      a.X += dx * l; b.X -= dx * l; a.Y += dy * l; b.Y -= dy * l;
      const sx = (a.W + b.W) / 2 - Math.abs(b.X - a.X), sy = (a.H + b.H) / 2 - Math.abs(b.Y - a.Y); if (sx <= 0 || sy <= 0) continue;
      const ma = b.W * b.H / (a.W * a.H + b.W * b.H), mb = 1 - ma;
      if (sx / asp < sy) { const s = Math.sign(b.X - a.X || 1) * sx * .5; a.X -= s * ma; b.X += s * mb; } else { const s = Math.sign(b.Y - a.Y || 1) * sy * .5; a.Y -= s * ma; b.Y += s * mb; }
    }
  }
   const lim = (e, m) => Math.max(...G.map(g => g[e] + g[m] / 2)) - Math.min(...G.map(g => g[e] - g[m] / 2)); let lejos = 0, pesos = .001;
   G.forEach((a, i) => G.slice(i + 1).forEach(b => { const l = lazo(a, b); lejos += l * Math.hypot(a.X - b.X, a.Y - b.Y); pesos += l; }));
   const choca = G.some((a, i) => G.some((b, j) => j > i && (a.W + b.W) / 2 - Math.abs(a.X - b.X) > 30 && (a.H + b.H) / 2 - Math.abs(a.Y - b.Y) > 30));
   const k = Math.min(mw / lim('X', 'W'), mh / lim('Y', 'H')), nota = k * (1 - Math.min(.3, lejos / pesos * k / (mw + mh) * .5)) * (choca ? .3 : 1);
   if (nota > mejor) { mejor = nota; plano = G.map(g => [g.X, g.Y]); }
  }
  G.forEach((g, i) => { [g.X, g.Y] = plano[i]; });
  const x0 = Math.min(...G.map(g => g.X - g.W / 2)), x1 = Math.max(...G.map(g => g.X + g.W / 2)), y0 = Math.min(...G.map(g => g.Y - g.H / 2)), y1 = Math.max(...G.map(g => g.Y + g.H / 2));
  G.forEach((g, i) => { g.x = g.X - g.mx - (x0 + x1) / 2; g.y = g.Y - g.my - (y0 + y1) / 2; g.z = (i % 3 - 1) * 170; for (const p of g.ps) { p.x = g.x; p.y = g.y; p.z = g.z; } });
  for (const p of P) for (const [i, t] of etiquetas[p.id][orden].entries()) { const g = G.find(g => g.nombre === t); if (g) base.push({ a: p, b: g, g: i ? .9 : 1, tenue: i > 0 }); }
  return G;
}

function armarTiempo(P) {
  const anio = p => pro[p.id].anio.slice(-4), vertical = ancho() / alto() < .9, G = []; let cursor = 0;
  const cuenta = {}; for (const p of P) cuenta[anio(p)] = (cuenta[anio(p)] || 0) + 1;
  const [mw, mh] = margenes(), entra = f => Math.min(mw / Object.values(cuenta).reduce((s, n) => s + Math.max(150, Math.ceil(n / f) * 172) + 95, 0), mh / (f * 172 + 150));
  const altura = [3, 4, 5, 6, 7].sort((a, b) => entra(b) - entra(a))[0];
  for (const a of [...new Set(P.map(anio))].sort()) {
    const ps = P.filter(p => anio(p) === a).sort((p, q) => (etiquetas[p.id][orden][0] || 'zz').localeCompare(etiquetas[q.id][orden][0] || 'zz'));
    const g = crearGrupo('g|anio|' + a, a, ps.map(p => p.id), null), cols = vertical ? Math.min(4, ps.length) : Math.ceil(ps.length / altura), cw = 172, ch = 172, W = Math.max(cols * cw, 150);
    const filas = Math.ceil(ps.length / cols);
    ps.forEach((p, i) => { p.ox = 0; p.oy = 0; p.z = ((i * 7) % 5 - 2) * 34; if (vertical) { p.x = -230 + (i % cols) * cw; p.y = cursor + Math.floor(i / cols) * ch; } else { p.x = cursor + W / 2 + (i % cols - (cols - 1) / 2) * cw; p.y = (Math.floor(i / cols) - (filas - 1) / 2) * ch; } });
    if (vertical) { g.x = -430; g.y = cursor + (filas - 1) * ch / 2; cursor += filas * ch + 60; } else { g.x = cursor + W / 2; g.y = -altura * 86 - 70; cursor += W + 95; }
    G.push(g);
  }
  const e = vertical ? 'y' : 'x', m = (cursor - (vertical ? 60 + 172 : 95)) / 2;
  for (const n of [...G, ...P]) n[e] -= m;
  const cron = [...P].sort((a, b) => anio(a) - anio(b)); // cada etiqueta avanza de un proyecto al siguiente
  for (const t of Object.values(idx)) if (t.cat === orden && t.proyectos.length > 1) {
    const f = cron.filter(p => t.proyectos.includes(p.id)); for (let i = 1; i < f.length; i++) if (anio(f[i]) !== anio(f[i - 1])) base.push({ a: f[i - 1], b: f[i], g: 1 });
  }
  return G;
}

function armarEsfera(P) {
  const n = P.length, R = 520, puntos = P.map((_, i) => { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r * R, y * R * .9, Math.sin(a) * r * R]; });
  const S = P.map(a => P.map(b => a === b ? 0 : puntaje(comunes(a.id, b.id)))), D = puntos.map(a => puntos.map(b => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / R));
  const en = P.map((_, i) => i); let s = 5; const az = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let paso = 0; paso < 40000; paso++) { // intercambia lugares hasta que los parecidos queden vecinos
    const i = az() * n | 0, j = az() * n | 0; if (i === j) continue; let d = 0;
    for (let k = 0; k < n; k++) if (k !== i && k !== j) d += (S[i][k] - S[j][k]) * (D[en[j]][en[k]] - D[en[i]][en[k]]);
    if (d < 0 || az() < Math.exp(-d / (3 * (1 - paso / 40000) + .001))) [en[i], en[j]] = [en[j], en[i]];
  }
  P.forEach((p, i) => { [p.x, p.y, p.z] = puntos[en[i]]; p.ox = p.oy = 0; });
  const vistos = new Set();
  for (const p of P) for (const x of parecidos(p.id).slice(0, 2)) { const k = [p.id, x.id].sort().join('|'); if (!vistos.has(k)) { vistos.add(k); base.push({ a: p, b: P.find(q => q.id === x.id), g: 1 }); } }
  return [];
}

function armar() {
  const P = PROYECTOS.map(p => { const [w, h] = medida(p.id); return { id: p.id, tipo: 'p', nombre: p.nombre, w, h, x: 0, y: 0, z: 0, ox: 0, oy: 0 }; });
  base = [];
  const G = (vista === 'grupos' ? armarGrupos : vista === 'tiempo' ? armarTiempo : armarEsfera)(P);
  nodos = [...P, ...G]; radio = Math.max(...nodos.map(n => Math.hypot(n.x, n.y, n.z))) + 100;
  if (vista !== 'esfera') radio = Math.max(radio, 900);
  focal = vista === 'esfera' ? 1900 : Math.max(2600, radio * 2.4);
  crear(); Object.assign(cam, { yaw: vista === 'esfera' ? cam.yaw : vuelta(cam.yaw), pitch: cam.pitch }); if (sel) enfocar(sel); else { tender(null); resaltar(null); encuadrar(); }
}
const vuelta = a => Math.atan2(Math.sin(a), Math.cos(a));

function crear() {
  const previos = new Map([...capaN.children].map(e => [e.dataset.id, e])), estado = new Map((crear.previos || []).map(n => [n.id, n]));
  for (const n of nodos) {
    let e = previos.get(n.id);
    if (!e) {
      e = document.createElement('button'); e.type = 'button'; e.dataset.id = n.id; e.className = 'nodo ' + (n.tipo === 'p' ? 'pro' : 'grupo');
      const caja = document.createElement('div'); caja.className = 'fig'; e.append(caja);
      if (n.tipo === 'p') { const f = document.createElement('img'); f.src = `img/${n.id}.webp`; f.alt = ''; f.draggable = false; caja.append(f); }
      else for (const l of n.lineas) { const s = document.createElement('span'); s.textContent = l; caja.append(s); }
      capaN.append(e);
    }
    previos.delete(n.id); n.el = e; n.fig = e.firstChild;
    n.fig.style.cssText = `width:${n.w}px;height:${n.h}px;margin:${-n.h / 2}px 0 0 ${-n.w / 2}px` + (n.tipo === 'g' ? `;font-size:${n.cuerpo}px` : '');
    e.setAttribute('aria-label', n.tipo === 'p' ? `${n.nombre}, ${pro[n.id].anio}` : `${n.nombre}, ${n.ids.length} ${n.ids.length === 1 ? 'proyecto' : 'proyectos'}`);
    n.a = Object.fromEntries(EJES.map(k => [k, n[k]])); n.de = lugar.get(n.id) || (n.tipo === 'g' ? n.a : { x: 0, y: 0, z: 0, ox: 0, oy: 0 });
    const v = estado.get(n.id); n.vivo = v ? v.vivo : 0; n.nitido = v ? v.nitido : 0;
  }
  previos.forEach(e => e.remove()); crear.previos = nodos; motor?.armar(nodos, imagenes);
  mudanza = quieto || !lugar.size ? null : { t0: performance.now(), dur: 1100 };
  lugar.clear(); for (const n of nodos) lugar.set(n.id, n.a);
  pedir();
}
// Corrientes: las de la vista o, si hay algo elegido, las que explican esa elección.
function tender(s) {
  const de = id => nodos.find(n => n.id === id); lazos = base;
  if (s?.tipo === 'p') lazos = [...base.filter(l => l.a.id === s.id && l.b.tipo === 'g'), ...parecidos(s.id).slice(0, 5).map(x => ({ a: de(s.id), b: de(x.id), g: 1 }))];
  else if (s) {
    const ids = s.tipo === 'h' ? HILOS.find(h => h.id === s.id).proyectos : s.tipo === 'g' ? de(s.id).ids : idx[s.id].proyectos;
    const g = s.tipo === 'g' ? de(s.id) : s.tipo === 't' && nodos.find(n => n.tag === s.id);
    if (g) lazos = ids.map(id => ({ a: de(id), b: g, g: 1 }));
    else { // sin una palabra que los reúna: cada uno con el más parecido de los anteriores
      lazos = ids.slice(1).map((id, i) => { const v = ids.slice(0, i + 1).map(q => [q, puntaje(comunes(id, q))]).sort((a, b) => b[1] - a[1])[0][0]; return { a: de(v), b: de(id), g: 1 }; });
    }
  }
  lazos = lazos.map(l => ({ ...l, vivo: 0, fuerte: 0 })); motor?.tender(nodos, lazos);
}

// Centro en el espacio → pantalla. «p» es la escala por perspectiva; «f», la cercanía de 0 a 1.
let cy, sy, cp, sp, ancho2 = 0, alto2 = 0;
function proyectar(n) {
  const x = n.x - cam.x, y = n.y - cam.y, z = n.z - cam.z;
  const x1 = x * cy + z * sy, z1 = z * cy - x * sy, y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp, p = focal / Math.max(200, focal + z2);
  n.sx = ancho2 + (x1 + n.ox) * p * cam.k; n.sy = alto2 + (y2 + n.oy) * p * cam.k; n.p = p * cam.k; n.f = Math.max(0, Math.min(1, .5 - z2 / (2 * radio)));
}
const suave = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

function pedir() { sucio = true; seguir(); }
function seguir() { if (!pendiente) { pendiente = true; requestAnimationFrame(cuadro); } }
function cuadro(ahora) {
  pendiente = false; let sigue = false;
  const dt = Math.min(50, ahora - ultimo); ultimo = ahora;
  if (mudanza) {
    const t = Math.max(0, Math.min(1, (ahora - mudanza.t0) / mudanza.dur)), s = suave(t);
    for (const n of nodos) for (const e of EJES) n[e] = n.de[e] + (n.a[e] - n.de[e]) * s;
    if (t < 1) sigue = true; else mudanza = null;
  }
  if (vuelo) {
    const t = Math.max(0, Math.min(1, (ahora - vuelo.t0) / vuelo.dur)), s = suave(t);
    for (const e in vuelo.a) cam[e] = vuelo.de[e] + (vuelo.a[e] - vuelo.de[e]) * s;
    if (t < 1) sigue = true; else vuelo = null;
  } else if (girando && !sel && !encima && !dedos.size) {
    if (vista === 'esfera') cam.yaw += dt * .00012;
    else { fase += dt * .00028; const v = [Math.sin(fase) * .2, Math.sin(fase * .7) * .06]; cam.yaw += v[0] - vaiven[0]; cam.pitch += v[1] - vaiven[1]; vaiven = v; }
    sigue = true;
  }
  lentos = dt > 40 ? lentos + 1 : Math.max(0, lentos - 1); // en equipos lentos, menos resolución
  if (lentos > 30 && topeDpr > 1) { topeDpr = 1; sucio = true; }
  if (motor) { if (!quieto) reloj += dt / 1000; if (transicion(quieto ? 1e4 : dt)) sigue = true; }
  if (sigue) sucio = true;
  if (sucio) pintar();
  if (motor) motor.pintar(nodos, lazos, { cy, sy, cp, sp, cam, focal, radio, W: ancho(), H: alto(), dpr: DPR(), t: reloj + 40,
    ruido: ruido * 1.6 + (mudanza ? 1.1 * Math.sin(Math.PI * Math.min(1, Math.max(0, ahora - mudanza.t0) / mudanza.dur)) : 0) });
  sucio = false;
  if ((sigue || (motor && !quieto)) && !document.hidden && aLaVista) seguir();
}
let topeDpr = 2, lentos = 0;
const DPR = () => Math.min(topeDpr, devicePixelRatio || 1);
// Lo señalado se vuelve nítido y lo demás se deshace. Devuelve si algo sigue cambiando.
function transicion(dt) {
  const s = 1 - Math.exp(-dt / 170); let cambia = false;
  const ir = (o, e, a) => { const d = a - o[e]; if (Math.abs(d) > .004) { o[e] += d * s; cambia = true; } else o[e] = a; };
  for (const n of nodos) { const si = !foco || foco.has(n.id); ir(n, 'vivo', si ? 1 : 0); ir(n, 'nitido', n.id === encima || n.id === sel?.id ? 1 : foco && si ? .7 : 0); }
  for (const l of lazos) { const suyo = !encima || l.a.id === encima || l.b.id === encima; ir(l, 'vivo', sel ? .95 : encima ? (suyo ? 1 : .1) : l.tenue ? .3 : .62); ir(l, 'fuerte', sel || (encima && suyo) ? 1 : 0); }
  return cambia;
}

function pintar() {
  const W = ancho(), H = alto(), dpr = DPR();
  if (tela.width !== Math.round(W * dpr) || tela.height !== Math.round(H * dpr)) { tela.width = Math.round(W * dpr); tela.height = Math.round(H * dpr); }
  ancho2 = W / 2; alto2 = H / 2 - 14; cy = Math.cos(cam.yaw); sy = Math.sin(cam.yaw); cp = Math.cos(cam.pitch); sp = Math.sin(cam.pitch);
  for (const n of nodos) {
    proyectar(n); const v = !foco || foco.has(n.id), st = n.el.style;
    st.transform = `translate(${n.sx}px,${n.sy}px)`; st.zIndex = Math.round(n.f * 900) + (foco && v ? 1000 : 0) + (n.tipo === 'g' ? 20 : 0);
    n.fig.style.transform = `scale(${n.tipo === 'g' ? Math.max(n.p, 13 / n.cuerpo) : n.p})`;
    n.fig.style.opacity = n.tipo === 'g' ? (v ? .35 + .65 * Math.min(1, n.f * 2) : .16) : motor || v ? 1 : .15;
  }
}

/* cámara */
function volar(a, dur = 900) {
  if (a.yaw != null) a.yaw = cam.yaw + vuelta(a.yaw - cam.yaw); // por el camino corto
  if (quieto || !dur) { Object.assign(cam, a); vuelo = null; } else vuelo = { t0: performance.now(), dur, de: { ...cam }, a };
  pedir();
}
// Rectángulo que ocupa un conjunto visto desde un ángulo, con la perspectiva incluida.
function extension(ns, yaw, pitch) {
  const c = Math.cos(yaw), s = Math.sin(yaw), cq = Math.cos(pitch), sq = Math.sin(pitch), r = [1e9, 1e9, -1e9, -1e9];
  for (const { a: n, w, h } of ns) {
    const z1 = n.z * c - n.x * s, p = focal / Math.max(200, focal + n.y * sq + z1 * cq), x = (n.x * c + n.z * s + n.ox) * p, y = (n.y * cq - z1 * sq + n.oy) * p;
    r[0] = Math.min(r[0], x - w * p / 2); r[1] = Math.min(r[1], y - h * p / 2); r[2] = Math.max(r[2], x + w * p / 2); r[3] = Math.max(r[3], y + h * p / 2);
  }
  return r;
}
const margenes = () => [ancho() - (angosto() ? 24 : 70), alto() - (angosto() ? 130 : 120)];
function medirTope() {
  const [W, H] = margenes(), angulos = vista === 'esfera' ? [...Array(12)].map((_, i) => i * Math.PI / 6) : [-.2, 0, .2]; topeK = 9;
  for (const a of angulos) { const [x0, y0, x1, y1] = extension(nodos, a, 0); topeK = Math.min(topeK, W / 2 / Math.max(-x0, x1), H / 2 / Math.max(-y0, y1)); }
}
function encuadrar(dur) {
  medirTope(); vaiven = [0, 0]; fase = 0;
  volar({ x: 0, y: 0, z: 0, k: topeK, ...(vista === 'esfera' ? { pitch: 0 } : { yaw: 0, pitch: 0 }) }, dur ?? (ultimo ? 900 : 0));
}
// En la esfera busca el ángulo que mejor separa lo elegido; en las otras vistas ya está de frente.
function mirar(ids) {
  const g = nodos.filter(n => ids.has(n.id)); if (!g.length) return encuadrar(); medirTope(); vaiven = [0, 0]; fase = 0;
  let yaw = 0, pitch = 0;
  if (vista === 'esfera') {
    let mejor = -1e9; const propio = g.find(n => n.id === sel?.id);
    for (let i = 0; i < 24; i++) for (const q of [-.45, 0, .45]) {
      const a = i * Math.PI / 12, c = Math.cos(a), s = Math.sin(a), pts = g.map(({ a: n }) => { const z1 = n.z * c - n.x * s; return [n.x * c + n.z * s, n.y * Math.cos(q) - z1 * Math.sin(q), n.y * Math.sin(q) + z1 * Math.cos(q)]; });
      let v = propio ? -pts[g.indexOf(propio)][2] / radio * 2 : 0;
      pts.forEach((p, i) => { v -= p[2] / radio / pts.length; pts.slice(i + 1).forEach(r => { v += Math.min(1, Math.hypot(p[0] - r[0], p[1] - r[1]) / 190) * 4 / pts.length; }); });
      if (v > mejor) { mejor = v; yaw = a; pitch = q; }
    }
  }
  const [x0, y0, x1, y1] = extension(g, yaw, pitch), [W, H] = margenes(), k = Math.min(topeK * 1.7, W / (x1 - x0 + 60), H / (y1 - y0 + 60));
  const u = (x0 + x1) / 2, w = (y0 + y1) / 2, c = Math.cos(yaw), s = Math.sin(yaw), cq = Math.cos(pitch), sq = Math.sin(pitch);
  volar({ yaw, pitch, x: u * c + w * sq * s, y: w * cq, z: u * s - w * sq * c, k: Math.max(k, topeK * .8) });
}
function resaltar(s) {
  if (!s) foco = null;
  else { foco = new Set(s.tipo === 't' ? idx[s.id].proyectos : s.tipo === 'h' ? HILOS.find(h => h.id === s.id).proyectos : [s.id]); for (const l of lazos) { foco.add(l.a.id); foco.add(l.b.id); } }
  for (const n of nodos) n.el.setAttribute('aria-pressed', !!sel && n.id === sel.id);
  pedir();
}
function enfocar(s) { tender(s); resaltar(s); mirar(foco); }
function avisar() {
  const n = nodos.find(n => n.id === encima);
  $('#estado').textContent = !n ? VISTAS[vista] : n.tipo === 'p' ? `${n.nombre}, ${pro[n.id].anio}` : `${n.nombre}: ${n.ids.length} ${n.ids.length === 1 ? 'proyecto' : 'proyectos'}`;
}

/* gestos: arrastrar gira, dos dedos o Mayús desplazan, rueda o pellizco acercan */
const dedos = new Map(); let movio = false, paso = null;
const limitarK = k => Math.max(topeK * .5, Math.min(topeK * 6, k));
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
  const n = nodos.find(n => n.id === b.dataset.id); elegir(n.tipo === 'g' && n.tag ? { tipo: 't', id: n.tag } : { tipo: n.tipo, id: n.id });
});
capaN.addEventListener('pointerover', e => {
  const b = e.target.closest('[data-id]'); if (!b || e.pointerType !== 'mouse' || dedos.size) return; encima = b.dataset.id; avisar(); pedir();
});
capaN.addEventListener('pointerout', e => { if (e.relatedTarget?.closest?.('[data-id]') === e.target.closest('[data-id]')) return; encima = null; avisar(); pedir(); });
capaN.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) { encima = e.target.dataset.id; avisar(); pedir(); } });
capaN.addEventListener('focusout', () => { encima = null; avisar(); pedir(); });
lienzo.addEventListener('keydown', e => {
  const g = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, .12], ArrowDown: [0, -.12] }[e.key]; if (!g) return;
  e.preventDefault(); pararGiro(); vuelo = null; cam.yaw += g[0]; cam.pitch = Math.max(-INCLINA, Math.min(INCLINA, cam.pitch + g[1])); pedir();
});
function pararGiro() { girando = false; vaiven = [0, 0]; fase = 0; $('#giro').setAttribute('aria-pressed', 'false'); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) pedir(); });
new IntersectionObserver(([e]) => { aLaVista = e.isIntersecting; if (aLaVista && nodos.length) pedir(); }).observe(lienzo);
tela.addEventListener('webglcontextlost', e => { e.preventDefault(); lienzo.classList.remove('particulas'); });
tela.addEventListener('webglcontextrestored', () => location.reload());
$('#ruido').addEventListener('input', e => { ruido = e.target.value / 100; pedir(); });

/* ---------- selección y panel ---------- */
function elegir(s, conservarEdicion) {
  if (s?.tipo === 't' && !idx[s.id]) s = null;
  sel = s; if (!conservarEdicion) editando = false;
  if (s?.tipo === 't' && vista !== 'esfera' && idx[s.id].cat !== orden) { orden = idx[s.id].cat; controles(); armar(); }
  else if (!s) { tender(null); resaltar(null); encuadrar(); }
  else if (!conservarEdicion) enfocar(s);
  panel(); if (!conservarEdicion) $('#panel').scrollTop = 0;
}
const filaP = (id, extra) => `<li><button type="button" class="fila" data-p="${id}"><img src="img/${id}.webp" alt=""><span><b>${esc(pro[id].nombre)}</b>${esc(extra)}</span></button></li>`;
const chip = (c, t) => `<button type="button" data-t="${esc(claveTag(c, t))}">${esc(t)}</button>`;
const lista = ts => ts.map(t => t.nombre).join(', ');
const volver = '<button type="button" class="volver" data-nada>Volver al inicio</button>';
const hayCambios = () => Object.keys(cambios).length;
const indice = c => `<h3>${cat[c].nombre}</h3><ul class="indice">${Object.entries(idx).filter(([, t]) => t.cat === c).sort((a, b) => b[1].proyectos.length - a[1].proyectos.length || a[1].nombre.localeCompare(b[1].nombre, 'es'))
  .map(([k, t]) => `<li><button type="button" data-t="${esc(k)}"><span>${esc(t.nombre)}</span><span>${t.proyectos.length}</span></button></li>`).join('')}</ul>`;

function panel() {
  const P = $('#panel');
  if (!sel) {
    P.innerHTML = `<h2>Hilos entre proyectos</h2><p>Lecturas posibles que cruzan más de una categoría.</p>
      <ul>${HILOS.map(h => `<li><button type="button" class="fila" data-h="${h.id}"><span><b>${esc(h.nombre)}</b>${h.proyectos.length} proyectos</span></button></li>`).join('')}</ul>
      ${(vista === 'esfera' ? TODAS : [orden]).map(indice).join('')}
      ${hayCambios() ? botonesCambios() : ''}`;
  } else if (sel.tipo === 'h') {
    const h = HILOS.find(x => x.id === sel.id);
    P.innerHTML = `${volver}<h2>${esc(h.nombre)}</h2><p>${esc(h.texto)}</p><ul>${h.proyectos.map(id => filaP(id, pro[id].anio)).join('')}</ul>`;
  } else if (sel.tipo === 'g') {
    const g = nodos.find(n => n.id === sel.id);
    P.innerHTML = `${volver}<h2>${esc(g.nombre)}</h2><p>${vista === 'tiempo' ? `${g.ids.length} ${g.ids.length === 1 ? 'proyecto' : 'proyectos'}.` : `Les falta la etiqueta de ${cat[orden].nombre.toLowerCase()}. Entrá a cada uno para agregarla.`}</p><ul>${g.ids.map(id => filaP(id, pro[id].anio)).join('')}</ul>`;
  } else if (sel.tipo === 't') {
    const t = idx[sel.id];
    P.innerHTML = `${volver}<h3 style="margin-top:0">${cat[t.cat].nombre}</h3><h2>${esc(t.nombre)}</h2>
      <p>${t.proyectos.length === 1 ? 'La usa un solo proyecto, así que todavía no conecta nada.' : `Conecta ${t.proyectos.length} proyectos.`}</p>
      <ul>${t.proyectos.map(id => filaP(id, pro[id].anio)).join('')}</ul>`;
  } else {
    const p = pro[sel.id], e = etiquetas[p.id], af = parecidos(p.id).slice(0, 5);
    P.innerHTML = `${volver}<img class="foto" src="img/${p.id}.webp" alt="${esc(p.nombre)}"><h2>${esc(p.nombre)}</h2>
      <p>${esc(p.texto)}</p><p class="nota">${p.anio} · <a href="${SITIO + p.ruta}" target="_blank" rel="noopener">Ver en el portfolio</a></p>` +
      (editando
        ? `<p>Tocá una etiqueta para ponerla o sacarla. La primera que elijas es la principal y define su grupo.</p>` + CATEGORIAS.map(c => {
            const todas = [...new Set([...Object.values(idx).filter(t => t.cat === c.id).map(t => t.nombre), ...separarOriginales(c.id)])].sort((a, b) => a.localeCompare(b, 'es'));
            return `<h3>${c.nombre}${e[c.id][0] ? `. Principal: ${esc(e[c.id][0])}` : ''}</h3><div class="chips">${todas.map(t => `<button type="button" aria-pressed="${e[c.id].includes(t)}" class="${e[c.id].includes(t) ? 'si' : ''}" data-pon="${esc(claveTag(c.id, t))}">${esc(t)}</button>`).join('')}</div>
              <form class="sumar" data-c="${c.id}"><input id="nueva-${c.id}" aria-label="Nueva etiqueta de ${c.nombre}" placeholder="Nueva etiqueta" maxlength="40"><button>Agregar</button></form>`;
          }).join('') + `<div class="acciones"><button type="button" data-editar>Listo</button></div>${botonesCambios()}`
        : `<h3>Los más afines</h3><ul>${af.map(x => filaP(x.id, lista(x.ts.slice(0, 4)) + (x.ts.length > 4 ? ` y ${x.ts.length - 4} más` : ''))).join('')}</ul>` +
          CATEGORIAS.map(c => `<h3>${c.nombre}</h3>` + (e[c.id].length ? `<div class="chips">${e[c.id].map(t => chip(c.id, t)).join('')}</div>` : '<p class="nota">Falta completar.</p>')).join('') +
          `<div class="acciones"><button type="button" data-editar>Corregir etiquetas</button></div>`);
  }
}
const separarOriginales = c => PROYECTOS.flatMap(p => separar(p[c] || ''));
const botonesCambios = () => `<h3>Tus correcciones</h3><p class="nota">${hayCambios() ? `${hayCambios()} ${hayCambios() === 1 ? 'proyecto corregido' : 'proyectos corregidos'}. Se guardan solo en este navegador; copialas para pasarlas a datos.js.` : 'Todavía no hay cambios.'}</p>
  ${hayCambios() ? '<div class="acciones" style="margin-top:0"><button type="button" data-copiar>Copiar correcciones</button><button type="button" data-original>Volver al original</button></div>' : ''}`;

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
  $('#orden').innerHTML = vista === 'esfera' ? '<p>Tipo de diseño, formato, técnica y herramienta a la vez</p>' : `<p>Ordenar por</p>` + CATEGORIAS.map(c => `<button type="button" data-orden="${c.id}" aria-pressed="${orden === c.id}">${c.nombre}</button>`).join('');
  document.querySelectorAll('[data-vista]').forEach(b => b.setAttribute('aria-pressed', b.dataset.vista === vista)); avisar();
}
$('#orden').addEventListener('click', e => {
  const o = e.target.dataset.orden; if (!o || o === orden) return; orden = o; if (sel?.tipo === 't' || sel?.tipo === 'g') sel = null;
  controles(); const b = $(`[data-orden="${o}"]`); b.focus({ preventScroll: true }); b.scrollIntoView({ inline: 'center', block: 'nearest' }); armar(); panel();
});
$('.vista').addEventListener('click', e => { const v = e.target.dataset.vista; if (!v || v === vista) return; vista = v; if (sel?.tipo === 'g') sel = null; if (sel?.tipo === 't' && v !== 'esfera') orden = idx[sel.id].cat; controles(); armar(); panel(); });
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
let anchoPrevio = 0, espera = 0;
new ResizeObserver(() => { const w = ancho(); if (anchoPrevio && Math.abs(w - anchoPrevio) > 2 && nodos.length) { clearTimeout(espera); espera = setTimeout(armar, 160); } else if (nodos.length) pedir(); anchoPrevio = w; }).observe(lienzo);

// Miniaturas con la proporción de cada pieza y la misma superficie
const cargar = Promise.all(PROYECTOS.map(p => new Promise(r => {
  const i = new Image();
  i.onload = () => {
    if (motor) { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); imagenes[p.id] = x.getImageData(0, 0, i.width, i.height); }
    const a = i.width / i.height, s = 15000; tam[p.id] = [Math.sqrt(s * a), Math.sqrt(s / a)]; r();
  };
  i.onerror = r; i.src = motor && PUNTOS[p.id] || `img/${p.id}.webp`;
})));
Promise.all([cargar, document.fonts?.load('500 30px Inter').catch(() => {})]).then(() => {
  const h = window.claude?.hot;
  h?.snapshot?.(() => ({ orden, vista, sel, ruido }));
  const iniciar = d => {
    indexar();
    if (d && VISTAS[d.vista]) { vista = d.vista; if (cat[d.orden]) orden = d.orden; ruido = d.ruido ?? ruido; if (d.sel?.tipo === 'p' && pro[d.sel.id] || d.sel?.tipo === 't' && idx[d.sel.id]) sel = d.sel; }
    $('#ruido').value = ruido * 100; $('#giro').setAttribute('aria-pressed', girando); controles(); armar(); panel();
  };
  h?.ready ? h.ready(iniciar) : iniciar(h?.data);
});
}
