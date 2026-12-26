{
const { categorias: CATEGORIAS, importancia: IMPORTANCIA, proyectos: PROYECTOS, hilos: HILOS, imagenes: IMAGENES } = MAPA;
// En español el texto queda igual; en inglés viene de locales/en.json (scripts)
const tr = (s, v = {}) => (window.portfolioText?.[s] ?? s).replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
const EDITA = new URLSearchParams(location.search).has('editar'); // «Corregir etiquetas» es para trabajar en el mapa: /mapa/?editar
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const CLAVE = 'mapa-proyectos-etiquetas-v2';
const quieto = matchMedia('(prefers-reduced-motion:reduce)').matches;
const separar = s => s.split('·').map(x => x.trim()).filter(Boolean);
const cat = Object.fromEntries(CATEGORIAS.map(c => [c.id, c])), TODAS = CATEGORIAS.map(c => c.id);

// Cada objeto del mapa es una pieza; un proyecto sin «piezas» es una sola.
const PIEZAS = PROYECTOS.flatMap(p => (p.piezas || [{}]).map((q, i) => {
  const total = IMAGENES[p.id] || 0, cuales = (q.imagenes || p.imagenes) ? (q.imagenes || p.imagenes).split(' ').flatMap(r => { const [a, b = a] = r.split('-').map(Number); return Array.from({ length: b - a + 1 }, (_, k) => a + k); }) : Array.from({ length: total }, (_, k) => k);
  return { ...p, ...q, id: q.id ? `${p.id}.${q.id}` : p.id, proyecto: p.id, titulo: p.nombre, parte: q.nombre || '', i, nombre: q.nombre ? `${p.nombre}, ${q.nombre[0].toLowerCase() + q.nombre.slice(1)}` : p.nombre,
    imagenes: cuales.filter(k => k < total).map(k => `${MAPA.base}miniaturas/${p.id}-${k}.webp`) };
}));
const pro = Object.fromEntries(PIEZAS.map(p => [p.id, p])), hermanas = id => PIEZAS.filter(p => p.proyecto === pro[id].proyecto && p.id !== id).map(p => p.id);
const retrato = id => pro[id].foto ? `${MAPA.base}img/${pro[id].foto}.webp` : pro[id].parte ? pro[id].imagenes[0] : `${MAPA.base}img/${id}.webp`;
const piezasDe = h => PIEZAS.filter(p => h.piezas.includes(p.proyecto) || h.piezas.includes(p.id)).map(p => p.id);

// Etiquetas originales + correcciones guardadas en este navegador (las de la versión anterior valen para los proyectos de una sola pieza)
const originales = () => Object.fromEntries(PIEZAS.map(p => [p.id, Object.fromEntries(CATEGORIAS.map(c => [c.id, separar(p[c.id] || '')]))]));
let etiquetas = originales(), cambios = {};
if (EDITA) try { cambios = JSON.parse(localStorage.getItem(CLAVE) || localStorage.getItem('mapa-proyectos-etiquetas-v1')) || {}; } catch {}
for (const id in cambios) { // las piezas y categorías que ya no existen se descartan
  if (!etiquetas[id]) { delete cambios[id]; continue; }
  for (const c in cambios[id]) if (cat[c]) etiquetas[id][c] = [...cambios[id][c]]; else delete cambios[id][c];
  if (!Object.keys(cambios[id]).length) delete cambios[id];
}

let orden = 'diseno', sel = null, editando = false, idx = {};
const claveTag = (c, t) => c + '|' + t;

function indexar() {
  idx = {};
  for (const p of PIEZAS) for (const c of CATEGORIAS) for (const t of etiquetas[p.id][c.id])
    (idx[claveTag(c.id, t)] ??= { id: claveTag(c.id, t), cat: c.id, nombre: t, piezas: [] }).piezas.push(p.id);
  $('#opciones').innerHTML = [...PIEZAS.map(p => p.nombre), ...new Set(Object.values(idx).map(t => t.nombre))].map(n => `<option value="${esc(n)}">`).join('');
}
// Una coincidencia poco común vale más que una que comparten casi todos.
const peso = t => Math.log(PIEZAS.length / t.piezas.length) + .15;
function comunes(a, b, cs = TODAS) {
  const r = [];
  for (const c of cs) for (const t of etiquetas[a][c]) if (etiquetas[b][c].includes(t)) r.push(idx[claveTag(c, t)]);
  return r.sort((x, y) => peso(y) - peso(x));
}
const puntaje = ts => ts.reduce((s, t) => s + peso(t), 0);
function parecidos(id, cs) {
  return PIEZAS.filter(p => p.proyecto !== pro[id].proyecto).map(p => { const ts = comunes(id, p.id, cs); return { id: p.id, ts, v: puntaje(ts) }; })
    .filter(x => x.ts.length).sort((a, b) => b.v - a.v);
}

/* ---------- grafo ---------- */
// Nodos: las piezas y los grupos de la categoría elegida, ubicados en el espacio por sus conexiones. Una línea clara une las piezas
// de un mismo proyecto. Alrededor de cada pieza hay un punto por etiqueta: el color dice la categoría y el tamaño, cuántas piezas la comparten.
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), GRIS = [128, 128, 128], CLARO = [225, 225, 225];
const COLOR = Object.fromEntries(CATEGORIAS.map(c => [c.id, rgb(c.color)]));
const lienzo = $('#lienzo'), tela = $('#grafo'), cx = tela.getContext('2d'), globo = $('#globo');
const fotos = {}, objetos = crearObjetos(fin => { if (fin) { $('#carga').classList.add('fin'); lentos = 0; } pedir(); }); if (objetos) $('#carga').textContent = tr('Cargando piezas');
function foto(id) { if (!fotos[id]) { const i = fotos[id] = new Image(); i.onload = () => pedir(); i.src = retrato(id); } return fotos[id]; } // solo sin WebGL
let mide = null; const medido = () => mide ??= [lienzo.clientWidth, lienzo.clientHeight]; // una lectura por cuadro: se piden muchas veces
const CELULAR = matchMedia('(max-width:860px),(max-height:500px)'), chico = () => CELULAR.matches, ancho = () => medido()[0], alto = () => medido()[1];
const largo = (x, y, z) => Math.hypot(x, y, z) || 1e-6;
function fib(i, n, giro = 0) { const y = n === 1 ? 0 : 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996 + giro; return [Math.cos(a) * r, y, Math.sin(a) * r]; }
let nodos = [], lazos = [], grupos = [], puntos = [], R = 600;

