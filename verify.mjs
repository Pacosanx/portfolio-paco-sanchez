import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const content=JSON.parse(fs.readFileSync('content.json','utf8'));
const projects=content.projects.filter(p=>!['/proyectos/algo-esta-mutando','/proyectos/editorial-tipografico-2021','/proyectos/pirana-modelado-3d'].includes(p.ruta));
const home=fs.readFileSync('dist/index.html','utf8');
const basePath=(home.match(/data-base-path="([^"]*)"/)||[])[1]||'';
const assetUrl=url=>url.startsWith('/')&&!url.startsWith('//')?basePath+url:url;
const localPath=url=>path.join('dist',url.split(/[?#]/)[0].slice(basePath.length));
assert.equal((home.match(/class="project-row"/g)||[]).length,projects.length);
const developmentProjects=JSON.parse(fs.readFileSync('development-projects.json','utf8'));
assert.equal((home.match(/<template data-project-template/g)||[]).length,projects.length+developmentProjects.length);
assert.equal((home.match(/data-project-kind="development"/g)||[]).length,developmentProjects.length);
assert(home.includes('id="project-filter"')&&home.includes('aria-controls="project-index"'));
assert.equal((home.match(/data-overflow hidden/g)||[]).length,Math.max(0,projects.length-15));
assert.equal(projects[0].ruta,'/proyectos/pericarion');
assert(!developmentProjects.some(p=>p.slug==='pericarion'));
assert(fs.readFileSync('dist/en-desarrollo/pericarion/index.html','utf8').includes(basePath+'/proyectos/pericarion/'),'Pericarion redirect');
assert(projects.some(p=>p.ruta==='/proyectos/historias-instagram'));
assert(!home.includes('class="touch-preview"'));
assert(!home.includes('Índice de proyectos'));
assert.equal((home.match(/Auxiliar docente de /g)||[]).length,3);
assert(home.includes('id="project-filter" class="filter-options"')&&home.includes('aria-labelledby="filter-label"'));
assert.equal((home.match(/data-filter-value=/g)||[]).length,6);
assert.equal((home.match(/data-categories="[^"]+"/g)||[]).length,projects.length);
assert(!home.includes('wa.me/')&&!home.includes('WhatsApp'));
assert(!home.includes('/proyectos/algo-esta-mutando')&&!home.includes('/proyectos/editorial-tipografico-2021'));
assert(home.includes('Universidad Torcuato Di Tella')&&home.includes('Cátedra Longinotti'));
assert(home.includes('Morfología II')&&home.includes('Morfología I'));
assert(home.includes('Omar Díaz Fotografía'));
assert(home.includes('<br>Universidad Torcuato Di Tella'));
assert(home.includes('data-search=')&&home.includes('project-format'));
assert(!home.includes('Estoy trabajando en estos dos proyectos'));
assert(fs.existsSync('dist/assets/previews/pirana-depth-of-field.mp4')&&home.includes('pirana-depth-of-field.mp4'));
assert(home.includes('id="development-title">En proceso</h2>'));
assert.equal((home.match(/class="cv-table"/g)||[]).length,2);
assert(home.includes('<dialog id="project-viewer"'));
assert(home.includes(`src="${basePath}/assets/dddp-preview.png"`));
const htmlFiles=['dist/index.html','dist/mapa/index.html',...projects.map(p=>path.join('dist',p.ruta,'index.html'))];
let links=0,images=0;
for(const file of htmlFiles){
  const html=fs.readFileSync(file,'utf8');
  assert.equal((html.match(/<h1\b/g)||[]).length,1,file);
  assert(!/[↗↘↙↖→←↑↓]/u.test(html),'Arrow glyph in '+file);
  assert(!html.includes('Spline 2</h'),'Removed 3D scene');
  for(const match of html.matchAll(/href="([^"#]+)(?:#[^"]*)?"/g)){
    const href=match[1].split('?')[0];
    if(!href.startsWith('/')||href.startsWith('//'))continue;
    let target=localPath(href);
    if(!path.extname(target))target=path.join(target,'index.html');
    assert(fs.existsSync(target),`${file}: missing ${href}`);links++;
  }
  for(const match of html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)){
    const src=match[1];
    assert(src.startsWith('https://')||(src.startsWith('/')&&fs.existsSync(localPath(src))),`${file}: invalid image source ${src.slice(0,100)}`);images++;
  }
  for(const match of html.matchAll(/<img\b[^>]*\bsrcset="([^"]+)"/g)){
    for(const candidate of match[1].split(',')){
      const src=candidate.trim().split(/\s+/)[0];
      if(src.startsWith('/'))assert(fs.existsSync(localPath(src)),`${file}: missing responsive image ${src}`);
    }
  }
}
for(const [i,p] of projects.entries()){
  const html=fs.readFileSync(htmlFiles[i+2],'utf8');
  const blocks=p.blocks||p.imagenes.map(image=>({type:'image',...image}));
  const galleryImages=blocks.flatMap(b=>b.type==='image'?[b]:b.type==='gallery'?b.images:[]);
  assert.equal((html.match(/class="case-figure(?: is-(?:detail|overview|bleed|trimmed|width-matched|trim-left))*/g)||[]).length,galleryImages.length,p.title);
  for(const image of galleryImages)assert(html.includes(assetUrl(image.url).replaceAll('&','&amp;')),p.title);
  for(const block of blocks){
    assert(['image','gallery','text','embed','video','interactive','experience','statement','placeholder','spacer','book'].includes(block.type),p.title);
    if(block.type==='spacer')assert(p.presentationLayout==='behance-original'&&Number.isInteger(block.lines)&&block.lines>0,p.title);
    if(block.type==='placeholder')assert(block.title&&html.includes(block.title.replaceAll('&','&amp;'))&&html.includes('case-placeholder-panel'),p.title);
    if(block.type==='embed')assert(html.includes(block.url.replaceAll('&','&amp;')),p.title);
    if(block.type==='experience')assert(html.includes('data-interactive-embed')&&(/^https?:\/\//.test(block.url)?html.includes(block.url):html.includes(assetUrl(block.url))&&fs.existsSync(path.join('dist',block.url)))&&(!block.poster||fs.existsSync(path.join('dist',block.poster)))&&html.includes('development-pages.css'),p.title);
    if(block.type==='book'){
      const pages=[...Array(block.spreads).keys()].map(i=>'p'+i),folds=Object.keys(block.foldouts||{});
      assert(html.includes('<book-viewer')&&html.includes('/assets/libros/libro.js'),p.title);
      for(const name of ['tapa','dorso',...pages,...folds.flatMap(i=>['s'+i,'a'+i]),...Object.keys(block.flaps||{}).map(i=>'v'+i)])assert(fs.existsSync(path.join('dist',block.source,name+'.webp')),`${p.title}: falta la página ${name}`);
    }
    if(block.type==='interactive')assert(html.includes('<inmson-drawing>')&&html.includes('inmson-drawing.js'),p.title);
    if(block.type==='statement'){assert(html.includes(block.text.replaceAll('&','&amp;')),p.title);if(block.label)assert(html.includes(block.label.replaceAll('&','&amp;')),p.title);}
    if(block.type==='video')assert(html.includes(assetUrl(block.url).replaceAll('&','&amp;'))&&fs.existsSync(path.join('dist',block.url)),p.title);
    if(block.type==='gallery')assert(block.images.length&&(!block.columns||(block.columns>=1&&block.columns<=4)),p.title);
    for(const link of block.links||[])assert(html.includes(link.href.replaceAll('&','&amp;')),p.title);
  }
  if(p.fuente)assert(html.includes(assetUrl(p.fuente).replaceAll('&','&amp;')),p.title);
  if(p.theme)assert(html.includes(`--bg:${p.theme.bg}`),`${p.title}: missing project canvas color`);
  for(const link of p.links||[])assert(html.includes(link.href.replaceAll('&','&amp;')),p.title);
  assert(html.includes(i<projects.length-1?projects[i+1].ruta+'/':'/#proyectos'),p.title);
}
const previews=JSON.parse(fs.readFileSync('dist/preview-data.json','utf8'));
assert.equal(previews.length,projects.length);
for(const [i,preview] of previews.entries()){
  assert(preview.images.length>=1,`${projects[i].title}: at least one preview required`);
  assert.equal(preview.images[0].role,'whole',`${projects[i].title}: the first preview must show the complete piece`);
  for(const image of preview.images.flatMap(image=>[image,...(image.layers||[])])){
    assert(image.width>0&&image.height>0,projects[i].title);
    if(image.src.startsWith('/')){
      const file=localPath(image.src);
      assert(fs.existsSync(file),image.src);
      if(/\.png$/i.test(file))assert.equal(fs.readFileSync(file).subarray(0,8).toString('hex'),'89504e470d0a1a0a',`${image.src}: invalid PNG signature`);
    }
    if(image.crop){
      const c=image.crop;
      assert(c.x>=0&&c.y>=0&&c.width>0&&c.height>0&&c.x+c.width<=1.001&&c.y+c.height<=1.001,`${image.src}: invalid crop`);
    }
    if(image.clipPath)assert(/^(polygon|inset)\([\d\s.,%+-]+\)$/.test(image.clipPath),`${image.src}: invalid image clipping path`);
  }
  if(projects[i].imagenes.length)for(const image of preview.images)assert.notEqual(image.src,projects[i].preview);
}
/* Mapa: cada proyecto del índice está en el mapa, con sus imágenes. */
for(const route of ['mapa','en/map']){
  const map=JSON.parse(fs.readFileSync(`dist/${route}/index.html`,'utf8').match(/window\.MAPA=(\{.*?\})<\/script>/)[1]);
  for(const p of map.proyectos){
    assert(fs.existsSync(path.join('dist',p.url.slice(basePath.length).split('#')[0],'index.html')),`Mapa: ${p.id} no tiene página`);
    assert(p.nombre&&p.texto&&map.imagenes[p.id]&&map.importancia.includes(p.id),`Mapa: ${p.id} incompleto`);
  }
  if(route==='mapa')for(const p of projects)assert(map.proyectos.some(m=>m.url===basePath+p.ruta+'/'),`Mapa: falta ${p.title}`);
}
for(const file of ['mapa.js','objetos.js','onda.js','libros.js','mapa.css','pirana.js','livianos.js',...['plantas','tienda','metaverso','warp','gates'].map(id=>`spline-${id}.js`)])assert(fs.existsSync('dist/mapa/'+file),file);
/* Las imágenes livianas del mapa están al día con mapa/texturas. */
const livianas=fs.readFileSync('dist/mapa/livianas.bin'),indice=JSON.parse(livianas.subarray(4,4+livianas.readUInt32LE()));
assert.deepEqual(indice.map(i=>[i[0],i[4]]).sort(),fs.readdirSync('mapa/texturas').map(f=>[path.basename(f,'.webp'),fs.statSync('mapa/texturas/'+f).size]).sort(),'Rehacer las imágenes livianas: python3 mapa/livianas.py');
/* Versión en inglés: mismas páginas, misma estructura, sin textos pendientes. */
const pending=JSON.parse(fs.readFileSync('.qa/traducciones-pendientes.json','utf8'));
assert.deepEqual(pending,{},'Faltan traducciones en locales/: '+JSON.stringify(pending));
const developmentRoutes=developmentProjects.map(p=>'/en-desarrollo/'+p.slug);
const pairs=['','/mapa',...projects.map(p=>p.ruta),...developmentRoutes].map(route=>[route+'/','/en'+route.replace('/mapa','/map').replace('/proyectos/','/projects/').replace('/en-desarrollo/','/in-progress/')+'/']);
const count=(html,pattern)=>(html.match(pattern)||[]).length;
for(const [es,en] of pairs){
  const read=route=>fs.readFileSync(path.join('dist',route,'index.html'),'utf8');
  const spanish=read(es),english=read(en);
  assert(spanish.includes('<html lang="es"')&&english.includes('<html lang="en"'),en+': lang');
  assert(spanish.includes(`href="${basePath}${en}" lang="en"`)&&english.includes(`href="${basePath}${es}" lang="es"`),en+': selector de idioma');
  for(const html of [spanish,english])for(const [code,route] of [['es',es],['en',en],['x-default',es]])assert(new RegExp(`hreflang="${code}" href="https?://[^"/]+${basePath}${route}"`).test(html),`${en}: hreflang ${code}`);
  assert(new RegExp(`rel="canonical" href="[^"]+${en}"`).test(english),en+': canonical');
  for(const pattern of [/<img\b/g,/<video\b/g,/<iframe\b/g,/<h2\b/g,/<template\b/g,/class="case-figure/g,/class="project-row"/g])assert.equal(count(english,pattern),count(spanish,pattern),`${en}: ${pattern}`);
  assert.equal(count(english,/<h1\b/g),1,en);
  assert(!/[↗↘↙↖→←↑↓]/u.test(english)||developmentRoutes.some(route=>es.startsWith(route)),'Arrow glyph in '+en);
  for(const match of english.matchAll(/href="([^"#]+)(?:#[^"]*)?"/g)){
    const href=match[1].split('?')[0];
    if(!href.startsWith('/')||href.startsWith('//'))continue;
    assert(!/^\/(proyectos|en-desarrollo)\//.test(href.slice(basePath.length))||href===basePath+es,`${en}: enlaza a la versión en español ${href}`);
    let target=localPath(href);
    if(!path.extname(target))target=path.join(target,'index.html');
    assert(fs.existsSync(target),`${en}: missing ${href}`);links++;
  }
}
const englishPreviews=JSON.parse(fs.readFileSync('dist/en/preview-data.json','utf8'));
assert.deepEqual(englishPreviews.map(p=>p.images),previews.map(p=>p.images));
/* Los textos que arman los scripts tienen que estar en el diccionario. */
const {scripts}=JSON.parse(fs.readFileSync('locales/en.json','utf8'));
for(const file of ['dist/interaction.js','dist/project-filters.js','assets/inmson-drawing.js','assets/libros/libro.js','mapa/mapa.js'])
  for(const match of fs.readFileSync(file,'utf8').matchAll(/\btr?\(([^()]*)\)/g))
    for(const text of match[1].matchAll(/'([^']*\p{L}[^']*)'/gu))assert(text[1] in scripts||/^\d+$|^0$/.test(text[1]),`${file}: falta «${text[1]}» en locales/en.json (scripts)`);
console.log(JSON.stringify({languages:2,pages:htmlFiles.length+pairs.length,internalLinks:links,imageReferences:images,projectImages:projects.reduce((n,p)=>n+p.imagenes.length,0),passed:true}));


