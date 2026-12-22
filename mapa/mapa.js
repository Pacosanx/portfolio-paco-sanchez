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

/* ---------- mapa ---------- */
const svg = d3.select('#svg'), mundo = svg.append('g'), gL = mundo.append('g'), gN = mundo.append('g');
const zoom = d3.zoom().scaleExtent([.2, 4]).on('zoom', e => {
  mundo.attr('transform', e.transform); mundo.style('--k', e.transform.k); mundo.classed('lejos', e.transform.k < .62);
});
svg.call(zoom).on('dblclick.zoom', null).on('click', e => { if (e.target === svg.node()) elegir(null); });
const tam = {};
const medida = id => tam[id] || [78, 58];
const sim = d3.forceSimulation().stop();
const ancho = () => $('#lienzo').clientWidth || 800, alto = () => $('#lienzo').clientHeight || 600;

function armar() {
  const P = PROYECTOS.map(p => ({ id: p.id, tipo: 'p', nombre: p.nombre }));
  let T = []; lazos = [];
  if (vista === 'etiquetas') {
    T = Object.entries(idx).filter(([, t]) => capas.has(t.cat) && t.proyectos.length > 1)
      .map(([k, t]) => ({ id: k, tipo: 't', nombre: t.nombre, cat: t.cat, n: t.proyectos.length, r: 5 + 2.6 * Math.sqrt(t.proyectos.length) }));
    for (const t of T) for (const p of idx[t.id].proyectos) lazos.push({ source: p, target: t.id, color: cat[t.cat].color, g: 1.4 });
  } else {
    const vistos = new Map();
    for (const p of PROYECTOS) for (const x of parecidos(p.id).slice(0, 3)) {
      const k = [p.id, x.id].sort().join('|');
      if (!vistos.has(k)) vistos.set(k, { source: p.id, target: x.id, color: '#b8b8b8', v: x.v });
    }
    lazos = [...vistos.values()];
    const max = Math.max(1, ...lazos.map(l => l.v));
    for (const l of lazos) l.g = 1 + 6 * l.v / max;
  }
  nodos = [...T, ...P];
  for (const n of nodos) { const a = lugar.get(n.id); if (a) Object.assign(n, { x: a.x, y: a.y }); }
  const asp = Math.min(1.9, Math.max(.6, ancho() / alto()));
  const muchos = nodos.length > 60;
  sim.nodes(nodos)
    .force('l', d3.forceLink(lazos).id(d => d.id).distance(vista === 'etiquetas' ? 92 : 150).strength(vista === 'etiquetas' ? .35 : .18))
    .force('q', d3.forceManyBody().strength(muchos ? -620 : -480).distanceMax(900))
    .force('c', d3.forceCollide(d => d.tipo === 'p' ? 62 : Math.max(34, d.nombre.length * 3.9)).iterations(3))
    .force('x', d3.forceX().strength(.075 / asp)).force('y', d3.forceY().strength(.075 * asp))
    .alpha(1).stop().tick(400);
  separarCajas();
  const conectados = new Set(lazos.flatMap(l => [l.source.id, l.target.id]));
  const sueltos = PROYECTOS.filter(p => !conectados.has(p.id));
  const eti = T.length;
  $('#estado').textContent = (vista === 'etiquetas' ? `${eti} etiquetas compartidas.` : 'Cada proyecto con los tres más afines.') +
    (sueltos.length ? ` Sin conexión en esta vista: ${sueltos.map(p => p.nombre).join(', ')}.` : '');
  dibujar();
}