// El tamaño sale del lugar en IMPORTANCIA: baja rápido al principio y se empareja al final. La primera pieza de un proyecto es la más grande.
function medidas(p) { const i = IMPORTANCIA.indexOf(p.proyecto), u = i < 0 ? 0 : 1 - i / (IMPORTANCIA.length - 1), t = Math.pow(u, 1.5) * (p.i ? .55 : 1); return { t, r: 46 + 80 * t, foto: 34 + 74 * t }; }
function armar() {
  const antes = new Map(nodos.map(n => [n.id, n]));
  const P = PIEZAS.map(p => ({ id: p.id, tipo: 'p', nombre: p.nombre, ...medidas(p), grupo: etiquetas[p.id][orden][0] || '' }));
  const cuenta = {}; for (const p of P) (cuenta[p.grupo] ??= []).push(p);
  const T = Object.keys(cuenta).filter(Boolean).map(g => { const t = idx[claveTag(orden, g)]; return { id: t.id, tipo: 't', nombre: g, n: t.piezas.length, r: 8, jefe: true, color: COLOR[orden] }; }), de = new Map([...P, ...T].map(n => [n.id, n]));
  grupos = Object.keys(cuenta).sort((a, b) => !a - !b || cuenta[b].length - cuenta[a].length || a.localeCompare(b, 'es'))
    .map(g => ({ nombre: g || tr('Sin especificar'), ps: cuenta[g], tag: g ? claveTag(orden, g) : null }));
  lazos = [];
  for (const p of P) { p.color = p.grupo ? COLOR[orden] : GRIS; etiquetas[p.id][orden].forEach((t, i) => { const b = de.get(claveTag(orden, t)); if (b) lazos.push({ a: p, b, propio: !i }); }); }
  PIEZAS.forEach((p, i) => { if (p.i) lazos.push({ a: P[i - 1], b: P[i], hermanas: true }); });
  grupos.forEach((g, i) => { // cada grupo arranca en su propia dirección del espacio
    const d = fib(i, grupos.length, .6);
    [de.get(g.tag), ...g.ps].forEach((n, j) => { if (!n) return; const e = fib(j, g.ps.length + 1, i); n.x = d[0] * 700 + e[0] * 130; n.y = d[1] * 600 + e[1] * 130; n.z = d[2] * 700 + e[2] * 130; });
  });
  nodos = [...P, ...T]; simular();
  R = Math.max(...nodos.map(n => largo(n.x, n.y, n.z) + (n.tipo === 'p' ? n.r : 0)));
  puntos = [];
  for (const p of P) { const ts = TODAS.flatMap(c => etiquetas[p.id][c].map(t => idx[claveTag(c, t)])); ts.forEach((t, i) => { const e = fib(i, ts.length, p.r), r = p.r * 1.04; puntos.push({ p, t, id: p.id + t.id, nombre: t.nombre, dx: e[0] * r, dy: e[1] * r * .92, dz: e[2] * r, s: (1.1 + .5 * Math.sqrt(t.piezas.length)) * (.85 + .3 * p.t) }); }); }
  for (const n of nodos) { const v = antes.get(n.id); n.llega = v?.llega; n.a = [n.x, n.y, n.z, ...n.color]; n.de = v ? [v.x, v.y, v.z, ...v.c] : quieto || !antes.size ? n.a : [0, 0, 0, ...n.color]; n.c = [...n.color]; n.v = v ? v.v : 1;  }
  mudanza = antes.size && !quieto ? performance.now() : 0; if (mudanza) mudar(0);
  resaltar(); guia(); pedir();
}
function simular() { // eje por eje y sin bucles internos: corre al abrir la página y tiene que ser corto
  for (const n of nodos) n.vx = n.vy = n.vz = 0;
  for (let paso = 0; paso < 420; paso++) {
    const f = 1 - paso / 420;
    for (const l of lazos) {
      const { a, b } = l, d = largo(b.x - a.x, b.y - a.y, b.z - a.z), k = (l.propio ? .16 : l.hermanas ? .012 : .006) * (d - (a.r + (l.propio ? 55 : l.hermanas ? b.r + 60 : 110))) / d * f, mb = l.propio ? .25 : .5, x = (b.x - a.x) * k, y = (b.y - a.y) * k, z = (b.z - a.z) * k;
      a.vx += x * .5; a.vy += y * .5; a.vz += z * .5; b.vx -= x * mb; b.vy -= y * mb; b.vz -= z * mb;
    }
    for (let i = 0; i < nodos.length; i++) for (let j = i + 1; j < nodos.length; j++) {
      const a = nodos[i], b = nodos[j], x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, d = Math.sqrt(x * x + y * y + z * z) || 1e-6, libre = a.tipo === 'p' && b.tipo === 'p', toca = a.r + b.r + (libre ? 34 : 26);
      let k = (libre && a.grupo !== b.grupo ? 90000 : a.jefe && b.jefe ? 160000 : 5000) / (d * d) * f; if (d < toca) k += (toca - d) * .35;
      k /= d; a.vx -= x * k; a.vy -= y * k; a.vz -= z * k; b.vx += x * k; b.vy += y * k; b.vz += z * k;
    }
    for (const n of nodos) for (const e of ['x', 'y', 'z']) { n['v' + e] = (n['v' + e] - n[e] * .011 * f) * .55; n[e] += Math.max(-40, Math.min(40, n['v' + e])); }
  }
  for (const e of ['x', 'y', 'z']) { const m = nodos.reduce((s, n) => s + n[e], 0) / nodos.length; for (const n of nodos) n[e] -= m; }
}

/* cámara: gira alrededor de un punto y se acerca de verdad, así lo cercano crece y lo lejano se pierde */
const cam = { yaw: .5, pitch: .28, d: 2000, x: 0, y: 0, z: 0 };
let vuelo = null, mudanza = 0, girando = !quieto, inercia = [0, 0], pendiente = false, ultimo = 0, foco = null, sobre = null, cy, sy, cp, sp, F, ox, oy, cerca = 1, lejos = 1;
const suave = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
let bordes = [0, 0], techo = 0, piso = 72, barra = 72, mango = 0, avance = .12; // lo que ocupan la guía, la ficha, el encabezado y los controles, según mapa.css; avance es cuánto se acerca cada cuadro a su nuevo encuadre
function medir() {
  mide = null;
  const P = $('#panel'), f = P.offsetWidth; barra = piso = 72; techo = document.querySelector('.site-header').offsetHeight; bordes = [$('#guia').offsetWidth, f]; if (!chico()) return;
  // en el celular la ficha es una hoja que sube desde los controles o, acostado, una columna al costado
  const abajo = f >= ancho(), v = $('#vista'); techo = Math.max(techo, v.offsetTop + v.offsetHeight); bordes = [0, abajo ? 0 : f]; barra = piso = $('#zoom').offsetHeight; if (abajo) piso = alto() - techo - P.firstElementChild.offsetTop;
}
const altura = () => alto() - techo - piso - mango, fondo = () => chico() ? alto() - piso : alto();
const libre = () => { const [i, d] = bordes; return [i, ancho() - i - d]; };
const foc = () => Math.min(altura(), libre()[1]) * 1.05;
const entra = r => { const m = Math.min(altura(), libre()[1]) / 2 * .97; return r * Math.sqrt(1 + (foc() / m) ** 2) * .95; };
// La lente separa las piezas según la forma del espacio libre: a lo ancho en la compu, a lo alto en el celular. Mueve posiciones, no estira objetos,
// y se apaga al acercarse. LENTE_MAX es cuánto puede separar como mucho.
const LENTE_MAX = 1.8; let lente = null;
function apuntar() {
  const a = libre()[1] / altura(), u = Math.max(0, Math.min(1, (cam.d / entra(R) - .4) / .55)), s = 1 + (Math.max(1, Math.min(LENTE_MAX, Math.max(a, 1 / a) * (chico() ? 1.12 : .97))) - 1) * u * u * (3 - 2 * u), va = a > 1 ? [s, 1] : [1, s];
  lente = !lente || quieto ? va : lente.map((v, i) => v + (va[i] - v) * avance); if (lente.some((v, i) => Math.abs(v - va[i]) > .002)) pedir();
}
// de: la proyección de la pieza a la que pertenece un punto; así las etiquetas acompañan a su objeto sin separarse de él
function proyectar(x, y, z, de) {
  x -= cam.x; y -= cam.y; z -= cam.z;
  const x1 = x * cy + z * sy, z1 = z * cy - x * sy, y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp, h = cam.d + z2, k = h > 40 ? F / h : 0;
  const lx = de ? de.lx : x1 * k * (lente[0] - 1), ly = de ? de.ly : y2 * k * (lente[1] - 1);
  return { x: ox + x1 * k + lx, y: oy + y2 * k + ly, k, h, lx, ly };
}
const niebla = h => { const t = Math.max(0, Math.min(1, (h - cerca) / (lejos - cerca))); return 1 - .86 * Math.pow(t, .8); };
const TINTA = Object.fromEntries(CATEGORIAS.map(c => [c.id, `rgb(${COLOR[c.id]})`]));
const color = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;

