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

  /* Papel impreso. La imagen se achica en sRGB, como en el navegador, y recién después pasa a lineal: si no, el texto fino se aclara. */
  const crearPagina = (T, foto) => (o = {}) => {
    const m = new T.MeshStandardMaterial({ map: foto('tapa'), color: new T.Color().setScalar(.8), roughness: 1, envMapIntensity: .7, ...o });
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 hoja = texture2D(map, vMapUv, -.6); diffuseColor *= vec4(mix(pow(hoja.rgb * .9478672986 + .0521327014, vec3(2.4)), hoja.rgb * .0773993808, vec3(lessThanEqual(hoja.rgb, vec3(.04045)))), hoja.a);'); };
    return m;
  };

  /* Escena con un solo libro. foto(nombre) da la textura de una imagen ya cargada; w es el ancho de una página de alto 1. */
  /* Un inserto con el pliegue en el lomo va cosido con las hojas: es una hoja más chica, y se pasa antes que la página. */
  const cosido = lista => lista?.[0].fold === .5 && lista[0];

  function crearLibro(T, { total, solapas: SOLAPAS, insertos: INSERTOS, giros, cortes, lomo, tapas, mate, w, foto }) {
    const n = 28, h = 1, nom = i => i < 0 ? 'tapa' : i >= total ? 'dorso' : `p${i}`;
    /* La imagen de cada mitad de una doble; al pasar su inserto cosido, la derecha queda descubierta enseguida y la izquierda, tapada al final. */
    const cose = i => cosido(INSERTOS[i]) ? giros[i][0] : 0, nomIzq = i => cose(i) >= 1 ? `v${i}` : nom(i), nomDer = i => cose(i) > 0 ? `v${i}` : nom(i);
    const liso = (color, roughness = .6) => new T.MeshStandardMaterial({ color, roughness });
    const malla = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); return o; };
    const caja = (a, b, c, m, ...p) => malla(new T.BoxGeometry(a, b, c), m, ...p);
    const grupo = (...os) => { const g = new T.Group(); g.add(...os); return g; };
    const pagina = crearPagina(T, foto);
    const perfil = x => .012 + .075 * (1 - Math.exp(-x * 11)) * (1 - .55 * x); // lomada de las hojas junto al lomo
    const abierto = new T.Group(), g = grupo(abierto);

    /* Un bloque es el alto entero del libro o una de sus mitades, si tiene las hojas cortadas: v0 y v1 van de arriba (0) a abajo (1). */
    const bloque = (v0, v1) => {
    const alto = v1 - v0, cy = .5 - (v0 + v1) / 2, todo = new T.Group(); abierto.add(todo);
    const lados = [-1, 1].map(lado => {
      const m = new T.Group(), taco = new T.Group(), mat = pagina(), geo = new T.PlaneGeometry(w, alto, n, 6), p = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) { const u = uv.getX(i); p.setZ(i, perfil(lado > 0 ? u : 1 - u)); uv.setXY(i, (lado > 0 ? .5 : 0) + u / 2, 1 - v1 + alto * uv.getY(i)); }
      geo.computeVertexNormals(); taco.add(malla(geo, mat, lado * w / 2, cy));
      const v = [], ix = [], y0 = cy - alto / 2, y1 = cy + alto / 2, muro = pts => { const b = v.length / 3; pts.forEach(q => v.push(...q)); for (let i = 0; i < pts.length - 2; i += 2) ix.push(b + i, b + i + 1, b + i + 2, b + i + 1, b + i + 3, b + i + 2); }; // canto de las hojas
      for (const y of [y0, y1]) muro([...Array(n + 1)].flatMap((_, i) => { const x = i / n; return [[lado * w * x, y, 0], [lado * w * x, y, perfil(x)]]; }));
      muro([[lado * w, y0, 0], [lado * w, y0, perfil(1)], [lado * w, y1, 0], [lado * w, y1, perfil(1)]]);
      const c = new T.BufferGeometry(); c.setAttribute('position', new T.BufferAttribute(new Float32Array(v), 3)); c.setIndex(ix); c.computeVertexNormals();
      taco.add(new T.Mesh(c, new T.MeshStandardMaterial({ color: '#8f8a80', roughness: 1, side: T.DoubleSide })));
      m.add(taco, caja(w, alto, .012, liso(tapas), lado * w / 2, cy, -.007)); todo.add(m); return { lado, m, taco, mat };
    });

    /* Hoja suelta: cada columna de puntos sigue un arco. Sirve para las que giran sobre el lomo y para las solapas. */
    const suelta = donde => {
      const geo = new T.PlaneGeometry(1, 1, n, 6), uv = geo.attributes.uv, p = geo.attributes.position, us = Array.from({ length: p.count }, (_, i) => uv.getX(i)), vs = Array.from({ length: p.count }, (_, i) => 1 - uv.getY(i));
      const a = new T.Mesh(geo, pagina()), b = new T.Mesh(geo.clone(), pagina({ side: 1 })), ub = b.geometry.attributes.uv; b.geometry.setAttribute('position', p); b.geometry.setAttribute('normal', geo.attributes.normal);
      const o = grupo(a, b); a.frustumCulled = b.frustumCulled = false; donde.add(o);
      return { o, poner(fa, fb, ua, uv2, en, x0, sentido, e, y0 = v0, y1 = v1, W = w) { // ua y uv2: de qué parte de la imagen sale cada cara
        a.material.map = foto(fa); b.material.map = foto(fb); const xs = [0], hs = [0];
        for (let k = 1; k <= n; k++) { const q = en((k - .5) / n); xs[k] = xs[k - 1] + Math.cos(q) * W / n; hs[k] = hs[k - 1] + Math.sin(q) * W / n; }
        us.forEach((t0, k) => { const x = sentido > 0 ? t0 : 1 - t0, c = Math.round(x * n), q = en(x), d = e(x), y = y0 + (y1 - y0) * vs[k]; p.setXYZ(k, x0 + sentido * (xs[c] - Math.sin(q) * d), .5 - y, hs[c] + Math.cos(q) * d); uv.setXY(k, ua[0] + (ua[1] - ua[0]) * x, 1 - y); ub.setXY(k, uv2[0] + (uv2[1] - uv2[0]) * x, 1 - y); });
        p.needsUpdate = uv.needsUpdate = ub.needsUpdate = true; geo.computeVertexNormals(); geo.attributes.normal.needsUpdate = true;
      } };
    };
    const aire = suelta(todo), alas = Object.keys(SOLAPAS).length && alto === 1 ? lados.map(l => suelta(l.m)) : [];
    /* izq y der: lo que se ve quieto; pasa: { de, a, u, tira } es la hoja en el aire; abre: { k, u } es un desplegable. */
    return { todo, lados, poner(izq, der, avance, giro, pasa, abre) {
      const zs = [avance, 1 - avance].map(q => .35 + .65 * limitar(q));
      lados.forEach((l, k) => { const j = k ? der : izq; l.m.rotation.y = -l.lado * giro; l.taco.scale.z = zs[k]; l.m.visible = j >= 0 && j < total; if (l.m.visible) l.mat.map = foto((k ? nomDer : nomIzq)(j)); });
      aire.o.visible = !!pasa; if (pasa?.inserto) {
        const [x0, y0, x1, y1] = pasa.inserto, W = (x1 - .5) * 2, ang = giro + (Math.PI - 2 * giro) * pasa.u, curva = Math.sin(Math.PI * pasa.u) * .8, z = zs[1] * (1 - pasa.u) + zs[0] * pasa.u, l = Math.cos(Math.PI * pasa.u);
        aire.poner(`p${pasa.de}`, `v${pasa.de}`, [.5, x1], [.5, x0], x => ang + curva * (.55 - x), 0, 1, x => (perfil(x * W) * z + .004) * l + .002, y0, y1, W * w);
      } else if (pasa) {
        const dura = pasa.de < 0 || pasa.a >= total, ang = giro + (Math.PI - 2 * giro) * pasa.u, curva = Math.sin(Math.PI * pasa.u) * (dura ? .15 : .95), z = zs[1] * (1 - pasa.u) + zs[0] * pasa.u, l = Math.cos(Math.PI * pasa.u);
        aire.poner(nomDer(pasa.de), nomIzq(pasa.a), pasa.de < 0 ? [0, 1] : [.5, 1], pasa.a >= total ? [1, 0] : [.5, 0], x => ang + curva * (.55 - x), 0, 1, x => (perfil(x) * z + .004) * l + .002, ...(pasa.tira || []));
      }
      alas.forEach((s, k) => {
        const tipo = abre && SOLAPAS[abre.k]; s.o.visible = !!tipo && (tipo === 'ambas' || k === 1); if (!s.o.visible) return;
        const ang = Math.PI * abre.u, curva = Math.sin(ang) * .5, izquierda = !k; // bisagra en el borde de afuera; plegada, tapa la página
        s.poner(nom(abre.k - 1), `s${abre.k}`, izquierda ? [0, .5] : [1, .5], izquierda ? [.5, 0] : [.5, 1], x => ang + curva * (.5 - x), (izquierda ? -1 : 1) * w, izquierda ? 1 : -1, x => (perfil(1 - x) - perfil(1)) * zs[k] * Math.max(0, Math.cos(ang))); s.o.position.z = perfil(1) * zs[k] + .006;
      });
    } };
    };
    const entero = bloque(0, 1), mitades = cortes ? [bloque(0, .4985), bloque(.5015, 1)] : [];

    /* Insertos: hojitas pegadas sobre una página, que se pasan como una hoja más. area va de 0 a 1 sobre la doble y es todo el inserto; fold, dónde
       está el pliegue; opens, hacia dónde se da vuelta (up, down o left). Cerrado, la hojita tapa una mitad; abierto, su reverso tapa la otra. */
    const insertos = Object.fromEntries(Object.entries(INSERTOS).map(([i, lista]) => [i, cosido(lista) ? [] : lista.map(({ area: [x0, y0, x1, y1], fold, opens }) => {
      const L = entero.lados[x0 < .5 ? 0 : 1], o = new T.Group(), vertical = opens !== 'left', r = opens === 'up' ? [x0, fold, x1, y1] : opens === 'down' ? [x0, y0, x1, fold] : [fold, y0, x1, y1]; L.m.add(o); o.visible = false;
      const largo = opens === 'up' ? y1 - fold : opens === 'down' ? fold - y0 : x1 - fold, k = (opens === 'up' ? fold - y0 : opens === 'down' ? y1 - fold : fold - x0) / largo, sentido = opens === 'down' ? -1 : 1, escala = vertical ? 1 : 2 * w; // k: cuánto mide la mitad de llegada respecto de la hojita
      const alzada = X => perfil(Math.min(1, Math.abs(X - .5) * 2)) * L.taco.scale.z, punto = (X, Y, z) => [(X - .5) * 2 * w, .5 - Y, z];
      const plano = (...mats) => {
        const g = new T.PlaneGeometry(1, 1, 12, 12), uv = g.attributes.uv, xy = Array.from({ length: uv.count }, (_, j) => [r[0] + uv.getX(j) * (r[2] - r[0]), r[1] + (1 - uv.getY(j)) * (r[3] - r[1])]); xy.forEach(([X, Y], j) => uv.setXY(j, X, 1 - Y));
        const ms = mats.map((m, j) => { const q = new T.Mesh(j ? g.clone() : g, m); if (j) { q.geometry.setAttribute('position', g.attributes.position); q.geometry.setAttribute('normal', g.attributes.normal); } q.frustumCulled = false; o.add(q); return q; }); return { g, xy, ms };
      };
      const poner = (p, f) => { const q = p.g.attributes.position; p.xy.forEach(([X, Y], j) => q.setXYZ(j, ...f(X, Y))); q.needsUpdate = true; p.g.computeVertexNormals(); p.g.attributes.normal.needsUpdate = true; };
      const fondo = plano(pagina()), hoja = plano(pagina(), pagina({ side: 1 }));
      hoja.xy.forEach(([X, Y], j) => { const v = fold - ((vertical ? Y : X) - fold) * k; hoja.ms[1].geometry.attributes.uv.setXY(j, vertical ? X : v, 1 - (vertical ? v : Y)); });
      const arco = u => { // la hojita gira sobre el pliegue y se arquea, como las del libro
        const q = Math.PI * u, c = Math.max(1e-4, .9 * Math.sin(q)), e = largo * (1 + (k - 1) * u);
        return (X, Y) => { const s = Math.abs((vertical ? Y : X) - fold) / largo, a = q + c / 2, b = q + c * (.5 - s), v = fold + sentido * e * (Math.sin(a) - Math.sin(b)) / c, NX = vertical ? X : v; return punto(NX, vertical ? v : Y, alzada(NX) + escala * e * (Math.cos(b) - Math.cos(a)) / c + .003); };
      };
      let u = 0; const esquinas = ([a, b, c, e], f) => [[a, b], [c, b], [c, e], [a, e]].map(([X, Y]) => new T.Vector3(...f(X, Y)).applyMatrix4(L.m.matrixWorld));
      return {
        poner(v) { u = v; o.visible = v > 0; if (!o.visible) return; poner(fondo, (X, Y) => punto(X, Y, alzada(X) + .0015)); poner(hoja, arco(v)); hoja.ms[0].material.map = foto(`p${i}`); fondo.ms[0].material.map = hoja.ms[1].material.map = foto(`v${i}`); },
        ver(si) { o.visible = si && u > 0; },
        zonas: () => [esquinas(r, arco(u)), esquinas([x0, y0, x1, y1], (X, Y) => punto(X, Y, alzada(X)))]
      };
    })]));

    const d = .02 + .0022 * total, forro = lomo === 'cover', costado = pagina({ roughness: .8 }), tapa = pagina({ roughness: mate ? 1 : .55 }), dorso = pagina(), atras = malla(new T.PlaneGeometry(w, h), dorso, 0, 0, -d / 2 - .001); atras.rotation.y = Math.PI;
    const espalda = caja(.008, h, d, forro ? costado : liso(lomo), -w / 2 + .0035); if (forro) { const uv = espalda.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (1 - uv.getX(i)) * d / w); } // la tapa dobla sobre el lomo
    const cerrado = grupo(caja(w - .02, h - .025, d - .02, liso('#e8e3d8', .95)), malla(new T.PlaneGeometry(w, h), tapa, 0, 0, d / 2 + .001), caja(w, h, .01, liso(tapas), 0, 0, d / 2 - .005), caja(w, h, .01, liso(tapas), 0, 0, -d / 2 + .005), atras, espalda); g.add(cerrado);

    const doble = i => i in SOLAPAS;
    /* mover(pos) lo deja en una doble página; la fracción es la hoja en el aire, -1 es la tapa y total, la contratapa. En un desplegable,
       llegar a su página abre las solapas; seguir de largo las cierra y recién ahí pasa la hoja. Devuelve cuánto está abierto y el ancho a la vista. */
    function mover([pos, abajo]) {
      const F = cortes?.halves.map(m => m.length), suelto = !!F && pos >= 1 && pos <= F[0] && abajo >= 1 && abajo <= F[1]; if (F && !suelto && pos > 1) pos = total - 2 + pos - F[0];
      const a = suelto ? 1 : limitar(Math.min(pos + 1, total - pos)), final = !suelto && pos > (total - 1) / 2, giro = .13 * a;
      for (const i in insertos) insertos[i].forEach(v => v.ver(pos === +i));
      cerrado.visible = a <= 0; abierto.visible = a > 0; if (a <= 0 && final) dorso.map = foto('dorso'); cerrado.rotation.y = final ? Math.PI : 0; abierto.position.x = (final ? 1 : -1) * w / 2 * (1 - a);
      if (a <= 0) return { a, final, ancho: w };
      entero.todo.visible = !suelto; mitades.forEach(m => { m.todo.visible = suelto; });
      if (suelto) {
        mitades.forEach((m, k) => { const q = k ? abajo : pos, V = cortes.halves[k], i = Math.floor(q), u = q - i, de = V[i - 1], b = u ? V[i] : de; m.poner(de, b, de / (total - 1), giro, u ? { de, a: b, u, tira: cortes.strips[b] } : null); });
        return { a, final, ancho: 2 * w };
      }
      const i = Math.floor(pos), u = pos - i; let izq = i, der = i, pasa = null, abre = null;
      if (!u) { const c = cose(i); if (doble(i)) abre = { k: i, u: 1 }; else if (c > 0 && c < 1) pasa = { de: i, u: vuelta(c), inserto: INSERTOS[i][0].area }; }
      else if (doble(i + 1)) { izq = der = i + 1; abre = { k: i + 1, u }; }
      else if (doble(i)) { if (u < .5) abre = { k: i, u: 1 - 2 * u }; else { izq = i - 1; der = i + 1; pasa = { de: i - 1, a: i + 1, u: 2 * u - 1 }; } }
      else { der = i + 1; pasa = { de: i, a: i + 1, u }; }
      entero.poner(izq, der, total < 2 ? .5 : pos / (total - 1), giro, pasa, abre);
      let ancho = w * (1 + a);
      if (abre) { const e = vuelta(abre.u), ambas = SOLAPAS[abre.k] === 'ambas'; ancho += w * (ambas ? 2 : 1) * e; if (!ambas) abierto.position.x = -w / 2 * e; }
      return { a, final, ancho };
    }
    const voltear = u => { dorso.map = foto('dorso'); cerrado.rotation.y = Math.PI * u; }; // el libro cerrado, dado vuelta: 0 es la tapa y 1, la contratapa
    return { g, mover, doble, insertos, voltear };
  }

  /* Una hoja con dos pliegues en cruz, que cerrada es un librito y del todo abierta, un afiche. El frente es el afiche (p1); el reverso lleva tapa,
     dorso e interior (p0). despliega: hacia dónde se abre del interior al afiche: «top», hacia arriba (interior apaisado, como un libro) o «left»,
     hacia la izquierda (interior vertical, que se abre levantando la tapa). w es el ancho de una cara de alto 1. */
  function crearPlegable(T, { despliega, canto, w, foto }) {
    const n = 12, e = .0035, arriba = despliega === 'top', pagina = crearPagina(T, foto), g = new T.Group(), giro = new T.Group(), hoja = new T.Group(); g.add(giro); giro.add(hoja);
    /* Los puntos se repiten a los dos lados de cada pliegue, para que el quiebre quede marcado. */
    const serie = L => [...Array(n + 1)].map((_, i) => -L + (L - 1e-4) * i / n).concat([...Array(n + 1)].map((_, i) => 1e-4 + (L - 1e-4) * i / n)), xs = serie(w), ys = serie(1), m = xs.length;
    const puntos = ys.flatMap(y => xs.map(x => [x, y])), pos = new T.BufferAttribute(new Float32Array(puntos.length * 3), 3);
    const cara = (mats, zona, uv) => {
      const geo = new T.BufferGeometry(), ix = mats.map(() => []), us = new Float32Array(puntos.length * 2);
      puntos.forEach(([x, y], i) => us.set(uv(x, y), i * 2)); geo.setAttribute('position', pos); geo.setAttribute('uv', new T.BufferAttribute(us, 2));
      for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) { const a = j * m + i, b = a + 1, c = a + m, d = c + 1; ix[i === n || j === n ? mats.length - 1 : zona(xs[i] > 0, ys[j] > 0)].push(a, b, d, a, d, c); }
      geo.setIndex(ix.flat()); let k = 0; ix.forEach((l, i) => { geo.addGroup(k, l.length, i); k += l.length; }); const o = new T.Mesh(geo, mats); o.frustumCulled = false; hoja.add(o); return geo;
    };
    const liso = side => new T.MeshStandardMaterial({ color: canto, roughness: 1, side }), afiche = pagina(), tapa = pagina({ side: 1 }), dorso = pagina({ side: 1 }), interior = pagina({ side: 1 });
    const geo = cara([afiche, liso(0)], () => 0, (x, y) => [(x + w) / (2 * w), (y + 1) / 2]);
    const rev = cara([tapa, dorso, interior, liso(1)], arriba ? (der, sup) => sup ? 2 : der ? 1 : 0 : (der, sup) => der ? sup ? 0 : 1 : 2, arriba
      ? (x, y) => y > 0 ? [(x + w) / (2 * w), 1 - y] : [x > 0 ? 1 - x / w : -x / w, y + 1]
      : (x, y) => x < 0 ? [-x / w, (y + 1) / 2] : y > 0 ? [x / w, 1 - y] : [1 - x / w, y + 1]);
    /* Dobla una mitad: s es la distancia al pliegue y z, la altura dentro de la pila; devuelve las dos después de girar un ángulo f, con algo de comba. */
    const doblar = (s, z, L, f, eje) => { const c = Math.max(1e-4, .55 * Math.sin(f)), a = f + c / 2, b = a - c * s / L; return [(Math.sin(a) - Math.sin(b)) * L / c - Math.sin(b) * (z - eje), eje + (Math.cos(b) - Math.cos(a)) * L / c + Math.cos(b) * (z - eje)]; };
    const enX = (p, f, eje) => { if (p[0] < 0) { const [s, z] = doblar(-p[0], p[2], w, f, eje); p[0] = -s; p[2] = z; } }, enY = (p, f, eje) => { if (p[1] > 0) { const [s, z] = doblar(p[1], p[2], 1, f, eje); p[1] = s; p[2] = z; } };
    const parte = f => (1 - Math.cos(f)) / 2;
    /* Una hoja no puede quedar doblada por los dos pliegues a la vez sin romperse: antes de desplegar, el primero se aplana del todo.
       pos: -1, la tapa; 0, el interior; 1, el afiche; 2, la contratapa: se vuelve a plegar y se da vuelta. */
    function mover([q]) {
      const flojo = .1, abre = (u, resto) => resto + (Math.PI - resto) * (1 - limitar(u)), vuelve = limitar(q - 1);
      const f1 = q < 0 ? abre(q + 1, flojo) : q <= 1 ? flojo * (1 - limitar(q * 12)) : Math.PI * vuelta(limitar(vuelve * 4 - 2)), f2 = q <= 1 ? abre(q, flojo) : abre(1 - limitar(vuelve * 2), flojo), [fx, fy] = arriba ? [f1, f2] : [f2, f1];
      puntos.forEach(([x, y], i) => { const p = [x, y, 0]; if (arriba) { enY(p, fy, e / 2); enX(p, fx, e * 1.5); } else { enX(p, fx, e / 2); enY(p, fy, e * 1.5); } pos.setXYZ(i, ...p); });
      pos.needsUpdate = true; for (const k of [geo, rev]) { k.computeVertexNormals(); k.attributes.normal.needsUpdate = true; }
      afiche.map = foto('p1'); interior.map = foto('p0'); tapa.map = foto('tapa'); dorso.map = foto('dorso');
      hoja.position.set(-w / 2 * parte(fx), .5 * parte(fy), -e); giro.rotation.y = Math.PI * vuelta(limitar(vuelve * 3.2 - 2.2));
      return { a: 1 - limitar((f1 - flojo) / (Math.PI - flojo)), ancho: w * (2 - parte(fx)), alto: Math.max(1.32, 2 - parte(fy)) };
    }
    return { g, mover, doble: i => i === 1, insertos: {}, voltear: u => { giro.rotation.y = Math.PI * u; } };
  }

  class BookViewer extends HTMLElement {
    connectedCallback() {
      if (this.armado) return; this.armado = true;
      const b = this.libro = JSON.parse(this.dataset.book); b.foldouts ||= {}; b.flaps ||= {}; this.giros = {}; this.abiertos = {}; for (const i in b.flaps) { this.giros[i] = b.flaps[i].map(() => 0); this.abiertos[i] = b.flaps[i].map(() => 0); } this.pos = [-1, -1]; this.meta = [-1, -1]; this.fotos = {}; this.fines = b.cuts?.halves.map(m => m.length);
      this.caratula = this.querySelector('img'); this.quieto = matchMedia('(prefers-reduced-motion: reduce)');
      this.escenario = this.querySelector('.book-stage');
      const barra = this.querySelector('.book-controls');
      /* Un control por libro; si tiene las hojas cortadas, uno por mitad. */
      const boton = (d, k, etiqueta) => { const e = document.createElement('button'); e.type = 'button'; e.className = 'book-step'; e.setAttribute('aria-label', etiqueta); e.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${d < 0 ? 'M19 12H5m6-6-6 6 6 6' : 'M5 12h14m-6-6 6 6-6 6'}"/></svg>`; e.addEventListener('click', () => this.pasar(d, k)); return e; };
      const nombres = this.fines ? [[t('Arriba'), t('Página anterior, arriba'), t('Página siguiente, arriba')], [t('Abajo'), t('Página anterior, abajo'), t('Página siguiente, abajo')]] : [[null, t('Página anterior'), t('Página siguiente')]];
      this.filas = nombres.map(([titulo, antes, sigue], k) => {
        const e = document.createElement('div'), texto = document.createElement('span'), f = { antes: boton(-1, k, antes), sigue: boton(1, k, sigue), texto }; e.className = 'book-row'; texto.className = 'book-status'; texto.setAttribute('aria-live', 'polite');
        if (titulo) { const b = document.createElement('span'); b.className = 'book-half'; b.textContent = titulo; e.setAttribute('role', 'group'); e.setAttribute('aria-label', titulo); e.append(b); } e.append(f.antes, texto, f.sigue); f.e = e; return f;
      });
      const filas = document.createElement('div'); filas.className = 'book-rows'; filas.append(...this.filas.map(f => f.e));
      this.amplia = document.createElement('a'); this.amplia.className = 'text-link book-zoom'; this.amplia.dataset.imageViewerTrigger = ''; this.amplia.append(t('Ampliar página'), this.plana = new Image()); this.plana.hidden = true; this.amplia.addEventListener('click', () => { const u = this.compuesta(); if (u) this.amplia.href = u; });
      this.todas = document.createElement('button'); this.todas.type = 'button'; this.todas.className = 'text-link book-flaps';
      this.todas.addEventListener('click', () => { const i = this.meta[0], v = this.abiertos[i]?.some(x => !x) ? 1 : 0; this.abiertos[i]?.fill(v); this.usado = true; this.contar(); this.pedir(); });
      if (Object.values(b.flaps).some(l => !cosido(l))) barra.classList.add('has-flaps'), barra.append(this.todas);
      barra.replaceChildren(...(this.todas.isConnected || barra.contains(this.todas) ? [this.todas] : []), filas, this.amplia); barra.hidden = false;
      this.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); this.pasar(d, Math.max(0, this.filas.findIndex(f => f.e.contains(document.activeElement)))); } });
      const mitad = y => { const r = this.escenario.getBoundingClientRect(); return this.fines && y > r.top + r.height / 2 ? 1 : 0; };
      let x0 = null, y0 = 0, deslizo = false;
      this.escenario.addEventListener('pointerdown', e => { if (e.button) return; x0 = e.clientX; y0 = e.clientY; deslizo = false; });
      this.escenario.addEventListener('pointerup', e => { if (x0 === null) return; const dx = e.clientX - x0; if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(e.clientY - y0)) { deslizo = true; this.pasar(dx < 0 ? 1 : -1, mitad(y0)); } x0 = null; });
      this.escenario.addEventListener('pointercancel', () => { x0 = null; });
      this.escenario.addEventListener('click', e => { // la derecha avanza y la izquierda vuelve; la tapa se abre desde cualquier lado
        if (deslizo) { deslizo = false; return; } const v = this.insertoEn(e.clientX, e.clientY); if (v >= 0) { const A = this.abiertos[this.meta[0]]; A[v] = +!A[v]; this.usado = true; this.contar(); this.pedir(); return; }
        const r = this.escenario.getBoundingClientRect(), d = e.clientX < r.left + r.width / 2 ? -1 : 1; this.pasar(this.meta[0] < 0 ? 1 : d, mitad(e.clientY));
      });
      /* Con el mouse, el inserto que está debajo se levanta apenas: avisa que se puede pasar. */
      const asomar = v => { if (v !== this.asoma) { this.asoma = v; this.pedir(); } }; this.asoma = -1;
      this.escenario.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && this.abiertos[this.meta[0]]) asomar(this.insertoEn(e.clientX, e.clientY)); }); this.escenario.addEventListener('pointerleave', () => asomar(-1));
      this.contar();
      this.cerca = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { this.cerca.disconnect(); this.iniciar(); } }, { rootMargin: '600px' }); this.cerca.observe(this);
    }
    disconnectedCallback() {
      this.cerca?.disconnect(); this.medida?.disconnect(); cancelAnimationFrame(this.cuadro); this.cuadro = 0; this.fuera = true;
      if (this.r) { this.r.dispose(); this.r.forceContextLoss(); this.r = null; }
    }

    nombre(i) { return i < 0 ? 'tapa' : i >= this.libro.spreads ? 'dorso' : `p${i}`; }
    ruta(n) { return `${this.libro.source}/${n}.webp`; }
    /* Posición de una mitad → doble página. En un libro entero son lo mismo. */
    indice(v, k) { const V = this.libro.cuts?.halves[k]; return !V || v < 1 ? v : v <= V.length ? V[v - 1] : this.libro.spreads - 2 + v - V.length; }
    get fin() { return this.fines ? this.fines[0] + 2 : this.libro.spreads; }
    /* Las imágenes que usa cada doble página se cargan antes de llegar, y las de al lado, apenas se puede; las que quedan lejos se sueltan de la
       placa de video. */
    necesita(i) { if (this.libro.unfold && i >= 0) return ['tapa', 'dorso', 'p0', 'p1']; const ns = [this.nombre(i)]; if (i in this.libro.foldouts) ns.push(`s${i}`, this.nombre(i - 1)); if (i in this.libro.flaps) ns.push(`v${i}`); return ns; }
    entre(desde, hasta, margen = 0) { // nombres de lo que se ve al ir de una posición a otra
      const ns = new Set(), tope = [0, 1].map(k => this.fines ? this.fines[k] + 2 : this.libro.spreads);
      for (const k of this.fines ? [0, 1] : [0]) for (let v = Math.max(-1, Math.floor(Math.min(desde[k], hasta[k])) - margen); v <= Math.min(tope[k], Math.ceil(Math.max(desde[k], hasta[k])) + margen); v++) this.necesita(this.indice(v, k)).forEach(n => ns.add(n));
      return ns;
    }
    cargar(n) {
      return (this.fotos[n] ??= (() => {
        const i = new Image(), f = { i }; f.lista = new Promise((ok, no) => { i.onload = () => (i.decode?.() ?? Promise.resolve()).catch(() => {}).then(() => { f.ok = true; ok(); }); i.onerror = () => { delete this.fotos[n]; no(new Error(n)); }; }); i.src = this.ruta(n); return f;
      })()).lista;
    }
    foto(n) {
      const f = this.fotos[n] || this.fotos.tapa; if (!f.t) { f.t = new this.T.Texture(f.i); f.t.anisotropy = Math.min(16, this.r.capabilities.getMaxAnisotropy()); }
      if (!f.viva) { f.viva = true; f.t.needsUpdate = true; } return f.t;
    }
    alrededor() {
      const cerca = this.entre(this.pos, this.pos, 2).add('tapa');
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
        const lomo = this.libro.spine || '#111111', w = i.naturalWidth / i.naturalHeight, foto = n => this.foto(n);
        this.modelo = this.libro.unfold ? crearPlegable(T, { despliega: this.libro.unfold, canto: lomo, w, foto }) : crearLibro(T, { total: this.libro.spreads, solapas: this.libro.foldouts, insertos: this.libro.flaps, giros: this.giros, cortes: this.libro.cuts, lomo, tapas: this.libro.boards || lomo, mate: this.libro.matte, w, foto }); s.add(this.modelo.g);
        const c = r.domElement; c.className = 'book-canvas'; c.setAttribute('aria-hidden', 'true');
        c.addEventListener('webglcontextlost', () => { if (!this.fuera) this.aPlano(); });
        this.escenario.append(c); this.medida = new ResizeObserver(() => this.medir()); this.medida.observe(this.escenario); this.medir(); this.classList.add('is-ready'); this.pedir();
      } catch { if (!this.fuera) this.aPlano(); }
    }
    aPlano() { this.r = null; this.voltea = null; this.medida?.disconnect(); this.escenario.querySelector('canvas')?.remove(); this.classList.remove('is-ready'); this.classList.add('is-flat'); this.pos = [...this.meta]; this.contar(); }
    medir() {
      const { clientWidth: w, clientHeight: h } = this.escenario; if (!w || !h || !this.r) return;
      this.r.setPixelRatio(Math.min(2, devicePixelRatio)); const alto = Math.round(h * 1.5); this.r.setSize(w, alto, false); this.razon = w / h; // el lienzo sobra 25 % arriba y abajo: ahí sube la hoja al pasar
      this.dibujar();
    }
    dibujar() {
      if (!this.r) return; const m = this.modelo, suave = this.pos.map(p => { const i = Math.floor(p), u = p - i; return i + (m.doble(i) ? (u < .5 ? vuelta(2 * u) / 2 : .5 + vuelta(2 * u - 1) / 2) : vuelta(u)); });
      const { a, ancho, alto = 1 } = m.mover(suave), F = 7, v = this.voltea; if (v?.u) m.voltear(v.desde[0] < 0 ? vuelta(v.u) : 1 - vuelta(v.u)); // F: distancia focal; larga, para que la página se lea casi plana
      m.g.rotation.set(-.2 * a, 0, 0); // cerrado, de frente; abierto, apenas inclinado
      const z = F * Math.max((ancho + .08) / (2 * .95) / this.razon, (alto + .08) / (2 * .95)) + .12, cerca = z * .4, lejos = z * 1.8, P = this.camara.projectionMatrix;
      m.g.position.set(0, 0, -z); P.set(F / this.razon, 0, 0, 0, 0, F / 1.5, 0, 0, 0, 0, -(lejos + cerca) / (lejos - cerca), -2 * lejos * cerca / (lejos - cerca), 0, 0, -1, 0); this.camara.projectionMatrixInverse.copy(P).invert();
      this.r.render(this.escena, this.camara);
    }

    /* Qué inserto de la doble a la vista está en ese punto de la pantalla; -1 si ninguno. */
    insertoEn(cx, cy) {
      const i = this.meta[0], V = this.libro.flaps[i]; if (!V || cosido(V) || (this.r && this.pos[0] !== i)) return -1;
      const dentro = (x, y, p) => { let s = false; for (let a = 0, b = p.length - 1; a < p.length; b = a++) if (p[a][1] > y !== p[b][1] > y && x < (p[b][0] - p[a][0]) * (y - p[a][1]) / (p[b][1] - p[a][1]) + p[a][0]) s = !s; return s; };
      if (this.r) {
        const c = this.r.domElement.getBoundingClientRect(), x = (cx - c.left) / c.width * 2 - 1, y = 1 - (cy - c.top) / c.height * 2, Z = this.modelo.insertos[i].map(v => v.zonas().map(z => z.map(p => { p.applyMatrix4(this.camara.projectionMatrix); return [p.x, p.y]; })));
        const suelta = Z.findIndex(z => z.slice(0, -1).some(p => dentro(x, y, p))); return suelta >= 0 ? suelta : Z.findIndex(z => dentro(x, y, z.at(-1)));
      }
      const { naturalWidth: w, naturalHeight: h } = this.caratula, c = this.caratula.getBoundingClientRect(), k = Math.min(c.width / w, c.height / h), x = ((cx - c.left - c.width / 2) / k + w / 2) / w, y = ((cy - c.top - c.height / 2) / k + h / 2) / h;
      return V.findIndex(({ area: [a, b, d, e] }) => x >= a && x <= d && y >= b && y <= e);
    }
    /* Acerca cada inserto a su lugar; para pasar la hoja, primero se cierran. Devuelve si alguno todavía se mueve. */
    mecer(dt) {
      const i = this.pos[0], G = this.giros[i], hoja = cosido(this.libro.flaps[i]); if (!G) return false; const quieta = this.pos[0] === this.rumbo[0]; let sigue = false;
      if (!this.fotos[`v${i}`]?.ok) { if (!quieta) return false; const pide = G.some((u, k) => this.abiertos[i][k] || this.asoma === k); if (pide) this.cargar(`v${i}`).then(() => this.pedir(), () => {}); return false; }
      G.forEach((u, k) => {
        const va = hoja ? this.abiertos[i][k] : quieta ? this.abiertos[i][k] || (this.asoma === k && !this.quieto.matches ? .2 : 0) : 0; if (u === va) return;
        const paso = dt / (hoja ? 850 : quieta ? 750 : 260), v = this.quieto.matches ? va : u < va ? Math.min(va, u + paso) : Math.max(va, u - paso); G[k] = v; this.modelo.insertos[i][k]?.poner(vuelta(v)); if (v !== va) sigue = true;
      });
      return sigue;
    }

    /* A dónde lleva pasar una hoja (d: 1 o -1) de la mitad k; null si no se puede. Las hojas enteras del principio y del final esperan a las dos. */
    destino(d, k = 0) {
      const m = this.meta, F = this.fines; if (!F) { const v = m[0] + d; return v < -1 || v > this.libro.spreads ? null : [v, v]; }
      const v = m[k] + d, sueltas = m[0] >= 1 && m[0] <= F[0];
      if (sueltas && v >= 1 && v <= F[k]) return k ? [m[0], v] : [v, m[1]];
      if (sueltas && !m.every((x, i) => x === (d < 0 ? 1 : F[i]))) return null;
      return m[0] + d < -1 || m[0] + d > F[0] + 2 ? null : m.map(x => x + d);
    }
    /* Cerrado, se puede seguir de largo: de la contratapa a la tapa y al revés, dando vuelta el libro. */
    punta(d) { return this.meta[0] === (d < 0 ? -1 : this.fin); }
    dorsoTapa(d) {
      const desde = this.meta, hasta = d > 0 ? [-1, -1] : this.fines ? this.fines.map(x => x + 2) : [this.fin, this.fin], v = this.voltea;
      if (!v) this.voltea = { desde, hasta, u: 0 }; else if (v.u) { this.voltea = { desde: v.hasta, hasta: v.desde, u: 1 - v.u }; this.pos = [...v.hasta]; } else this.voltea = null; // se arrepintió a mitad de camino
      if (this.quieto.matches || !this.r) this.voltea = null; return hasta;
    }
    get rumbo() { return this.voltea ? this.voltea.desde : this.meta; }
    pasar(d, k = 0) {
      const i = this.meta[0], F = this.libro.flaps, va = d > 0 ? 1 : 0;
      if (cosido(F[i]) && this.abiertos[i][0] !== va) { this.abiertos[i][0] = va; this.usado = true; this.contar(); this.pedir(); return true; }
      const m = this.destino(d, k) || (this.punta(d) ? this.dorsoTapa(d) : null), j = m?.[0]; if (!m) return false;
      if (!cosido(F[i])) this.abiertos[i]?.fill(0);
      /* desde atrás, el inserto ya está pasado */ if (cosido(F[j])) { this.abiertos[j][0] = 1 - va; if (this.pos[0] !== j) this.giros[j][0] = 1 - va; } this.meta = m; this.usado = true; this.contar(); this.pedir(); return true;
    }
    contar() {
      const { spreads, foldouts, title } = this.libro, n = this.fin;
      this.filas.forEach((f, k) => {
        const m = this.meta[k], texto = this.meta[0] < 0 ? t('Tapa') : this.meta[0] >= n ? t('Contratapa') : this.libro.unfold ? (m ? t('Afiche') : t('Interior')) : t('{n} de {total}', { n: m + 1, total: this.fines ? this.fines[k] + 2 : spreads });
        if (f.texto.textContent !== texto) f.texto.textContent = texto; f.antes.disabled = !this.destino(-1, k) && !this.punta(-1); f.sigue.disabled = !this.destino(1, k) && !this.punta(1);
      });
      const insertos = this.abiertos[this.meta[0]], sueltos = insertos && !cosido(this.libro.flaps[this.meta[0]]); this.todas.style.visibility = sueltos ? '' : 'hidden'; if (sueltos) this.todas.textContent = insertos.some(x => !x) ? t('Abrir insertos') : t('Cerrar insertos');
      const [a, b] = this.vistas(); this.amplia.href = this.ruta(a in foldouts ? `a${a}` : this.nombre(a));
      this.plana.alt = `${title}, ${this.filas.map(f => f.texto.textContent).filter((x, i, l) => l.indexOf(x) === i).join(' / ')}`;
      if (this.classList.contains('is-flat')) {
        const poner = () => { this.caratula.src = this.compuesta() || this.amplia.href; this.caratula.alt = this.plana.alt; }; poner();
        const ns = insertos?.some(x => x) ? [`p${a}`, `v${a}`] : a !== b ? [a, b].map(i => this.nombre(i)) : []; if (ns.length) Promise.all(ns.map(n => this.cargar(n))).then(poner, () => {});
      }
    }
    vistas() { return [0, 1].map(k => this.indice(this.meta[k], this.fines ? k : 0)); }
    /* Con las mitades en páginas distintas, la imagen para ampliar se arma con las dos; con insertos abiertos, como quedaron. */
    compuesta() {
      const i = this.meta[0], abiertos = this.abiertos[i], P = this.fotos[`p${i}`], O = this.fotos[`v${i}`];
      if (abiertos?.some(x => x)) {
        if (!P?.ok || !O?.ok) return null; const c = document.createElement('canvas'), w = c.width = P.i.naturalWidth, h = c.height = P.i.naturalHeight, x = c.getContext('2d'); x.drawImage(P.i, 0, 0);
        this.libro.flaps[i].forEach(({ area: [a, b, d, e] }, k) => { if (!abiertos[k]) return; const X = a * w, Y = b * h, W = (d - a) * w, H = (e - b) * h; x.drawImage(O.i, X, Y, W, H, X, Y, W, H); }); return c.toDataURL('image/webp', .9);
      }
      const [a, b] = this.vistas().map(i => this.nombre(i)), A = this.fotos[a], B = this.fotos[b]; if (a === b || !A?.ok || !B?.ok) return null;
      const c = document.createElement('canvas'), w = c.width = A.i.naturalWidth, h = c.height = A.i.naturalHeight, m = Math.round(h / 2), x = c.getContext('2d'); x.drawImage(A.i, 0, 0, w, m, 0, 0, w, m); x.drawImage(B.i, 0, m, w, h - m, 0, m, w, h - m); return c.toDataURL('image/webp', .9);
    }

    pedir() { if (this.r && !this.cuadro) { this.previo = 0; this.cuadro = requestAnimationFrame(a => this.paso(a)); } }
    /* Una hoja lleva casi un segundo, y el doble si antes hay que plegar un desplegable; con muchas por delante, se apura. Para en cada página. */
    andar(v, hasta, dt) {
      const falta = hasta - v; if (!falta) return v; const d = Math.sign(falta), llega = d > 0 ? Math.floor(v + 1e-6) + 1 : Math.ceil(v - 1e-6) - 1;
      const x = v + d * dt / 850 * Math.max(1, Math.abs(falta) * .9) * (this.modelo.doble(d > 0 ? Math.floor(v) : Math.ceil(v) - 1) ? this.libro.unfold ? .36 : .5 : 1);
      return d > 0 ? (x >= llega - 1e-6 ? llega : x) : x <= llega + 1e-6 ? llega : x;
    }
    avanzar(dt) {
      const p = this.pos, m = this.rumbo, F = this.fines; if (!F) { const v = this.andar(p[0], m[0], dt); return [v, v]; }
      const juntas = v => [v, v > F[0] ? v - F[0] + F[1] : v];
      if (p[0] < 1) return juntas(this.andar(p[0], Math.min(1, m[0]), dt));
      if (p[0] > F[0]) return juntas(this.andar(p[0], Math.max(F[0], m[0]), dt));
      const van = m.map((x, k) => Math.max(1, Math.min(F[k], x)));
      return p.some((x, k) => x !== van[k]) ? p.map((x, k) => this.andar(x, van[k], dt)) : juntas(this.andar(p[0], m[0], dt));
    }
    paso(ahora) {
      this.cuadro = 0; if (!this.r) return; const listo = () => !this.voltea && this.pos.every((p, k) => p === this.meta[k]), dt = this.previo ? Math.min(50, ahora - this.previo) : 16, otro = () => { this.previo = ahora; this.cuadro = requestAnimationFrame(a => this.paso(a)); };
      const sigue = this.mecer(dt); if (listo()) { this.alrededor(); this.dibujar(); if (sigue) otro(); return; } if (sigue) { this.dibujar(); otro(); return; }
      const v = this.voltea; if (v && this.pos.every((p, k) => p === v.desde[k])) {
        const n = v.hasta[0] < 0 ? 'tapa' : 'dorso'; if (!this.fotos[n]?.ok) { this.cuadro = -1; this.cargar(n).then(() => { this.cuadro = 0; this.previo = 0; if (!this.fuera) otro(); }, () => { if (!this.fuera) this.aPlano(); }); return; }
        v.u = Math.min(1, v.u + dt / 900); if (v.u === 1) { this.pos = [...v.hasta]; this.voltea = null; this.alrededor(); } this.dibujar(); if (!listo()) otro(); return;
      }
      const va = this.quieto.matches ? [...this.meta] : this.avanzar(dt); this.previo = ahora;
      const seguir = () => { this.cuadro = requestAnimationFrame(a => this.paso(a)); };
      const faltan = [...this.entre(this.quieto.matches ? va : this.pos, va)].filter(n => !this.fotos[n]?.ok); // no se levanta una hoja sin la página que sigue
      if (faltan.length) { this.cuadro = -1; Promise.all(faltan.map(n => this.cargar(n))).then(() => { this.cuadro = 0; this.previo = 0; if (!this.fuera) seguir(); }, () => { if (!this.fuera) this.aPlano(); }); return; }
      const llego = va.some((v, k) => Number.isInteger(v) && v !== this.pos[k]); this.pos = va; this.dibujar(); if (llego) this.alrededor(); if (!listo()) seguir();
    }
  }
  customElements.define('book-viewer', BookViewer);
})();
