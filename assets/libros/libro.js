/* Visor de editoriales: un libro 3D que se hojea de la tapa a la contratapa. <book-viewer data-book='{…}'> lo escribe compose.mjs a partir
   del bloque «book» de content.json. El libro (hojas, solapas y tapas) viene del mapa de proyectos (mapa/objetos.js, en su rama).
   Sin WebGL 2 muestra las mismas páginas como imágenes. */
(() => {
  const t = (text, values = {}) => (window.portfolioText?.[text] ?? text).replace(/\{(\w+)\}/g, (match, name) => values[name] ?? match);
  const base = new URL('.', document.currentScript.src).href, version = new URL(document.currentScript.src).search;
  let motor; // three.js se descarga una sola vez, cuando el primer libro está por verse
  const cargarMotor = () => motor ??= new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = base + 'three.js' + version; s.onload = () => ok(window.THREE); s.onerror = () => { motor = null; no(new Error('three.js')); }; document.head.append(s);
  });
  const limitar = v => Math.max(0, Math.min(1, v)), vuelta = u => u < .5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2;

  /* Escena con un solo libro. foto(nombre) da la textura de una imagen ya cargada; w es el ancho de una página de alto 1. */
  function crearLibro(T, { total, solapas: SOLAPAS, lomo, w, foto }) {
    const n = 28, h = 1, nom = i => i < 0 ? 'tapa' : i >= total ? 'dorso' : `p${i}`;
    const liso = (color, roughness = .6) => new T.MeshStandardMaterial({ color, roughness });
    const malla = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); return o; };
    const caja = (a, b, c, m, ...p) => malla(new T.BoxGeometry(a, b, c), m, ...p);
    const grupo = (...os) => { const g = new T.Group(); g.add(...os); return g; };
    /* La imagen se achica en sRGB, como en el navegador, y recién después pasa a lineal: si no, el texto fino se aclara. */
    const pagina = (o = {}) => {
      const m = new T.MeshStandardMaterial({ map: foto('tapa'), color: new T.Color().setScalar(.8), roughness: 1, envMapIntensity: .7, ...o });
      m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 hoja = texture2D(map, vMapUv, -.6); diffuseColor *= vec4(mix(pow(hoja.rgb * .9478672986 + .0521327014, vec3(2.4)), hoja.rgb * .0773993808, vec3(lessThanEqual(hoja.rgb, vec3(.04045)))), hoja.a);'); };
      return m;
    };
    const perfil = x => .012 + .075 * (1 - Math.exp(-x * 11)) * (1 - .55 * x); // lomada de las hojas junto al lomo
    const abierto = new T.Group(), g = grupo(abierto);

    const lados = [-1, 1].map(lado => {
      const m = new T.Group(), taco = new T.Group(), mat = pagina(), geo = new T.PlaneGeometry(w, h, n, 6), p = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) { const u = uv.getX(i); p.setZ(i, perfil(lado > 0 ? u : 1 - u)); uv.setX(i, (lado > 0 ? .5 : 0) + u / 2); }
      geo.computeVertexNormals(); taco.add(malla(geo, mat, lado * w / 2));
      const v = [], ix = [], muro = pts => { const b = v.length / 3; pts.forEach(q => v.push(...q)); for (let i = 0; i < pts.length - 2; i += 2) ix.push(b + i, b + i + 1, b + i + 2, b + i + 1, b + i + 3, b + i + 2); }; // canto de las hojas
      for (const y of [-.5, .5]) muro([...Array(n + 1)].flatMap((_, i) => { const x = i / n; return [[lado * w * x, y, 0], [lado * w * x, y, perfil(x)]]; }));
      muro([[lado * w, -.5, 0], [lado * w, -.5, perfil(1)], [lado * w, .5, 0], [lado * w, .5, perfil(1)]]);
      const c = new T.BufferGeometry(); c.setAttribute('position', new T.BufferAttribute(new Float32Array(v), 3)); c.setIndex(ix); c.computeVertexNormals();
      taco.add(new T.Mesh(c, new T.MeshStandardMaterial({ color: '#8f8a80', roughness: 1, side: T.DoubleSide })));
      m.add(taco, caja(w + .02, h + .03, .014, liso(lomo), lado * (w / 2 + .008), 0, -.008)); abierto.add(m); return { lado, m, taco, mat };
    });

    /* Hoja suelta: cada columna de puntos sigue un arco. Sirve para las que giran sobre el lomo y para las solapas. */
    const suelta = donde => {
      const geo = new T.PlaneGeometry(1, 1, n, 6), uv = geo.attributes.uv, p = geo.attributes.position, us = Array.from({ length: p.count }, (_, i) => uv.getX(i)), vs = Array.from({ length: p.count }, (_, i) => 1 - uv.getY(i));
      const a = new T.Mesh(geo, pagina()), b = new T.Mesh(geo.clone(), pagina({ side: 1 })), ub = b.geometry.attributes.uv; b.geometry.setAttribute('position', p); b.geometry.setAttribute('normal', geo.attributes.normal);
      const o = grupo(a, b); a.frustumCulled = b.frustumCulled = false; donde.add(o);
      return { o, poner(fa, fb, ua, uv2, en, x0, sentido, e) { // ua y uv2: de qué parte de la imagen sale cada cara
        a.material.map = foto(fa); b.material.map = foto(fb); const xs = [0], hs = [0];
        for (let k = 1; k <= n; k++) { const q = en((k - .5) / n); xs[k] = xs[k - 1] + Math.cos(q) * w / n; hs[k] = hs[k - 1] + Math.sin(q) * w / n; }
        us.forEach((t0, k) => { const x = sentido > 0 ? t0 : 1 - t0, c = Math.round(x * n), q = en(x), d = e(x), y = vs[k]; p.setXYZ(k, x0 + sentido * (xs[c] - Math.sin(q) * d), .5 - y, hs[c] + Math.cos(q) * d); uv.setXY(k, ua[0] + (ua[1] - ua[0]) * x, 1 - y); ub.setXY(k, uv2[0] + (uv2[1] - uv2[0]) * x, 1 - y); });
        p.needsUpdate = uv.needsUpdate = ub.needsUpdate = true; geo.computeVertexNormals(); geo.attributes.normal.needsUpdate = true;
      } };
    };
    const aire = suelta(abierto), alas = Object.keys(SOLAPAS).length ? lados.map(l => suelta(l.m)) : [];

    const d = .085, tapa = pagina({ roughness: .55 }), dorso = pagina(), atras = malla(new T.PlaneGeometry(w, h), dorso, 0, 0, -d / 2 - .001); atras.rotation.y = Math.PI;
    const cerrado = grupo(caja(w - .02, h - .025, d - .02, liso('#e8e3d8', .95)), malla(new T.PlaneGeometry(w, h), tapa, 0, 0, d / 2 + .001), caja(w, h, .01, liso(lomo), 0, 0, d / 2 - .005), caja(w, h, .01, liso(lomo), 0, 0, -d / 2 + .005), atras, caja(.008, h, d, liso(lomo), -w / 2)); g.add(cerrado);

    const doble = i => i in SOLAPAS;
    /* mover(pos) lo deja en una doble página; la fracción es la hoja en el aire, -1 es la tapa y total, la contratapa. En un desplegable,
       llegar a su página abre las solapas; seguir de largo las cierra y recién ahí pasa la hoja. Devuelve cuánto está abierto y el ancho a la vista. */
    function mover(pos) {
      const a = limitar(Math.min(pos + 1, total - pos)), final = pos > total / 2, giro = .13 * a;
      cerrado.visible = a <= 0; abierto.visible = a > 0; if (a <= 0 && final) dorso.map = foto('dorso'); cerrado.rotation.y = final ? Math.PI : 0; abierto.position.x = (final ? 1 : -1) * w / 2 * (1 - a);
      if (a <= 0) return { a, final, ancho: w };
      const i = Math.floor(pos), u = pos - i; let izq = i, der = i, pasa = null, abre = null;
      if (!u) { if (doble(i)) abre = { k: i, u: 1 }; }
      else if (doble(i + 1)) { izq = der = i + 1; abre = { k: i + 1, u }; }
      else if (doble(i)) { if (u < .5) abre = { k: i, u: 1 - 2 * u }; else { izq = i - 1; der = i + 1; pasa = { de: i - 1, a: i + 1, u: 2 * u - 1 }; } }
      else { der = i + 1; pasa = { de: i, a: i + 1, u }; }
      const avance = limitar(pos / (total - 1)), zs = [avance, 1 - avance].map(q => .35 + .65 * limitar(q));
      lados.forEach((l, k) => { const j = k ? der : izq; l.m.rotation.y = -l.lado * giro; l.taco.scale.z = zs[k]; l.m.visible = j >= 0 && j < total; if (l.m.visible) l.mat.map = foto(nom(j)); });
      aire.o.visible = !!pasa; if (pasa) {
        const dura = pasa.de < 0 || pasa.a >= total, ang = giro + (Math.PI - 2 * giro) * pasa.u, curva = Math.sin(Math.PI * pasa.u) * (dura ? .15 : .95), z = zs[1] * (1 - pasa.u) + zs[0] * pasa.u, l = Math.cos(Math.PI * pasa.u);
        aire.poner(nom(pasa.de), nom(pasa.a), pasa.de < 0 ? [0, 1] : [.5, 1], pasa.a >= total ? [1, 0] : [.5, 0], x => ang + curva * (.55 - x), 0, 1, x => (perfil(x) * z + .004) * l + .002);
      }
      alas.forEach((s, k) => {
        const tipo = abre && SOLAPAS[abre.k]; s.o.visible = !!tipo && (tipo === 'ambas' || k === 1); if (!s.o.visible) return;
        const ang = Math.PI * abre.u, curva = Math.sin(ang) * .5, izquierda = !k; // bisagra en el borde de afuera; plegada, tapa la página
        s.poner(nom(abre.k - 1), `s${abre.k}`, izquierda ? [0, .5] : [1, .5], izquierda ? [.5, 0] : [.5, 1], x => ang + curva * (.5 - x), (izquierda ? -1 : 1) * w, izquierda ? 1 : -1, x => (perfil(1 - x) - perfil(1)) * zs[k] * Math.max(0, Math.cos(ang))); s.o.position.z = perfil(1) * zs[k] + .006;
      });
      let ancho = w * (1 + a);
      if (abre) { const e = vuelta(abre.u), ambas = SOLAPAS[abre.k] === 'ambas'; ancho += w * (ambas ? 2 : 1) * e; if (!ambas) abierto.position.x = -w / 2 * e; }
      return { a, final, ancho };
    }
    return { g, mover, doble };
  }

  class BookViewer extends HTMLElement {
    connectedCallback() {
      if (this.armado) return; this.armado = true;
      const b = this.libro = JSON.parse(this.dataset.book); b.foldouts ||= {}; this.pos = this.meta = -1; this.fotos = {};
      this.caratula = this.querySelector('img'); this.quieto = matchMedia('(prefers-reduced-motion: reduce)');
      this.escenario = this.querySelector('.book-stage');
      const barra = this.querySelector('.book-controls');
      const boton = (d, etiqueta) => { const e = document.createElement('button'); e.type = 'button'; e.className = 'book-step'; e.setAttribute('aria-label', t(etiqueta)); e.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${d < 0 ? 'M19 12H5m6-6-6 6 6 6' : 'M5 12h14m-6-6 6 6-6 6'}"/></svg>`; e.addEventListener('click', () => this.pasar(d)); return e; };
      this.antes = boton(-1, 'Página anterior'); this.sigue = boton(1, 'Página siguiente');
      this.texto = document.createElement('span'); this.texto.className = 'book-status'; this.texto.setAttribute('aria-live', 'polite');
      this.amplia = document.createElement('a'); this.amplia.className = 'text-link book-zoom'; this.amplia.dataset.imageViewerTrigger = ''; this.amplia.append(t('Ampliar página'), this.plana = new Image()); this.plana.hidden = true;
      barra.replaceChildren(this.antes, this.texto, this.sigue, this.amplia); barra.hidden = false;
      this.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); this.pasar(d); } });
      let x0 = null, y0 = 0, deslizo = false;
      this.escenario.addEventListener('pointerdown', e => { if (e.button) return; x0 = e.clientX; y0 = e.clientY; deslizo = false; });
      this.escenario.addEventListener('pointerup', e => { if (x0 === null) return; const dx = e.clientX - x0; if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(e.clientY - y0)) { deslizo = true; this.pasar(dx < 0 ? 1 : -1); } x0 = null; });
      this.escenario.addEventListener('pointercancel', () => { x0 = null; });
      this.escenario.addEventListener('click', e => { // la derecha avanza y la izquierda vuelve; cerrado, cualquier lado lo abre
        if (deslizo) { deslizo = false; return; } const r = this.escenario.getBoundingClientRect(), d = e.clientX < r.left + r.width / 2 ? -1 : 1; if (!this.pasar(d) && (this.meta < 0 || this.meta >= b.spreads)) this.pasar(-d);
      });
      this.contar();
      this.cerca = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { this.cerca.disconnect(); this.iniciar(); } }, { rootMargin: '600px' }); this.cerca.observe(this);
    }
    disconnectedCallback() {
      this.cerca?.disconnect(); this.medida?.disconnect(); cancelAnimationFrame(this.cuadro); this.cuadro = 0; this.fuera = true;
      if (this.r) { this.r.dispose(); this.r.forceContextLoss(); this.r = null; }
    }

    nombre(i) { return i < 0 ? 'tapa' : i >= this.libro.spreads ? 'dorso' : `p${i}`; }
    ruta(n) { return `${this.libro.source}/${n}.webp`; }
    /* Las imágenes que usa una doble página y las de al lado se cargan antes de llegar; las que quedan lejos se sueltan de la placa de video. */
    necesita(i) { const ns = [this.nombre(i)]; if (i in this.libro.foldouts) ns.push(`s${i}`, this.nombre(i - 1)); return ns; }
    cargar(n) {
      return (this.fotos[n] ??= (() => {
        const i = new Image(), f = { i }; f.lista = new Promise((ok, no) => { i.onload = () => (i.decode?.() ?? Promise.resolve()).catch(() => {}).then(ok); i.onerror = () => { delete this.fotos[n]; no(new Error(n)); }; }); i.src = this.ruta(n); return f;
      })()).lista;
    }
    foto(n) {
      const f = this.fotos[n] || this.fotos.tapa; if (!f.t) { f.t = new this.T.Texture(f.i); f.t.anisotropy = Math.min(16, this.r.capabilities.getMaxAnisotropy()); }
      if (!f.viva) { f.viva = true; f.t.needsUpdate = true; } return f.t;
    }
    alrededor() {
      const cerca = new Set(['tapa', 'dorso']); for (let i = Math.floor(this.pos) - 2; i <= Math.ceil(this.pos) + 2; i++) this.necesita(Math.max(-1, Math.min(this.libro.spreads, i))).forEach(n => cerca.add(n));
      for (const n in this.fotos) { const f = this.fotos[n]; if (f.viva && !cerca.has(n)) { f.t.dispose(); f.viva = false; } }
      if (this.usado) cerca.forEach(n => this.cargar(n).catch(() => {}));
    }

    async iniciar() {
      try {
        const [T] = await Promise.all([cargarMotor(), this.cargar('tapa')]); if (this.fuera) return;
        this.T = T; const r = this.r = new T.WebGLRenderer({ antialias: true, alpha: true }); r.toneMapping = T.NeutralToneMapping; r.setClearColor(0, 0);
        const s = this.escena = new T.Scene(), pm = new T.PMREMGenerator(r); s.environment = pm.fromScene(new T.RoomEnvironment(), .04).texture; s.environmentIntensity = .55; pm.dispose();
        for (const [i, x, y, z] of [[1.9, -3, 5, 6], [.5, 5, 2, 4]]) { const l = new T.DirectionalLight('#fff', i); l.position.set(x, y, z); s.add(l); }
        this.camara = new T.Camera(); const i = this.fotos.tapa.i;
        this.modelo = crearLibro(T, { total: this.libro.spreads, solapas: this.libro.foldouts, lomo: this.libro.spine || '#111111', w: i.naturalWidth / i.naturalHeight, foto: n => this.foto(n) }); s.add(this.modelo.g);
        const c = r.domElement; c.className = 'book-canvas'; c.setAttribute('aria-hidden', 'true');
        c.addEventListener('webglcontextlost', () => { if (!this.fuera) this.aPlano(); });
        this.escenario.append(c); this.medida = new ResizeObserver(() => this.medir()); this.medida.observe(this.escenario); this.medir(); this.classList.add('is-ready'); this.pedir();
      } catch { if (!this.fuera) this.aPlano(); }
    }
    aPlano() { this.r = null; this.medida?.disconnect(); this.escenario.querySelector('canvas')?.remove(); this.classList.remove('is-ready'); this.classList.add('is-flat'); this.pos = this.meta; this.contar(); }
    medir() {
      const { clientWidth: w, clientHeight: h } = this.escenario; if (!w || !h || !this.r) return;
      this.r.setPixelRatio(Math.min(2, devicePixelRatio)); const alto = Math.round(h * 1.5); this.r.setSize(w, alto, false); this.razon = w / h; // el lienzo sobra 25 % arriba y abajo: ahí sube la hoja al pasar
      this.dibujar();
    }
    dibujar() {
      if (!this.r) return; const p = this.pos, i = Math.floor(p), u = p - i, m = this.modelo, suave = i + (m.doble(i) ? (u < .5 ? vuelta(2 * u) / 2 : .5 + vuelta(2 * u - 1) / 2) : vuelta(u));
      const { a, final, ancho } = m.mover(suave), F = 7; // F: distancia focal; larga, para que la página se lea casi plana
      m.g.rotation.set(-.2 * a, (final ? -.3 : .3) * (1 - a), 0);
      const z = F * Math.max((ancho + .08) / (2 * .95) / this.razon, 1.08 / (2 * .95)) + .12, cerca = z * .4, lejos = z * 1.8, P = this.camara.projectionMatrix;
      m.g.position.set(0, 0, -z); P.set(F / this.razon, 0, 0, 0, 0, F / 1.5, 0, 0, 0, 0, -(lejos + cerca) / (lejos - cerca), -2 * lejos * cerca / (lejos - cerca), 0, 0, -1, 0); this.camara.projectionMatrixInverse.copy(P).invert();
      this.r.render(this.escena, this.camara);
    }

    pasar(d) {
      const v = this.meta + d; if (v < -1 || v > this.libro.spreads) return false;
      this.meta = v; this.usado = true; this.contar(); this.pedir(); return true;
    }
    contar() {
      const { spreads: n, foldouts, title } = this.libro, m = this.meta, texto = m < 0 ? t('Tapa') : m >= n ? t('Contratapa') : t('{n} de {total}', { n: m + 1, total: n });
      this.texto.textContent = texto; this.antes.disabled = m < 0; this.sigue.disabled = m >= n; this.escenario.classList.toggle('is-closed', m < 0 || m >= n);
      this.amplia.href = this.ruta(m in foldouts ? `a${m}` : this.nombre(m)); this.plana.alt = `${title}, ${texto}`;
      if (this.classList.contains('is-flat')) { this.caratula.src = this.amplia.href; this.caratula.alt = this.plana.alt; }
    }
    pedir() { if (this.r && !this.cuadro) { this.previo = 0; this.cuadro = requestAnimationFrame(a => this.paso(a)); } }
    /* Una hoja lleva casi un segundo, y el doble si antes hay que plegar un desplegable; con muchas por delante, se apura. */
    paso(ahora) {
      this.cuadro = 0; if (!this.r) return; const falta = this.meta - this.pos; if (!falta) { this.alrededor(); this.dibujar(); return; }
      const dt = this.previo ? Math.min(50, ahora - this.previo) : 16, d = Math.sign(falta), entero = Number.isInteger(this.pos), llega = d > 0 ? Math.floor(this.pos) + 1 : Math.ceil(this.pos) - 1; this.previo = ahora;
      const seguir = () => { this.cuadro = requestAnimationFrame(a => this.paso(a)); };
      if (entero) { // antes de levantar la hoja, la página que sigue tiene que estar cargada
        const faltan = [...this.necesita(this.quieto.matches ? this.meta : llega), ...this.necesita(this.pos)].filter(n => !this.fotos[n]?.ok);
        if (faltan.length) { this.cuadro = -1; Promise.all(faltan.map(n => this.cargar(n).then(() => { this.fotos[n].ok = true; }))).then(() => { this.cuadro = 0; this.previo = 0; if (!this.fuera) seguir(); }, () => { if (!this.fuera) this.aPlano(); }); return; }
        this.alrededor();
      }
      if (this.quieto.matches) this.pos = this.meta;
      else {
        const lento = this.modelo.doble(d > 0 ? Math.floor(this.pos) : Math.ceil(this.pos) - 1) ? .5 : 1, v = this.pos + d * dt / 850 * Math.max(1, Math.abs(falta) * .9) * lento;
        this.pos = d > 0 ? Math.min(v, llega) : Math.max(v, llega); if (Math.abs(this.pos - llega) < 1e-6) this.pos = llega;
      }
      this.dibujar(); if (this.pos !== this.meta) seguir(); else this.alrededor();
    }
  }
  customElements.define('book-viewer', BookViewer);
})();