// Entrada: la luz de la portada (onda.js) nace en el centro, por debajo del esquema, y se abre hacia los bordes; el esquema aparece por donde ya pasó, mientras gira y se acerca; cada objeto se funde cuando llega su imagen. En el celular va sin la luz, que lo traba: el esquema se funde entero
const ENTRA = 2300, GIRO = .55; let entrada = null; // { ms: avance, luz: lámina o null, x, y, radio }
function entrar() { document.body.classList.add('entrando'); entrada = { ms: 0, luz: chico() ? null : crearAparicion(tela) }; const { d } = cam; cam.d *= 1.2; cam.yaw += GIRO; volar({ d }, ENTRA); }
function terminarEntrada() { entrada?.luz?.quitar(); if (entrada) { lienzo.style.opacity = ''; document.body.classList.remove('entrando'); } entrada = null; }
function avanzarEntrada(dt) { // avanza por cuadro y no por reloj: si la carga traba un momento, la luz sigue desde donde estaba
  const falta = 1 - entrada.ms / ENTRA; entrada.ms += entrada.luz ? Math.min(dt, 34) : dt; const u = entrada.ms / ENTRA;
  if (!dedos.size) cam.yaw -= GIRO * (falta ** 3 - Math.max(0, 1 - u) ** 3); // se suma al giro de siempre y se apaga de a poco, así no se frena al terminar
  if (u >= 1) return terminarEntrada();
  if (!entrada.luz) { lienzo.style.opacity = Math.min(1, u * 3); return; }
  const H = alto(), s = u * (.55 + .45 * u * (2 - u)), W = ancho(), a = chico() ? .13 : .17, [izq, util] = libre(), x = ox ?? izq + util / 2, y = oy ?? techo + altura() / 2, lejos = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)); // en el primer cuadro todavía no hay centro calculado
  // el radio arranca negativo: la luz crece desde un punto en vez de encenderse
  Object.assign(entrada, { W, H, x, y, ancho: a, radio: -H * a * 1.6 + s * (lejos + H * a * 4.1), borde: chico() ? 1 : 0 });
}
const aparecio = n => !entrada?.luz || Math.hypot(n.q.x - entrada.x, n.q.y - entrada.y) < entrada.radio - entrada.H * .06;
const asoma = (n, t) => { if (quieto) return 1; n.llega ??= t; return 1 - (1 - Math.min(1, (t - n.llega) / 450)) ** 3; };
function volar(a, dur = 1100) {
  if (a.yaw != null) a.yaw = cam.yaw + Math.atan2(Math.sin(a.yaw - cam.yaw), Math.cos(a.yaw - cam.yaw));
  inercia = [0, 0]; if (quieto) Object.assign(cam, a); else vuelo = { t0: performance.now(), dur, de: { ...cam }, a }; pedir();
}
// La vista general arranca del lado donde están los proyectos más importantes.
function frente() { const c = [0, 1, 2].map(i => nodos.reduce((s, n) => s + n.a[i] * (n.t || 0) ** 2, 0)); return { yaw: Math.atan2(c[0], -c[2]) + .25, pitch: .22 }; }
// En el celular el esquema entra justo de alto: se centra por sus extremos, que no están a la misma distancia del medio
function centro() { if (!chico()) return 0; const ps = nodos.filter(n => n.tipo === 'p'); return (Math.min(...ps.map(n => n.a[1] - n.r)) + Math.max(...ps.map(n => n.a[1] + n.r))) / 2; }
function encuadrar() {
  if (!foco) return volar({ x: 0, y: centro(), z: 0, d: entra(R), ...frente() });
  const ns = nodos.filter(n => foco.has(n.id)), m = [0, 1, 2].map(i => ns.reduce((s, n) => s + n.a[i], 0) / ns.length), yo = sel.tipo === 'p' && ns.find(n => n.id === sel.id), c = yo ? yo.a.slice(0, 3) : m;
  // un proyecto se mira de cerca, con los nombres de sus puntos; un grupo o un hilo, entero
  const r = yo ? yo.r * (chico() && libro(yo.id) ? 1 : 1.45) : Math.max(110, ...ns.map(n => largo(n.a[0] - c[0], n.a[1] - c[1], n.a[2] - c[2]) + (n.tipo === 'p' ? n.r : 0))), l = largo(...c);
  volar({ x: c[0], y: c[1], z: c[2], d: Math.min(entra(R), entra(r)), ...(l > 80 ? { yaw: Math.atan2(c[0], -c[2]), pitch: Math.max(-.7, Math.min(.7, Math.asin(-c[1] / l) * .6)) } : {}) });
}
function mudar(t) { const s = suave(t); for (const n of nodos) { const v = n.de.map((d, i) => d + (n.a[i] - d) * s); [n.x, n.y, n.z] = v; n.c = v.slice(3); } }

/* onda: al elegir algo sale de ahí un frente de luz (onda.js) y cada pieza cambia recién cuando la alcanza: lo relacionado queda encendido y el resto se apaga. En el celular no hay onda y el cambio es un fundido */
let luzOnda, onda = null; const DURA = 1500, prepararOnda = () => chico() ? null : luzOnda ??= crearOnda(tela); if (!quieto) setTimeout(prepararOnda, 4000);
function lanzar() { terminarEntrada(); onda = !quieto && prepararOnda() && sel && nodos[0].q ? { t0: performance.now(), n: nodos.find(n => n.id === sel.id), r: 0 } : null; if (!onda) luzOnda?.apagar(); }
function avanzarOnda(t) {
  const u = Math.max(0, (t - onda.t0) / DURA); if (u >= 1) { onda = null; return; }
  const q = onda.n?.q, W = ancho(), H = alto(), [izq, util] = libre(); onda.z = [izq, izq + util, techo]; onda.trazos = {}; [onda.x, onda.y] = q?.k ? [q.x, q.y] : [ox, oy]; onda.w = Math.max(70, Math.min(W, H) * .15);
  onda.r = (Math.hypot(Math.max(onda.x - izq, izq + util - onda.x), Math.max(onda.y - techo, H - onda.y)) + onda.w) * (.35 * u + .65 * u * u); onda.f = Math.min(1, u / .12) * Math.min(1, (1 - u) / .35);
}
// Cuánta luz hay en un punto, de 0 a 1, y el trazo que ilumina una línea solo donde pasa el frente, con el color de la portada según su lugar en la pantalla
const luzEn = (x, y) => { if (!onda) return 0; const d = (Math.hypot(x - onda.x, y - onda.y) - onda.r) / (onda.w * 1.1); return Math.exp(-d * d * 1.35) * onda.f; };
const COBALTO = [58, 104, 255], CIAN = [0, 178, 255], VERDE = [52, 224, 150], mezcla = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function tono(x) { const u = (x - onda.z[0]) / (onda.z[1] - onda.z[0]); return u < .5 ? mezcla(CIAN, COBALTO, Math.max(0, u) * 2) : u < .78 ? mezcla(COBALTO, VERDE, (u - .5) / .28) : mezcla(VERDE, CIAN, Math.min(1, (u - .78) / .22)); }
function iluminar(x, fuerza, grosor) { // vuelve a trazar el camino actual
  const k = Math.round(x / 60) + '|' + fuerza; let g = onda.trazos[k];
  if (!g) { const c = tono(x), a = Math.max(0, onda.r - onda.w * 2.2), b = onda.r + onda.w * 1.1; g = onda.trazos[k] = cx.createRadialGradient(onda.x, onda.y, a, onda.x, onda.y, b); for (const [p, v] of [[0, 0], [.25, .35], [.6, 1], [.72, 1], [.85, .6], [1, 0]]) g.addColorStop(p, color(p > .6 && p < .8 ? mezcla(c, [255, 255, 255], .7) : mezcla(c, [255, 255, 255], .2), v * fuerza * onda.f)); }
  cx.strokeStyle = g; cx.lineWidth = grosor; cx.stroke();
}
const alcanzo = n => !onda || !n.q.k || Math.hypot(n.q.x - onda.x, n.q.y - onda.y) < onda.r;

