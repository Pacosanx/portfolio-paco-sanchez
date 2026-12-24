// Lo común a las láminas: el programa, un triángulo que cubre todo y el dibujo del grafo como textura
function armarLamina(gl, fs, nombres) {
  const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const pr = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(pr, h); }
  gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null; gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const p = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  return Object.fromEntries(nombres.map(k => [k, gl.getUniformLocation(pr, k)]));
}

// La onda que sale de lo elegido: la lente de la portada (dist/hero.js: desvío, separación de colores y trama de cruces), en anillo. No pinta el fondo:
// la luz va por las conexiones, que dibuja mapa.js con el degradé cobalto, cian y verde. Es una lámina encima del grafo que está solo mientras pasa; sin WebGL devuelve null y el mapa sigue igual, sin onda.
function crearOnda(tela) {
  const c = document.createElement('canvas'), gl = c.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' }); if (!gl) return null;
  const fs = `
    precision highp float;
    uniform sampler2D grafo; uniform vec2 medida; uniform float pixel; uniform vec2 centro; uniform float radio, ancho, fuerza; uniform vec3 zona;
    float perfil(float d, float w) { d /= w; return exp(-d * d * 1.35); }
    // Más nítida adelante que atrás, como una ola
    float banda(float d) { return perfil(d, d > 0. ? ancho * .5 : ancho * .95); }
    vec4 ver(vec2 q) { return texture2D(grafo, vec2(q.x, medida.y - q.y) / medida); }
    void main() {
      vec2 q = vec2(gl_FragCoord.x, medida.y * pixel - gl_FragCoord.y) / pixel, v = q - centro; float r = length(v), d = r - radio, halo = banda(d) * fuerza;
      // Se apaga antes de llegar a la guía, la ficha y el encabezado (zona: izquierda, derecha y arriba)
      halo *= smoothstep(zona.x - 1., zona.x + min(90., zona.x), q.x) * (1. - smoothstep(zona.y - min(90., medida.x - zona.y), zona.y + 1., q.x)) * smoothstep(zona.z - 41., zona.z + min(40., zona.z), q.y);
      if (halo < .004) { gl_FragColor = vec4(0.); return; }
      vec2 dir = v / max(r, 1.); float x = q.x / medida.x, orilla = pow(abs(x * 2. - 1.), .85);
      // La lente: corre lo que hay debajo hacia afuera y separa apenas los colores
      float corre = -d / ancho * halo * 24. * smoothstep(ancho * .5, ancho * 2., r), abre = (.6 + .9 * orilla) * halo * smoothstep(ancho * .5, ancho * 1.5, r); vec2 s = q - dir * corre;
      vec4 a = ver(s + dir * abre), b = ver(s), e = ver(s - dir * abre); vec3 fondo = vec3(10. / 255.);
      vec3 base = vec3(a.r + fondo.r * (1. - a.a), b.g + fondo.g * (1. - b.a), e.b + fondo.b * (1. - e.a));
      vec2 g = s / 10., l = abs((fract(g) - .5) * 10.), brazo = 1. - smoothstep(vec2(1.2), vec2(1.9), l), trazo = 1. - smoothstep(vec2(0.), vec2(.75), l);
      vec3 luz = mix(vec3(.30, .55, 1.), vec3(.24, .86, .65), smoothstep(.5, .9, x)) * max(brazo.x * trazo.y, brazo.y * trazo.x) * halo * .16;
      float alfa = smoothstep(.004, .12, halo); gl_FragColor = vec4((1. - (1. - base) * (1. - luz)) * alfa, alfa);
    }`;
  const u = armarLamina(gl, fs, ['medida', 'pixel', 'centro', 'radio', 'ancho', 'fuerza', 'zona']); if (!u) return null;
  c.className = 'onda'; c.hidden = true; c.setAttribute('aria-hidden', 'true'); tela.after(c);
  return {
    apagar() { c.hidden = true; },
    pintar({ W, H, x, y, radio, ancho, fuerza, zona }) {
      if (gl.isContextLost()) return this.apagar();
      const k = Math.min(1.5, tela.width / W), w = Math.round(W * k), h = Math.round(H * k); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; gl.viewport(0, 0, w, h); }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tela);
      gl.uniform2f(u.medida, W, H); gl.uniform1f(u.pixel, k); gl.uniform2f(u.centro, x, y); gl.uniform1f(u.radio, radio); gl.uniform1f(u.ancho, ancho); gl.uniform1f(u.fuerza, fuerza); gl.uniform3f(u.zona, ...zona);
      gl.drawArrays(gl.TRIANGLES, 0, 3); c.hidden = false;
    }
  };
}

