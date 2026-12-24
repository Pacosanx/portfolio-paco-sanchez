/* Perfiles: ?perfil=<id> (o ?profile=<alias>, para el sitio en inglés) muestra arriba del índice una selección de proyectos destacados.
   El índice no cambia. El perfil se recuerda en la pestaña (sessionStorage); ?perfil= vacío
   o desconocido lo borra. Va sin defer, justo antes del índice: la selección ya está puesta cuando la página se dibuja y la lista no se corre. */
(() => {
  const templates = new Map([...document.querySelectorAll('template[data-profile-selection]')].map(t => [t.dataset.profileSelection, t]));
  if (!templates.size) return;
  const key = 'portfolio:perfil';
  const query = new URLSearchParams(location.search);
  let id = query.get('perfil') ?? query.get('profile');
  for (const [profile, template] of templates) if (template.dataset.profileAlias === id) id = profile;
  try {
    if (id !== null) {
      if (templates.has(id)) sessionStorage.setItem(key, id);
      else { sessionStorage.removeItem(key); id = null; }
    } else id = sessionStorage.getItem(key);
  } catch { /* sin sessionStorage: vale solo el parámetro */ }
  const chosen = templates.get(id);
  for (const [other, template] of templates) if (template !== chosen) template.remove();
  if (!chosen) return;
  document.documentElement.dataset.profile = id;
  chosen.replaceWith(chosen.content.cloneNode(true));
  const section = document.querySelector('.profile-selection');
  if (section) window.portfolioSelectionView?.(section);

  /* «Siguiente proyecto» recorre la selección solo si se entró desde ella. */
  const items = [...document.querySelectorAll('[data-selection-item]')];
  const selection = window.portfolioSelection = {
    active: false,
    next(route) {
      if (!selection.active) return null;
      const at = items.findIndex(item => item.getAttribute('href') === route);
      const next = items[at + 1];
      if (at < 0) return null;
      return next ? { href: next.getAttribute('href'), title: next.dataset.selectionTitle } : { end: true };
    }
  };
  document.addEventListener('click', event => {
    if (event.target.closest('[data-selection-item]')) selection.active = true;
    else if (event.target.closest('#project-viewer .next-project')) {
      if (!event.target.closest('[data-selection-next]')) selection.active = false;
    } else if (event.target.closest('.project-row, .development-project')) selection.active = false;
  }, true);
})();