// El fondo de cruces acompaña al mouse, o al dedo mientras toca
const trama = crearTrama(tela);
if (trama && !quieto) {
  const seguir = e => { const b = lienzo.getBoundingClientRect(); trama.seguir(e.clientX - b.left, e.clientY - b.top); pedir(); }, soltar = () => { trama.soltar(); pedir(); };
  addEventListener('pointermove', seguir, { passive: true }); document.documentElement.addEventListener('pointerleave', soltar);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (e.pointerType !== 'mouse') soltar(); });
}
function pedir() { if (!pendiente) { pendiente = true; requestAnimationFrame(cuadro); } }
function cuadro(t) {
  pendiente = false; mide = null; const dt = Math.min(50, t - ultimo); ultimo = t; let sigue = false; if (lentos != null && lentos <= 40) lentos = dt > 34 ? lentos + 1 : Math.max(0, lentos - .5);
  if (mudanza) { const u = Math.max(0, Math.min(1, (t - mudanza) / 1400)); mudar(u); if (u < 1) sigue = true; else mudanza = 0; }
  if (vuelo) { const u = Math.max(0, Math.min(1, (t - vuelo.t0) / vuelo.dur)), s = suave(u); for (const e in vuelo.a) cam[e] = vuelo.de[e] + (vuelo.a[e] - vuelo.de[e]) * s; if (u < 1) sigue = true; else vuelo = null; }
  if (!dedos.size) {
    if (Math.abs(inercia[0]) + Math.abs(inercia[1]) > .00002) { cam.yaw += inercia[0] * dt; cam.pitch = tope(cam.pitch + inercia[1] * dt); const e = Math.exp(-dt / 320); inercia = inercia.map(v => v * e); sigue = true; }
    if (girando && !sel && !sobre && (!vuelo || entrada)) { cam.yaw -= dt * .00009; sigue = true; } else if (girando && !sel) sigue = sigue || !!vuelo;
  }
  if (entrada) { avanzarEntrada(dt); sigue = true; }
  const s = avance = quieto ? 1 : 1 - Math.exp(-dt / 130);
  const luz = sobre && !sel ? vecinos(sobre) : foco;
  if (onda) { avanzarOnda(t); sigue = true; }
  for (const n of nodos) { if (!alcanzo(n)) continue; const a = !luz || luz.has(n.id) ? 1 : .07; if (Math.abs(a - n.v) > .01) { n.v += (a - n.v) * s; sigue = true; } else n.v = a; }
  if (hojear(dt)) sigue = true;
  dibujar(luz); if (entrada?.luz && !entrada.luz.pintar(entrada)) terminarEntrada();
  const entero = alto() - techo - barra; // la trama no se achica cuando sube la ficha
  if (trama?.pintar({ W: ancho(), H: alto(), dt, ovalo: [libre()[0] + libre()[1] / 2, techo + entero / 2, libre()[1] * .52, entero * .54], abierto: entrada?.luz && [entrada.x, entrada.y, entrada.radio] })) sigue = true;
  if (onda) luzOnda.pintar({ W: ancho(), H: alto(), x: onda.x, y: onda.y, radio: onda.r, ancho: onda.w, fuerza: onda.f, zona: onda.z }); else luzOnda?.apagar(); ubicarHojas(); if (sigue && !document.hidden) pedir();
}

/* editoriales: al elegir uno, o al acercarse, se hojea entero, de la tapa a la contratapa */
// Por libro: pos son las páginas a la vista (con la hoja en el aire como fracción), meta las que busca y frente cuánto mira al lector. Van de a
// dos, arriba y abajo: en un libro común son iguales y en uno cortado en mitades cada una va por su lado, salvo en las hojas enteras.
// abiertos son los insertos pasados en cada doble; voltea, el libro cerrado dándose vuelta de la tapa a la contratapa o al revés.
const hojas = {}; let lector = null;
const libro = id => objetos?.libro(id), nada = L => Object.fromEntries(Object.entries(L.giros).map(([i, g]) => [i, g.map(() => 0)])), estado = id => hojas[id] ??= { pos: [...libro(id).reposo], meta: [...libro(id).reposo], frente: 0, abiertos: nada(libro(id)), asoma: -1, voltea: null };
function elegirLector() {
  if (sel) return sel.tipo === 'p' && libro(sel.id) ? sel.id : null;
  let id = null, mejor = Math.min(ancho(), alto()) * .45; // sin elegir nada, el libro cercano al centro
  for (const n of nodos) if (n.tipo === 'p' && n.q?.k && n.foto * n.q.k > 150 && libro(n.id)) { const d = Math.hypot(n.q.x - ox, n.q.y - oy); if (d < mejor) { mejor = d; id = n.id; } }
  return id;
}
// A qué páginas lleva pasar una hoja (d: 1 o -1) de la mitad k; null si no se puede
function destino(id, d, k = 0) {
  const L = libro(id), m = estado(id).meta, F = L.fines;
  if (!F) { const v = m[0] + d; return v < -1 || v > L.total ? null : [v, v]; }
  const v = m[k] + d, sueltas = m[0] >= 1 && m[0] <= F[0];
  if (sueltas && v >= 1 && v <= F[k]) return k ? [m[0], v] : [v, m[1]];
  if (sueltas && !m.every((x, i) => x === (d < 0 ? 1 : F[i]))) return null; // una hoja entera espera a la otra mitad
  return m[0] + d < -1 || m[0] + d > F[0] + 2 ? null : m.map(x => x + d);
}
// Una hoja lleva casi un segundo, y el doble si antes hay que plegar un desplegable; con muchas por delante, se apura
function andar(L, v, hasta, dt) {
  const falta = hasta - v; if (!falta) return v;
  const paso = quieto ? 1e3 : dt / 850 * Math.max(1, Math.abs(falta) * .9) * (L.doble(falta > 0 ? Math.floor(v) : Math.ceil(v) - 1) ? .5 : 1);
  return Math.abs(falta) <= paso + 1e-6 ? hasta : v + Math.sign(falta) * paso;
}
const rumbo = e => e.voltea ? e.voltea.desde : e.meta;
function avanzar(L, e, dt) {
  const { pos } = e, meta = rumbo(e);
  const F = L.fines; if (!F) return pos.fill(andar(L, pos[0], meta[0], dt));
  const juntas = v => { pos[0] = v; pos[1] = v > F[0] ? v - F[0] + F[1] : v; };
  if (pos[0] < 1) juntas(andar(L, pos[0], Math.min(1, meta[0]), dt));
  else if (pos[0] > F[0]) juntas(andar(L, pos[0], Math.max(F[0], meta[0]), dt));
  else {
    const van = meta.map((m, k) => Math.max(1, Math.min(F[k], m)));
    if (pos.some((p, k) => p !== van[k])) pos.forEach((p, k) => { pos[k] = andar(L, p, van[k], dt); }); else juntas(andar(L, pos[0], meta[0], dt));
  }
}
const vuelta = u => u < .5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2;
function colocar(L, { pos, voltea: v }) { L.mover(...pos.map(p => { const i = Math.floor(p), u = p - i; return i + (L.doble(i) ? (u < .5 ? vuelta(2 * u) / 2 : .5 + vuelta(2 * u - 1) / 2) : vuelta(u)); })); if (v?.u) L.voltear(v.desde[0] < 0 ? vuelta(v.u) : 1 - vuelta(v.u)); }
// Lleva cada inserto a su lugar; para pasar la hoja, primero se cierran. Devuelve si alguno todavía se mueve.
function mecer(L, e, dt) {
  const i = e.pos[0], G = L.giros[i], hoja = L.cosido(i), quieta = i === rumbo(e)[0]; let sigue = false;
  G?.forEach((u, k) => {
    const va = hoja ? e.abiertos[i][k] : quieta ? e.abiertos[i][k] || (e.asoma === k && !quieto ? .2 : 0) : 0; if (u === va) return;
    const paso = quieto ? 1 : dt / (hoja ? 850 : quieta ? 750 : 260), v = G[k] = u < va ? Math.min(va, u + paso) : Math.max(va, u - paso); L.insertos[i][k]?.poner(vuelta(v)); sigue = true;
  });
  return sigue;
}
function mover(L, e, dt) { // un paso: insertos, después hojas y, si toca, la vuelta del libro cerrado
  if (mecer(L, e, dt)) return true; const v = e.voltea;
  if (v && e.pos.every((p, k) => p === v.desde[k])) { v.u = quieto ? 1 : Math.min(1, v.u + dt / 900); if (v.u === 1) { e.pos = [...v.hasta]; e.voltea = null; } return true; }
  if (e.pos.every((p, k) => p === e.meta[k]) && !v) return false; avanzar(L, e, dt); return true;
}
function hojear(dt) {
  const id = elegirLector(); let sigue = false;
  if (id !== lector) {
    if (lector) { const e = estado(lector), L = libro(lector); e.meta = [...L.reposo]; e.abiertos = nada(L); e.asoma = -1; if (e.voltea) { e.pos = [...(e.voltea.u < .5 ? e.voltea.desde : e.voltea.hasta)]; e.voltea = null; } for (const i in L.giros) if (+i !== e.pos[0]) L.giros[i].fill(0); L.aligerar(); }
    lector = id; if (id) { const e = estado(id); const L = libro(id), i = Math.max(0, e.meta[0]); L.leer(i, () => lector === id).then(() => { e.listo = true; if (lector === id && e.meta[0] < 0) e.meta = [0, 0]; pedir(); }).catch(() => {}); } // el que descansa cerrado se abre
  }
  for (const k in hojas) {
    const e = hojas[k], f = k === lector ? 1 : 0;
    if (Math.abs(f - e.frente) > .003) { e.frente += (f - e.frente) * (quieto ? 1 : 1 - Math.exp(-dt / 260)); sigue = true; } else e.frente = f;
    while (mover(libro(k), e, dt)) { colocar(libro(k), e); sigue = true; if (!quieto) break; }
  }
  return sigue;
}
// Cerrado, se puede seguir de largo: de la contratapa a la tapa y al revés, dando vuelta el libro.
const fin = L => L.fines ? L.fines[0] + 2 : L.total, punta = (id, d) => estado(id).meta[0] === (d < 0 ? -1 : fin(libro(id)));
function darVuelta(L, e, d) {
  const v = e.voltea, hasta = d > 0 ? [-1, -1] : L.fines ? L.fines.map(x => x + 2) : [L.total, L.total];
  if (!v) e.voltea = { desde: e.meta, hasta, u: 0 }; else if (v.u) { e.voltea = { desde: v.hasta, hasta: v.desde, u: 1 - v.u }; e.pos = [...v.hasta]; } else e.voltea = null; // se arrepintió a mitad de camino
  return hasta;
}
function pasar(d, k) { // un inserto cosido al lomo se pasa antes que la página; si la que sigue no llegó, se la espera
  const e = lector && estado(lector), L = lector && libro(lector); if (!e?.listo) return; const i = e.meta[0], va = d > 0 ? 1 : 0; pedir();
  if (L.cosido(i) && e.abiertos[i][0] !== va) { e.abiertos[i][0] = va; return; }
  const va2 = destino(lector, d, k), id = lector; if (va2 && !L.lista(va2[0])) { if (!e.espera) { e.espera = true; L.preparar(va2[0]).then(() => { e.espera = false; if (lector === id) pasar(d, k); }, () => { e.espera = false; }); } return; }
  const m = va2 || (punta(lector, d) ? darVuelta(L, e, d) : null); if (!m) return; const j = m[0]; L.aligerar(j);
  if (!L.cosido(i)) e.abiertos[i]?.fill(0);
  if (L.cosido(j)) { e.abiertos[j][0] = 1 - va; if (e.pos[0] !== j) { L.giros[j][0] = 1 - va; } } // desde atrás ya está pasado
  e.meta = m;
}
// Al tocar el libro: la derecha avanza y la izquierda vuelve, en la mitad tocada. La tapa se abre desde cualquier lado. Un inserto se pasa solo.
const insertoEn = (x, y) => { const e = estado(lector), i = e.meta[0]; return e.pos[0] === i && !e.voltea ? objetos.insertoEn(lector, i, x, y) : -1; };
function tocarLibro(q, x, y) {
  const L = libro(lector), e = estado(lector), v = insertoEn(x, y); if (v >= 0) { const A = e.abiertos[e.meta[0]]; A[v] = +!A[v]; return pedir(); }
  pasar(e.meta[0] < 0 || x >= q.x ? 1 : -1, L.partido && y > q.y ? 1 : 0);
}
function ubicarHojas() {
  const c = $('#hojas'), n = lector && nodos.find(n => n.id === lector); c.hidden = !(n && n.q.k); const L = c.hidden ? null : libro(lector), m = chico() && L?.partido ? 48 : 0; if (m !== mango) { mango = m; pedir(); } if (!L) return; // en el celular, un libro partido se corre hacia arriba para que entre su segundo renglón de flechas
  const { meta, abiertos } = estado(lector); c.classList.toggle('partido', L.partido);
  const A = abiertos[meta[0]], b = $('#insertos'); b.hidden = !A || L.cosido(meta[0]); if (!b.hidden) { const t = tr(A.some(x => !x) ? 'Abrir insertos' : 'Cerrar insertos'); if (b.textContent !== t) b.textContent = t; }
  [...c.children].filter(f => f !== b).forEach((fila, k) => {
    fila.hidden = k && !L.partido; if (fila.hidden) return;
    const [, atras, txt, sigue] = fila.children, n = L.partido ? L.fines[k] + 2 : L.total, v = meta[k] < 0 ? tr('Tapa') : meta[k] >= n ? tr('Contratapa') : L.plegable ? tr(meta[k] ? 'Afiche' : 'Interior') : tr('{n} de {total}', { n: meta[k] + 1, total: n });
    if (txt.textContent !== v) txt.textContent = v; atras.disabled = !destino(lector, -1, k) && !punta(lector, -1); sigue.disabled = !destino(lector, 1, k) && !punta(lector, 1);
  });
  const [izq, util] = libre(), w = c.offsetWidth, s = n.foto * n.q.k, donde = `translate(${Math.max(izq + 8, Math.min(izq + util - w - 8, n.q.x - w / 2)).toFixed(1)}px,${Math.max(techo + 8, Math.min(alto() - (chico() ? piso + 14 : 64) - c.offsetHeight, n.q.y + s * .78)).toFixed(1)}px)`;
  if (donde !== c.dataset.donde) { c.style.transform = c.dataset.donde = donde; pedir(); } // un cuadro más, para que los nombres se corran del lugar nuevo
}
const tope = p => Math.max(-1.45, Math.min(1.45, p));

