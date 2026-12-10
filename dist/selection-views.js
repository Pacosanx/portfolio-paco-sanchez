/* Vistas de la selección por perfil. Prototipo: ?vista=senal|monitor|contactos (por defecto, senal).
   Reconstruye las tarjetas de la selección sin cambiar sus enlaces (data-selection-item, href),
   de modo que interaction.js y profiles.js siguen funcionando igual. */
(() => {
  const views = ['senal', 'monitor', 'contactos'];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const pad = n => String(n + 1).padStart(2, '0');

  /* Trama ordenada (Bayer 4×4) en puntos azules, como el campo de luz del inicio. */
  const dither = (img, columns = 120) => {
    const canvas = document.createElement('canvas');
    canvas.className = 'selection-dots';
    canvas.setAttribute('aria-hidden', 'true');
    const draw = () => {
      if (!img.naturalWidth) return;
      const w = columns, h = Math.max(1, Math.round(columns * img.naturalHeight / img.naturalWidth));
      const sample = document.createElement('canvas');
      sample.width = w; sample.height = h;
      const sc = sample.getContext('2d', { willReadFrequently: true });
      sc.drawImage(img, 0, 0, w, h);
      let data;
      try { data = sc.getImageData(0, 0, w, h).data; } catch { return; }
      const size = 4;
      canvas.width = w * size; canvas.height = h * size;
      const out = canvas.getContext('2d');
      /* Niveles automáticos: estira la luminancia entre los percentiles 3 y 97 de cada imagen. */
      const lums = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) lums[i] = (data[i * 4] * .2126 + data[i * 4 + 1] * .7152 + data[i * 4 + 2] * .0722) / 255;
      const sorted = Float32Array.from(lums).sort();
      const lo = sorted[Math.floor(sorted.length * .03)], hi = Math.max(lo + .05, sorted[Math.floor(sorted.length * .97)]);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const level = Math.min(1, Math.max(0, (lums[y * w + x] - lo) / (hi - lo)));
        if (level <= (bayer[(y % 4) * 4 + (x % 4)] + .5) / 16) continue;
        out.fillStyle = level > .82 ? '#d7e4ff' : level > .5 ? '#5b8cff' : '#1f47e0';
        out.fillRect(x * size, y * size, size - 1, size - 1);
      }
    };
    img.complete ? draw() : img.addEventListener('load', draw, { once: true });
    return canvas;
  };

  const layer = item => {
    const media = document.createElement('span');
    media.className = 'selection-media';
    const img = item.img.cloneNode();
    img.loading = 'eager';
    img.className = 'selection-color';
    media.append(img, dither(img));
    if (item.position) for (const el of media.children) el.style.objectPosition = item.position;
    return media;
  };

  const caption = (item, i, total) => {
    const text = document.createElement('span');
    text.className = 'selection-caption';
    text.innerHTML = `<span class="selection-no mono"></span><span class="selection-title"></span><span class="selection-meta mono"></span>`;
    text.children[0].textContent = total ? `${pad(i)} / ${pad(total - 1)}` : pad(i);
    text.children[1].textContent = item.title;
    text.children[2].textContent = item.meta;
    return text;
  };

  /* Sin mouse (pantallas táctiles): se activa el elemento que cruza el centro de la pantalla. */
  const touch = matchMedia('(hover: none)');
  const followScroll = (elements, on) => {
    if (!touch.matches || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) on(elements.indexOf(entry.target));
    }, { rootMargin: '-45% 0px -45% 0px' });
    elements.forEach(el => observer.observe(el));
  };

  const activate = (root, index) => {
    root.querySelectorAll('[data-selection-item]').forEach((el, i) => el.classList.toggle('is-active', i === index));
    root.querySelectorAll('[data-selection-row]').forEach((el, i) => el.classList.toggle('is-active', i === index));
    root.dataset.active = index;
  };

  const build = {
    senal(grid, items) {
      grid.className = 'selection-view selection-senal';
      const list = document.createElement('div');
      list.className = 'selection-list';
      const screen = document.createElement('div');
      screen.className = 'selection-screen';
      screen.setAttribute('aria-hidden', 'true');
      items.forEach((item, i) => {
        const a = item.a;
        a.replaceChildren(caption(item, i));
        a.dataset.selectionRow = '';
        list.append(a);
        const frame = layer(item);
        frame.dataset.selectionLayer = '';
        screen.append(frame);
        const on = () => { activate(grid, i); screen.querySelectorAll('[data-selection-layer]').forEach((el, j) => el.classList.toggle('is-active', j === i)); };
        a.addEventListener('pointerenter', on);
        a.addEventListener('focus', on);
      });
      grid.append(list, screen);
      items[0].a.dispatchEvent(new Event('focus'));
      followScroll(items.map(item => item.a), i => items[i].a.dispatchEvent(new Event('focus')));
    },

    monitor(grid, items) {
      grid.className = 'selection-view selection-monitor';
      const screen = document.createElement('div');
      screen.className = 'selection-screen';
      const bars = document.createElement('div');
      bars.className = 'selection-bars';
      let current = 0, elapsed = 0, last = performance.now(), paused = false, visible = false;
      const duration = 6500;
      const show = i => {
        current = (i + items.length) % items.length;
        elapsed = 0;
        activate(grid, current);
        [...bars.children].forEach((bar, j) => bar.style.setProperty('--fill', j < current ? 1 : 0));
      };
      items.forEach((item, i) => {
        const a = item.a;
        a.replaceChildren(layer(item), caption(item, i, items.length));
        screen.append(a);
        const bar = document.createElement('button');
        bar.type = 'button';
        bar.dataset.selectionRow = '';
        bar.setAttribute('aria-label', `Mostrar ${item.title}`);
        bar.addEventListener('click', () => show(i));
        bars.append(bar);
        a.addEventListener('focus', () => show(i));
      });
      const tick = now => {
        const dt = now - last; last = now;
        if (!paused && visible && !reduce.matches) {
          elapsed += dt;
          const p = Math.min(1, elapsed / duration);
          bars.children[current].style.setProperty('--fill', p);
          if (p >= 1) show(current + 1);
        }
        requestAnimationFrame(tick);
      };
      grid.addEventListener('pointerenter', () => { paused = true; });
      grid.addEventListener('pointerleave', () => { paused = false; });
      new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(grid);
      grid.addEventListener('keydown', event => {
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          event.preventDefault();
          show(current + (event.key === 'ArrowRight' ? 1 : -1));
          items[current].a.focus({ preventScroll: true });
        }
      });
      grid.append(screen, bars);
      show(0);
      requestAnimationFrame(tick);
    },

    contactos(grid, items) {
      grid.className = 'selection-view selection-contactos';
      items.forEach((item, i) => {
        const a = item.a;
        const frame = layer(item);
        frame.insertAdjacentHTML('beforeend', '<span class="selection-marks" aria-hidden="true"><i></i><i></i><i></i><i></i></span>');
        a.replaceChildren(frame, caption(item, i));
        a.dataset.selectionRow = '';
        grid.append(a);
        const on = () => activate(grid, i);
        a.addEventListener('pointerenter', on);
        a.addEventListener('focus', on);
      });
      followScroll(items.map(item => item.a), i => activate(grid, i));
      if (!touch.matches) grid.addEventListener('pointerleave', () => { delete grid.dataset.active; grid.querySelectorAll('.is-active').forEach(el => el.classList.remove('is-active')); });
    }
  };

  window.portfolioSelectionView = section => {
    const grid = section.querySelector('.development-projects');
    if (!grid) return;
    let view = new URLSearchParams(location.search).get('vista');
    try {
      if (views.includes(view)) sessionStorage.setItem('portfolio:vista', view);
      else view = sessionStorage.getItem('portfolio:vista');
    } catch { /* sin sessionStorage */ }
    if (!views.includes(view)) view = 'senal';
    const items = [...grid.querySelectorAll('[data-selection-item]')].map(a => {
      const img = a.querySelector('img');
      return { a, img, position: img?.style.objectPosition || '', title: a.dataset.selectionTitle, meta: a.querySelector('.resource-kicker')?.textContent || '' };
    }).filter(item => item.img);
    items.forEach(({ a }) => { a.className = 'selection-item'; });
    grid.replaceChildren();
    section.dataset.view = view;
    section.querySelector('.profile-selection-index')?.remove();
    build[view](grid, items);
  };
})();