// Separa nodos cuyos dibujos o nombres se pisan, con el tamaño que tendrán al encuadrar.
const lienzoTexto = document.createElement('canvas').getContext('2d');
function separarCajas() {
  const mide = (t, f) => { lienzoTexto.font = f; return lienzoTexto.measureText(t).width; };
  for (const n of nodos) n.tw = n.tipo === 'p' ? mide(n.nombre, '12px Inter,Arial') : mide(n.nombre, '500 14px Inter,Arial');
  for (let vuelta = 0; vuelta < 5; vuelta++) {
    const k = Math.max(.3, escala().k);
    for (const n of nodos) {
      const conNombre = n.tipo === 't' || k >= .62, [w, h] = n.tipo === 'p' ? medida(n.id) : [2 * n.r, 2 * n.r];
      n.bw = Math.max(w, conNombre ? n.tw / k : 0) / 2 + 5; n.arr = h / 2 + 4; n.aba = h / 2 + (conNombre ? 19 / k : 0) + 4;
    }
    for (let i = 0; i < 160; i++) {
      let choque = false;
      for (let a = 0; a < nodos.length; a++) for (let b = a + 1; b < nodos.length; b++) {
        const A = nodos[a], B = nodos[b], dx = B.x - A.x, ox = A.bw + B.bw - Math.abs(dx); if (ox <= 0) continue;
        const cy = (B.y + (B.aba - B.arr) / 2) - (A.y + (A.aba - A.arr) / 2), oy = (A.arr + A.aba + B.arr + B.aba) / 2 - Math.abs(cy); if (oy <= 0) continue;
        choque = true;
        if (oy * Math.min(2, ancho() / alto()) < ox) { const m = (cy < 0 ? -1 : 1) * (oy / 2 + .3) * .6; A.y -= m; B.y += m; }
        else { const m = (dx < 0 ? -1 : 1) * (ox / 2 + .3) * .6; A.x -= m; B.x += m; }
      }
      if (!choque) break;
    }
  }
}

function dibujar() {
  const dur = quieto || !lugar.size ? 0 : 650;
  const antes = d => lugar.get(d.id) || d;
  gL.selectAll('line').data(lazos, l => l.source.id + '>' + l.target.id).join(
    e => e.append('line').attr('class', 'lazo').attr('x1', l => antes(l.source).x).attr('y1', l => antes(l.source).y).attr('x2', l => antes(l.target).x).attr('y2', l => antes(l.target).y))
    .attr('stroke', l => l.color).attr('stroke-width', l => l.g)
    .transition().duration(dur).attr('x1', l => l.source.x).attr('y1', l => l.source.y).attr('x2', l => l.target.x).attr('y2', l => l.target.y);
  const g = gN.selectAll('g.nodo').data(nodos, d => d.id).join(e => {
    const n = e.append('g').attr('class', d => 'nodo ' + (d.tipo === 'p' ? 'pro' : 'tag')).attr('tabindex', 0).attr('role', 'button')
      .attr('transform', d => { const a = antes(d); return `translate(${a.x},${a.y})`; });
    n.filter(d => d.tipo === 'p').each(function (d) {
      const [w, h] = medida(d.id), s = d3.select(this);
      s.append('image').attr('href', `img/${d.id}.webp`).attr('x', -w / 2).attr('y', -h / 2).attr('width', w).attr('height', h);
      s.append('rect').attr('x', -w / 2).attr('y', -h / 2).attr('width', w).attr('height', h);
      s.append('text').attr('y', h / 2 + 4).attr('dy', '1em').text(d.nombre);
    });
    n.filter(d => d.tipo === 't').each(function () { const s = d3.select(this); s.append('circle'); s.append('text').attr('dy', '1em'); });
    n.on('click', (ev, d) => elegir({ tipo: d.tipo, id: d.id }))
      .on('keydown', (ev, d) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); elegir({ tipo: d.tipo, id: d.id }); } })
      .on('pointerenter', (ev, d) => { if (ev.pointerType === 'mouse' && !arrastrando) resaltar({ tipo: d.tipo, id: d.id }); })
      .on('pointerleave', () => { if (!arrastrando) resaltar(sel); });
    return n;
  });
  g.attr('aria-label', d => d.tipo === 'p' ? `Proyecto: ${d.nombre}` : `${cat[d.cat].nombre}: ${d.nombre}, ${d.n} proyectos`);
  g.filter(d => d.tipo === 't').each(function (d) {
    d3.select(this).select('circle').attr('r', d.r).attr('fill', cat[d.cat].color);
    d3.select(this).select('text').attr('y', d.r + 2).text(d.nombre);
  });
  g.call(d3.drag().clickDistance(5).on('start', () => { arrastrando = true; }).on('drag', (e, d) => { d.x = e.x; d.y = e.y; lugar.set(d.id, { x: d.x, y: d.y }); mover(); }).on('end', () => { arrastrando = false; }));
  g.transition().duration(dur).attr('transform', d => `translate(${d.x},${d.y})`);
  for (const n of nodos) lugar.set(n.id, { x: n.x, y: n.y });
  encuadrar(dur); resaltar(sel);
}
let arrastrando = false;
function mover() {
  gN.selectAll('g.nodo').interrupt().attr('transform', d => `translate(${d.x},${d.y})`);
  gL.selectAll('line').interrupt().attr('x1', l => l.source.x).attr('y1', l => l.source.y).attr('x2', l => l.target.x).attr('y2', l => l.target.y);
}
function escala() {
  const [x0, x1] = d3.extent(nodos, d => d.x), [y0, y1] = d3.extent(nodos, d => d.y), W = ancho(), H = alto();
  return { k: Math.min(1.25, W / (x1 - x0 + 150), (H - 60) / (y1 - y0 + 120)), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 + 8, W, H };
}
function encuadrar(dur = 400) {
  if (!nodos.length) return;
  const { k, cx, cy, W, H } = escala(), t = d3.zoomIdentity.translate(W / 2 - k * cx, (H - 50) / 2 - k * cy).scale(k);
  (dur && !quieto ? svg.transition().duration(dur) : svg).call(zoom.transform, t);
}
function resaltar(s) {
  const n = new Set(), par = l => [l.source.id, l.target.id];
  let vivo = () => false;
  if (s?.tipo === 'h') {
    const h = HILOS.find(x => x.id === s.id), set = new Set(h.proyectos);
    set.forEach(p => n.add(p));
    if (vista === 'etiquetas') {
      for (const [k, t] of Object.entries(idx)) if (t.proyectos.filter(p => set.has(p)).length > 1) n.add(k);
    }
    vivo = l => par(l).every(i => n.has(i));
  } else if (s) {
    n.add(s.id);
    if (s.tipo === 't') idx[s.id]?.proyectos.forEach(p => n.add(p));
    for (const l of lazos) if (par(l).includes(s.id)) par(l).forEach(i => n.add(i));
    vivo = l => s.tipo === 't' && vista === 'proyectos' ? par(l).every(i => n.has(i)) : par(l).includes(s.id);
  }
  mundo.classed('foco', !!s);
  gN.selectAll('g.nodo').classed('vivo', d => n.has(d.id)).classed('sel', d => s && d.id === s.id);
  gL.selectAll('line').classed('vivo', vivo);
}