function dibujar(luz) {
  const W = ancho(), H = alto(), dpr = Math.min(2, devicePixelRatio || 1);
  if (tela.width !== Math.round(W * dpr) || tela.height !== Math.round(H * dpr)) { tela.width = Math.round(W * dpr); tela.height = Math.round(H * dpr); }
  cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
  const [izq, util] = libre(), ir = (v, meta) => { if (v == null || quieto || Math.abs(meta - v) < .5) return meta; pedir(); return v + (meta - v) * avance; };
  ox = ir(ox, izq + util / 2); oy = ir(oy, techo + altura() / 2); F = ir(F, foc()); cy = Math.cos(cam.yaw); sy = Math.sin(cam.yaw); cp = Math.cos(cam.pitch); sp = Math.sin(cam.pitch); apuntar();
  for (const n of nodos) n.q = proyectar(n.x, n.y, n.z);
  const tag = sel ? (sel.tipo === 't' ? sel.id : idx[sobre] ? sobre : null) : idx[sobre] ? sobre : null;
  const hs = nodos.map(n => n.q.h); cerca = Math.max(60, Math.min(...hs)); lejos = Math.max(cerca + 1, Math.max(...hs));
  const cosas = [];
  // conexiones: curvas que se abren hacia afuera del conjunto
  for (const l of lazos) {
    const { a, b } = l; if (!a.q.k || !b.q.k) continue;
    const e = l.propio ? 1.02 : 1.14, m = proyectar((a.x + b.x) / 2 * e, (a.y + b.y) / 2 * e, (a.z + b.z) / 2 * e); if (!m.k) continue;
    const suya = onda && luz?.has(a.id) && luz.has(b.id), viva = luz ? Math.min(a.v, b.v) : 1, f = niebla(m.h), junto = l.hermanas && luz && viva > .5, al = (l.propio ? .6 : junto ? .85 : l.hermanas ? .3 : .13) * f * viva;
    if (al < .008 && !onda) continue;
    cx.strokeStyle = color(l.hermanas ? CLARO : b.c, al); cx.lineWidth = Math.max(.5, Math.min(1.6, m.k * (l.propio ? 1.5 : junto ? 1.6 : .9)));
    cx.beginPath(); cx.moveTo(a.q.x, a.q.y); cx.quadraticCurveTo(2 * m.x - (a.q.x + b.q.x) / 2, 2 * m.y - (a.q.y + b.q.y) / 2, b.q.x, b.q.y); cx.stroke();
    if (onda) iluminar(m.x, suya ? 1 : l.propio ? .9 : .5, suya ? 2.6 : l.propio ? 1.7 : 1.1);
  }
  for (const o of puntos) { const { p } = o; o.q = proyectar(p.x + o.dx, p.y + o.dy, p.z + o.dz, p.q); if (o.q.k) cosas.push(o); }
  // una etiqueta encendida une todos sus puntos en su grupo o, si no tiene, en el centro de sus piezas
  eje = null; if (tag) {
    const os = puntos.filter(o => o.t.id === tag && o.q.k); let c = nodos.find(n => n.id === tag);
    if (!c && os.length > 1) { const m = ['x', 'y', 'z'].map(e => os.reduce((s, o) => s + o.p[e], 0) / os.length); c = eje = { id: tag, tipo: 't', nombre: idx[tag].nombre, jefe: true, v: 1, q: proyectar(...m), rp: 3 }; }
    if (c?.q.k) for (const o of os) { cx.strokeStyle = color(COLOR[o.t.cat], .75 * Math.max(.35, niebla(o.q.h))); cx.lineWidth = 1.1; cx.beginPath(); cx.moveTo(o.q.x, o.q.y); cx.lineTo(c.q.x, c.q.y); cx.stroke(); }
  }
  for (const n of nodos) if (n.q.k) cosas.push(n);
  cosas.sort((a, b) => b.q.h - a.q.h); visibles = cosas;
  const laminas = objetos ? objetos.pintar(nodos.filter(n => n.tipo === 'p' && n.q.k && n.v > .02).map(n => ({ id: n.id, x: n.q.x, y: n.q.y, ox: ox + n.q.lx, oy: oy + n.q.ly, h: n.q.h, r: n.foto * .92, rs: n.foto * .92 * n.q.k * (n.id === lector ? 1.5 : 1.12), frente: hojas[n.id]?.frente, siempre: n.id === lector, luz: Math.min(1.05, .2 + .45 * n.t + niebla(n.q.h)),
    giro: .5 * Math.sin(cam.yaw + n.foto * 7) - .5, inclina: cam.pitch * .45 })), { W, H, F, dpr: lentos > 40 ? 1 : dpr, turnos: !quieto && (chico() || lentos > 40) }) : {}; if (objetos?.falta) pedir();
  const hilo = o => { const v = o.p.v, al = (tag && tag !== o.t.id ? .3 : 1) * niebla(o.q.h) * v; if (al < .01) return; cx.globalAlpha = Math.min(1, al * .34); cx.strokeStyle = TINTA[o.t.cat]; cx.lineWidth = Math.max(.4, Math.min(1, o.q.k * .8)); cx.beginPath(); cx.moveTo(o.p.q.x, o.p.q.y); cx.lineTo(o.q.x, o.q.y); cx.stroke(); cx.globalAlpha = 1; if (onda) iluminar(o.q.x, o.p.id === sel?.id ? 1 : .6, o.p.id === sel?.id ? 1.6 : 1); };
  for (const o of cosas) if (o.p?.id === lector) hilo(o); // por detrás del libro que se está leyendo
  for (const o of cosas) {
    const q = o.q, f = niebla(q.h);
    if (o.p) { // una etiqueta, unida a su pieza
      const v = o.p.v, si = tag === o.t.id, al = (tag && !si ? .3 : 1) * f * v; if (al < .01) continue; const c = COLOR[o.t.cat]; if (o.p.id !== lector) hilo(o);
      o.rp = Math.max(1, Math.min(9, o.s * q.k * 1.25)) * (si ? 1.6 : 1); const pasa = luzEn(q.x, q.y); o.rp *= 1 + .7 * pasa; cx.globalAlpha = Math.min(1, al * 1.15 + pasa * .6); cx.fillStyle = si || pasa > .02 ? color(mezcla(c, [255, 255, 255], Math.max(si ? .35 : 0, pasa * .5)), 1) : TINTA[o.t.cat]; cx.beginPath(); cx.arc(q.x, q.y, o.rp, 0, 7); cx.fill(); cx.globalAlpha = 1;
    } else if (o.tipo === 't') {
      const r = Math.max(1, (4.5 + o.n * .2) * q.k); cx.fillStyle = color(o.c, f * o.v); cx.beginPath(); cx.arc(q.x, q.y, r, 0, 7); cx.fill(); o.rp = r;
    } else {
      const t = laminas[o.id], s = o.foto * q.k; const L = o.id === lector && libro(o.id), cw = L ? L.mide[0] * .92 * s : s * 1.24, ch = L ? L.mide[1] * .92 * s : cw; o.caja = [q.x - cw / 2, q.y - ch / 2, cw, ch];
      if (t) { const as = asoma(o, ultimo); if (as < 1) pedir(); cx.globalAlpha = o.v * as; cx.drawImage(objetos.lienzo, t.px, t.py, t.pw, t.ph, t.x, t.y, t.w, t.h); cx.globalAlpha = 1; continue; }
      if (objetos) continue; // todavía no llegó
      const i = foto(o.id); if (!i.naturalWidth) continue; const a = Math.sqrt(i.naturalWidth / i.naturalHeight), w = s * a, h = s / a; o.caja = [q.x - w / 2, q.y - h / 2, w, h];
      cx.fillStyle = '#0a0a0a'; cx.globalAlpha = Math.min(1, o.v * 1.5); cx.fillRect(...o.caja); cx.globalAlpha = o.v * Math.min(1, .16 + .4 * o.t + f); cx.drawImage(i, ...o.caja); cx.globalAlpha = 1;
    }
  }
  nombrar(luz, W, H);
}
let visibles = [], eje = null, lentos = null; // con muchos cuadros lentos, los objetos bajan de resolución; se cuenta desde que cargó todo, porque la carga es lenta en cualquier equipo
// Nombres: un solo tamaño, al lado de su punto y solo donde hay lugar.
const letreros = new Map();
function nombrar(luz, W, H) {
  const quiero = [...nodos.filter(n => n.tipo === 't' && n.q.k && aparecio(n) && sel?.tipo !== 'p' && (!luz || n.v > .5 && luz.has(n.id))), ...(eje?.q.k ? [eje] : []), ...(sel?.tipo === 'p' ? puntos.filter(o => o.p.id === sel.id && o.q.k) : [])].sort((a, b) => !!b.jefe - !!a.jefe || a.q.h - b.q.h), ocupado = [], van = new Set();
  const fotosQ = nodos.filter(n => n.caja && n.q.k && n.v > .5), izq = libre()[0], der = izq + libre()[1];
  const hoja = $('#hojas'), h0 = lector && !hoja.hidden && hoja.style.transform.match(/[\d.]+/g)?.map(Number), caja = (a, b, w) => h0 && a < h0[0] + hoja.offsetWidth + 6 && a + w + 6 > h0[0] && b < h0[1] + hoja.offsetHeight + 6 && b + 22 > h0[1]; // los nombres no pisan el control de páginas
  for (const n of quiero) {
    let e = letreros.get(n.id);
    if (!e) { e = document.createElement('span'); e.textContent = n.nombre; $('#nombres').append(e); letreros.set(n.id, e); e.w = e.offsetWidth; }
    const w = e.w, r = (n.rp || 3) + 7, { x, y } = n.q, lugares = [[x + r, y - 9], [x - r - w, y - 9], [x - w / 2, y + r - 2], [x - w / 2, y - r - 17]];
    const cabe = ([a, b], todo) => !caja(a, b, w) && a > izq + 4 && a + w < der - 4 && b > techo + 4 && b < fondo() - 22 && ![...ocupado, ...fotosQ.filter(f => todo !== 'texto' || f.q.h < n.q.h || f.id === lector).map(f => f.caja)].some(([c, d, u, v]) => a < c + u + 5 && a + w + 5 > c && b < d + v + 2 && b + 20 > d);
    let i = cabe(lugares[e.i ?? 0]) ? e.i ?? 0 : lugares.findIndex(l => cabe(l)); if (i < 0 && (n.jefe || sel)) i = lugares.findIndex(l => cabe(l, 'texto')); if (i < 0) continue;
    e.i = i; ocupado.push([...lugares[i], w, 18]); van.add(n.id);
    e.style.transform = `translate(${lugares[i][0].toFixed(1)}px,${lugares[i][1].toFixed(1)}px)`; e.style.opacity = Math.max(.45, Math.min(1, niebla(n.q.h) * 1.3)).toFixed(2);
  }
  for (const [id, e] of letreros) if (!van.has(id)) e.style.opacity = 0;
}

