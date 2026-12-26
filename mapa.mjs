/* Mapa de proyectos: la otra vista del índice (/mapa/ y /en/map/). compose.mjs llama a mapPage() por idioma y a buildMapAssets() una vez.
   Los datos propios del mapa están en mapa/datos.mjs; nombres, años y textos salen del portfolio. */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { CATEGORIAS, IMPORTANCIA, PROYECTOS, HILOS } from './mapa/datos.mjs';

export const mapRoute='/mapa/';
const out='dist/mapa';
const booksDir='assets/libros';
const scripts=['three.js','libros.js','objetos.js','onda.js','mapa.js'];
const revision=files=>createHash('sha256').update(files.map(f=>fs.readFileSync(f)).join('')).digest('hex').slice(0,10);
const labels=(text,t)=>text.split('·').map(x=>x.trim()).filter(Boolean).map(x=>t(x)).join(' · ');

/* Selector Lista / Mapa: el mismo en el índice y en el mapa. */
/* El paso entre Lista y Mapa: el selector queda como punto fijo y el resto se funde (view transitions entre páginas; sin soporte, el cambio es directo).
   Va solo en el inicio y en el mapa, y se saltea en cualquier otra navegación. La lista abre ya en su lugar, sin deslizarse desde la portada,
   y con el título y el selector a la misma altura de la pantalla en la que estaban en el mapa. */
export const viewTransition=`<style>@media(prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}</style><script>(()=>{
const raiz=document.documentElement,mapa=u=>/\\/(mapa|map)\\/$/.test(new URL(u,location.href).pathname),aca=mapa(location.href);
addEventListener('pageswap',e=>{const a=e.activation?.entry?.url;if(!e.viewTransition)return;e.viewTransition.ready.catch(()=>{});if(!(a&&mapa(a)!==aca&&a.split(/[?#]/)[0].replace(/(mapa|map)\\/$/,'')===location.href.split(/[?#]/)[0].replace(/(mapa|map)\\/$/,'')))e.viewTransition.skipTransition()});
if(aca){document.addEventListener('click',e=>{if(e.target.closest?.('.view-switch a'))try{sessionStorage.setItem('vista:alto',document.querySelector('#vista h1').getBoundingClientRect().top)}catch{}});return}
let y=null;try{y=sessionStorage.getItem('vista:alto');sessionStorage.removeItem('vista:alto')}catch{}
/* Al acercarse al enlace se van trayendo los archivos del mapa */
const traer=e=>{const a=e.target.closest?.('.view-switch a');if(!a)return;for(const t of ['pointerover','focusin','touchstart'])document.removeEventListener(t,traer);
fetch(a.href).then(r=>r.text()).then(s=>{for(const [,u] of s.matchAll(/(?:src|href)="([^"]+\\/(?:mapa|libros)\\/[^"]+\\.(?:js|bin)\\?[^"]+)"/g))document.head.append(Object.assign(document.createElement('link'),{rel:'prefetch',href:u}))}).catch(()=>{})};
for(const t of ['pointerover','focusin','touchstart'])document.addEventListener(t,traer,{passive:true});
/* Al recargar o volver atrás, la página se muestra recién completa: así aparece directamente a la altura en la que estaba */
const esperar=id=>document.head.append(Object.assign(document.createElement('link'),{rel:'expect',href:'#'+id,blocking:'render'}));
if(['reload','back_forward'].includes(performance.getEntriesByType('navigation')[0]?.type))esperar('contacto');
if(!location.hash)return;
raiz.style.scrollBehavior='auto';
if(location.hash==='#proyectos')esperar('proyectos');
/* Con la altura guardada, el ancla se quita mientras carga: si no, el navegador vuelve a ubicarse por su cuenta */
const guardada=y!==null&&location.hash==='#proyectos',ancla=location.href;if(guardada)history.replaceState(history.state,'',location.pathname+location.search);
const ubicar=()=>{const h=guardada&&document.getElementById('work-title');if(h)scrollTo({top:Math.max(h.getBoundingClientRect().top+scrollY-y,0),behavior:'instant'})};
/* Si la portada cambia de alto mientras carga (la tipografía), se corrige en el mismo cuadro, salvo que la persona ya se haya movido */
if(guardada)document.addEventListener('DOMContentLoaded',()=>{const o=new ResizeObserver(ubicar),fin=()=>o.disconnect();o.observe(document.querySelector('.opening'));for(const t of ['wheel','touchstart','pointerdown','keydown'])addEventListener(t,fin,{once:true,passive:true});setTimeout(fin,4000)});
addEventListener('pagereveal',ubicar);document.addEventListener('DOMContentLoaded',ubicar);
addEventListener('load',()=>{if(guardada&&!location.hash)history.replaceState(history.state,'',ancla);requestAnimationFrame(()=>requestAnimationFrame(()=>{raiz.style.scrollBehavior=''}))});
})()</script>`;

