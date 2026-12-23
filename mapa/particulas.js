// Dibujo con partículas (WebGL 2). mapa.js calcula posiciones y foco; acá solo se pintan.
// Todo el color sale de las imágenes: cada pieza se erosiona hacia aquello con lo que se conecta
// y esos mismos puntos forman las corrientes y el halo de cada palabra.
function crearParticulas(lienzo) {
  const gl = lienzo.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true });
  if (!gl) return null;
  const ANCHO = 1024; // textura de datos: fila 0 posición (w=1 si es palabra), fila 1 vivo, nitidez y corrimiento en pantalla, fila 2 lazos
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
    if(tipo==0){ // pieza: imagen legible que se deshace por el lado que mira a su conexión
      float n=ruido*(1.-nit), a1=azar(s), a2=azar(s+1.), a3=azar(s+2.);
      vec3 l=loc.xyz; v=vista(A.xyz)+vec3(E.zw,0.);
      vec2 hacia=length(E.zw)>1.?-E.zw:-v.xy; hacia/=max(length(hacia),1.);
      float lado=dot(loc.xy/ref.yz,hacia), grano=onda(vec3(loc.xy*.05,ref.x*5.)).x*.28;
      float filo=max(abs(loc.x)/ref.y,abs(loc.y)/ref.z);
      float roto=smoothstep(.95-.75*min(1.,n),1.5,lado+grano+a1*.25)+.35*smoothstep(.86,1.05,filo+grano*.4)*min(1.,n);
      l.z*=.3+.5*n;
      l.xy+=hacia*roto*(10.+130.*a2*a2)*n;
      l+=onda(vec3(l.xy*.018,ref.x+a3*.6))*roto*46.*n+(vec3(a1,a2,a3)-.5)*(1.1+16.*roto)*n;
      float banda=floor((loc.y+300.)/5.), salto=floor(t*1.6+azar(banda)*4.);
      l.x+=step(.965,azar(banda*3.1+salto+ref.x*17.))*(azar(salto+banda)-.5)*34.*n;
      v+=l; tam=mix(1.5,1.9,nit)*(1.+.3*roto);
      if(azar(s+9.)>mix(.16,1.,vivo) || a3<roto*.45) alfa=0.;
      color*=mix(.3,1.,vivo);
    } else if(tipo==2){ // corriente: puntos de la pieza que viajan y quedan orbitando la palabra
      vec4 B=texelFetch(datos,ivec2(int(ref.y),0),0), EB=texelFetch(datos,ivec2(int(ref.y),1),0), L=texelFetch(datos,ivec2(int(ref.z),2),0);
      float a1=azar(s), a2=azar(s+1.), u=fract(ref.w+t*(.016+.03*a1)), llega=B.w>.5?.6:1., q=min(1.,u/llega); q=q*q*(3.-2.*q);
      vec3 ini=vista(A.xyz)+vec3(E.zw,12.)+vec3((a1-.5)*70.,(a2-.5)*60.,0.), fin=vista(B.xyz)+vec3(EB.zw,12.);
      float g=a2*6.2832+t*(.12+.1*a1)*(a1>.5?1.:-1.), anillo=1.+.32*(azar(s+4.)-.35);
      fin.xy+=B.w>.5?vec2(cos(g)*L.z,sin(g)*L.w)*anillo:vec2(a2-.5,a1-.5)*70.;
      vec3 o=mix(ini,fin,q); float arco=sin(q*3.14159);
      o+=onda(vec3(o.xy*.004,ref.z*.7))*arco*(10.+42.*ruido)+onda(o*.03+s*9.)*(1.5+9.*ruido*a2);
      v=o; tam=1.5+.5*L.y; alfa=L.x*(.35+.65*azar(s+6.))*smoothstep(0.,.06,u)*smoothstep(1.,.93,u);
    } else { // polvo de fondo
      vec3 o=loc.xyz*marco.w; o+=onda(o*.0035+s)*90.*ruido; v=vista(o); tam=1.3; alfa=.22*min(1.,.3+ruido);
    }
    float p=marco.z/max(200.,marco.z+v.z), f=clamp(.5-v.z/(2.*marco.w),0.,1.);
    color*=.16+.84*smoothstep(.02,.46,f); if(tipo>0) alfa*=.35+.65*f;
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

  const mallas = [0, 1, 2].map(() => { // cada punto: posición+semilla, color+radio, referencias
    const vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); }
    return { vao, buf, n: 0 };
  });
  const subir = (i, a) => { gl.bindBuffer(gl.ARRAY_BUFFER, mallas[i].buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW); mallas[i].n = a.length / 12; };
  let semilla = 7; const az = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
  const esfera = () => { const y = az() * 2 - 1, a = az() * 6.2832, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r]; };

  return {
    // imagenes: { id: ImageData }
    armar(nodos, imagenes) {
      semilla = 7; const piezas = [], polvo = []; this.muestras = {};
      nodos.forEach((n, i) => {
        const im = n.tipo === 'p' && imagenes[n.id]; if (!im) return; const e = n.w / im.width, m = this.muestras[n.id] = [];
        for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) {
          const j = (y * im.width + x) * 4, r = im.data[j] / 255, g = im.data[j + 1] / 255, b = im.data[j + 2] / 255, l = r * .3 + g * .59 + b * .11;
          if (l < .06 && az() > .75) continue;
          piezas.push((x + .5) * e - n.w / 2, (y + .5) * e - n.h / 2, (.5 - l) * 46, az() * 50, Math.max(r, .085), Math.max(g, .085), Math.max(b, .09), 0, i, n.w / 2, n.h / 2, 0);
          if (l > .22 && az() > .6) m.push([r, g, b]);
        }
        if (!m.length) m.push([.6, .6, .6]);
      });
      for (let q = 0; q < 5000; q++) { const d = esfera(), r = 1.8 * Math.cbrt(az()), c = .5 + .5 * az(); polvo.push(d[0] * r, d[1] * r * .7, d[2] * r, az() * 50, c, c, c, 0, 0, 0, 0, 0); }
      subir(0, piezas); subir(2, polvo);
    },
    tender(nodos, lazos) {
      semilla = 11; const hilos = [], pos = new Map(nodos.map((n, i) => [n, i])), total = lazos.reduce((s, l) => s + l.g, 0) || 1;
      lazos.slice(0, ANCHO).forEach((l, i) => {
        const m = Math.round(Math.max(60, Math.min(900, 42000 * l.g / total)));
        for (let q = 0; q < m; q++) { // entre dos piezas, cada una manda sus colores a la otra
          const vuelve = l.b.tipo === 'p' && q % 2, a = vuelve ? l.b : l.a, b = vuelve ? l.a : l.b, k = this.muestras[a.id] || [[.6, .6, .6]];
          hilos.push(0, 0, 0, az() * 50, ...k[az() * k.length | 0], 0, pos.get(a), pos.get(b), i, az());
        }
      });
      subir(1, hilos);
    },
    pintar(nodos, lazos, v) {
      const W = lienzo.width, H = lienzo.height, f1 = ANCHO * 4, f2 = f1 * 2;
      nodos.forEach((n, i) => { datos.set([n.x, n.y, n.z, n.tipo === 'g' ? 1 : 0], i * 4); datos.set([n.vivo, n.nitido, n.ox, n.oy], f1 + i * 4); });
      lazos.slice(0, ANCHO).forEach((l, i) => datos.set([l.vivo, l.fuerte, l.b.rx || 0, l.b.ry || 0], f2 + i * 4));
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ANCHO, 3, gl.RGBA, gl.FLOAT, datos);
      gl.viewport(0, 0, W, H); gl.depthMask(true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform1i(U.datos, 0); gl.uniform4f(U.giro, v.cy, v.sy, v.cp, v.sp); gl.uniform4f(U.cam, v.cam.x, v.cam.y, v.cam.z, v.cam.k);
      gl.uniform4f(U.marco, v.W, v.H, v.focal, v.radio); gl.uniform1f(U.t, v.t); gl.uniform1f(U.ruido, v.ruido); gl.uniform1f(U.dpr, v.dpr);
      for (const i of [0, 2, 1]) { // primero las piezas; lo luminoso se suma sin tapar
        if (!mallas[i].n) continue;
        gl.depthMask(i === 0); gl.uniform1i(U.tipo, [0, 2, 4][i]); gl.uniform1f(U.redondo, i === 0 ? 1 : .5);
        gl.bindVertexArray(mallas[i].vao); gl.drawArrays(gl.POINTS, 0, mallas[i].n);
      }
    }
  };
}
