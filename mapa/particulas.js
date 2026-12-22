// Dibujo con partículas (WebGL 2). mapa.js calcula posiciones y foco; acá solo se pintan.
// Cuatro materiales: piezas (puntos tomados de cada imagen), etiquetas, corrientes y polvo.
function crearParticulas(lienzo) {
  const gl = lienzo.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true });
  if (!gl) return null;
  const ANCHO = 1024; // textura de datos: fila 0 posiciones, fila 1 estado de nodos, fila 2 estado de lazos
  const VS = `#version 300 es
  precision highp float; precision highp sampler2D;
  layout(location=0) in vec4 loc; layout(location=1) in vec4 col; layout(location=2) in vec4 ref;
  uniform sampler2D datos; uniform int tipo; uniform vec4 giro; uniform vec4 cam; uniform vec4 marco; // W, H, focal, radio
  uniform float t, ruido, dpr;
  out vec4 c;
  vec3 vista(vec3 o){ o-=cam.xyz; float x=o.x*giro.x+o.z*giro.y, z=o.z*giro.x-o.x*giro.y; return vec3(x, o.y*giro.z-z*giro.w, o.y*giro.w+z*giro.z); }
  float azar(float n){ return fract(sin(n*127.1)*43758.5453); }
  vec3 onda(vec3 p){ // turbulencia barata: senos que se deforman entre sí
    vec3 q=p+1.3*sin(p.yzx*1.7+vec3(0.,2.,4.)+t*.23); q+=.7*sin(q.zxy*2.9-t*.31);
    return sin(q.yzx*1.9+t*.17)*.65+sin(q.zxy*4.3-t*.27)*.35; }
  void main(){
    vec4 A=texelFetch(datos,ivec2(int(ref.x),0),0), E=texelFetch(datos,ivec2(int(ref.x),1),0);
    float s=loc.w, tam=1.6, alfa=1., nit=E.y, vivo=E.x; vec3 v; vec3 color=col.rgb;
    if(tipo==0){ // pieza: plano de puntos con relieve según la luz
      float n=ruido*(1.-nit), suelto=smoothstep(.8,1.,azar(s+3.));
      vec3 l=loc.xyz; l.z*=.35+n;
      float banda=floor((l.y+200.)/7.), salto=floor(t*2.2+azar(banda+ref.x)*5.);
      l.x+=step(.86,azar(banda*3.1+salto+ref.x*17.))*(azar(salto+banda)-.5)*46.*n;
      l+=onda(vec3(l.xy*.028,s*2.+ref.x*3.))*(5.+13.*suelto)*n + (vec3(azar(s),azar(s+1.),azar(s+2.))-.5)*5.*n;
      l+=onda(vec3(l.xy*.012+7.,ref.x+s*.4))*suelto*suelto*95.*n;
      v=vista(A.xyz)+l; tam=mix(1.75,2.05,nit)*(1.+.25*suelto*n);
      if(azar(s+9.)>mix(.2,1.,vivo) || azar(s+11.)>mix(1.,ref.y,min(1.,n*1.6))) alfa=0.;
      color*=mix(.35,1.,vivo)*(1.-.22*(1.-nit)*dot(color,vec3(.333)));
    } else if(tipo==1){ // etiqueta: núcleo denso con halo que respira
      vec3 d=loc.xyz; float r=length(d)/max(col.a,1.);
      d+=onda(d*.045+ref.x)*(3.+16.*r)*(.25+ruido)*(1.-.6*nit);
      v=vista(A.xyz+d); tam=mix(3.2,1.7,min(1.,r)); color=mix(color,vec3(1.),.55*exp(-r*5.)+.2*nit);
      if(azar(s+9.)>mix(.25,1.,vivo)) alfa=0.;
      alfa*=mix(.35,1.,vivo)*mix(1.,.6,min(1.,r));
    } else if(tipo==2){ // corriente entre proyecto y etiqueta
      vec4 B=texelFetch(datos,ivec2(int(ref.y),0),0), L=texelFetch(datos,ivec2(int(ref.z),2),0);
      float u=fract(ref.w+t*(.018+.04*azar(s))*(1.+L.y)); vec3 o=mix(A.xyz,B.xyz,u); float arco=sin(u*3.14159);
      o+=onda(o*.0055+ref.z*.13)*arco*(14.+46.*ruido)*(1.-.45*L.y);
      o+=onda(o*.03+s*9.)*(2.+13.*ruido*azar(s+5.))*arco;
      v=vista(o); tam=mix(1.5,2.3,L.y); alfa=min(1.,L.x*1.35)*(.4+.6*azar(s+6.));
    } else if(tipo==3){ // cáscara de cada categoría
      vec3 d=loc.xyz*A.w; d+=onda(d*.011+ref.x)*(6.+38.*ruido); v=vista(A.xyz+d); tam=1.5; alfa=E.x*.42;
    } else { // polvo de fondo
      vec3 o=loc.xyz*marco.w; o+=onda(o*.0035+s)*130.*ruido; v=vista(o); tam=1.35; alfa=.34*min(1.,.35+ruido);
    }
    float p=marco.z/max(200.,marco.z+v.z), f=clamp(.5-v.z/(2.*marco.w),0.,1.);
    color*=.28+.8*min(1.,f*1.35); if(tipo>0) alfa*=.35+.65*f;
    gl_Position=vec4(v.x*p*cam.w/(marco.x*.5), -(v.y*p*cam.w-14.)/(marco.y*.5), clamp(v.z/(3.*marco.w),-.99,.99), 1.);
    gl_PointSize=max(tipo==0?1.:1.15*dpr, tam*p*cam.w*dpr);
    if(alfa<.004) gl_Position=vec4(2.,2.,2.,1.);
    c=vec4(color*alfa,tipo==0?1.:alfa);
  }`;
  const FS = `#version 300 es
  precision highp float; precision highp int; in vec4 c; out vec4 o; uniform int tipo; uniform float redondo;
  void main(){ if(length(gl_PointCoord-.5)>redondo) discard; o=c; if(tipo>1) o.a=0.; }`;
  const prog = gl.createProgram();
  for (const [tipo, txt] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const s = gl.createShader(tipo); gl.shaderSource(s, txt); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const U = Object.fromEntries(['tipo', 'giro', 'cam', 'marco', 't', 'ruido', 'dpr', 'redondo', 'datos'].map(n => [n, gl.getUniformLocation(prog, n)]));
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
  const datos = new Float32Array(ANCHO * 3 * 4);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, ANCHO, 3, 0, gl.RGBA, gl.FLOAT, datos);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);

  const mallas = [0, 1, 2, 3, 4].map(() => { // cada punto: posición+semilla, color+radio, referencias
    const vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); }
    return { vao, buf, n: 0 };
  });
  const subir = (i, a) => { gl.bindBuffer(gl.ARRAY_BUFFER, mallas[i].buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW); mallas[i].n = a.length / 12; };
  let semilla = 7; const az = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
  const campana = () => (az() + az() + az() + az() - 2) / 2;
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const esfera = () => { const y = az() * 2 - 1, a = az() * 6.2832, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r]; };

  return {
    // imagenes: { id: ImageData }. El índice de cada proyecto se resuelve en cada armado.
    armar(nodos, zonas, lazos, imagenes) {
      semilla = 7; const piezas = [], tags = [], hilos = [], cascaras = [], polvo = [];
      nodos.forEach((n, i) => {
        if (n.tipo === 'p') {
          const im = imagenes[n.id]; if (!im) return; const e = n.w / im.width;
          const luz = (x, y) => { const j = (Math.min(im.height - 1, Math.max(0, y)) * im.width + Math.min(im.width - 1, Math.max(0, x))) * 4; return (im.data[j] * .3 + im.data[j + 1] * .59 + im.data[j + 2] * .11) / 255; };
          for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) {
            const j = (y * im.width + x) * 4, r = im.data[j] / 255, g = im.data[j + 1] / 255, b = im.data[j + 2] / 255, l = r * .3 + g * .59 + b * .11, s = az();
            if (l < .05 && s > .3) continue; // lo negro queda hueco, con apenas unos puntos
            // Con ruido quedan los contornos y se vacían los planos lisos y los bordes del rectángulo.
            const detalle = Math.abs(luz(x + 2, y) - luz(x - 2, y)) + Math.abs(luz(x, y + 2) - luz(x, y - 2)), color = Math.max(r, g, b) - Math.min(r, g, b);
            const borde = Math.min(1, Math.min(x, im.width - 1 - x, y, im.height - 1 - y) / (7 + 9 * az()));
            const queda = Math.min(1, .16 + detalle * 1.5 + color * .75) * (.12 + .88 * borde);
            piezas.push((x + .5) * e - n.w / 2, (y + .5) * e - n.h / 2, (.5 - l) * 60, s * 50, Math.max(r, .07), Math.max(g, .07), Math.max(b, .08), 0, i, queda, 0, 0);
          }
        } else {
          const c = rgb(n.color), R = n.r * 1.9;
          for (let q = 0; q < 190 + 55 * n.n; q++) { const d = esfera(), r = R * Math.pow(az(), 1.7) * (az() > .93 ? 2 : 1); tags.push(d[0] * r, d[1] * r, d[2] * r, az() * 50, ...c, R, i, 0, 0, 0); }
        }
      });
      const total = lazos.reduce((s, l) => s + l.g, 0) || 1, pos = new Map(nodos.map((n, i) => [n, i]));
      lazos.forEach((l, i) => { const c = rgb(l.color), m = Math.round(Math.max(45, Math.min(420, 46000 * l.g / total)));
        for (let q = 0; q < m; q++) hilos.push(0, 0, 0, az() * 50, ...c, 0, pos.get(l.a), pos.get(l.b), i, az()); });
      zonas.forEach((z, i) => { const c = rgb(z.c.color); for (let q = 0; q < 1500; q++) { const d = esfera(), r = 1 + campana() * .12; cascaras.push(d[0] * r, d[1] * r, d[2] * r, az() * 50, ...c, 0, nodos.length + i, 0, 0, 0); } });
      const tonos = [[.55, .55, .55], [.8, .8, .8], ...new Set(lazos.map(l => l.color))].map(c => typeof c === 'string' ? rgb(c) : c);
      for (let q = 0; q < 9000; q++) { const d = esfera(), r = 1.7 * Math.cbrt(az()); polvo.push(d[0] * r, d[1] * r * .7, d[2] * r, az() * 50, ...tonos[az() * tonos.length | 0], 0, 0, 0, 0, 0); }
      [piezas, tags, hilos, cascaras, polvo].forEach((a, i) => subir(i, a));
    },
    pintar(nodos, zonas, lazos, v) {
      const W = lienzo.width, H = lienzo.height, f1 = ANCHO * 4, f2 = f1 * 2;
      nodos.forEach((n, i) => { datos.set([n.x, n.y, n.z, 0], i * 4); datos.set([n.vivo, n.nitido, 0, 0], f1 + i * 4); });
      zonas.forEach((z, i) => { const j = (nodos.length + i) * 4; datos.set([z.x, z.y, z.z, z.r], j); datos.set([z.vivo, 0, 0, 0], f1 + j); });
      lazos.slice(0, ANCHO).forEach((l, i) => datos.set([l.vivo, l.fuerte, 0, 0], f2 + i * 4));
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ANCHO, 3, gl.RGBA, gl.FLOAT, datos);
      gl.viewport(0, 0, W, H); gl.depthMask(true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform1i(U.datos, 0); gl.uniform4f(U.giro, v.cy, v.sy, v.cp, v.sp); gl.uniform4f(U.cam, v.cam.x, v.cam.y, v.cam.z, v.cam.k);
      gl.uniform4f(U.marco, v.W, v.H, v.focal, v.radio); gl.uniform1f(U.t, v.t); gl.uniform1f(U.ruido, v.ruido); gl.uniform1f(U.dpr, v.dpr);
      for (const i of [0, 1, 4, 3, 2]) { // sólidos primero; lo luminoso se suma sin tapar
        if (!mallas[i].n) continue;
        gl.depthMask(i === 0); gl.uniform1i(U.tipo, i); gl.uniform1f(U.redondo, i === 0 ? 1 : .5);
        gl.bindVertexArray(mallas[i].vao); gl.drawArrays(gl.POINTS, 0, mallas[i].n);
      }
    }
  };
}