export const viewSwitch=(t,current,hrefs)=>`<div class="view-switch" role="group" aria-label="${t('Ver los proyectos como')}">${[['lista',t('Lista')],['mapa',t('Mapa')]].map(([id,label])=>id===current?`<span aria-current="page">${label}</span>`:`<a href="${hrefs[id]}">${label}</a>`).join('')}</div>`;

/* El libro y el plegable son los del visor (assets/libros/libro.js), sin la parte de la página. */
function bookCode(){
  const s=fs.readFileSync(path.join(booksDir,'libro.js'),'utf8'),from=s.indexOf('  const limitar = '),to=s.indexOf('  class BookViewer');
  if(from<0||to<from)throw new Error('mapa.mjs: cambió la estructura de assets/libros/libro.js');
  return `const VISOR = (() => {\n${s.slice(from,to).trimEnd()}\n\n  return { crearLibro, crearPlegable, cosido };\n})();\n`;
}

const splines=fs.readdirSync('mapa').filter(f=>/^spline-.*\.js$/.test(f));
export function buildMapAssets(){
  fs.rmSync(out,{recursive:true,force:true,maxRetries:5});fs.mkdirSync(out,{recursive:true});
  for(const dir of ['texturas','miniaturas','img'])fs.cpSync(path.join('mapa',dir),path.join(out,dir),{recursive:true});
  for(const file of ['objetos.js','onda.js','mapa.js','mapa.css','pirana.js','livianos.js','livianas.bin',...splines])fs.copyFileSync(path.join('mapa',file),path.join(out,file));
  fs.writeFileSync(path.join(out,'libros.js'),bookCode());
}

/* Los scripts del mapa se bajan enseguida, pero en celular corren recién cuando termina el paso desde la lista: armar el esquema ocupa el procesador
   de una vez y le comía los cuadros a la animación. Sin paso (o sin soporte) corren apenas está la página. */