/* qué queda encendido */
function vecinos(id) {
  if (idx[id]) return new Set([id, ...idx[id].piezas]);
  return new Set([id, ...hermanas(id), claveTag(orden, etiquetas[id][orden][0])]);
}
function resaltar() {
  if (!sel) foco = null;
  else if (sel.tipo === 'g') foco = new Set(grupos.find(g => !g.tag)?.ps.map(p => p.id));
  else if (sel.tipo === 'h') foco = new Set(piezasDe(HILOS.find(h => h.id === sel.id)));
  else foco = vecinos(sel.id);
  pedir();
}

/* gestos: arrastrar gira, dos dedos o Mayús desplazan, rueda o pellizco acercan */
const dedos = new Map(); let movio = false, inicio = null, previo = 0;
const limitar = d => Math.max(140, Math.min(entra(R) * 1.8, d));
function desplazar(dx, dy) { const k = cam.d / F, a = -dx * k / lente[0], b = -dy * k / lente[1]; cam.x += a * cy + b * sp * sy; cam.y += b * cp; cam.z += a * sy - b * sp * cy; }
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
lienzo.addEventListener('click', e => { if (movio) return; if (document.body.classList.contains('guiando')) return guiar(false); const o = tocar(e); if (o && !o.p && o.id === lector && sel?.id === o.id) { const b = lienzo.getBoundingClientRect(); tocarLibro(o.q, e.clientX - b.left, e.clientY - b.top); } else if (o) elegir(o.p ? { tipo: 't', id: o.t.id } : { tipo: o.tipo, id: o.id }); else if (sel) elegir(null); });
function tocar(e) { // de adelante hacia atrás; un punto lleva a su etiqueta
  const b = lienzo.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, m = e.pointerType === 'touch' ? 14 : 6;
  for (let i = visibles.length; i--;) {
    const o = visibles[i], n = o.p || o; if (n.v < .3) continue;
    if (o.caja) { const c = o.caja; if (x >= c[0] && x <= c[0] + c[2] && y >= c[1] && y <= c[1] + c[3]) return o; }
    else if (Math.hypot(o.q.x - x, o.q.y - y) < Math.max(m, (o.rp || 0) + 3)) return o;
  }
}
function senalar(e) {
  const o = e && tocar(e), id = o ? (o.p ? o.t.id : o.id) : null; lienzo.classList.toggle('sobre', !!o); globo.style.opacity = o && !(o.id === lector && sel) ? 1 : 0;
  if (o && !(o.id === lector && sel)) { const b = lienzo.getBoundingClientRect(); globo.textContent = o.p ? `${o.nombre} (${cat[o.t.cat].nombre.toLowerCase()}), ${plural(o.t.piezas.length)}` : o.nombre; globo.style.transform = `translate(${Math.min(e.clientX - b.left + 14, ancho() - globo.offsetWidth - 8)}px,${Math.min(e.clientY - b.top + 16, alto() - globo.offsetHeight - 8)}px)`; }
  if (lector) { const b = lienzo.getBoundingClientRect(), a = o && !o.p && o.id === lector && sel?.id === lector ? insertoEn(e.clientX - b.left, e.clientY - b.top) : -1, l = estado(lector); if (l.asoma !== a) { l.asoma = a; pedir(); } }
  if (id !== sobre) { sobre = id; pedir(); }
}
lienzo.addEventListener('keydown', e => {
  const g = { ArrowLeft: [.12, 0], ArrowRight: [-.12, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12] }[e.key];
  if (g) { cam.yaw += g[0]; cam.pitch = tope(cam.pitch + g[1]); } else if (e.key === '+') cam.d = limitar(cam.d * .85); else if (e.key === '-') cam.d = limitar(cam.d * 1.18); else return;
  e.preventDefault(); vuelo = null; pedir();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) pedir(); });

