// Cada pieza como objeto 3D: libro, afiche, celular, notebook, visor, etc. Los modelos se arman acá con three.js (three.js)
// y las imágenes de texturas.js; el de Piraña es el original de Blender (pirana.js). crearObjetos() devuelve null si el navegador no tiene WebGL 2.
const FORMAS = {
  'pericarion.vr': ['visor', 'pericarion_vr'], 'pericarion.demo': ['escritorio', 'pericarion_demo'], 'pericarion.web': ['notebook', 'pericarion'],
  'metaphex.video': ['pantalla', 'metaphex_video'], 'metaphex.web': ['notebook', 'metaphex'], fachada: ['notebook', 'fachada'], espora: ['notebook', 'espora'],
  'maradona.editorial': ['libro', 'maradona', '#2a2a2a', 6], 'maradona.web': ['notebook', 'maradona_web'], 'maradona.vr': ['visor', 'maradona_vr'],
  'sonidos.vr': ['visor', 'sonidos'], 'sonidos.web': ['notebook', 'sonidos_web'], pesadilla: ['visor', 'pesadilla'], micromundos: ['totem', 'micromundos'],
  espacial: ['libro', 'espacial', '#111', 4], tipografico: ['libro', 'tipografico', '#2b2a29', 1], registros: ['libro', 'registros', '#283674', 7], vaiven: ['libro', 'vaiven', '#111', -1, '#e9e4da'],
  esquematica: ['papel', 'esquematica'], maldad: ['papel', 'maldad'], 'dillom.publicacion': ['libro', 'dillom', '#c9561c', 1], 'dillom.afiche': ['papel', 'dillom_afiche'], 'afiche.afiche': ['papel', 'afiche'], 'afiche.brochure': ['libro', 'afiche', '#e6cf1c', -1],
  'mutar1.afiches': ['papel', 'mutar1_a', 'mutar1_c', 'mutar1_b'], 'mutar1.redes': ['celulares', 'mutar1_t1', 'mutar1_t2'], 'mutar1.objetos': ['objetos', 'mutar1_remeras', 'mutar1_bolsa', 'mutar1_pin2', 'mutar1_pin'],
  'mutar2.afiches': ['papel', 'mutar2_a', 'mutar2_b'], 'mutar2.redes': ['celulares', 'mutar2_t1', 'mutar2_t2', 'mutar2_t3'], 'mutar2.objetos': ['objetos', 'mutar2_remeras', 'mutar2_bolsa', 'mutar2_pin', 'mutar2_pin2'],
  lenguajes: ['laminas', 'lenguajes_d', 'lenguajes_c', 'lenguajes_b', 'lenguajes_a'], ilustracion: ['laminas', 'ilustracion_c', 'ilustracion_b', 'ilustracion_a'],
  historias: ['celulares', 'historias_a', 'historias_c', 'historias_b'], nexo: ['celulares', 'nexo_a', 'nexo_b'], filtros: ['celulares', 'filtros'],
  motion: ['pantalla', 'motion'], cinetica: ['pantalla', 'cinetica'], darkside: ['pantalla', 'darkside'], pirana: ['modelo', PIRANA, 'pirana', 'pirana_orm']
};

Object.assign(TEXTURAS, { pirana: PIRANA.color, pirana_orm: PIRANA.orm });
for (const [id, l] of Object.entries(LIBROS)) {
  l.paginas.forEach((p, i) => { TEXTURAS[`${id}_p${i}`] = p; }); for (const i in l.solapas) TEXTURAS[`${id}_s${i}`] = l.solapas[i][1]; TEXTURAS[id + '_tapa'] = l.tapa; TEXTURAS[id + '_dorso'] = l.dorso;
}
// Registros tiene las hojas cortadas en dos y tres tiras más angostas: cada mitad se pasa por su cuenta. Los números son las dobles páginas que
// va mostrando cada mitad, entre las hojas enteras del principio (0, 1) y del final (12, 13); tiras: el tramo que ocupa la que lleva a esa página.
const PARTIDOS = { registros: { mitades: [[1, 2, 4, 5, 6, 8, 9, 10, 11, 12], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12]], tiras: { 3: [.5, .75], 7: [.5, .75], 11: [.25, .5] } } };