// La aparición del esquema: la franja de luz de la portada (dist/hero.js: curva, lente, degradé y trama de cruces) nace en el centro, por debajo de las piezas, y se abre una vez hacia los bordes; el grafo queda por donde ya pasó.
// Mientras pasa, esta lámina reemplaza al grafo; al terminar se descarta y queda el dibujo de siempre. Sin WebGL devuelve null.
function crearAparicion(tela) {
  const c = document.createElement('canvas'), gl = c.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' }); if (!gl) return null;
  const u = armarLamina(gl, `
    precision highp float;
    uniform sampler2D grafo; uniform vec2 medida, centro; uniform float pixel, radio, ancho, borde;
    float perfil(float d, float w) { d /= w; return exp(-d * d * 1.35); }
    vec4 ver(vec2 q) { return texture2D(grafo, vec2(q.x, medida.y - q.y) / medida); }
    float bayer(vec2 p) { p = mod(floor(p), 2.); return mod(2. * p.x + 3. * p.y, 4.); }
    void main() {
      vec2 q = vec2(gl_FragCoord.x, medida.y * pixel - gl_FragCoord.y) / pixel; float x = q.x / medida.x, rx = x * 2. - 1.;
      // d: distancia al frente, positiva por fuera (lo que todavía no apareció)
      vec2 desde = q - centro, dir = desde / max(length(desde), 1.); float d = (length(desde) - radio) / medida.y, halo = perfil(d, d > 0. ? ancho * .8 : ancho * 1.25), orilla = pow(abs(rx), .85);
      float luzA = clamp(halo * 1.7, 0., .98) * mix(1., smoothstep(0., 90., q.y) * smoothstep(0., 90., medida.y - q.y), borde) * mix(smoothstep(0., 160., medida.x - q.x), 1., borde); // sin cortes contra los bordes de la lámina
      // El grafo, visto por la lente: se estira hacia la luz, separa los colores y brilla mientras la franja le pasa por encima
      float ver_ = smoothstep(ancho * .35, -ancho * .75, d), tira = d / ancho * halo; vec2 s = q - dir * tira * 46., abre = dir * (1.5 + 3. * orilla) * halo;
      vec4 a = ver(s + abre), b = ver(s), e = ver(s - abre); vec4 g = vec4(a.r, b.g, e.b, max(b.a, max(a.a, e.a))) * ver_; g.rgb *= 1. + .5 * halo;
      vec3 luz = vec3(0.);
      if (luzA > .0015) {
        float gx = x + rx * halo * .04, v = (gx - .76) / .12;
        vec3 tinta = mix(vec3(.012, .085, .84), vec3(0., .47, .76), clamp(orilla * .76 + smoothstep(.52, .97, gx) * .16, 0., 1.)); tinta = mix(tinta, vec3(.005, .64, .24), exp(-v * v) * .30);
        float corre = .002 + orilla * .004; luz = tinta * (.45 + .55 * vec3(perfil(d + corre, ancho), perfil(d, ancho), perfil(d - corre, ancho)));
        // La trama viaja con la franja
        vec2 r = (desde - dir * d / ancho * 14.) / 10., celda = floor(r), l = abs((fract(r) - .5) * 10.), brazo = 1. - smoothstep(vec2(1.1), vec2(2.), l), trazo = 1. - smoothstep(vec2(0.), vec2(.8), l);
        float cruz = max(brazo.x * trazo.y, brazo.y * trazo.x) * (.65 + .35 * sin(celda.x * .17 + celda.y * .11)) * perfil(d, ancho * 1.15);
        luz = 1. - (1. - luz) * (1. - mix(vec3(.30, .55, 1.), vec3(.24, .86, .65), smoothstep(.5, .9, x)) * cruz * .42);
        vec2 px = floor(gl_FragCoord.xy / pixel); luz = max(vec3(0.), floor(luz * 64. + (4. * bayer(px) + bayer(px / 2.) + .5) / 16.) / 64.);
      }
      float tapa = min(g.a, 1.); gl_FragColor = vec4(min(g.rgb, 1.) + luz * luzA * (1. - tapa), tapa + luzA * (1. - tapa)); // la luz va por debajo de las piezas
    }`, ['medida', 'centro', 'pixel', 'radio', 'ancho', 'borde']); if (!u) return null;
  c.className = 'onda'; c.setAttribute('aria-hidden', 'true'); tela.after(c); tela.style.visibility = 'hidden';
  return {
    quitar() { tela.style.visibility = ''; c.remove(); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
    pintar({ W, H, x, y, radio, ancho, borde }) {
      if (gl.isContextLost()) return false;
      const k = tela.width / W; if (c.width !== tela.width || c.height !== tela.height) { c.width = tela.width; c.height = tela.height; gl.viewport(0, 0, c.width, c.height); }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tela);
      gl.uniform2f(u.medida, W, H); gl.uniform1f(u.pixel, k); for (const [n, v] of Object.entries({ radio, ancho, borde })) gl.uniform1f(u[n], v); gl.uniform2f(u.centro, x, y);
      gl.drawArrays(gl.TRIANGLES, 0, 3); return true;
    }
  };
}