/* ---------- guía y ficha ---------- */
const plural = n => tr(n === 1 ? '{n} pieza' : '{n} piezas', { n });
function guia() {
  $('#orden').innerHTML = CATEGORIAS.map(c => `<button type="button" data-orden="${c.id}" aria-pressed="${orden === c.id}"><i style="--c:${c.color}"></i><span>${c.nombre}</span></button>`).join('');
  $('#grupos').innerHTML = grupos.map(g => `<li><button type="button" ${g.tag ? `data-t="${esc(g.tag)}"` : 'data-g'} aria-pressed="${sel ? (g.tag ? sel.id === g.tag : sel.tipo === 'g') : false}"><span>${esc(g.nombre)}</span><em>${g.ps.length}</em></button></li>`).join('');
  $('#hilos').innerHTML = HILOS.map(h => `<li><button type="button" data-h="${h.id}" aria-pressed="${sel?.id === h.id}"><span>${esc(h.nombre)}</span><em>${piezasDe(h).length}</em></button></li>`).join('');
  $('#giro').textContent = tr(girando ? 'Pausar' : 'Girar');
}
// En el celular la guía es una hoja que se abre desde los controles
function guiar(si) { document.body.classList.toggle('guiando', si); $('#abrir').textContent = tr(si ? 'Cerrar' : 'Buscar'); if (si) $('#lista').scrollTop = 0; else if ($('#guia').contains(document.activeElement)) document.activeElement.blur(); }
function elegir(s, conservar) {
  if (s?.tipo === 't' && !idx[s.id]) s = null; if (s?.tipo === 'g' && !grupos.some(g => !g.tag)) s = null;
  sel = s; if (!conservar) editando = false; globo.style.opacity = 0; sobre = null; document.body.classList.toggle('elegido', !!sel);
  const f = document.activeElement?.closest?.('#guia button'), k = f && Object.entries(f.dataset)[0];
  history.replaceState(history.state, '', location.pathname + location.search + (sel?.tipo === 'p' ? '#' + sel.id : sel?.tipo === 'h' ? '#hilo-' + sel.id : ''));
  resaltar(); guia(); panel(); if (sel && chico()) guiar(false); if (!conservar) { lanzar(); encuadrar(); $('#panel').scrollTop = 0; }
  if (k) [...document.querySelectorAll('#guia button')].find(b => b.dataset[k[0]] === k[1])?.focus({ preventScroll: true });
}
const filaP = (id, extra) => `<li><button type="button" class="fila" data-p="${id}"><img src="${retrato(id)}" alt=""><span><b>${esc(pro[id].titulo)}</b><span>${esc(extra)}</span></span></button></li>`;
const separarOriginales = c => PIEZAS.flatMap(p => separar(p[c] || ''));
const hayCambios = () => Object.keys(cambios).length;
const botonesCambios = () => !hayCambios() ? '' : `<h3>Tus correcciones</h3><p class="nota">${hayCambios() === 1 ? '1 pieza corregida' : `${hayCambios()} piezas corregidas`}. Se guardan solo en este navegador; copialas para pasarlas a datos.js.</p>
  <div class="acciones" style="margin-top:0"><button type="button" data-copiar>Copiar correcciones</button><button type="button" data-original>Volver al original</button></div>`;