const abrir=files=>`<script>(()=>{const dom=new Promise(o=>document.readyState==='loading'?addEventListener('DOMContentLoaded',o,{once:true}):o()),
paso=matchMedia('(max-width:860px)').matches&&'onpagereveal' in window&&new Promise(o=>{addEventListener('pagereveal',e=>e.viewTransition?e.viewTransition.finished.then(o,o):o(),{once:true});setTimeout(o,2500)});
Promise.all([dom,paso]).then(()=>{for(const src of ${JSON.stringify(files)})document.head.append(Object.assign(document.createElement('script'),{src,async:false}))})})()</script>`;
export function mapPage({projects,development,sourceProjects,language,sitePath,pagePath,homePath,firstSentence,esc}){
  const {t}=language,base=sitePath(mapRoute);
  const books={};
  for(const p of sourceProjects)for(const b of p.blocks||[])if(b.type==='book')
    books[path.basename(b.source)]={...Object.fromEntries(['spreads','flaps','foldouts','cuts','spine','boards','matte','unfold'].filter(k=>k in b).map(k=>[k,b[k]])),
      paginas:fs.readdirSync(b.source.slice(1)).filter(f=>/^[^a].*\.webp$/.test(f)).map(f=>path.basename(f,'.webp')).sort()};
  const thumbs={};
  for(const f of fs.readdirSync('mapa/miniaturas')){const [,id,n]=f.match(/^(.+)-(\d+)\.webp$/);thumbs[id]=Math.max(thumbs[id]||0,+n+1)}
  const translated=o=>({...o,...Object.fromEntries(CATEGORIAS.filter(c=>o[c.id]).map(c=>[c.id,labels(o[c.id],t)])),...(o.nombre?{nombre:t(o.nombre)}:{})});
  const list=PROYECTOS.map(p=>{
    const own=translated(p),route='/'+p.ruta;
    if(p.piezas)own.piezas=p.piezas.map(translated);
    if(p.ruta.startsWith('#'))return {...own,texto:t(p.texto),url:homePath+p.ruta};
    const dev=development.find(d=>`/en-desarrollo/${d.slug}/`===route),site=dev||projects.find(x=>x.ruta+'/'===route);
    if(!site)throw new Error(`mapa/datos.mjs: «${p.id}» apunta a ${p.ruta}, que no está en el portfolio`);
    return {...own,nombre:site.title,anio:dev?String(site.context).split(' · ')[0]:site.anio,texto:dev?site.summary:firstSentence(site.descripcion),url:pagePath(route)};
  });
  const data={base,libros:sitePath('/assets/libros/'),rev:revision(['mapa/objetos.js','mapa/livianas.bin','mapa/livianos.js','mapa/pirana.js',...splines.map(f=>'mapa/'+f)]),
    categorias:CATEGORIAS.map(c=>({...c,nombre:t(c.nombre)})),importancia:IMPORTANCIA,proyectos:list,
    hilos:HILOS.map(h=>({...h,nombre:t(h.nombre),texto:t(h.texto)})),imagenes:thumbs,libro:books};
  const src=f=>f==='three.js'?`${sitePath('/assets/libros/three.js')}?v=${revision(['assets/libros/three.js'])}`:`${base}${f}?v=${f==='libros.js'?revision([path.join(booksDir,'libro.js')]):revision(['mapa/'+f])}`;
  const arrow=d=>`<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${d<0?'M19 12H5m6-6-6 6 6 6':'M5 12h14m-6-6 6 6-6 6'}"/></svg>`;
  const row=(name,before,after)=>`<div role="group" aria-label="${name}"><b>${name}</b><button type="button" data-paso="-1" aria-label="${before}">${arrow(-1)}</button><span aria-live="polite"></span><button type="button" data-paso="1" aria-label="${after}">${arrow(1)}</button></div>`;
  return {
    head:`${viewTransition}<link rel="stylesheet" href="${base}mapa.css?v=${revision(['mapa/mapa.css'])}"><script>window.MAPA=${JSON.stringify(data).replaceAll('<','\\u003c')}</script><link rel="preload" href="${base}livianas.bin?v=${data.rev}" as="fetch" crossorigin fetchpriority="low">${scripts.map(f=>`<link rel="preload" href="${src(f)}" as="script">`).join('')}${abrir(scripts.map(src))}`,
    body:`<main id="contenido" class="mapa">
<div id="vista"><h1>${t('Proyectos')}</h1>${viewSwitch(t,'mapa',{lista:homePath+'#proyectos'})}</div>
<section id="lienzo" tabindex="0" aria-label="${t('Mapa en 3D de los proyectos. Flechas para girar, más y menos para acercar. Los mismos grupos y piezas están en la lista.')}">
  <canvas id="grafo" aria-hidden="true"></canvas><div id="nombres" aria-hidden="true"></div><p id="globo" aria-hidden="true"></p>
  <div id="hojas" role="group" aria-label="${t('Pasar páginas')}" hidden>${row(t('Arriba'),t('Página anterior, arriba'),t('Página siguiente, arriba'))}${row(t('Abajo'),t('Página anterior, abajo'),t('Página siguiente, abajo'))}<button type="button" id="insertos" hidden></button></div>
</section>
<nav id="guia" aria-label="${t('Grupos')}"><div id="lista">
  <form id="buscar" role="search"><input id="q" list="opciones" type="search" placeholder="${t('Buscar')}" aria-label="${t('Buscar pieza o etiqueta')}" autocomplete="off"><datalist id="opciones"></datalist></form>
  <p id="estado" role="status"></p>
  <h2>${t('Agrupar por')}</h2><div id="orden" role="group" aria-label="${t('Agrupar por')}"></div><ul id="grupos"></ul>
  <h2>${t('Hilos')}</h2><ul id="hilos"></ul>
  <p class="clave">${t('Cada objeto es una pieza; las líneas blancas unen las de un mismo proyecto. Los puntos son sus etiquetas.')}</p>
</div></nav>
<aside id="panel" aria-live="polite" hidden><div class="hoja"></div></aside>
<p id="carga" role="status"></p>
<div id="zoom"><button type="button" id="abrir" aria-controls="guia">${t('Buscar')}</button><button type="button" id="giro"></button><button type="button" data-z=".75" aria-label="${t('Acercar')}">+</button><button type="button" data-z="1.33" aria-label="${t('Alejar')}">−</button><button type="button" data-z="0">${t('Ver todo')}</button></div>
<noscript><p class="sin-js">${t('El mapa necesita JavaScript.')} <a class="text-link" href="${homePath}#proyectos">${t('Ver todos los proyectos')}</a></p></noscript>
</main>`
  };
}
