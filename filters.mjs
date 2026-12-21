export const categories=[
  {id:'web',label:'Web e interactividad',group:'Diseño digital',match:/web|interactividad/i},
  {id:'realidades',label:'VR y realidad aumentada',group:'Diseño digital',match:/realidad|filtros/i},
  {id:'movimiento',label:'Movimiento y 3D',group:'Diseño digital',match:/movimiento|video|cinética|motion|animación|3d|modelado/i},
  {id:'editorial',label:'Editorial',group:'Gráfica y editorial',match:/editorial|fanzine/i},
  {id:'grafica',label:'Gráfica e identidad',group:'Gráfica y editorial',match:/identidad|(?<!eco)sistema|afiche|esquemática|lenguajes|narrativa|gráfica/i}
];
export const projectCategories=p=>categories.filter(c=>c.match.test(p.discipline+' '+p.title)).map(c=>c.id);
export function projectFilters(projects,t){
  const shortLabels={todos:'Todos',web:'Web',realidades:'VR / AR',movimiento:'Movimiento / 3D',editorial:'Editorial',grafica:'Gráfica'};
  const option=(id,label)=>`<button type="button" data-filter-value="${id}" data-filter-label="${t(label)}" aria-label="${t(label)}" aria-pressed="${id==='todos'}" aria-controls="project-index">${t(shortLabels[id])}</button>`;
  return `<div class="project-toolbar" aria-label="${t('Explorar proyectos')}"><div class="project-filters"><p id="filter-label">${t('Filtrar por área')}</p><div id="project-filter" class="filter-options" data-value="todos" role="group" aria-labelledby="filter-label">${option('todos','Todos los proyectos')}${categories.map(c=>option(c.id,c.label)).join('')}</div></div><div class="program-search"><label for="project-program">${t('Buscar')}</label><div class="program-search-field"><input id="project-program" type="search" placeholder="${t('Proyecto o herramienta…')}" autocomplete="off" aria-controls="project-index"><button type="button" data-program-clear hidden aria-label="${t('Limpiar búsqueda')}">${t('Limpiar')}</button></div></div><div class="project-filter-status"><p class="filter-result mono" data-filter-result role="status">${t('{n} de {total} proyectos',{n:Math.min(15,projects.length),total:projects.length})}</p><button type="button" class="filter-reset text-link" data-filter-reset hidden>${t('Restablecer filtros')}</button></div></div>`;
}