function panel() {
  const P = $('#panel').firstElementChild; P.parentNode.hidden = !sel; medir(); if (!sel) return;
  const v = '<button type="button" class="volver" data-nada>' + tr('Cerrar') + '</button>', lista = ids => `<ul>${ids.map(id => filaP(id, pro[id].parte || pro[id].anio)).join('')}</ul>`;
  if (sel.tipo === 'h') { const h = HILOS.find(x => x.id === sel.id); P.innerHTML = `${v}<p class="dato">${tr('Hilo')}, ${plural(piezasDe(h).length)}</p><h2>${esc(h.nombre)}</h2><p>${esc(h.texto)}</p>${lista(piezasDe(h))}`; }
  else if (sel.tipo === 'g') { const g = grupos.find(g => !g.tag); P.innerHTML = `${v}<p class="dato">${cat[orden].nombre}, ${plural(g.ps.length)}</p><h2>${tr('Sin especificar')}</h2>${lista(g.ps.map(p => p.id))}${botonesCambios()}`; }
  else if (sel.tipo === 't') { const t = idx[sel.id]; P.innerHTML = `${v}<p class="dato">${cat[t.cat].nombre}, ${plural(t.piezas.length)}</p><h2>${esc(t.nombre)}</h2>${lista(t.piezas)}`; }
  else {
    const p = pro[sel.id], e = etiquetas[p.id], ps = p.imagenes, con = hermanas(p.id);
    P.innerHTML = `${v}<img class="foto${sel.imagen == null ? ' propia' : ''}" src="${sel.imagen != null ? ps[sel.imagen] : retrato(p.id)}" alt="${esc(p.nombre)}">${p.anio ? `<p class="dato">${p.anio}</p>` : ''}<h2>${esc(p.titulo)}</h2>${p.parte ? `<p class="parte">${esc(p.parte)}</p>` : ''}<p>${esc(p.texto)}</p>
      <p><a class="text-link" href="${p.url}">${tr(p.enlace || 'Ver proyecto')}</a></p>${p.escena ? `<p><a class="text-link" href="${p.escena}" target="_blank" rel="noopener noreferrer">${tr('Ver escena en Spline')}</a></p>` : ''}` +
      (editando ? `<p>Tocá una etiqueta para ponerla o sacarla. La primera que elijas es la principal y define su grupo.</p>` + CATEGORIAS.map(c => {
          const todas = [...new Set([...Object.values(idx).filter(t => t.cat === c.id).map(t => t.nombre), ...separarOriginales(c.id)])].sort((a, b) => a.localeCompare(b, 'es'));
          return `<h3>${c.nombre}${e[c.id][0] ? `. Principal: ${esc(e[c.id][0])}` : ''}</h3><div class="chips editar">${todas.map(t => `<button type="button" aria-pressed="${e[c.id].includes(t)}" class="${e[c.id].includes(t) ? 'si' : ''}" data-pon="${esc(claveTag(c.id, t))}">${esc(t)}</button>`).join('')}</div>
            <form class="sumar" data-c="${c.id}"><input id="nueva-${c.id}" aria-label="Nueva etiqueta de ${c.nombre}" placeholder="Nueva etiqueta" maxlength="40"><button>Agregar</button></form>`;
        }).join('') + `<div class="acciones"><button type="button" data-editar>Listo</button></div>${botonesCambios()}`
      : (con.length ? `<h3>${tr('Del mismo proyecto')}</h3><ul>${con.map(id => `<li><button type="button" class="fila" data-p="${id}"><img src="${retrato(id)}" alt=""><span><b>${esc(pro[id].parte)}</b></span></button></li>`).join('')}</ul>` : '') +
        CATEGORIAS.filter(c => EDITA || e[c.id].length).map(c => `<h3>${c.nombre}</h3>` + (e[c.id].length ? `<div class="chips">${e[c.id].map(t => `<button type="button" data-t="${esc(claveTag(c.id, t))}">${esc(t)}</button>`).join('')}</div>` : '<p class="nota">Falta completar.</p>')).join('') +
        (ps.length > 1 ? `<h3>${tr('Imágenes')}</h3><div class="imagenes">${ps.map((u, i) => `<button type="button" data-imagen="${i}" aria-pressed="${sel.imagen === i}" aria-label="${tr('Imagen {n}', { n: i + 1 })}"><img src="${u}" alt="" loading="lazy"></button>`).join('')}</div>` : '') +
        `<h3>${tr('Las más afines')}</h3><ul>${parecidos(p.id).slice(0, 5).map(x => filaP(x.id, (pro[x.id].parte ? pro[x.id].parte + '. ' : '') + x.ts.slice(0, 3).map(t => t.nombre).join(', '))).join('')}</ul>${EDITA ? '<div class="acciones"><button type="button" data-editar>Corregir etiquetas</button></div>' : ''}`);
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
  else if (d.imagen) { elegir({ ...sel, imagen: +d.imagen }, true); $('#panel').scrollTop = 0; $(`[data-imagen="${d.imagen}"]`)?.focus({ preventScroll: true }); }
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
    cambios = {}; etiquetas = originales(); try { localStorage.setItem(CLAVE, '{}'); } catch {}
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
for (const t of ['pointerdown', 'click', 'keydown']) $('#hojas').addEventListener(t, e => e.stopPropagation());
$('#hojas').addEventListener('click', e => { const b = e.target.closest('button'); if (b?.id === 'insertos') { const e = estado(lector), A = e.abiertos[e.meta[0]]; A.fill(A.some(x => !x) ? 1 : 0); return pedir(); } if (b) pasar(+b.dataset.paso, [...e.currentTarget.children].indexOf(b.parentNode)); });
$('#zoom').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'abrir') return guiar(!document.body.classList.contains('guiando'));
  if (b.id === 'giro') { girando = !girando; if (girando && sel) elegir(null); guia(); return pedir(); }
  +b.dataset.z ? volar({ d: limitar(cam.d * b.dataset.z) }, 300) : sel ? elegir(null) : encuadrar();
});
const buscar = () => {
  const v = $('#q').value.trim().toLowerCase(); if (!v) return false;
  const p = PIEZAS.find(x => x.nombre.toLowerCase() === v), t = Object.entries(idx).find(([, x]) => x.nombre.toLowerCase() === v);
  if (p) elegir({ tipo: 'p', id: p.id }); else if (t) elegir({ tipo: 't', id: t[0] });
  return !!(p || t);
};
// En el celular elegir cierra la guía: mientras se escribe no se elige solo, recién al tocar una sugerencia o al buscar
$('#q').addEventListener('input', e => { $('#estado').textContent = ''; if (!chico() || !/^(insert(Text|CompositionText)|delete)/.test(e.inputType || '')) buscar(); });
$('#buscar').addEventListener('submit', e => {
  e.preventDefault(); if (buscar()) return; const v = $('#q').value.trim().toLowerCase(); if (!v) return;
  const p = PIEZAS.find(x => x.nombre.toLowerCase().includes(v)), t = Object.entries(idx).find(([, x]) => x.nombre.toLowerCase().includes(v));
  if (p) elegir({ tipo: 'p', id: p.id }); else if (t) elegir({ tipo: 't', id: t[0] }); else $('#estado').textContent = tr('No hay piezas ni etiquetas con “{q}”.', { q: $('#q').value.trim() });
});
addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (document.body.classList.contains('guiando')) guiar(false); else if (sel) elegir(null); });
new ResizeObserver(() => { medir(); if (nodos.length) { ox = oy = F = lente = null; if (!foco && !vuelo) cam.d = entra(R); pedir(); } }).observe(lienzo);
document.fonts?.ready.then(() => { for (const e of letreros.values()) e.w = e.offsetWidth; pedir(); });

/* ---------- llegar y volver ---------- */
// La dirección guarda la pieza o el hilo, para compartirlos. Al salir se guarda además la vista completa, y se recupera al volver desde un proyecto.
const recordar = (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch {} }, leido = k => { try { return sessionStorage.getItem(k); } catch { return null; } };
const deHash = () => { const h = decodeURIComponent(location.hash.slice(1)); return pro[h] ? { tipo: 'p', id: h } : HILOS.some(x => 'hilo-' + x.id === h) ? { tipo: 'h', id: h.slice(5) } : null; };
addEventListener('pagehide', () => { recordar('mapa:url', location.pathname + location.hash); recordar('mapa:vista', JSON.stringify({ orden, sel, girando, cam: { ...cam, ...vuelo?.a } })); });
addEventListener('hashchange', () => { const s = deHash(); if (s?.id !== sel?.id) elegir(s); });
const vuelve = leido('mapa:volver') || performance.getEntriesByType('navigation')[0]?.type === 'back_forward'; recordar('mapa:volver', null);
let antes = null; if (vuelve) try { antes = JSON.parse(leido('mapa:vista')); } catch {}
if (antes && cat[antes.orden]) orden = antes.orden;
indexar(); medir(); armar(); Object.assign(cam, frente(), { d: entra(R), y: centro() });
if (antes) { girando = antes.girando; if (antes.sel) elegir(antes.sel); vuelo = null; Object.assign(cam, antes.cam); guia(); pedir(); }
else if (deHash()) elegir(deHash());
else if (!quieto) entrar();
$('.mapa').classList.add('listo');
}
