/* Perfiles de lectura: ?perfil=<id> reordena los proyectos sin ocultar ninguno.
   El orden por defecto ya viene escrito en el HTML; este script solo actúa con otro perfil.
   Corre antes que project-filters.js, interaction.js y project-previews.js (todos defer, en ese orden). */
(() => {
  const data = window.portfolioProfiles;
  if (!data) return;
  const key = 'portfolio:perfil';
  let id = new URLSearchParams(location.search).get('perfil');
  try {
    if (id !== null) {
      if (data.profiles[id]) sessionStorage.setItem(key, id);
      else { sessionStorage.removeItem(key); id = null; }
    } else id = sessionStorage.getItem(key);
  } catch { /* sin sessionStorage: vale solo el parámetro */ }
  if (!id || !data.profiles[id]) id = data.default;
  document.documentElement.dataset.profile = id;
  if (id === data.default) return;

  const profile = data.profiles[id];
  const rank = new Map(profile.grid.map((route, i) => [route, i]));
  const byRank = attr => (a, b) => (rank.get(attr(a)) ?? 1e9) - (rank.get(attr(b)) ?? 1e9);
  const pad = n => String(n + 1).padStart(2, '0');

  const index = document.querySelector('#project-index');
  if (index) {
    const rows = [...index.querySelectorAll('.project-row')].sort(byRank(row => row.getAttribute('href')));
    const after = index.querySelector('[data-project-empty]');
    rows.forEach((row, i) => {
      index.insertBefore(row, after);
      row.dataset.project = i;
      const no = row.querySelector('.project-no');
      if (no) no.textContent = pad(i);
      if (i >= 15) { row.setAttribute('data-overflow', ''); row.hidden = true; }
      else { row.removeAttribute('data-overflow'); row.hidden = false; }
    });
    for (const template of document.querySelectorAll('[data-project-template]:not([data-project-kind])')) {
      const at = rank.get(template.dataset.projectRoute);
      if (at != null) template.dataset.projectIndex = at;
    }
    const devRank = new Map(profile.dev.map((slug, i) => [slug, i]));
    const devWrap = document.querySelector('.development-projects');
    if (devWrap) {
      const slug = card => card.getAttribute('href').split('/').filter(Boolean).pop();
      [...devWrap.querySelectorAll('.development-project')]
        .sort((a, b) => (devRank.get(slug(a)) ?? 1e9) - (devRank.get(slug(b)) ?? 1e9))
        .forEach(card => devWrap.appendChild(card));
      for (const template of document.querySelectorAll('[data-project-template][data-project-kind="development"]')) {
        const at = devRank.get(template.dataset.projectSlug);
        if (at != null) template.dataset.projectIndex = at;
      }
    }
    return;
  }

  /* Página individual de un proyecto: número y «Siguiente proyecto» según el perfil. */
  const here = location.pathname.replace(/index\.html$/, '');
  const at = profile.grid.indexOf(here);
  if (at < 0) return;
  const counter = document.querySelector('.case-breadcrumb .mono');
  if (counter) counter.textContent = `${pad(at)} / ${profile.grid.length}`;
  const link = document.querySelector('.case-pagination .next-project');
  const next = profile.grid[at + 1];
  if (link) {
    link.href = next || (document.documentElement.dataset.basePath || '') + '/#proyectos';
    link.querySelector('.eyebrow').textContent = next ? 'Siguiente proyecto' : 'Fin del índice';
    link.querySelector('span:last-child').textContent = next ? data.titles[next] : 'Volver a proyectos';
  }
})();