/* ---------- selección y panel ---------- */
function elegir(s, conservarEdicion) {
  if (s?.tipo === 't' && !idx[s.id]) s = null;
  sel = s; if (!conservarEdicion) editando = false;
  if (s?.tipo === 't' && !capas.has(idx[s.id].cat)) { capas.add(idx[s.id].cat); controles(); armar(); }
  if (s?.tipo === 'h') { capas = new Set(HILOS.find(h => h.id === s.id).capas); controles(); armar(); }
  resaltar(sel); panel(); if (!conservarEdicion) $('#panel').scrollTop = 0;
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
    P.innerHTML = `<h2>Hilos entre proyectos</h2><p>Seis lecturas posibles que cruzan más de una categoría. También podés tocar cualquier nodo.</p>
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
  if (sel?.tipo === 'h' || (sel?.tipo === 't' && !capas.has(idx[sel.id].cat))) sel = null;
  controles(); $('#capas').scrollLeft = x; (c ? $(`[data-capa="${c}"]`) : $('[data-todas]')).focus({ preventScroll: true }); armar(); panel();
});
$('.vista').addEventListener('click', e => { const v = e.target.dataset.vista; if (v && v !== vista) { vista = v; controles(); armar(); } });
$('#zoom').addEventListener('click', e => { const z = +e.target.dataset.z; z ? svg.transition().duration(quieto ? 0 : 200).call(zoom.scaleBy, z) : encuadrar(); });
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
new ResizeObserver(() => { const w = ancho(); if (anchoPrevio && Math.abs(w - anchoPrevio) > 2) encuadrar(0); anchoPrevio = w; }).observe($('#lienzo'));

// Miniaturas con la proporción de cada pieza y la misma superficie
Promise.all(PROYECTOS.map(p => new Promise(r => { const i = new Image(); i.onload = () => { const a = i.width / i.height, s = 4700; tam[p.id] = [Math.sqrt(s * a), Math.sqrt(s / a)]; r(); }; i.onerror = r; i.src = `img/${p.id}.webp`; }))).then(() => {
  const h = window.claude?.hot;
  h?.snapshot?.(() => ({ capas: [...capas], vista, sel }));
  const iniciar = d => { if (d?.capas) { capas = new Set(d.capas.filter(c => cat[c])); if (!capas.size) capas.add('tema'); vista = d.vista; sel = d.sel; } indexar(); if (sel?.tipo === 't' && !idx[sel.id]) sel = null; controles(); armar(); panel(); };
  h?.ready ? h.ready(iniciar) : iniciar(h?.data);
});
}