function crearObjetos(listo) {
  const T = THREE; let r;
  try { r = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch { return null; }
  r.setPixelRatio(1); r.autoClear = false; r.toneMapping = T.NeutralToneMapping; r.setClearColor(0, 0);
  const escena = new T.Scene(), camara = new T.Camera(); camara.matrixAutoUpdate = false;
  escena.environment = new T.PMREMGenerator(r).fromScene(new T.RoomEnvironment(), .04).texture; escena.environmentIntensity = .55;
  const luz = (i, x, y, z) => { const l = new T.DirectionalLight('#fff', i); l.position.set(x, y, z); escena.add(l); }; luz(1.9, -3, 5, 6); luz(1.4, 5, 2, -4); luz(.8, -5, -2, -4);

  const fotos = {}, cargas = [], impresa = id => /_(p\d+|s\d+|tapa|dorso)$/.test(id);
  function foto(id) {
    if (fotos[id]) return fotos[id]; const t = fotos[id] = new T.Texture(), i = t.image = new Image(); t.colorSpace = impresa(id) ? '' : T.SRGBColorSpace; t.anisotropy = 16;
    cargas.push(new Promise(ok => { i.onload = () => { t.needsUpdate = true; ok(); }; i.onerror = ok; i.src = 'data:image/webp;base64,' + TEXTURAS[id]; })); return t;
  }
  const prop = id => { const i = foto(id).image; return i.width / i.height || 1; };
  const papel = (id, o = {}) => new T.MeshStandardMaterial({ map: foto(id), roughness: .72, envMapIntensity: .7, ...o });
  // Papel de los libros: más oscuro y mate, para que la luz no queme las hojas. La imagen se achica en sRGB (como en el navegador) y recién
  // después pasa a lineal: si no, el texto fino se aclara.
  const pagina = (id, o = {}) => {
    const m = new T.MeshStandardMaterial({ map: foto(id), color: new T.Color().setScalar(.62), roughness: 1, envMapIntensity: .7, ...o });
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 hoja = texture2D(map, vMapUv, -.6); diffuseColor *= vec4(mix(pow(hoja.rgb * .9478672986 + .0521327014, vec3(2.4)), hoja.rgb * .0773993808, vec3(lessThanEqual(hoja.rgb, vec3(.04045)))), hoja.a);'); };
    return m;
  };
  const brillo = id => new T.MeshBasicMaterial({ map: foto(id) });
  const liso = (color, roughness = .5, metalness = 0) => new T.MeshStandardMaterial({ color, roughness, metalness });
  const metal = liso('#8d9095', .32, .9), oscuro = liso('#1b1c1f', .38, .6), hojas = liso('#e8e3d8', .95), blanco = liso('#f1f0ec', .55), goma = liso('#0c0c0d', .9);
  const malla = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); return o; };
  const caja = (w, h, d, m, ...p) => malla(new T.BoxGeometry(w, h, d), m, ...p), suave = (w, h, d, q, m, ...p) => malla(new T.RoundedBoxGeometry(w, h, d, 4, q), m, ...p);
  const grupo = (...os) => { const g = new T.Group(); g.add(...os); return g; };
  function redondo(w, h, q) { const s = new T.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + q, y); s.lineTo(x + w - q, y); s.quadraticCurveTo(x + w, y, x + w, y + q); s.lineTo(x + w, y + h - q); s.quadraticCurveTo(x + w, y + h, x + w - q, y + h); s.lineTo(x + q, y + h); s.quadraticCurveTo(x, y + h, x, y + h - q); s.lineTo(x, y + q); s.quadraticCurveTo(x, y, x + q, y); return s; }
  // Pantalla con esquinas redondeadas; la imagen cubre todo sin deformarse
  function cara(w, h, q, id, m, z) {
    const g = new T.ShapeGeometry(redondo(w, h, q), 8), p = g.attributes.position, u = g.attributes.uv, a = prop(id), b = w / h, sx = a > b ? b / a : 1, sy = a > b ? 1 : a / b;
    for (let i = 0; i < p.count; i++) u.setXY(i, .5 + p.getX(i) / w * sx, .5 + p.getY(i) / h * sy); return malla(g, m, 0, 0, z);
  }
  // Superficie con curva: f(u, v) devuelve la profundidad
  function hoja(w, h, f, m, u0 = 0, u1 = 1, n = 28) {
    const g = new T.PlaneGeometry(w, h, n, 6), p = g.attributes.position, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { p.setZ(i, f(u.getX(i), u.getY(i))); u.setX(i, u0 + (u1 - u0) * u.getX(i)); } g.computeVertexNormals(); return new T.Mesh(g, m);
  }
  const hojaEn = (w, h, f, m) => hoja(w, h, f, m, 0, 1, 14);
  const hacer = {
    // Libro que se hojea. mover(pos) lo deja en una doble página; la fracción es la hoja en el aire, -1 es la tapa y total, la contratapa.
    // En un desplegable, llegar a su página abre las solapas; seguir de largo las cierra y recién ahí pasa la hoja.
    libro(id, tapa, inicio, lomo = tapa) {
      const L = LIBROS[id], total = L.paginas.length, base = Math.max(0, inicio), nom = i => i < 0 ? id + '_tapa' : i >= total ? id + '_dorso' : `${id}_p${i}`, h = 1, w = prop(nom(base)) / 2, n = 28;
      const limitar = v => Math.max(0, Math.min(1, v)), perfil = t => .012 + .075 * (1 - Math.exp(-t * 11)) * (1 - .55 * t), libro = new T.Group(), g = grupo(libro), partido = PARTIDOS[id];
      // Un bloque es el alto entero del libro o una de sus mitades: v0 y v1 van de arriba (0) a abajo (1)
      const bloque = (v0, v1) => {
        const alto = v1 - v0, cy = .5 - (v0 + v1) / 2, todo = new T.Group(); libro.add(todo);
        const lados = [-1, 1].map(lado => {
          const m = new T.Group(), taco = new T.Group(), mat = pagina(nom(base)), pag = hoja(w, alto, u => perfil(lado > 0 ? u : 1 - u), mat, lado > 0 ? .5 : 0, lado > 0 ? 1 : .5), u = pag.geometry.attributes.uv; pag.position.set(lado * w / 2, cy, 0); taco.add(pag);
          for (let i = 0; i < u.count; i++) u.setY(i, 1 - v1 + alto * u.getY(i));
          const v = [], ix = [], y0 = cy - alto / 2, y1 = cy + alto / 2; // canto de las hojas: arriba, abajo y al costado
          const muro = pts => { const b = v.length / 3; pts.forEach(q => v.push(...q)); for (let i = 0; i < pts.length - 2; i += 2) ix.push(b + i, b + i + 1, b + i + 2, b + i + 1, b + i + 3, b + i + 2); };
          for (const y of [y0, y1]) muro([...Array(n + 1)].flatMap((_, i) => { const t = i / n; return [[lado * w * t, y, 0], [lado * w * t, y, perfil(t)]]; }));
          muro([[lado * w, y0, 0], [lado * w, y0, perfil(1)], [lado * w, y1, 0], [lado * w, y1, perfil(1)]]);
          const c = new T.BufferGeometry(); c.setAttribute('position', new T.BufferAttribute(new Float32Array(v), 3)); c.setIndex(ix); c.computeVertexNormals(); taco.add(new T.Mesh(c, new T.MeshStandardMaterial({ color: '#8f8a80', roughness: 1, side: T.DoubleSide })));
          m.add(taco, caja(w + .02, alto + (alto < 1 ? .015 : .03), .014, liso(tapa, .6), lado * (w / 2 + .008), cy + (alto < 1 ? Math.sign(cy) * .0075 : 0), -.008)); todo.add(m); return { lado, m, taco, mat };
        });
        // Hoja suelta: cada columna de puntos sigue un arco; sirve para las que giran sobre el lomo y para las solapas
        const suelta = donde => {
          const geo = new T.PlaneGeometry(1, 1, n, 6), uv = geo.attributes.uv, p = geo.attributes.position, us = Array.from({ length: p.count }, (_, i) => uv.getX(i)), vs = Array.from({ length: p.count }, (_, i) => 1 - uv.getY(i));
          const a = new T.Mesh(geo, pagina(nom(base))), b = new T.Mesh(geo.clone(), pagina(nom(base), { side: 1 })), ub = b.geometry.attributes.uv; b.geometry.setAttribute('position', p); b.geometry.setAttribute('normal', geo.attributes.normal);
          const o = grupo(a, b); a.frustumCulled = b.frustumCulled = false; donde.add(o);
          return { o, poner(fa, fb, ua, uv2, en, x0, sentido, e, y0 = v0, y1 = v1) { // ua y uv2: de qué parte de la imagen sale cada cara
            a.material.map = foto(fa); b.material.map = foto(fb); const xs = [0], hs = [0]; for (let k = 1; k <= n; k++) { const q = en((k - .5) / n); xs[k] = xs[k - 1] + Math.cos(q) * w / n; hs[k] = hs[k - 1] + Math.sin(q) * w / n; }
            us.forEach((t0, k) => { const t = sentido > 0 ? t0 : 1 - t0, c = Math.round(t * n), q = en(t), d = e(t), y = y0 + (y1 - y0) * vs[k]; p.setXYZ(k, x0 + sentido * (xs[c] - Math.sin(q) * d), .5 - y, hs[c] + Math.cos(q) * d); uv.setXY(k, ua[0] + (ua[1] - ua[0]) * t, 1 - y); ub.setXY(k, uv2[0] + (uv2[1] - uv2[0]) * t, 1 - y); });
            p.needsUpdate = uv.needsUpdate = ub.needsUpdate = true; geo.computeVertexNormals(); geo.attributes.normal.needsUpdate = true;
          } };
        };
        const aire = suelta(todo), solapas = Object.keys(L.solapas).length && alto === 1 ? lados.map(l => suelta(l.m)) : [];
        // izq y der: lo que se ve quieto; pasa: { de, a, u, tira } es la hoja en el aire; abre: { k, u } es un desplegable
        return { todo, poner(izq, der, avance, giro, pasa, abre) {
          const zs = [avance, 1 - avance].map(q => .35 + .65 * limitar(q));
          lados.forEach((l, k) => { const j = k ? der : izq; l.m.rotation.y = -l.lado * giro; l.taco.scale.z = zs[k]; l.m.visible = j >= 0 && j < total; if (l.m.visible) l.mat.map = foto(nom(j)); });
          aire.o.visible = !!pasa; if (pasa) {
            const { de, a, u, tira } = pasa, dura = de < 0 || a >= total, ang = giro + (Math.PI - 2 * giro) * u, curva = Math.sin(Math.PI * u) * (dura ? .15 : .95), z = zs[1] * (1 - u) + zs[0] * u, l = Math.cos(Math.PI * u);
            aire.poner(nom(de), nom(a), de < 0 ? [0, 1] : [.5, 1], a >= total ? [1, 0] : [.5, 0], t => ang + curva * (.55 - t), 0, 1, t => (perfil(t) * z + .004) * l + .002, ...(tira || []));
          }
          solapas.forEach((s, k) => { const d = abre && L.solapas[abre.k]; s.o.visible = !!d && (d[0] === 'ambas' || k === 1); if (!s.o.visible) return;
            const u = abre.u, ang = Math.PI * u, curva = Math.sin(ang) * .5, z = perfil(1) * zs[k] + .006, izq = !k; // bisagra en el borde de afuera; plegada, tapa la página
            s.poner(nom(abre.k - 1), `${id}_s${abre.k}`, izq ? [0, .5] : [1, .5], izq ? [.5, 0] : [.5, 1], t => ang + curva * (.5 - t), (izq ? -1 : 1) * w, izq ? 1 : -1, t => (perfil(1 - t) - perfil(1)) * zs[k] * Math.max(0, Math.cos(ang))); s.o.position.z = z;
          });
        } };
      };
      const entero = bloque(0, 1), mitades = partido ? [bloque(0, .4985), bloque(.5015, 1)] : [], cerrado = hacer.cerrado(id + '_tapa', id + '_dorso', lomo, w); g.add(cerrado.g); if (!partido && total < 2) cerrado.g.scale.z = .45;
      const crece = Math.hypot(w, h / 2) / Math.hypot(w / 2, h / 2) * .95, r = { g, total, inicio, razon: 2 * w / h, partido: !!partido, x: 0, y: 0, z: 0,
        doble: i => i in L.solapas, // pasar de largo un desplegable lleva dos movimientos
        fines: partido && partido.mitades.map(m => m.length), // última posición de cada mitad antes de las hojas enteras del final
        imagenes: () => [nom(-1), nom(total), ...L.paginas.map((_, i) => nom(i)), ...Object.keys(L.solapas).map(i => `${id}_s${i}`)].map(foto),
        mover(pos, abajo = pos) {
          const F = r.fines, suelto = F && pos >= 1 && abajo >= 1 && pos <= F[0] && abajo <= F[1]; if (F && !suelto && pos > 1) pos = total - 2 + pos - F[0];
          const a = suelto ? 1 : limitar(Math.min(pos + 1, total - pos)), atras = pos > total / 2, ya = a <= 0, giro = .13 * a; cerrado.g.visible = ya; cerrado.g.rotation.y = atras ? Math.PI : 0; libro.visible = !ya; r.abierto = !ya;
          for (const k of ['x', 'y', 'z']) r[k] = cerrado[k] + ({ x: -.32, y: .4, z: .05 }[k] - cerrado[k]) * a;
          g.scale.setScalar(crece + (1 - crece) * a); libro.position.x = (atras ? 1 : -1) * w / 2 * (1 - a); if (ya) return;
          entero.todo.visible = !suelto; mitades.forEach(m => { m.todo.visible = !!suelto; });
          if (suelto) return mitades.forEach((m, k) => { const q = k ? abajo : pos, V = partido.mitades[k], i = Math.floor(q), u = q - i, de = V[i - 1], b = u ? V[i] : de; m.poner(de, b, de / (total - 1), giro, u ? { de, a: b, u, tira: partido.tiras[b] } : null); });
          const i = Math.floor(pos), u = pos - i; let izq = i, der = i, pasa = null, abre = null;
          if (!u) { if (r.doble(i)) abre = { k: i, u: 1 }; }
          else if (r.doble(i + 1)) { izq = der = i + 1; abre = { k: i + 1, u }; }
          else if (r.doble(i)) { if (u < .5) abre = { k: i, u: 1 - 2 * u }; else { izq = i - 1; der = i + 1; pasa = { de: i - 1, a: i + 1, u: 2 * u - 1 }; } }
          else { der = i + 1; pasa = { de: i, a: i + 1, u }; }
          entero.poner(izq, der, total < 2 ? .5 : limitar(pos / (total - 1)), giro, pasa, abre);
          if (abre) { const ambas = L.solapas[abre.k][0] === 'ambas', e = (1 - Math.cos(Math.PI * abre.u)) / 2, ancho = ambas ? 2 : 1.5; g.scale.setScalar(1 - e * (1 - 1.08 * Math.hypot(w, .5) / Math.hypot(w * ancho, .5))); libro.position.x = ambas ? 0 : -w / 2 * e; }
        } };
      r.reposo = partido ? partido.mitades.map(m => m.findLastIndex(v => v <= inicio) + 1) : [inicio, inicio]; r.mover(base); return r;
    },
    cerrado(id, dorso, lomo, w = prop(id)) {
      const h = 1, d = .085;
      return { g: grupo(caja(w - .02, h - .025, d - .02, hojas, 0, 0, 0), malla(new T.PlaneGeometry(w, h), pagina(id, { roughness: .55 }), 0, 0, d / 2 + .001), caja(w, h, .01, liso('#111'), 0, 0, d / 2 - .005), caja(w, h, .01, liso('#111'), 0, 0, -d / 2 + .005),
        (() => { const a = malla(new T.PlaneGeometry(w, h), pagina(dorso), 0, 0, -d / 2 - .001); a.rotation.y = Math.PI; return a; })(), caja(.008, h, d, liso(lomo, .6), -w / 2, 0, 0)), x: .14, y: .5, z: -.04 };
    },
    laminas(...ids) {
      const g = new T.Group(), n = ids.length;
      ids.forEach((id, i) => { const a = prop(id), h = Math.sqrt(1 / a) * (n > 1 ? .82 : 1), w = h * a, f = (u, v) => .05 * Math.sin(u * Math.PI) + .035 * (v - .5) * (u - .5), m = grupo(hoja(w, h, f, papel(id)), hoja(w, h, f, new T.MeshStandardMaterial({ color: '#d9d5cb', roughness: .9, side: 1 })));
        const t = n > 1 ? i / (n - 1) - .5 : 0; m.position.set(t * .85, -t * .14, t * .5); m.rotation.set(0, 0, -t * .3); g.add(m); });
      return { g, x: .1, y: .4, z: 0 };
    },
    // Afiches: el papel cuelga con caída y levanta una punta; uno solo lleva varillas, varios se despliegan juntos
    papel(...ids) {
      const g = new T.Group(), n = ids.length;
      ids.forEach((id, k) => {
        const a = prop(id), h = Math.min(1.9, Math.sqrt(1.45 / a)) * (k ? .74 : 1), w = h * a, fina = w < .7, m = new T.Group(), geo = new T.PlaneGeometry(w, h, 24, 60), p = geo.attributes.position, uv = geo.attributes.uv;
        const f = (u, v) => fina ? .1 * Math.sin(v * 5.2) + .02 * Math.sin(u * 3.1) : .13 * Math.sin(v * 5.6 + k + u * 1.1) + .05 * Math.sin(u * 3.1 + k) + 1.1 * Math.max(0, u * .7 + (1 - v) * .75 - .95) ** 1.4;
        for (let i = 0; i < p.count; i++) p.setZ(i, f(uv.getX(i), uv.getY(i))); geo.computeVertexNormals();
        m.add(new T.Mesh(geo, papel(id, { roughness: .45 })), new T.Mesh(geo, new T.MeshStandardMaterial({ color: '#c9c5bb', roughness: .9, side: 1 })));
        if (n === 1) for (const s of fina ? [-1, 1] : [1]) { const v = malla(new T.CylinderGeometry(.018, .018, w + .07, 16), metal, 0, s * h / 2, f(.5, s > 0 ? 1 : 0)); v.rotation.order = 'YXZ'; v.rotation.set(0, fina ? 0 : -Math.atan2(f(1, 1) - f(0, 1), w), Math.PI / 2); m.add(v); }
        if (k) { m.position.set(k === 1 ? .62 : -.62, k === 1 ? .1 : -.08, -.2 * k); m.rotation.z = k === 1 ? -.1 : .09; } g.add(m);
      });
      return { g, x: .12, y: n > 1 ? .45 : .2, z: -.05 };
    },
    objetos(remeras, bolsa, ...pines) {
      const g = new T.Group();
      const tela = (id, alto, x, y, z, giro) => { const w = alto * prop(id), m = new T.Group(), n = 9; for (let i = 0; i < n; i++) m.add(hojaEn(w, alto, (u, v) => (i / (n - 1) - .5) * .07 + .05 * Math.sin(u * 5) * Math.sin(v * 3.2), papel(id, { alphaTest: .5, roughness: .8, color: i === n - 1 ? '#fff' : '#999', side: T.DoubleSide, ...(i === n - 1 && id === remeras ? { emissive: '#fff', emissiveMap: foto(id), emissiveIntensity: .5 } : {}) }))); m.position.set(x, y, z); m.rotation.z = giro; g.add(m); };
      tela(remeras, 1.05, .12, .22, 0, 0); tela(bolsa, .95, -.5, -.3, .28, .06);
      pines.forEach((id, i) => { const r = .17, c = malla(new T.CylinderGeometry(r, r, .05, 40), metal), t = malla(new T.CircleGeometry(r * .98, 40), papel(id, { roughness: .25 }), 0, 0, .026), u = t.geometry.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, .5 + (u.getX(k) - .5) * .95, .5 + (u.getY(k) - .5) * .95); c.rotation.x = Math.PI / 2; const p = grupo(c, t); p.position.set(.32 + i * .38, -.55 + i * .06, .3); g.add(p); });
      return { g, x: .12, y: .5, z: 0 };
    },
    celulares(...ids) {
      const uno = id => { const w = .5, h = 1.04, p = grupo(suave(w, h, .055, .027, metal), cara(w - .012, h - .012, .068, id, goma, .0276), cara(w - .035, h - .035, .056, id, brillo(id), .0282), (() => { const c = cara(.12, .03, .015, id, goma, .0288); c.position.y = h / 2 - .055; return c; })(), caja(.008, .12, .02, metal, w / 2 + .001, .16, 0), caja(.008, .07, .02, metal, -w / 2 - .001, .22, 0), suave(.2, .2, .03, .014, oscuro, -.11, .37, -.03));
        for (const [x, y] of [[-.15, .41], [-.07, .33]]) { const l = malla(new T.CylinderGeometry(.036, .036, .02, 24), goma, x, y, -.05); l.rotation.x = Math.PI / 2; p.add(l); } return p; };
      const n = ids.length, g = new T.Group(); ids.forEach((id, i) => { const p = uno(id), s = n === 1 ? 0 : i === 0 ? 0 : i === 1 ? 1 : -1; p.position.set(n === 2 ? (i ? .3 : -.26) : s * .5, n === 2 ? (i ? .08 : -.04) : s ? .04 : 0, i ? -.26 : .08); p.rotation.z = n === 1 ? 0 : -s * .1; g.add(p); }); return { g, x: .12, y: .5, z: -.05 };
    },
    notebook(id) {
      const w = 1.4, d = .92, h = .88, base = suave(w, .04, d, .018, metal), c = document.createElement('canvas'); c.width = 512; c.height = 220; const k = c.getContext('2d'); k.fillStyle = '#17181a'; k.fillRect(0, 0, 512, 220); k.fillStyle = '#2b2d31'; for (let f = 0; f < 5; f++) for (let i = 0; i < 14; i++) if (f < 4 || i < 4 || i > 8) k.fillRect(6 + i * 36, 6 + f * 42, 31, 37); k.fillRect(150, 174, 175, 37);
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const tec = malla(new T.PlaneGeometry(1.2, .44), new T.MeshStandardMaterial({ map: t, roughness: .8 }), 0, .021, -.13), pad = malla(new T.PlaneGeometry(.42, .25), liso('#7b7e83', .4, .7), 0, .021, .28); tec.rotation.x = pad.rotation.x = -Math.PI / 2;
      const tapa = grupo(suave(w, h, .028, .013, metal, 0, h / 2, 0), malla(new T.PlaneGeometry(w - .03, h - .03), goma, 0, h / 2, .0146), cara(w - .07, h - .09, .015, id, brillo(id), .0152)); tapa.children[2].position.y = h / 2 + .012; tapa.position.set(0, .02, -d / 2 + .02); tapa.rotation.x = -.28;
      const g = grupo(base, tec, pad, tapa); g.position.y = -.35; return { g: grupo(g), x: .3, y: .5, z: 0 };
    },
    visor(id) {
      const w = 1.24, h = .66, g = new T.Group(), extr = (a, b, q, p, m, z) => malla(new T.ExtrudeGeometry(redondo(a, b, q), { depth: p, bevelEnabled: true, bevelSize: .03, bevelThickness: .04, bevelSegments: 5, curveSegments: 14 }), m, 0, 0, z);
      g.add(extr(w - .04, h - .04, .24, .26, blanco, 0), extr(w - .2, h - .14, .2, .2, goma, -.22), cara(w - .02, h - .02, .25, id, goma, .302), cara(w - .09, h - .09, .22, id, brillo(id), .306));
      // correa: una banda sale de los costados del visor y rodea la nuca; otra va del borde de arriba a la misma nuca
      const banda = (curva, ancho, plano, m) => {
        const n = 48, geo = new T.BoxGeometry(1, 1, 1, 1, 1, n), p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) { const t = p.getZ(i) + .5, c = curva(t), a = curva(Math.max(0, t - .01)), b = curva(Math.min(1, t + .01)), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, e = p.getX(i) * ancho(t), f = p.getY(i) * .035;
          if (plano) p.setXYZ(i, c[0] + d[2] / l * f, c[1] + e, c[2] - d[0] / l * f); else p.setXYZ(i, c[0] + e, c[1] + d[2] / l * f, c[2] - d[1] / l * f); }
        geo.computeVertexNormals(); return new T.Mesh(geo, m);
      };
      const tela = new T.MeshStandardMaterial({ color: '#cfccc5', roughness: .9, side: T.DoubleSide }), fondo = -.98;
      g.add(banda(t => { const a = Math.PI * t, s = Math.sin(a); return [-Math.cos(a) * (.615 - .05 * s), -.02 * s, .12 + (fondo - .12) * s ** .8]; }, t => .13 + .17 * Math.sin(Math.PI * t) ** 8, true, tela));
      g.add(banda(t => { const q = 1 - t, b = [q ** 3, 3 * q * q * t, 3 * q * t * t, t ** 3]; return [0, b[0] * .29 + b[1] * .6 + b[2] * .62 + b[3] * .06, b[0] * .14 - b[1] * .1 - b[2] * .82 + b[3] * fondo]; }, () => .13, false, tela));
      for (const s of [-1, 1]) g.add(suave(.05, .2, .26, .022, blanco, s * .615, 0, .12)); g.add(suave(.17, .05, .12, .02, blanco, 0, .315, .13));
      return { g, x: .16, y: .62, z: 0 };
    },
    totem(id) { const w = 1.15, h = w / prop(id), p = grupo(suave(w + .06, h + .06, .06, .02, blanco), cara(w, h, .02, id, brillo(id), .0306)); p.position.set(0, .45, .06); p.rotation.x = -.5; return { g: grupo(p, suave(.24, .95, .1, .02, blanco, 0, -.08, -.02), suave(.62, .04, .44, .015, blanco, 0, -.57, 0)), x: .22, y: .5, z: 0 }; },
    pantalla(id) { const a = prop(id), w = Math.sqrt(1.25 * a), h = w / a; return { g: grupo(suave(w + .05, h + .05, .05, .02, oscuro), malla(new T.PlaneGeometry(w, h), brillo(id), 0, 0, .0255), suave(w * .5, h * .5, .07, .03, oscuro, 0, 0, -.05), caja(.09, .3, .04, metal, 0, -h / 2 - .1, -.06), suave(.5, .025, .3, .01, metal, 0, -h / 2 - .25, -.02)), x: .1, y: .5, z: 0 }; },
    escritorio(id) { // pantalla con teclado y mouse
      const g = hacer.pantalla(id).g, a = prop(id), alto = Math.sqrt(1.25 * a) / a, y = -alto / 2 - .262, c = document.createElement('canvas'); c.width = 640; c.height = 220; const k = c.getContext('2d'); k.fillStyle = '#1b1c1f'; k.fillRect(0, 0, 640, 220); k.fillStyle = '#54575e';
      for (let f = 0; f < 5; f++) for (let i = 0; i < 15; i++) if (f < 4 || i < 3 || i > 10) k.fillRect(10 + i * 41.5, 10 + f * 41, 35, 34); k.fillRect(10 + 3 * 41.5, 174, 8 * 41.5 - 6, 34);
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const tapa = malla(new T.PlaneGeometry(.92, .315), new T.MeshStandardMaterial({ map: t, roughness: .7 }), 0, .0205, 0); tapa.rotation.x = -Math.PI / 2;
      const teclado = grupo(suave(.96, .04, .35, .015, metal), tapa); teclado.position.set(-.12, y + .02, .56); teclado.rotation.x = .16;
      const cuerpo = malla(new T.SphereGeometry(1, 32, 20), blanco); cuerpo.scale.set(.085, .06, .135); const mouse = grupo(cuerpo, caja(.004, .02, .11, goma, 0, .05, -.06), caja(.02, .02, .045, goma, 0, .055, -.06)); mouse.position.set(.56, y + .03, .56); mouse.rotation.y = -.12;
      g.add(teclado, mouse); return { g, x: .56, y: .5, z: 0 };
    },
    // El modelo de Blender, con sus materiales metálicos (pirana.py)
    modelo({ v, n, i }, color, orm) {
      const bytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0)).buffer, q = new Int16Array(bytes(v)), g = new T.BufferGeometry(), uv = new Float32Array(q.length / 3 * 2);
      for (let k = 0; k < q.length / 3; k++) { uv[k * 2] = q[k * 3] / 65000 + .5; uv[k * 2 + 1] = q[k * 3 + 1] / 65000 + .5; }
      g.setAttribute('position', new T.BufferAttribute(Float32Array.from(q, a => a / 65000), 3)); g.setAttribute('normal', new T.BufferAttribute(Float32Array.from(new Int8Array(bytes(n)), a => a / 40), 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(new T.BufferAttribute(new Uint32Array(bytes(i)), 1));
      const o = foto(orm); o.colorSpace = ''; return { g: grupo(new T.Mesh(g, new T.MeshStandardMaterial({ map: foto(color), roughnessMap: o, metalnessMap: o, metalness: 1, roughness: 1, envMapIntensity: 2.6 }))), x: .08, y: .5, z: 0 };
    }
  };

  const objetos = {}, V = new T.Matrix4(), P = new T.Matrix4();
  for (const [forma, ...a] of Object.values(FORMAS)) { if (forma === 'libro') for (const q of ['_tapa', '_dorso', `_p${Math.max(0, a[2])}`]) foto(a[0] + q); else a.filter(t => TEXTURAS[t]).forEach(foto); }
  Promise.all(cargas).then(() => { // se arma cuando se conocen las proporciones; el centro y el tamaño quedan normalizados (los de un libro, abierto)
    for (const id in FORMAS) { const [forma, ...args] = FORMAS[id], o = hacer[forma](...args), s = new T.Box3().setFromObject(o.g).getBoundingSphere(new T.Sphere()); o.g.position.sub(s.center); o.mover?.(...o.reposo); const raiz = grupo(grupo(o.g)); raiz.scale.setScalar(1 / s.radius); raiz.children[0].rotation.order = 'XYZ'; const fin = grupo(raiz); fin.visible = false; escena.add(fin); objetos[id] = Object.assign(o, { fin, giro: raiz.children[0] }); }
    listo();
  });

  return {
    lienzo: r.domElement, tiene: id => !!objetos[id], libro: id => objetos[id]?.mover && objetos[id],
    leer: id => Promise.all(objetos[id].imagenes().map(t => t.image.decode?.().catch(() => {}))),
    // Dibuja cada objeto en su recorte de una misma lámina, con la perspectiva exacta que le toca en el mapa.
    // pedidos: { id, x, y (pantalla), rs (radio en px), h (distancia), r (radio en el mundo), luz, giro, inclina, frente (0 a 1, mira de frente) }
    pintar(pedidos, { W, H, F, ox, oy, dpr }) {
      const van = pedidos.filter(o => objetos[o.id]).map(o => { const x = Math.max(0, Math.floor(o.x - o.rs)), y = Math.max(0, Math.floor(o.y - o.rs)); return { o, x, y, w: Math.min(W, Math.ceil(o.x + o.rs)) - x, h: Math.min(H, Math.ceil(o.y + o.rs)) - y }; }).filter(t => t.w > 2 && t.h > 2).sort((a, b) => b.h - a.h);
      const LW = 2048, LH = 2048; let e = dpr, cabe = false;
      for (let k = 0; k < 14 && !cabe; k++, e *= .85) { let x = 0, y = 0, f = 0; cabe = true; for (const t of van) { t.e = e; t.pw = Math.ceil(t.w * e); t.ph = Math.ceil(t.h * e); if (x + t.pw > LW) { x = 0; y += f + 2; f = 0; } t.px = x; t.py = y; x += t.pw + 2; f = Math.max(f, t.ph); if (y + t.ph > LH || t.pw > LW) cabe = false; } }
      if (r.domElement.width !== LW) r.setSize(LW, LH, false); r.setScissorTest(false); r.clear(); r.setScissorTest(true); const sale = {};
      for (const t of van) {
        const { o } = t, b = objetos[o.id], n = Math.max(1, o.h - o.r * 1.6), f = o.h + o.r * 2;
        P.set(2 * F / t.w, 0, 1 - 2 * (ox - t.x) / t.w, 0, 0, 2 * F / t.h, 2 * (oy - t.y) / t.h - 1, 0, 0, 0, -(f + n) / (f - n), -2 * f * n / (f - n), 0, 0, -1, 0);
        camara.projectionMatrix.copy(P); camara.projectionMatrixInverse.copy(P).invert();
        b.fin.position.set((o.x - ox) * o.h / F, -(o.y - oy) * o.h / F, -o.h); b.fin.scale.setScalar(o.r); const fr = o.frente || 0; b.giro.rotation.set(b.x * (1 - .3 * fr) + o.inclina * (1 - .5 * fr), (b.y + o.giro) * (1 - .75 * fr), b.z * (1 - fr)); b.fin.visible = true;
        r.toneMappingExposure = o.luz; const y = LH - t.py - t.ph; r.setViewport(t.px, y, t.pw, t.ph); r.setScissor(t.px, y, t.pw, t.ph); r.render(escena, camara); b.fin.visible = false;
        sale[o.id] = t;
      }
      return sale;
    }
  };
}
