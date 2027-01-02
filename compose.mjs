import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { renderBehanceModules } from './behance-presentation.mjs';
const heroRevision=createHash('sha256').update(fs.readFileSync(new URL('./dist/hero.css',import.meta.url))).update(fs.readFileSync(new URL('./dist/hero.js',import.meta.url))).digest('hex').slice(0,12);
import { parallelSection } from './parallel.mjs';
import { projectFilters, projectCategories } from './filters.mjs';
import { createLanguage, languages } from './i18n.mjs';
import { buildMapAssets, mapPage, mapRoute, viewSwitch, viewTransition } from './mapa.mjs';

const content=JSON.parse(fs.readFileSync(new URL('./content.json',import.meta.url),'utf8'));
const sourceProjects=content.projects.filter(p=>!['/proyectos/algo-esta-mutando','/proyectos/editorial-tipografico-2021','/proyectos/pirana-modelado-3d'].includes(p.ruta));
if(!sourceProjects.some(p=>p.ruta==='/proyectos/pirana-modelado-3d'))fs.rmSync(new URL('./dist/proyectos/pirana-modelado-3d/',import.meta.url),{recursive:true,force:true});
const projectCount=sourceProjects.length;
const years=sourceProjects.map(p=>Number(p.anio)).filter(Number.isFinite);
const period=[Math.min(...years),Math.max(...years)].join('–');
const sourceTeaching=JSON.parse(fs.readFileSync(new URL('./teaching.json',import.meta.url),'utf8'));
const sourceDevelopment=JSON.parse(fs.readFileSync(new URL('./development-projects.json',import.meta.url),'utf8'));
const selections=JSON.parse(fs.readFileSync(new URL('./preview-selection.json',import.meta.url),'utf8'));
const optimizedPreviews=JSON.parse(fs.readFileSync(new URL('./preview-optimized.json',import.meta.url),'utf8'));
const basePath=(process.env.SITE_BASE_PATH||'').replace(/\/+$/,'');
const sitePath=route=>`${basePath}${route}`;
const versionedAsset=(route,source)=>sitePath(route)+'?v='+createHash('sha256').update(fs.readFileSync(source)).digest('hex').slice(0,10);
const assetPath=url=>url.startsWith('/')&&!url.startsWith('//')?sitePath(url):url;
const assetSrcset=srcset=>srcset.replace(/(^|,\s*)(\/[^,\s]+)/g,(_,lead,url)=>lead+assetPath(url));
const origin=(process.env.SITE_ORIGIN||'https://pacosanx.github.io').replace(/\/+$/,'');
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
// Cada categoría pasa entera a la línea siguiente: evita cortes como «Entorno / 3D».
const disciplineTerms=s=>String(s).split(/(?<= [\/·]) /).map(term=>'<span class="discipline-term">'+esc(term)+'</span>').join(' ');
const number=n=>String(n+1).padStart(2,'0');
const lightSurface=color=>/^#[0-9a-f]{6}$/i.test(color||'')&&[1,3,5].reduce((sum,i,j)=>sum+parseInt(color.slice(i,i+2),16)*[.2126,.7152,.0722][j],0)>155;
const caseTheme=p=>Object.entries(p.theme||{}).filter(([key,value])=>['bg','text','secondary','muted','line'].includes(key)&&/^#[0-9a-f]{6}$/i.test(value)).map(([key,value])=>`--${key}:${value}`).join(';');
const languageNames={es:'Español',en:'English'};
const pendingTranslations={};
const profileConfig=JSON.parse(fs.readFileSync(new URL('./profiles.json',import.meta.url),'utf8'));
const favicon=sitePath('/assets/favicon-paco.png');
/* Genera el sitio completo en un idioma: páginas, índice con sus fichas y datos de las vistas previas. */
function buildSite(language){
const {t}=language;
const projects=sourceProjects.map(p=>({...language.content(p),source:p}));
const developmentProjects=language.content(sourceDevelopment);
const teaching=language.content(sourceTeaching),experience=language.content(content.experience),education=language.content(content.education);
const pagePath=route=>sitePath(language.route(route));
const outputDir=route=>path.join('dist',language.route(route));
const homePath=pagePath('/');
const projectHash=language.code==='es'?'proyecto':'project';
const alternates=languages.map(code=>({code,route:createLanguage(code).route}));
const projectFormat=p=>sourceFormat(p.source).split(' · ').map(part=>t(part)).join(' · ');
const sourceFormat=p=>{
  const clean=value=>value.split(/\s*(?:·|\||,|\by\b)\s*/i).map(part=>part.trim()).filter(part=>!/^tipograf[ií]a$/i.test(part)).join(' · ');
  if(/esquem[aá]tica/i.test(p.title))return 'Afiche';
  if(p.format){const format=clean(p.format);if(format)return format}
  const text=(p.discipline+' '+p.title).toLowerCase(),formats=[];
  const add=value=>{if(!formats.includes(value))formats.push(value)};
  if(text.includes('realidad virtual'))add('VR');
  if(text.includes('realidad aumentada')||text.includes('filtros'))add('AR');
  if(text.includes('editorial')||text.includes('fanzine'))add('Editorial');
  if(text.includes('modelado')||text.includes('3d'))add('3D');
  if(text.includes('animación')||text.includes('animacion'))add('Animación');
  if(text.includes('web'))add('Web');
  if(text.includes('app'))add('App');
  if(text.includes('video'))add('Video');
  if(text.includes('motion')||text.includes('movimiento')||text.includes('cinética')||text.includes('cinetica'))add('Motion graphics');
  if(text.includes('identidad')||text.includes('sistema gráfico')||text.includes('sistema grafico'))add('Identidad');
  if(text.includes('afiche'))add('Afiche');
  if(text.includes('esquemática')||text.includes('esquematica')||text.includes('gráfica')||text.includes('grafica')||text.includes('lenguajes visuales'))add('Gráfica');
  if(text.includes('narrativa')||text.includes('redes sociales'))add('Redes sociales');
  return formats.slice(0,2).join(' · ')||'Diseño';
};
const experienceEmbed=embed=>{const src=/^https?:\/\//i.test(embed.url)?embed.url:sitePath(embed.url);return `<figure class="development-embed development-interactive${embed.desktopOnly?' is-desktop-only':''}"${embed.newTab?'':` data-interactive-embed data-embed-src="${esc(src)}" data-embed-title="${esc(embed.title)}"${embed.audioControls?' data-embed-audio':''}${embed.exitHint?` data-embed-hint="${esc(embed.exitHint)}"`:''}${embed.toolbar?' data-embed-toolbar':''}`}><div class="development-embed-viewport${embed.poster?' has-poster':''}">${embed.poster?`<img src="${esc(sitePath(embed.poster))}" alt="" loading="lazy" decoding="async">`:''}${embed.newTab?`<a class="development-embed-start" href="${esc(src)}" target="_blank" rel="noopener noreferrer"><span>${esc(embed.startLabel||t('Iniciar experiencia'))}</span></a>`:`<button type="button" class="development-embed-start" data-embed-start aria-haspopup="dialog"><span>${esc(embed.startLabel||t('Iniciar experiencia'))}</span></button>`}</div>${embed.caption?`<figcaption>${esc(embed.caption)}${embed.desktopOnly?` <span class="desktop-only-note">${t('Disponible únicamente en computadora.')}</span>`:''}</figcaption>`:''}</figure>`};
const experienceRoutes=new Set(projects.filter(p=>p.blocks?.some(b=>b.type==='experience')).map(p=>p.ruta+'/'));
const bookRoutes=new Set(projects.filter(p=>p.blocks?.some(b=>b.type==='book')).map(p=>p.ruta+'/'));

function document(title,description,route,body,theme,head=''){return `<!doctype html>
<html lang="${language.code}" data-base-path="${basePath}" data-home-path="${homePath}"><head><script async src="https://www.googletagmanager.com/gtag/js?id=G-DHG6C3DRG4"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());(function(){try{var q=location.search;if(q.indexOf('ga_interno=1')>-1)localStorage.setItem('ga_interno','1');if(q.indexOf('ga_interno=0')>-1)localStorage.removeItem('ga_interno');}catch(e){}})();gtag('config','G-DHG6C3DRG4',(function(){try{if(localStorage.getItem('ga_interno')==='1')return{traffic_type:'internal'};}catch(e){}return{};})());</script>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="${esc(theme?.bg||'#0a0a0a')}"><meta name="description" content="${esc(description)}">
<title>${esc(title)}</title>${route.startsWith('/en-desarrollo/')?`<script>location.replace('${homePath}#${projectHash}/${route.split('/').filter(Boolean).at(-1)}')</script>`:''}<link rel="canonical" href="${origin}${pagePath(route)}">${alternates.map(a=>`<link rel="alternate" hreflang="${a.code}" href="${origin}${sitePath(a.route(route))}">`).join('')}<link rel="alternate" hreflang="x-default" href="${origin}${sitePath(route)}">${language.scripts?`\n<script>window.portfolioText=${JSON.stringify(language.scripts).replaceAll('<','\\u003c')}</script>`:''}
<link rel="icon" type="image/png" sizes="256x256" href="${favicon}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;450;500&family=IBM+Plex+Mono:wght@400&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${versionedAsset('/styles.css','dist/styles.css')}"><link rel="stylesheet" href="${versionedAsset('/parallel.css','dist/parallel.css')}"><link rel="stylesheet" href="${versionedAsset('/trajectory.css','dist/trajectory.css')}"><link rel="stylesheet" href="${versionedAsset('/project-previews.css','dist/project-previews.css')}"><link rel="stylesheet" href="${versionedAsset('/case-content.css','dist/case-content.css')}"><link rel="stylesheet" href="${versionedAsset('/project-filters.css','dist/project-filters.css')}"><link rel="stylesheet" href="${versionedAsset('/editorial-grid.css','dist/editorial-grid.css')}">${route==='/'?`<link rel="stylesheet" href="${versionedAsset('/profile-selection.css','dist/profile-selection.css')}"><link rel="stylesheet" href="${versionedAsset('/selection-views.css','dist/selection-views.css')}">`:''}${route==='/'?`<link rel="stylesheet" href="${sitePath('/hero.css')}?v=${heroRevision}"><link rel="stylesheet" href="${versionedAsset('/development.css','dist/development.css')}">`:''}${route==='/'||route.startsWith('/en-desarrollo/')||experienceRoutes.has(route)?`<link rel="stylesheet" href="${versionedAsset('/development-pages.css','dist/development-pages.css')}">`:''}<script src="${versionedAsset('/project-filters.js','dist/project-filters.js')}" defer></script><script src="${versionedAsset('/interaction.js','dist/interaction.js')}" defer></script><script src="${versionedAsset('/project-previews.js','dist/project-previews.js')}" defer></script><script src="${versionedAsset('/footer.js','dist/footer.js')}" defer></script>${route==='/'?`<script src="${versionedAsset('/parallel.js','dist/parallel.js')}" defer></script>`:''}${route==='/'||route.replace(/\/+$/,'')==='/proyectos/instalacion-vr'?`<script src="${versionedAsset('/assets/inmson-drawing.js','assets/inmson-drawing.js')}" defer></script>`:''}${route==='/'||bookRoutes.has(route)?`<script src="${versionedAsset('/assets/libros/libro.js','assets/libros/libro.js')}" defer></script>`:''}
<link rel="stylesheet" href="${versionedAsset('/layout-system.css','dist/layout-system.css')}">${route==='/'||route==='/en-desarrollo/espora/'||route==='/en-desarrollo/micromundos/'?`<link rel="stylesheet" href="${versionedAsset('/espora.css','dist/espora.css')}">`:''}${route==='/'?viewTransition:''}${head}</head><body${route===mapRoute?' class="map-page"':theme?` class="case-page" style="${caseTheme({theme})}"`:''}><a class="skip-link" href="#contenido">${t('Ir al contenido')}</a>${body}${route==='/'||route===mapRoute?'':`<dialog id="image-viewer" class="image-viewer" aria-label="${t('Imagen ampliada')}"><button type="button" class="image-viewer-close" aria-label="${t('Cerrar imagen')}" autofocus>×</button><img class="image-viewer-image" alt=""><p class="image-viewer-caption"></p></dialog>`}${route==='/'?`<button class="back-to-top" type="button" aria-label="${t('Volver arriba')}" title="${t('Volver arriba')}" aria-hidden="true" tabindex="-1"><canvas class="back-to-top-shader" aria-hidden="true"></canvas><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 19V5m-7 7 7-7 7 7"/></svg></button><script src="${sitePath('/back-to-top.js')}" defer></script>`:''}</body></html>`}

function languageSwitch(route){return `<div class="language-switch" role="group" aria-label="${t('Idioma')}">${alternates.map(a=>a.code===language.code?`<span aria-current="true"><abbr title="${languageNames[a.code]}">${a.code.toUpperCase()}</abbr></span>`:`<a href="${sitePath(a.route(route))}" lang="${a.code}" hreflang="${a.code}" aria-label="${languageNames[a.code]}" data-language-link>${a.code.toUpperCase()}</a>`).join('')}</div>`}
function header(route){const prefix=route==='/'?'':homePath;return `<header class="site-header shell">
<a class="identity" href="${homePath}" aria-label="${t('Paco Sanchez, inicio')}">Francisco ‘Paco’ Sanchez<span>${t('Diseñador')}</span></a>
<button class="menu-toggle" type="button" aria-expanded="false" aria-controls="primary-navigation" aria-label="${t('Abrir menú')}"><span></span><span></span></button>
<nav id="primary-navigation" aria-label="${t('Principal')}"><a href="${prefix}#proyectos">${t('Proyectos')}</a><a href="${prefix}#en-desarrollo">${t('En desarrollo')}</a><a href="${prefix}#en-paralelo">${t('En paralelo')}</a><a href="${prefix}#trayectoria">${t('Trayectoria')}</a><a href="${prefix}#contacto">${t('Contacto')}</a></nav>
<div class="header-actions">${languageSwitch(route)}<a class="header-email" href="mailto:fasanchez1998@gmail.com">Email</a></div></header>${route==='/'?`<script>document.documentElement.style.setProperty('--hero-header-height',document.querySelector('.site-header').getBoundingClientRect().height+'px')</script>`:''}`}

function contact(){return `<footer id="contacto" class="contact shell" aria-labelledby="contact-title">
<div class="footer-atmosphere" aria-hidden="true"><canvas class="footer-shader"></canvas></div>
<p class="eyebrow">${t('Contacto')}</p><div class="contact-main"><h2 id="contact-title">${t('Hablemos.')}</h2><a class="contact-address text-link" href="mailto:fasanchez1998@gmail.com">fasanchez1998@gmail.com</a></div>
<div class="contact-social"><a class="text-link" href="https://www.behance.net/pacosanx" target="_blank" rel="noopener noreferrer">Behance</a></div>
<div class="colophon"><span>Francisco ‘Paco’ Sanchez</span><a href="#" class="text-link">${t('Volver arriba')}</a></div></footer>`}

function projectRow(p,i){const format=projectFormat(p);return `<a class="project-row" href="${pagePath(p.ruta+'/')}" data-project="${i}" data-categories="${projectCategories(p.source).join(' ')}" data-search="${esc([p.title,p.discipline,p.descripcion,p.context,p.tools.join(' '),p.anio,format,language.code==='es'?'':p.source.title].filter(Boolean).join(' '))}" ${i>=15?'data-overflow hidden':''}>
<span class="project-no">${number(i)}</span><div class="project-name"><h3>${esc(p.title)}</h3></div><span class="project-format">${esc(format)}</span><span class="project-year">${esc(p.anio)}</span></a>`}

function cv(items,label){return `<table class="cv-table" aria-label="${label}"><colgroup><col><col><col></colgroup><thead class="sr-only"><tr><th scope="col">${t('Período')}</th><th scope="col">${t('Actividad')}</th><th scope="col">${t('Detalle')}</th></tr></thead><tbody>${items.map(x=>`<tr><td class="cv-date mono">${esc(x.date)}</td><th class="cv-role" scope="row">${esc(x.title)}</th><td class="cv-context">${esc(x.context).split(String.fromCharCode(10)).join('<br>')}</td></tr>`).join('')}</tbody></table>`}

function imageDescription(image,p,j){
  const alt=String(image.alt||'').trim();
  /* Las etiquetas heredadas de Behance no se traducen: se reconocen por estas palabras. */
  const legacy=language.code==='es'?/\b(fadu|webflow|identity|Historias Minimas)\b/i:/\b(fadu|Historias Minimas)\b/i;
  return alt&&!legacy.test(alt)?alt:image.caption||t('{title}, vista {n}',{title:p.title,n:j+1});
}
function caseImage(image,p,j){if(image.type==='video'&&image.ambient)return `<figure class="case-figure is-ambient${(image.rounded??p?.roundedMedia)?' is-rounded':''}${['detail','overview','bleed'].includes(image.size)?' is-'+image.size:''}"><a class="case-zoom" href="${esc(assetPath(image.url))}" data-image-viewer-trigger data-viewer-video aria-label="${esc(t('Ampliar: {title}',{title:imageDescription(image,p,j)}))}"><video class="case-ambient" src="${esc(assetPath(image.url))}" ${image.poster?`poster="${esc(assetPath(image.poster))}"`:''} autoplay loop muted playsinline disablepictureinpicture disableremoteplayback preload="metadata" width="${image.width}" height="${image.height}" aria-hidden="true"></video></a>${image.caption?`<figcaption>${esc(image.caption)}</figcaption>`:''}</figure>`;if(image.type==='video')return `<figure class="case-figure"><video src="${esc(assetPath(image.url))}" ${image.poster?`poster="${esc(assetPath(image.poster))}"`:''} controls playsinline preload="none" width="${image.width}" height="${image.height}" aria-label="${esc(imageDescription(image,p,j))}"></video>${image.caption?`<figcaption>${esc(image.caption)}</figcaption>`:''}</figure>`;return `<figure class="case-figure${(image.rounded??p?.roundedMedia)?' is-rounded':''}${image.trimEdges?' is-trimmed':''}${image.matchPreviousWidth?' is-width-matched':''}${image.trimLeft?' is-trim-left':''}${['detail','overview','bleed'].includes(image.size)?' is-'+image.size:''}"${image.surface?` style="--surface:${esc(image.surface)};background:var(--surface)"`:''}><a class="case-zoom" href="${esc(assetPath(image.zoomUrl||image.url))}" data-image-viewer-trigger aria-label="${esc(t('Ampliar: {title}',{title:imageDescription(image,p,j)}))}">${image.still?`<picture><source media="(prefers-reduced-motion: reduce)" srcset="${esc(assetPath(image.still))}">`: ''}<img src="${esc(assetPath(image.url))}" ${image.srcset?`srcset="${esc(assetSrcset(image.srcset))}" sizes="${image.size==='overview'?'220px':'(max-width:600px) calc(100vw - 48px), 90vw'}"`:''} ${image.width?`width="${image.width}"`:''} ${image.height?`height="${image.height}"`:''} alt="${esc(imageDescription(image,p,j))}" ${j?'loading="lazy"':'fetchpriority="high"'} decoding="async">${image.still?'</picture>':''}</a>${image.caption?`<figcaption>${esc(image.caption)}</figcaption>`:''}</figure>`}
function caseText(block,embedded=false){
  const text=String(block.text||'').trim().replace(/\n{3,}/g,'\n\n');
  let linked=esc(text);
  const extra=[];
  for(const link of block.links||[]){
    const local=link.href.startsWith('/')&&!link.href.startsWith('//');
    if(!local&&!/^https?:\/\//.test(link.href))continue;
    const label=esc(link.text||link.href),anchor=`<a class="text-link" href="${esc(local?assetPath(link.href):link.href)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    if(linked.includes(label))linked=linked.replace(label,anchor);else extra.push(anchor);
  }
  const lines=linked.split('\n');
  const first=text.split('\n')[0];
  const isHeading=!block.heading&&first.length<80&&/[A-ZÁÉÍÓÚÑ]/.test(first)&&first===first.toUpperCase();
  const heading=block.heading?esc(block.heading):isHeading?lines.shift():'';
  const tag=embedded?'h3':'h2';
  return `<section class="case-text${block.label?' has-section-label':''}">${block.label?`<p class="eyebrow section-label">${esc(block.label)}</p><div class="case-text-body">`:''}${heading?`<${tag}>${heading}</${tag}>`:''}${lines.join('').trim()?lines.join('\n').split(/\n\s*\n/).map(par=>`<p>${par.replaceAll('\n','<br>')}</p>`).join(''):''}${extra.length?`<p class="case-text-links${block.desktopOnly?' desktop-only':''}">${extra.join('<br>')}</p>`:''}${block.label?'</div>':''}</section>`;
}
function caseDescription(p){
  let text=esc(p.descripcion).replaceAll('\n','<br>');
  for(const link of p.links||[]){
    if(!/^https?:\/\//.test(link.href))continue;
    const label=esc(link.text||link.href),anchor=`<a class="text-link" href="${esc(link.href)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    const match=text.includes(esc(link.href))?esc(link.href):label;
    text=text.includes(match)?text.replace(match,anchor):text+'<br>'+anchor;
  }
  return text;
}
function bookViewer(block,p){const {source,spreads,foldouts,flaps,cuts,spine,boards,matte,unfold}=block,title=block.title||p.title;return `<book-viewer class="case-book${block.width>block.height*1.2?' is-wide':''}${unfold?' is-unfold':''}" role="group" aria-label="${esc(t(unfold?'{title}, para desplegar':'{title}, para pasar páginas',{title}))}" data-book="${esc(JSON.stringify({title,source:sitePath(source),spreads,foldouts,flaps,cuts,spine,boards,matte,unfold}))}"><div class="book-stage"><img class="book-cover" src="${esc(sitePath(source))}/tapa.webp" width="${block.width}" height="${block.height}" alt="${esc(t('{title}, tapa',{title}))}" decoding="async"></div><div class="book-controls" hidden></div></book-viewer>`;}
function caseGallery(p,embedded=false){
  let imageIndex=0;
  const blocks=p.blocks?.length?p.blocks:p.imagenes.map(image=>({type:'image',...image}));
  const render=block=>{
    if(block.type==='image')return caseImage(block,p,imageIndex++);
    if(block.type==='gallery')return `<div class="case-image-group${['original-sequence','espora-pair','espora-pair-reverse','mod-8-4','mod-4-8','mod-6-6','mod-trio','spaced','phone-mockups','installation-records'].includes(block.layout)?' '+block.layout:''}${block.layout==='strip'?' is-strip':''}${block.seamless?' is-seamless':''}${block.surface?' has-surface':''}${lightSurface(block.surface)?' is-light':''}" style="--columns:${Math.max(1,Math.min(4,block.columns||2))}${block.surface?`;--surface:${esc(block.surface)}`:''}${block.layout==='strip'?`;--strip-count:${block.images.length}`:''}">${block.images.map(image=>caseImage(image,p,imageIndex++)).join('')}</div>`;
    if(block.type==='statement')return `<div class="case-statement${block.surface?' has-surface':''}"${block.surface?` style="--surface:${esc(block.surface)};--surface-ink:${lightSurface(block.surface)?'#080808':'#ECECEC'}"`:''}>${block.label?`<p class="case-statement-label">${esc(block.label)}</p>`:''}<p>${esc(block.text)}</p></div>`;
    if(block.type==='placeholder')return `<figure class="case-placeholder"><div class="case-placeholder-panel" role="img" aria-label="${esc(t('Pieza pendiente: {title}',{title:block.title}))}" style="--placeholder-ratio:${Number(block.aspectRatio)>0?Number(block.aspectRatio):16/9}"><p><span class="eyebrow">${t('Pendiente de selección')}</span><span>${esc(block.title)}</span></p></div>${block.caption?`<figcaption>${esc(block.caption)}</figcaption>`:''}</figure>`;
    if(block.type==='text')return caseText(block,embedded);
    if(block.type==='embed'){
      const ratio=Number(block.aspectRatio)>0?Number(block.aspectRatio):16/9;
      return `<figure class="case-embed${ratio<1?' is-portrait':''}" style="--media-ratio:${ratio}"><div class="case-player"><iframe src="${esc(assetPath(block.url))}" title="${esc(block.title||p.title)}" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>${block.link?`<figcaption><a class="text-link" href="${esc(block.link)}" target="_blank" rel="noopener noreferrer">${esc(block.title||t('Ver video en YouTube'))}</a></figcaption>`:''}</figure>`;
    }
    if(block.type==='video'&&block.ambient)return caseImage(block,p,imageIndex++);
    if(block.type==='video'){
      const videoClass='case-video'+(block.layout==='portrait'||block.aspectRatio<1?' is-portrait':'')+(block.trimEdges?' is-trimmed':'');
      const playback=block.loop?' autoplay loop muted':'';
      const preload=block.loop?'auto':'none';
      const overlay=block.overlayImage?'<img class="case-video-overlay" src="'+esc(assetPath(block.overlayImage))+'" alt="'+esc(block.overlayAlt||'')+'"'+(block.overlayAlt?'':' aria-hidden="true"')+'>':'';
      return '<figure class="'+videoClass+'"><div class="case-video-stage"><video src="'+esc(assetPath(block.url))+'" '+(block.poster?'poster="'+esc(assetPath(block.poster))+'" ':'')+playback+' controls playsinline preload="'+preload+'" aria-label="'+esc(block.title||p.title)+'"></video>'+overlay+'</div>'+(block.caption?'<figcaption>'+esc(block.caption)+'</figcaption>':'')+'</figure>';
    }
    if(block.type==='experience')return experienceEmbed(block);
    if(block.type==='book')return bookViewer(block,p);
    if(block.type==='interactive')return `<section class="inmson-case-interaction" aria-label="${t('Dibujo sonoro interactivo')}"><inmson-drawing></inmson-drawing></section>`;
    return '';
  };
  let output='';
  for(let i=0;i<blocks.length;i++){
    const block=blocks[i];
    if(['/proyectos/festival-sistema-grafico','/proyectos/festival-sistema-grafico-v1'].includes(p.ruta)&&['image','gallery','placeholder'].includes(block.type)){
      const group=[block];
      while(['image','gallery','placeholder'].includes(blocks[i+1]?.type))group.push(blocks[++i]);
      output+='<div class="case-artwork-sequence">'+group.map(render).join('')+'</div>';
    }else if(block.type==='embed'&&block.aspectRatio<1){
      const group=[block];
      while(blocks[i+1]?.type==='embed'&&blocks[i+1].aspectRatio<1)group.push(blocks[++i]);
      output+=`<div class="case-embed-strip" style="--columns:${Math.min(4,group.length)}">${group.map(render).join('')}</div>`;
    }else if(['image','gallery'].includes(block.type)&&block.surface){
      const group=[block];
      while(['image','gallery'].includes(blocks[i+1]?.type)&&blocks[i+1].surface===block.surface)group.push(blocks[++i]);
      output+=`<div class="case-media-run${lightSurface(block.surface)?' is-light':''}" style="--surface:${esc(block.surface)}">${group.map(render).join('')}</div>`;
    }else output+=render(block);
  }
  return output;
}

function caseIntro(p,titleTag,toolsTag,titleId){
  return '<section class="case-intro" aria-labelledby="'+titleId+'"><div class="case-reference"><p class="case-year mono">'+esc(p.anio)+'</p>'+((p.context??'FADU / UBA')?'<p class="mono">'+esc(p.context??'FADU / UBA')+'</p>':'')+'<p class="case-discipline">'+disciplineTerms(p.discipline)+'</p>'+(p.status?'<p class="project-status">'+esc(p.status)+'</p>':'')+'</div><div class="case-title-block"><'+titleTag+' id="'+titleId+'" tabindex="-1">'+esc(p.title)+'</'+titleTag+'>'+(p.descripcion?'<p class="case-description">'+caseDescription(p)+'</p>':'')+(p.descriptionLink?'<p class="case-description-link"><a class="text-link" href="'+esc(p.descriptionLink.href)+'" target="_blank" rel="noopener noreferrer">'+esc(p.descriptionLink.text)+'</a></p>':'')+'</div><div class="case-tools">'+(p.tools.length?'<'+toolsTag+' class="eyebrow">'+t('Herramientas')+'</'+toolsTag+'><ul>'+p.tools.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>':'')+(p.fuente?'<a class="text-link case-source" href="'+esc(assetPath(p.fuente))+'" target="_blank" rel="noopener noreferrer">'+esc(p.fuenteLabel||t(p.fuente.includes('youtu')?'Ver en YouTube':p.fuente.includes('myportfolio.com')?'Ver en Adobe Portfolio':'Ver en Behance'))+'</a>':'')+'</div></section>';
}

function caseContent(p,i,embedded=false){
  const next=projects[i+1],titleTag=embedded?'h2':'h1',toolsTag=embedded?'h3':'h2',titleId=embedded?'viewer-title':'case-title';
  const pagination=`<nav class="case-pagination" aria-label="${t('Navegación entre proyectos')}"><a class="text-link" href="${homePath}#proyectos" ${embedded?'data-close-project':''}>${t('Volver al índice')}</a><a class="next-project" href="${next?pagePath(next.ruta+'/'):homePath+'#proyectos'}" ${embedded&&!next?'data-close-project':''}><span class="eyebrow">${t(next?'Siguiente proyecto':'Fin del índice')}</span><span>${next?esc(next.title):t('Volver a proyectos')}</span></a></nav>`;
  if(p.presentationLayout==='behance-original')return '<div class="case-presentation case-presentation--behance" style="'+caseTheme(p)+'">'+caseIntro(p,titleTag,toolsTag,titleId)+'<div class="case-gallery" data-case="'+esc(p.ruta.split('/').at(-1))+'">'+renderBehanceModules(p,{embedded,t,bookViewer})+'</div>'+pagination+'</div>';
  return `<div class="case-presentation" style="${caseTheme(p)}"><section class="case-intro" aria-labelledby="${titleId}"><div class="case-reference"><p class="case-year mono">${esc(p.anio)}</p>${(p.context??'FADU / UBA')?`<p class="mono">${esc(p.context??'FADU / UBA')}</p>`:''}<p class="case-discipline">${disciplineTerms(p.discipline)}</p>${p.status?`<p class="project-status">${esc(p.status)}</p>`:''}</div>
  <div class="case-title-block"><${titleTag} id="${titleId}" tabindex="-1">${esc(p.title)}</${titleTag}>${p.descripcion?`<p class="case-description">${caseDescription(p)}</p>`:''}</div>
  <div class="case-tools">${p.tools.length?`<${toolsTag} class="eyebrow">${t('Herramientas')}</${toolsTag}><ul>${p.tools.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`:''}${p.fuente?`<a class="text-link case-source" href="${esc(assetPath(p.fuente))}" target="_blank" rel="noopener noreferrer">${esc(p.fuenteLabel||t(p.fuente.includes('youtu')?'Ver en YouTube':p.fuente.includes('myportfolio.com')?'Ver en Adobe Portfolio':'Ver en Behance'))}</a>`:''}</div></section>
  <div class="case-gallery" data-case="${esc(p.ruta.split('/').at(-1))}">${caseGallery(p,embedded)}</div>
  ${pagination}</div>`;
}

const viewer=`<dialog id="project-viewer" class="project-viewer" aria-labelledby="viewer-title">
<div class="viewer-toolbar shell"><button class="text-link" type="button" data-close-project autofocus>${t('Volver al índice')}</button><span class="mono muted" data-viewer-index></span></div>
<div class="viewer-content case shell" data-viewer-content></div></dialog>
<dialog id="image-viewer" class="image-viewer" aria-label="${t('Imagen ampliada')}"><button type="button" class="image-viewer-close" aria-label="${t('Cerrar imagen')}" autofocus>×</button><img class="image-viewer-image" alt=""><p class="image-viewer-caption"></p></dialog>
${projects.map((p,i)=>`<template data-project-template data-project-theme="${caseTheme(p)}" data-project-route="${pagePath(p.ruta+'/')}" data-project-slug="${p.ruta.split('/').filter(Boolean).at(-1)}" data-project-title="${esc(p.title)}" data-project-index="${i}">${caseContent(p,i,true)}</template>`).join('')}`;

const firstSentence=text=>{const clean=String(text||'').replace(/\s+/g,' ').trim(),match=clean.match(/^.{40,}?[.!?](?=\s|$)/),sentence=(match?match[0]:clean).trim();return sentence.length>170?sentence.slice(0,167).replace(/\s+\S*$/,'')+'…':sentence};
const selectionItem=(route,profile)=>{
  if(route.startsWith('/en-desarrollo/')){
    const p=developmentProjects.find(d=>'/en-desarrollo/'+d.slug===route);
    return p&&{href:pagePath(route+'/'),title:p.title,kicker:[t('En proceso'),String(p.context||'').split(' · ')[0]].filter(Boolean).join(' · '),summary:p.summary,image:p.cardImage&&{src:p.cardImage.url,alt:p.cardImage.alt,width:p.cardImage.width,height:p.cardImage.height,rounded:p.cardImage.rounded}};
  }
  const p=projects.find(x=>x.ruta===route),chosen=profile.imagenes?.[route]||profileConfig.imagenes?.[route],image=p&&(chosen||(selections[p.ruta]||[])[0]);
  return p&&{href:pagePath(p.ruta+'/'),title:p.title,kicker:[projectFormat(p),p.anio].filter(Boolean).join(' · '),summary:firstSentence(p.descripcion),image:image&&{src:image.src,alt:chosen?t(image.alt||p.title):image.alt||p.title,width:image.width,height:image.height,position:image.posicion,whole:image.completa}};
};
const selectionTemplates=profileConfig.perfiles.map(profile=>{
  const items=profile.destacados.map(route=>{const item=selectionItem(route,profile);if(!item)throw new Error(`El perfil «${profile.id}» destaca un proyecto que no existe: ${route}`);return item});
  for(const {src} of [...Object.values(profileConfig.imagenes||{}),...Object.values(profile.imagenes||{})]){if(!fs.existsSync(src.slice(1))&&!fs.existsSync(path.join('dist',src)))throw new Error(`profiles.json: no existe la imagen ${src}`)}
  return `<template data-profile-selection="${esc(profile.id)}"${profile.alias?` data-profile-alias="${esc(profile.alias)}"`:''}><section class="development-section profile-selection" id="seleccion" aria-labelledby="selection-title"><div class="profile-selection-heading"><h2 class="eyebrow" id="selection-title">${t('Selección')}</h2><p class="profile-selection-name">${esc(t(profile.nombre))}</p></div><div class="development-projects">${items.map(item=>`<a class="development-project resource-entry" href="${esc(item.href)}" data-selection-item data-selection-title="${esc(item.title)}"><div class="resource-heading"><p class="resource-kicker mono">${esc(item.kicker)}</p><h3>${esc(item.title)}</h3></div><div class="resource-context"><p>${esc(item.summary)}</p></div><span class="text-link resource-link">${t('Ver proyecto')}</span>${item.image?`<span class="development-project-preview${item.image.rounded?' is-rounded':''}"><img src="${esc(assetPath(item.image.src))}" alt="${esc(item.image.alt)}"${item.image.whole?' style="object-fit:contain"':item.image.position?` style="object-position:${esc(item.image.position)}"`:''}${item.image.width?` width="${item.image.width}" height="${item.image.height}"`:''} loading="lazy" decoding="async"></span>`:''}</a>`).join('')}</div><p class="profile-selection-index"><a class="text-link" href="#proyectos">${t('Ver todos los proyectos')}</a></p></section></template>`;
}).join('');
const home=`${header('/')}<main id="contenido" class="shell">
<section class="opening" aria-labelledby="intro-title"><div class="opening-atmosphere" aria-hidden="true"><canvas class="opening-shader"></canvas></div><script src="${sitePath('/hero.js')}?v=${heroRevision}" defer></script><p class="eyebrow opening-label">Portfolio / ${period}</p>
<div class="opening-copy"><h1 id="intro-title">${t('Experimento con tecnología.')}<br><span>${t('Diseño experiencias digitales')}<br>${t('e interactivas.')}</span></h1></div><p class="opening-lead">${t('Exploro la vanguardia digital a través de la web, los entornos inmersivos y la imagen en movimiento.')}</p><a class="opening-cue mono" href="#proyectos">${t('Deslizá para explorar')}</a>
</section>
${selectionTemplates}<script src="${versionedAsset('/selection-views.js','dist/selection-views.js')}"></script><script src="${versionedAsset('/profiles.js','dist/profiles.js')}"></script><section class="work-section" id="proyectos" aria-labelledby="work-title"><div class="project-sidebar"><div class="work-heading"><h2 id="work-title">${t('Proyectos')}</h2>${viewSwitch(t,'lista',{mapa:pagePath(mapRoute)})}</div>${projectFilters(projects,t)}</div>
<div class="work-index" id="project-index">${projects.map(projectRow).join('')}<p class="project-empty" data-project-empty hidden>${t('No se encontraron proyectos.')}<br>${t('Probá con otros términos o cambiá el área.')}</p><button class="index-more" type="button" data-project-more aria-expanded="false" aria-controls="project-index">${t('Ver {n} proyectos más',{n:Math.max(0,projectCount-15)})}</button><noscript><style>.project-row[hidden]{display:grid}.index-more{display:none}</style></noscript></div>
<aside class="preview-column" aria-hidden="true"><div class="preview-stage"><div class="preview-image-wrap"></div></div></aside></section>
<section class="development-section" id="en-desarrollo" aria-labelledby="development-title">
  <h2 class="eyebrow" id="development-title">${t('En proceso')}</h2>
  <div class="development-projects">
    ${developmentProjects.map(p=>`<a class="development-project resource-entry" href="${pagePath('/en-desarrollo/'+p.slug+'/')}"><div class="resource-heading"><p class="resource-kicker mono">${esc(p.status)}</p><h3>${esc(p.title)}</h3></div><div class="resource-context"><p>${esc(p.summary)}</p></div><span class="text-link resource-link">${t('Ver proyecto')}</span>${p.cardImage?`<span class="development-project-preview${p.cardImage.frame===false?' is-bare':''}${p.cardImage.rounded?' is-rounded':''}"><img src="${sitePath(p.cardImage.url)}" alt="${esc(p.cardImage.alt)}" width="${p.cardImage.width}" height="${p.cardImage.height}" loading="lazy" decoding="async"></span>`:''}</a>`).join('')}
  </div>
</section>
${parallelSection(sitePath,t)}
<section id="trayectoria" class="trajectory" aria-labelledby="trajectory-title"><h2 class="eyebrow" id="trajectory-title">${t('Trayectoria')}</h2>
<div class="experience"><h3 class="cv-heading">${t('Experiencia laboral')}</h3>${cv([...teaching,...experience],t('Experiencia'))}</div>
<div class="education"><h3 class="cv-heading">${t('Formación')}</h3>${cv(education,t('Formación'))}</div></section>
</main>${contact()}${viewer}`;


for(const [i,p] of projects.entries()){
  const body=`${header(p.ruta+'/')}<main id="contenido" class="case shell">
  <div class="case-breadcrumb"><a class="text-link" href="${homePath}#proyectos">${t('Todos los proyectos')}</a><span class="mono muted">${number(i)} / ${projectCount}</span></div>
  ${caseContent(p,i)}
  </main>${contact()}`;
  const routeDir=outputDir(p.ruta+'/');fs.mkdirSync(routeDir,{recursive:true});
  fs.writeFileSync(path.join(routeDir,'index.html'),document(`${p.title} — Paco Sanchez`,p.descripcion,p.ruta+'/',body,p.theme));
}

for(const p of developmentProjects){
  const route='/en-desarrollo/'+p.slug;
  const galleryFor=images=>`<div class="development-image-gallery">${images.map((image,i)=>`<figure class="development-figure"><a href="${sitePath(image.url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(t('Ampliar: {title}',{title:image.alt}))}"><img src="${sitePath(image.url)}" alt="${esc(image.alt)}" ${i?'loading="lazy"':'fetchpriority="high"'} decoding="async"></a><figcaption>${esc(image.caption)}</figcaption></figure>`).join('')}</div>`;
  const sections=p.sections.map((section,i)=>{const stageImages=section.images||(p.stageSequence&&i===1?p.images:[]);let media=section.statement?`<blockquote class="development-statement">${esc(section.statement)}</blockquote>`:'';if(section.embed){const external=/^https?:\/\//i.test(section.embed.url),src=external?section.embed.url:sitePath(section.embed.url);media+=section.embed.deferred?experienceEmbed(section.embed):`<figure class="development-embed"><iframe src="${esc(src)}" title="${esc(section.embed.title)}" loading="lazy" allow="fullscreen; pointer-lock" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>${section.embed.caption?`<figcaption>${esc(section.embed.caption)}</figcaption>`:''}</figure>`;}if(stageImages.length)media+=galleryFor(stageImages);const id=p.stageSequence?` id="development-stage-${i+1}"`:'';return `<section class="${p.stageSequence?'development-stage':'development-copy-section'}"${id}><p class="eyebrow section-label">${esc(section.label)}</p><div class="development-copy"><h2>${esc(section.title)}</h2><p>${esc(section.text)}</p>${section.items?.length?`<ul>${section.items.map(item=>`<li>${esc(item)}</li>`).join('')}</ul>`:''}${section.link?`<p class="development-copy-action"><a class="text-link" href="${esc(/^https?:\/\//i.test(section.link.href)?section.link.href:sitePath(section.link.href))}" ${section.link.newTab||/^https?:\/\//i.test(section.link.href)?'target="_blank" rel="noopener noreferrer"':''}>${esc(section.link.label)}</a></p>`:''}</div>${media}</section>`;}).join('');
  const overview=p.stageSequence&&p.showOverview!==false?`<section class="development-overview" aria-label="${t('Las tres etapas del proyecto')}"><p class="eyebrow">${t('Un proyecto, tres etapas')}</p><p class="development-overview-intro">${esc(p.stagesIntro)}</p><nav class="development-stage-nav">${p.sections.map((section,i)=>`<a href="#development-stage-${i+1}"><span class="mono">0${i+1}</span><span>${esc(section.label.replace(/^ETAPA\s+0?\d+\s*\/\s*/,''))}</span></a>`).join('')}</nav></section>`:'';
  const projectBody=p.presentation?`<div class="espora-presentation"><div class="case-gallery" data-case="${esc(p.slug)}">${caseGallery({...p,ruta:route,blocks:p.presentation})}</div></div>`:p.stageSequence?`${overview}<div class="development-stages">${sections}</div>`:`<div class="development-sections">${sections}</div>${galleryFor(p.images)}`;
  const body=`${header(route+'/')}<main id="contenido" class="development-case shell">
  <a class="text-link development-back" href="${homePath}#en-desarrollo">← ${t('Volver a proyectos en desarrollo')}</a>
  <section class="development-hero"><div class="development-project-meta"><span class="mono">${esc(p.context)}</span><span class="mono">${esc(p.status)}</span></div><div class="development-title"><p class="eyebrow">${esc(p.discipline)}</p>${p.collaboration?`<p class="development-collaboration">${t('En dupla con {name}',{name:esc(p.collaboration)})}</p>`:''}<h1>${esc(p.title)}</h1><p class="development-lead">${esc(p.description)}</p></div><div class="development-tools"><p class="eyebrow">${t('Herramientas y medios')}</p><ul>${p.tools.map(tool=>`<li>${esc(tool)}</li>`).join('')}</ul></div></section>
  ${projectBody}
  ${developmentProjects.length>1?`<nav class="development-pagination" aria-label="${t('Otros proyectos en desarrollo')}">${developmentProjects.filter(other=>other.slug!==p.slug).map(other=>`<a class="next-project" href="${pagePath('/en-desarrollo/'+other.slug+'/')}"><span class="eyebrow">${t('También en desarrollo')}</span><span>${esc(other.title)}</span></a>`).join('')}</nav>`:''}
  </main>${contact()}`;
  const routeDir=outputDir(route+'/');fs.mkdirSync(routeDir,{recursive:true});
  fs.writeFileSync(path.join(routeDir,'index.html'),document(`${p.title} — ${t('En desarrollo')} | Paco Sanchez`,p.summary,route+'/',body));
}


const movedDevelopmentProjects={pericarion:'/proyectos/pericarion'};
for(const [slug,route] of Object.entries(movedDevelopmentProjects)){
  const target=pagePath(route+'/'),routeDir=outputDir('/en-desarrollo/'+slug+'/');fs.mkdirSync(routeDir,{recursive:true});
  fs.writeFileSync(path.join(routeDir,'index.html'),`<!doctype html>
<html lang="${language.code}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t('Redirigiendo…')}</title><meta name="robots" content="noindex"><link rel="canonical" href="${origin}${target}"><meta http-equiv="refresh" content="0;url=${target}"><script>location.replace('${target}')</script></head><body><p>${t('Este proyecto se mudó a')} <a href="${target}">${target}</a>.</p></body></html>`);
}

const developmentTemplates=developmentProjects.map((p,i)=>{
  const page=fs.readFileSync(path.join(outputDir('/en-desarrollo/'+p.slug+'/'),'index.html'),'utf8');
  const match=page.match(/<main id="contenido" class="development-case shell">([\s\S]*?)<\/main>/);
  if(!match)throw new Error('No se pudo preparar la ficha lateral de '+p.slug);
  const content=match[1].replaceAll('<h2>','<h3>').replaceAll('</h2>','</h3>').replace(/^\s*<a class="text-link development-back"[\s\S]*?<\/a>/,'').replace(/<h1>([\s\S]*?)<\/h1>/,'<h2 id="viewer-title" tabindex="-1">$1</h2>');
  return `<template data-project-template data-project-kind="development" data-project-route="${pagePath('/en-desarrollo/'+p.slug+'/')}" data-project-slug="${p.slug}" data-project-title="${esc(p.title)}" data-project-index="${i}" data-project-count="${developmentProjects.length}"><div class="development-panel">${content}</div></template>`;
}).join('');
fs.writeFileSync(path.join(outputDir('/'),'index.html'),document(`Paco Sanchez — ${t('Diseño digital e interactividad')}`,t('Portfolio de Francisco ‘Paco’ Sanchez. Experimentación con tecnología, diseño digital e interactividad.'),'/',home+developmentTemplates));

const map=mapPage({projects,development:developmentProjects,sourceProjects,language,sitePath,pagePath,homePath,firstSentence,esc});
fs.mkdirSync(outputDir(mapRoute),{recursive:true});
fs.writeFileSync(path.join(outputDir(mapRoute),'index.html'),document(`${t('Mapa de proyectos')} — Paco Sanchez`,t('Los proyectos de Paco Sanchez en un mapa 3D: qué tienen en común por tipo de diseño, formato, técnica y herramienta.'),mapRoute,header(mapRoute)+map.body,null,map.head));

const previewData=projects.map(p=>({route:language.route(p.ruta+'/').replace(/\/$/,''),images:(selections[p.ruta]||[]).map(previewAsset)}));
fs.writeFileSync(path.join(outputDir('/'),'preview-data.json'),JSON.stringify(previewData));
}

const previewSource=src=>src.startsWith('/assets/previews/')?versionedAsset(src,src.slice(1)):assetPath(src);
const previewVariants=new Map();
const previewAsset=image=>{
  if(!previewVariants.has(image.src)){
    const candidate=optimizedPreviews[image.src];
    const valid=candidate&&fs.existsSync(candidate.src.slice(1))
      &&candidate.sourceHash===createHash('sha256').update(fs.readFileSync(image.src.slice(1))).digest('hex');
    const {sourceHash,...variant}=valid?candidate:{};
    previewVariants.set(image.src,variant);
  }
  const variant=previewVariants.get(image.src);
  return {...image,...variant,src:previewSource(variant.src||image.src),...(image.layers?{layers:image.layers.map(previewAsset)}:{})};
};
buildMapAssets();
for(const code of languages){
  const language=createLanguage(code);
  buildSite(language);
  if(language.missing.size){
    pendingTranslations[code]=[...language.missing];
    console.warn(`Faltan ${language.missing.size} traducciones en locales/${code}.json (se muestran en español).`);
  }
}
fs.mkdirSync('.qa',{recursive:true});
fs.writeFileSync('.qa/traducciones-pendientes.json',JSON.stringify(pendingTranslations,null,2));
fs.mkdirSync('dist/assets',{recursive:true});
if(fs.existsSync('assets/spline'))fs.cpSync('assets/spline',path.join('dist/assets/spline'),{recursive:true});
for(const asset of ['inmson-drawing.js','inmson-recorrido.jpg','inmson-recorrido-gesto.gif','inmson-recorrido-espacio.gif','inmson-afiche-original.jpg','favicon-paco.png']){
  fs.copyFileSync(path.join('assets',asset),path.join('dist/assets',asset));
}
if(fs.existsSync('assets/development'))fs.cpSync('assets/development',path.join('dist/assets/development'),{recursive:true});
for(const directory of ['fachada','previews','presentation','inmson','libros']){
  const source=path.join('assets',directory);
  if(fs.existsSync(source))fs.cpSync(source,path.join('dist/assets',directory),{recursive:true,filter:src=>!(directory==='presentation'&&src.includes(path.join('festival-v1',''))&&['3d-tentaculos.mp4','video-3d-mutar.mp4','3d-complejo.mp4'].includes(path.basename(src)))});
}
console.log(JSON.stringify({languages:languages.length,pages:(sourceProjects.length+1)*languages.length,projects:sourceProjects.length,galleryImages:sourceProjects.reduce((n,p)=>n+p.imagenes.length,0)}));


