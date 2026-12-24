// La onda que sale de lo elegido: la banda de luz de la portada (dist/hero.js: degradé cobalto, cian y verde, lente, separación de colores y trama
// de cruces), en anillo. Se dibuja en una lámina encima del grafo solo mientras pasa; sin WebGL devuelve null y el mapa sigue igual, sin onda.
function crearOnda(tela) {
  const c = document.createElement('canvas'), gl = c.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' }); if (!gl) return null;
  const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}', fs = `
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
      float corre = -d / ancho * halo * 34. * smoothstep(ancho * .5, ancho * 2., r), abre = (1.5 + 3. * orilla) * halo * smoothstep(ancho * .5, ancho * 1.5, r); vec2 s = q - dir * corre;
      vec4 a = ver(s + dir * abre), b = ver(s), e = ver(s - dir * abre); vec3 fondo = vec3(10. / 255.);
      vec3 base = vec3(a.r + fondo.r * (1. - a.a), b.g + fondo.g * (1. - b.a), e.b + fondo.b * (1. - e.a));
      // El degradé de la portada, según el lugar en la pantalla
      vec3 tinte = mix(vec3(.012, .085, .84), vec3(0., .47, .76), clamp(orilla * .76 + smoothstep(.52, .97, x) * .16, 0., 1.));
      float verde = (x - .76) / .12; tinte = mix(tinte, vec3(.005, .64, .24), exp(-verde * verde) * .30);
      float sep = 2. + 5. * orilla; vec3 nucleo = vec3(banda(d + sep), banda(d), banda(d - sep)), luz = tinte * (.45 + nucleo * .55) * halo * .82;
      vec2 g = s / 10., l = abs((fract(g) - .5) * 10.), brazo = 1. - smoothstep(vec2(1.2), vec2(1.9), l), trazo = 1. - smoothstep(vec2(0.), vec2(.75), l);
      luz = 1. - (1. - luz) * (1. - mix(vec3(.30, .55, 1.), vec3(.24, .86, .65), smoothstep(.5, .9, x)) * max(brazo.x * trazo.y, brazo.y * trazo.x) * halo * .34);
      float alfa = smoothstep(.004, .12, halo); gl_FragColor = vec4((1. - (1. - base) * (1. - luz)) * alfa, alfa);
    }`;
  const pr = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(pr, h); }
  gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null; gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const p = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const u = Object.fromEntries(['medida', 'pixel', 'centro', 'radio', 'ancho', 'fuerza', 'zona'].map(k => [k, gl.getUniformLocation(pr, k)]));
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
