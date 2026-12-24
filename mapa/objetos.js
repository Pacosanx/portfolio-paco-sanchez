// Cada pieza como objeto 3D: libro, afiche, celular, notebook, visor, etc. Los modelos se arman acá con three.js (three.js)
// y las imágenes de texturas/; el de Piraña es el original de Blender (pirana.js) y los de las exploraciones, los de sus escenas de Spline (spline-*.js). Los libros descansan con copias chicas de sus páginas
// y, al abrirlos, piden las del visor del portfolio (assets/libros). crearObjetos() devuelve null si el navegador no tiene WebGL 2.
const LIBROS = MAPA.libro;
const FORMAS = {
  'pericarion.vr': ['visor', 'pericarion_vr'], 'pericarion.demo': ['escritorio', 'pericarion_demo'], 'pericarion.web': ['notebook', 'pericarion'],
  'metaphex.video': ['pantalla', 'metaphex_video'], 'metaphex.web': ['notebook', 'metaphex'], fachada: ['notebook', 'fachada'], espora: ['notebook', 'espora'],
  'maradona.editorial': ['libro', 'maradona', 6], 'maradona.web': ['notebook', 'maradona_web'], 'maradona.vr': ['visor', 'maradona_vr'],
  sonidos: ['visor', 'sonidos'], pesadilla: ['visor', 'pesadilla'], micromundos: ['totem', 'micromundos'],
  espacial: ['libro', 'espacial', 4], tipografico: ['libro', 'tipografico', 1], registros: ['libro', 'registros', 7], vaiven: ['libro', 'vaiven', -1],
  esquematica: ['papel', 'esquematica'], maldad: ['papel', 'maldad'], 'dillom.publicacion': ['libro', 'dillom', 1], 'dillom.afiche': ['libro', 'limbo', 1], 'afiche.afiche': ['papel', 'afiche'], 'afiche.brochure': ['libro', 'brochure', -1],
  'mutar1.afiches': ['libro', 'mutar_v1', 1], 'mutar1.redes': ['celulares', 'mutar1_t1', 'mutar1_t2'], 'mutar1.objetos': ['objetos', 'mutar1_remeras', 'mutar1_bolsa', 'mutar1_pin2', 'mutar1_pin'],
  'mutar2.afiches': ['libro', 'mutar', 1], 'mutar2.redes': ['celulares', 'mutar2_t1', 'mutar2_t2', 'mutar2_t3'], 'mutar2.objetos': ['objetos', 'mutar2_remeras', 'mutar2_bolsa', 'mutar2_pin', 'mutar2_pin2'],
  lenguajes: ['laminas', 'lenguajes_d', 'lenguajes_c', 'lenguajes_b', 'lenguajes_a'], ilustracion: ['laminas', 'ilustracion_c', 'ilustracion_b', 'ilustracion_a'],
  historias: ['celulares', 'historias_a', 'historias_c', 'historias_b'], nexo: ['celulares', 'nexo_a', 'nexo_b'], filtros: ['celulares', 'filtros'],
  'exploraciones.plantas': ['spline', 'plantas'], 'exploraciones.tienda': ['spline', 'tienda'], 'exploraciones.metaverso': ['spline', 'metaverso'], 'exploraciones.warp': ['spline', 'warp'], 'exploraciones.gates': ['spline', 'gates'], 'exploraciones.touch': ['pantalla', 'lab_touch'],
  motion: ['pantalla', 'motion'], cinetica: ['pantalla', 'cinetica'], darkside: ['pantalla', 'darkside'], pirana: ['modelo', 'pirana', 'pirana_orm']
};