// El fondo del mapa: la trama de cruces de la portada, tenue y casi gris para que no compita con los puntos del esquema. El mouse la mueve con la misma lente
// (dist/hero.js: touch) y la aclara apenas alrededor, con un resto de su color. Se dibuja solo cuando algo cambia. Sin WebGL devuelve null y el fondo queda liso.
function crearTrama(tela) {
  const c = document.createElement('canvas'), gl = c.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' }); if (!gl) return null;
  const fina = gl.getExtension('OES_standard_derivatives'), u = armarLamina(gl, `
    ${fina ? '#extension GL_OES_standard_derivatives : enable' : ''}
    precision highp float;
    uniform vec2 medida; uniform vec4 ovalo; uniform float pixel; uniform vec3 mouse, abierto;
    void main() {
      vec2 q = vec2(gl_FragCoord.x, medida.y * pixel - gl_FragCoord.y) / pixel, v = q - mouse.xy, e = v / min(medida.y, 900.);
      float toque = exp(-dot(e, e) * 18.) * mouse.z;
      vec2 r = (q + v * toque * .3) / 10., celda = floor(r), l = abs((fract(r) - .5) * 10.), aa = ${fina ? 'max(vec2(.18), fwidth(r) * 7.)' : 'vec2(.6)'};
      vec2 brazo = 1. - smoothstep(vec2(1.05) - aa, vec2(1.05) + aa, l), trazo = 1. - smoothstep(max(vec2(0.), vec2(.24) - aa), vec2(.24) + aa, l);
      float cruz = max(brazo.x * trazo.y, brazo.y * trazo.x) * (.65 + .35 * sin(celda.x * .17 + celda.y * .11));
      float o = length((q - ovalo.xy) / ovalo.zw); cruz *= 1. - smoothstep(.3, 1.04, o); // se desvanece en óvalo alrededor del esquema, sin llegar a los bordes
      cruz *= 1. - smoothstep(abierto.z - 140., abierto.z, length(q - abierto.xy)); // aparece por donde ya pasó la luz de la entrada
      vec3 tinta = mix(vec3(.62, .66, .70), mix(vec3(.42, .60, .92), vec3(.36, .82, .68), smoothstep(.35, .8, q.x / medida.x)), toque * .55);
      float a = cruz * (.21 + .25 * toque); gl_FragColor = vec4(tinta * a, a);
    }`, ['medida', 'pixel', 'ovalo', 'mouse', 'abierto']); if (!u) return null;
  c.className = 'trama'; c.setAttribute('aria-hidden', 'true'); tela.before(c);
  const m = { x: 0, y: 0, z: 0 }, va = { x: 0, y: 0, z: 0 }; let antes = '', ov = null;
  return {
    seguir(x, y) { if (m.z < .01) { m.x = x; m.y = y; } Object.assign(va, { x, y, z: 1 }); }, soltar() { va.z = 0; },
    // Devuelve si todavía se está moviendo
    pintar({ W, H, dt, ovalo, abierto }) {
      if (gl.isContextLost()) { c.hidden = true; return false; }
      const s = 1 - Math.exp(-dt / 110); let mueve = false; for (const k in m) { const f = va[k] - m[k]; if (Math.abs(f) > (k === 'z' ? .004 : .2)) { m[k] += f * s; mueve = true; } else m[k] = va[k]; }
      if (!ov || c.width !== Math.round(W * Math.min(1.5, tela.width / W))) ov = [...ovalo]; // al abrir o cerrar la ficha, el óvalo se acomoda de a poco
      const s2 = 1 - Math.exp(-dt / 220); ov = ov.map((v, i) => { const f = ovalo[i] - v; if (Math.abs(f) < .5) return ovalo[i]; mueve = true; return v + f * s2; });
      const k = Math.min(1.5, tela.width / W), w = Math.round(W * k), h = Math.round(H * k), a = abierto || [0, 0, 1e6], clave = [w, h, ...ov, m.x, m.y, m.z, ...a].join(); if (clave === antes) return mueve; antes = clave;
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; gl.viewport(0, 0, w, h); }
      gl.uniform2f(u.medida, W, H); gl.uniform1f(u.pixel, k); gl.uniform4f(u.ovalo, ...ov); gl.uniform3f(u.mouse, m.x, m.y, m.z); gl.uniform3f(u.abierto, ...a);
      gl.drawArrays(gl.TRIANGLES, 0, 3); return mueve;
    }
  };
}
