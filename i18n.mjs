/* Idiomas del sitio. El español es la fuente (content.json, development-projects.json y los textos
   de compose.mjs); locales/<idioma>.json asocia cada texto en español con su traducción.
   Un texto sin traducir se muestra en español y queda anotado en `missing`: verify.mjs falla si hay alguno. */
import fs from 'node:fs';

/* Campos de contenido que ve el público. El resto (rutas, medidas, notas internas) no se traduce. */
const textFields=new Set(['title','anio','context','discipline','descripcion','tools','label','heading','text','caption','startLabel','exitHint','alt','overlayAlt','status','suffix','fuenteLabel','date','summary','description','statement','items','collaboration','stagesIntro','emphasis','footer']);
/* Claves cuyo contenido usa «text» para otra cosa (colores). */
const skippedObjects=new Set(['theme']);
/* Descripciones heredadas de Behance: son etiquetas sueltas y no se muestran. */
const legacyAlt=/\b(fadu|webflow|identity|Historias Minimas)\b/i;

const routes={
  es:route=>route,
  en:route=>'/en'+route.replace(/^\/proyectos\//,'/projects/').replace(/^\/en-desarrollo\//,'/in-progress/').replace(/^\/mapa\//,'/map/')
};

export const languages=['es','en'];

export function createLanguage(code){
  const missing=new Set();
  const file=code==='es'?null:JSON.parse(fs.readFileSync(new URL(`./locales/${code}.json`,import.meta.url),'utf8'));
  const dictionary=new Map();
  if(file){
    for(const text of file.iguales)dictionary.set(text,text);
    for(const [group,entries] of Object.entries(file))if(!['_nota','iguales'].includes(group))for(const [source,translation] of Object.entries(entries)){
      if(dictionary.has(source)&&dictionary.get(source)!==translation)throw new Error(`locales/${code}.json: «${source}» tiene dos traducciones distintas`);
      dictionary.set(source,translation);
    }
  }
  const translate=text=>{
    if(!file||!/\p{L}/u.test(text))return text;
    if(dictionary.has(text))return dictionary.get(text);
    missing.add(text);
    return text;
  };
  /* t('Ver {n} proyectos más',{n:9}) */
  const t=(text,values={})=>translate(text).replace(/\{(\w+)\}/g,(match,name)=>values[name]??match);
  const content=(value,key='')=>{
    if(typeof value==='string')return textFields.has(key)&&!(key==='alt'&&legacyAlt.test(value))?translate(value):value;
    if(Array.isArray(value))return value.map(item=>content(item,key));
    if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([name,item])=>[name,skippedObjects.has(name)?item:content(item,name)]));
    return value;
  };
  return {code,t,content:file?content:value=>value,route:routes[code],scripts:file?.scripts||null,missing};
}