function crearObjetos(listo) {
  const T = THREE; let r;
  try { r = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch { return null; }
  r.setPixelRatio(1); r.autoClear = false; r.toneMapping = T.NeutralToneMapping; r.setClearColor(0, 0);
  const escena = new T.Scene(), camara = new T.Camera(); camara.matrixAutoUpdate = false;
  escena.environment = new T.PMREMGenerator(r).fromScene(new T.RoomEnvironment(), .04).texture; escena.environmentIntensity = .55;
  const luz = (i, x, y, z) => { const l = new T.DirectionalLight('#fff', i); l.position.set(x, y, z); escena.add(l); }; luz(1.9, -3, 5, 6); luz(1.4, 5, 2, -4); luz(.8, -5, -2, -4);

  const fotos = {}, impresa = id => /_([psv]\d+|tapa|dorso)$/.test(id);
  function foto(id) {
    if (fotos[id]) return fotos[id]; const t = fotos[id] = new T.Texture(); t.colorSpace = impresa(id) ? '' : T.SRGBColorSpace; t.anisotropy = 16; return t;
  }
  const traer = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => (i.decode?.() ?? Promise.resolve()).catch(() => {}).then(() => ok(i)); i.onerror = () => no(new Error(src)); i.src = src; });
  const poner = (t, i) => { t.dispose(); t.image = i; t.needsUpdate = true; }; // dispose: la medida puede cambiar
  const chica = id => { const t = foto(id); return t.chica ??= traer(`${MAPA.base}texturas/${id}.webp`).then(i => { if (!t.image) poner(t, i); }); };
  const codigo = n => new Promise((ok, no) => { const s = document.createElement('script'); s.src = MAPA.base + n; s.onload = ok; s.onerror = () => no(new Error(n)); document.head.append(s); });
  const prop = id => { const i = foto(id).image; return i.width / i.height || 1; };
  const papel = (id, o = {}) => new T.MeshStandardMaterial({ map: foto(id), roughness: .72, envMapIntensity: .7, ...o });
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
    // Libro que se hojea o afiche que se despliega: los arma el código del visor del portfolio (libros.js). mover(pos) lo deja en una página;
    // la fracción es la hoja en el aire, -1 es la tapa y total, la contratapa. giros guarda cuánto está pasado cada inserto.
    libro(id, inicio) {
      const L = LIBROS[id], total = L.spreads, w = prop(id + '_tapa'), plegable = !!L.unfold, partes = L.cuts, limitar = v => Math.max(0, Math.min(1, v)), lomo = L.spine, img = n => foto(`${id}_${n}`);
      const flaps = L.flaps || {}, giros = Object.fromEntries(Object.entries(flaps).map(([i, l]) => [i, l.map(() => 0)]));
      const m = plegable ? VISOR.crearPlegable(T, { despliega: L.unfold, canto: lomo, w, foto: img }) : VISOR.crearLibro(T, { total, solapas: L.foldouts || {}, insertos: flaps, giros, cortes: partes, lomo, tapas: L.boards || lomo, mate: L.matte, w, foto: img });
      m.g.traverse(o => [].concat(o.material || []).forEach(q => { if (q.map) q.color.setScalar(.62); })); // acá hay más luz que en el visor: más oscuro, para que no queme las hojas
      const g = grupo(m.g), radio = Math.hypot(w, plegable ? 1 : .5), abierta = plegable ? { x: .06, y: .34, z: -.03 } : { x: -.32, y: .4, z: .05 }, cerrada = { x: .14, y: .5, z: -.04 };
      const r = { g, total, inicio, radio, plegable, partido: !!partes, giros, x: 0, y: 0, z: 0, doble: m.doble,
        fines: partes && partes.halves.map(l => l.length), // última posición de cada mitad antes de las hojas enteras del final
        cosido: i => !!VISOR.cosido(flaps[i]), insertos: m.insertos, voltear: m.voltear,
        mover(pos, abajo = pos) {
          const { a, ancho, alto = 1 } = m.mover([pos, abajo]), e = (.95 + .05 * a) * radio / Math.hypot(ancho / 2, alto / 2), k = Math.min(e, plegable ? 1.5 : 9);
          g.scale.setScalar(k); r.abierto = a > 0; r.mide = [ancho * k / radio, alto * k / radio]; for (const c of ['x', 'y', 'z']) r[c] = cerrada[c] + (abierta[c] - cerrada[c]) * a;
        } };
      // Páginas grandes: de a una doble y sin esperar a las demás. En un libro cortado en mitades se combinan todas, así que van juntas.
      const llegan = {}, lista = new Set(), numero = n => +n.slice(1), necesita = i => plegable || partes ? L.paginas : [i < 0 ? 'tapa' : i >= total ? 'dorso' : 'p' + i, ...i in (L.foldouts || {}) ? ['s' + i, i ? 'p' + (i - 1) : 'tapa'] : [], ...i in flaps ? ['v' + i] : []];
      const grande = n => llegan[n] ??= traer(`${MAPA.libros}${id}/${n}.webp`).then(i => { poner(img(n), i); lista.add(n); }, e => { delete llegan[n]; throw e; });
      r.lista = i => necesita(i).every(n => lista.has(n)); r.preparar = i => Promise.all(necesita(i).map(grande));
      r.leer = async (i, sigue) => { // primero la que se ve y sus vecinas; el resto, de a poco y mientras siga abierto
        await Promise.all([r.preparar(i), r.preparar(i + 1), r.preparar(i - 1)]);
        (async () => { for (let d = 2; d <= total + 1; d++) for (const j of [i + d, i - d]) if (j >= -1 && j <= total) { if (!sigue()) return; await r.preparar(j); } })().catch(() => {});
      };
      r.aligerar = i => { for (const n of lista) if (i == null || (/\d/.test(n) && Math.abs(numero(n) - i) > 3 && !partes)) img(n).dispose(); }; // libera la placa de video: la imagen queda y vuelve a subir si hace falta
      r.reposo = partes ? partes.halves.map(l => l.findLastIndex(v => v <= inicio) + 1) : [inicio, inicio]; return r;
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
      const tela = (id, alto, x, y, z, giro) => { const w = alto * prop(id), m = new T.Group(), n = 16; for (let i = 0; i < n; i++) m.add(hojaEn(w, alto, (u, v) => (i / (n - 1) - .5) * .07 + .05 * Math.sin(u * 5) * Math.sin(v * 3.2), papel(id, { alphaTest: .5, alphaToCoverage: true, roughness: .8, color: i === n - 1 ? '#fff' : '#999', side: T.DoubleSide, ...(i === n - 1 && id === remeras ? { emissive: '#fff', emissiveMap: foto(id), emissiveIntensity: .5 } : {}) }))); m.position.set(x, y, z); m.rotation.z = giro; g.add(m); };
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
    // El marco sigue la curva de la pantalla, con el mismo ancho en los lados y en las esquinas
    totem(id) {
      const w = 1.15, h = w / prop(id), q = .055, b = .035, marco = new T.ExtrudeGeometry(redondo(w + 2 * b - .02, h + 2 * b - .02, q + b * 1.17 - .012), { depth: .04, bevelEnabled: true, bevelSize: .01, bevelThickness: .01, bevelSegments: 4, curveSegments: 14 });
      const p = grupo(malla(marco, blanco, 0, 0, -.02), cara(w, h, q, id, brillo(id), .0306)); p.position.set(0, .45, .06); p.rotation.x = -.5; return { g: grupo(p, suave(.24, .95, .1, .02, blanco, 0, -.08, -.02), suave(.62, .04, .44, .015, blanco, 0, -.57, 0)), x: .22, y: .5, z: 0 }; },
    pantalla(id) { const a = prop(id), w = Math.sqrt(1.25 * a), h = w / a; return { g: grupo(suave(w + .05, h + .05, .05, .02, oscuro), malla(new T.PlaneGeometry(w, h), brillo(id), 0, 0, .0255), suave(w * .5, h * .5, .07, .03, oscuro, 0, 0, -.05), caja(.09, .3, .04, metal, 0, -h / 2 - .1, -.06), suave(.5, .025, .3, .01, metal, 0, -h / 2 - .25, -.02)), x: .1, y: .5, z: 0 }; },
    // Los objetos de las escenas de Spline, con materiales parecidos a los suyos
    spline(id) {
      const de = { plantas: { letras: new T.MeshBasicMaterial({ color: '#00f01c', toneMapped: false }), metal: cromo('#e6edf5') }, tienda: { cromo: cromo('#e4e6ee') },
        metaverso: { letras: new T.MeshStandardMaterial({ color: '#0fc4ac', roughness: .45, emissive: '#0a8f80', emissiveIntensity: .2 }) },
        warp: { letras: new T.MeshBasicMaterial({ color: '#ff4d0a', toneMapped: false, transparent: true, opacity: .46, side: T.DoubleSide, depthWrite: false }) },
        gates: { luz: new T.MeshBasicMaterial({ color: '#f4f6f8', side: T.DoubleSide }) } }[id], g = new T.Group();
      for (const k in SPLINE[id]) g.add(new T.Mesh(geometria(SPLINE[id][k], 65000, 120), de[k]));
      return { g, x: .08, y: id === 'plantas' ? .85 : .7, z: 0 };
    },
    escritorio(id) { // pantalla con teclado y mouse
      const g = hacer.pantalla(id).g, a = prop(id), alto = Math.sqrt(1.25 * a) / a, y = -alto / 2 - .262, c = document.createElement('canvas'); c.width = 640; c.height = 220; const k = c.getContext('2d'); k.fillStyle = '#1b1c1f'; k.fillRect(0, 0, 640, 220); k.fillStyle = '#54575e';
      for (let f = 0; f < 5; f++) for (let i = 0; i < 15; i++) if (f < 4 || i < 3 || i > 10) k.fillRect(10 + i * 41.5, 10 + f * 41, 35, 34); k.fillRect(10 + 3 * 41.5, 174, 8 * 41.5 - 6, 34);
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const tapa = malla(new T.PlaneGeometry(.92, .315), new T.MeshStandardMaterial({ map: t, roughness: .7 }), 0, .0205, 0); tapa.rotation.x = -Math.PI / 2;
      const teclado = grupo(suave(.96, .04, .35, .015, metal), tapa); teclado.position.set(-.12, y + .02, .56); teclado.rotation.x = .16;
      const cuerpo = malla(new T.SphereGeometry(1, 32, 20), blanco); cuerpo.scale.set(.085, .06, .135); const mouse = grupo(cuerpo, caja(.004, .02, .11, goma, 0, .05, -.06), caja(.02, .02, .045, goma, 0, .055, -.06)); mouse.position.set(.56, y + .03, .56); mouse.rotation.y = -.12;
      g.add(teclado, mouse); return { g, x: .56, y: .5, z: 0 };
    },
    // El modelo de Blender, con sus materiales metálicos (pirana.py)
    modelo(color, orm) {
      const g = geometria(PIRANA, 65000, 40), q = g.attributes.position.array, uv = new Float32Array(q.length / 3 * 2);
      for (let k = 0; k < q.length / 3; k++) { uv[k * 2] = q[k * 3] + .5; uv[k * 2 + 1] = q[k * 3 + 1] + .5; }
      g.setAttribute('uv', new T.BufferAttribute(uv, 2));
      const o = foto(orm); o.colorSpace = ''; return { g: grupo(new T.Mesh(g, new T.MeshStandardMaterial({ map: foto(color), roughnessMap: o, metalnessMap: o, metalness: 1, roughness: 1, envMapIntensity: 2.6 }))), x: .08, y: .5, z: 0 };
    }
  };

  // Metal líquido: refleja un estudio negro con pocas luces largas, apenas teñidas, para que tenga contraste
  let estudio = null; const cromo = color => {
    if (!estudio) {
      const e = new T.Scene(), panel = (c, w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(7), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); };
      panel('#ffffff', 9, 1.6, 0, 6, 3); panel('#dfe8ff', 1.4, 8, -6, 1, 3); panel('#fff1ea', 1, 7, 5.5, 0, 4.5); panel('#5f7cff', 6, 1.2, 2, -6, 2); panel('#ff7a9a', 1.2, 4, 6, -2, -3); panel('#6fe0c0', 4, .8, -4, -4, 5); panel('#ffffff', 6, 2, 0, 3, -7);
      estudio = new T.PMREMGenerator(r).fromScene(e, .01, .1, 50).texture;
    }
    const m = liso(color, .1, 1); m.envMap = estudio; m.envMapIntensity = 1; return m;
  };
  // Mallas empaquetadas en base64 por pirana.py y spline.py. Con bucles simples: son cientos de miles de valores y se arman en medio de la entrada
  function geometria({ v, n, i }, lado, normal) {
    const bytes = t => { const s = atob(t), b = new Uint8Array(s.length); for (let k = 0; k < b.length; k++) b[k] = s.charCodeAt(k); return b.buffer; }, por = (a, m) => { const f = new Float32Array(a.length); for (let k = 0; k < f.length; k++) f[k] = a[k] / m; return f; }, g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(por(new Int16Array(bytes(v)), lado), 3)); g.setAttribute('normal', new T.BufferAttribute(por(new Int8Array(bytes(n)), normal), 3)); g.setIndex(new T.BufferAttribute(new Uint32Array(bytes(i)), 1)); return g;
  }

  let mira = null; const objetos = {}, P = new T.Matrix4();
  const armar = id => { // cuando se conocen las proporciones; el centro y el tamaño quedan normalizados (los de un libro, abierto)
    const [forma, ...args] = FORMAS[id], o = hacer[forma](...args), s = o.radio ? new T.Sphere(new T.Vector3(), o.radio * 1.03) : new T.Box3().setFromObject(o.g).getBoundingSphere(new T.Sphere()); o.g.position.sub(s.center); o.mover?.(...o.reposo);
    const raiz = grupo(grupo(o.g)); raiz.scale.setScalar(1 / s.radius); raiz.children[0].rotation.order = 'XYZ'; const fin = grupo(raiz); fin.visible = false; escena.add(fin); objetos[id] = Object.assign(o, { fin, giro: raiz.children[0] });
  };
  // Cada pieza aparece apenas llegan sus imágenes, sin esperar a las demás; se arma una por cuadro, para no trabar la entrada
  let fila = Promise.resolve(); const turno = () => fila = fila.then(() => new Promise(ok => document.hidden ? setTimeout(ok) : requestAnimationFrame(() => setTimeout(ok))));
  const todas = Object.entries(FORMAS).map(([id, [forma, ...a]]) => Promise.all([
    ...forma === 'libro' ? ['tapa', 'dorso', ...LIBROS[a[0]].unfold ? ['p0', 'p1'] : [a[1] - 1, a[1]].filter(i => i >= 0).map(i => 'p' + i)].map(q => chica(`${a[0]}_${q}`)) : forma === 'spline' ? [] : a.map(chica),
    ...forma === 'modelo' ? [codigo('pirana.js')] : forma === 'spline' ? [codigo(`spline-${a[0]}.js`)] : []]).then(() => turno()).then(() => { armar(id); listo(); }, e => console.warn('Sin imagen:', e.message)));
  Promise.all(todas).then(() => listo(true));

  return {
    lienzo: r.domElement, tiene: id => !!objetos[id], libro: id => objetos[id]?.mover && objetos[id],
    // Qué inserto de la doble a la vista está en ese punto de la pantalla; -1 si ninguno. Primero las hojitas levantadas y después su lugar.
    insertoEn(id, i, x, y) {
      const V = objetos[id].insertos[i]; if (!V?.length || !mira?.[id]) return -1; const { F, ox, oy } = mira[id];
      const dentro = p => { let s = false; for (let a = 0, b = p.length - 1; a < p.length; b = a++) if (p[a][1] > y !== p[b][1] > y && x < (p[b][0] - p[a][0]) * (y - p[a][1]) / (p[b][1] - p[a][1]) + p[a][0]) s = !s; return s; };
      const Z = V.map(v => v.zonas().map(z => z.map(p => [ox - p.x * F / p.z, oy + p.y * F / p.z]))), suelta = Z.findIndex(z => z.slice(0, -1).some(dentro)); return suelta >= 0 ? suelta : Z.findIndex(z => dentro(z.at(-1)));
    },
    // Dibuja cada objeto en su recorte de una misma lámina, con la perspectiva exacta que le toca en el mapa.
    // pedidos: { id, x, y (pantalla), ox, oy (centro de su perspectiva: la lente del mapa corre el objeto sin deformarlo), rs (radio en px), h (distancia), r (radio en el mundo), luz, giro, inclina, frente (0 a 1, mira de frente) }
    pintar(pedidos, { W, H, F, dpr }) {
      mira = Object.fromEntries(pedidos.map(o => [o.id, { F, ox: o.ox, oy: o.oy }])); const van = pedidos.filter(o => objetos[o.id]).map(o => { const x = Math.max(0, Math.floor(o.x - o.rs)), y = Math.max(0, Math.floor(o.y - o.rs)); return { o, x, y, w: Math.min(W, Math.ceil(o.x + o.rs)) - x, h: Math.min(H, Math.ceil(o.y + o.rs)) - y }; }).filter(t => t.w > 2 && t.h > 2).sort((a, b) => b.h - a.h);
      const LW = 2048, LH = 2048; let e = dpr, cabe = false;
      for (let k = 0; k < 14 && !cabe; k++, e *= .85) { let x = 0, y = 0, f = 0; cabe = true; for (const t of van) { t.e = e; t.pw = Math.ceil(t.w * e); t.ph = Math.ceil(t.h * e); if (x + t.pw > LW) { x = 0; y += f + 2; f = 0; } t.px = x; t.py = y; x += t.pw + 2; f = Math.max(f, t.ph); if (y + t.ph > LH || t.pw > LW) cabe = false; } }
      if (r.domElement.width !== LW) r.setSize(LW, LH, false); r.setScissorTest(false); r.clear(); r.setScissorTest(true); const sale = {};
      for (const t of van) {
        const { o } = t, b = objetos[o.id], n = Math.max(1, o.h - o.r * 1.6), f = o.h + o.r * 2;
        P.set(2 * F / t.w, 0, 1 - 2 * (o.ox - t.x) / t.w, 0, 0, 2 * F / t.h, 2 * (o.oy - t.y) / t.h - 1, 0, 0, 0, -(f + n) / (f - n), -2 * f * n / (f - n), 0, 0, -1, 0);
        camara.projectionMatrix.copy(P); camara.projectionMatrixInverse.copy(P).invert();
        b.fin.position.set((o.x - o.ox) * o.h / F, -(o.y - o.oy) * o.h / F, -o.h); b.fin.scale.setScalar(o.r); const fr = o.frente || 0; b.giro.rotation.set(b.x * (1 - .3 * fr) + o.inclina * (1 - .5 * fr), (b.y + o.giro) * (1 - .75 * fr), b.z * (1 - fr)); b.fin.visible = true;
        r.toneMappingExposure = o.luz; const y = LH - t.py - t.ph; r.setViewport(t.px, y, t.pw, t.ph); r.setScissor(t.px, y, t.pw, t.ph); r.render(escena, camara); b.fin.visible = false;
        sale[o.id] = t;
      }
      return sale;
    }
  };
}
