/* Vistas de la selección por perfil. Prototipo: ?vista=senal|monitor|contactos (por defecto, senal).
   Reconstruye las tarjetas sin cambiar sus enlaces (data-selection-item, href), de modo que
   interaction.js y profiles.js siguen funcionando igual.
   Las fotos se muestran tal cual; al aparecer, una sola pasada de la lente del inicio las descubre. */
(() => {
  const views = ['senal', 'monitor', 'contactos'];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(hover: none)');
  const duration = 950;
  const pad = n => String(n + 1).padStart(2, '0');

  /* Un único contexto WebGL dibuja todas las pasadas y se copia al lienzo de cada imagen. */
  const lens = (() => {
    let state;
    const vertex = 'attribute vec2 position; void main() { gl_Position = vec4(position, 0.0, 1.0); }';
    const fragment = `
      #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
      #else
      precision mediump float;
      #endif
      uniform sampler2D photo;
      uniform vec2 resolution;
      uniform float pixelRatio;
      uniform float progress;
      float profile(float d, float width) { float n = d / width; return exp(-n * n * 1.35); }
      void main() {
        vec2 uv = gl_FragCoord.xy / resolution;
        float x = (uv.x - 0.5) * 2.0;
        float width = 0.17;
        /* La banda cruza de abajo hacia arriba, curvada como la del inicio. */
        float band = mix(-0.45, 1.45, progress) - 0.10 * x * x;
        float d = uv.y - band;
        float light = profile(d, width);
        float shown = 1.0 - smoothstep(-0.03, 0.16, d);
        vec2 bent = vec2(0.5 + (uv.x - 0.5) / (1.0 + 0.22 * light), uv.y - d * light * 0.45);
        float split = (0.006 + 0.016 * abs(x)) * light;
        vec3 color = vec3(
          texture2D(photo, clamp(bent + vec2(split * x, split), 0.0, 1.0)).r,
          texture2D(photo, clamp(bent, 0.0, 1.0)).g,
          texture2D(photo, clamp(bent - vec2(split * x, split), 0.0, 1.0)).b);
        /* Colores y cruces finas del campo de luz del inicio. */
        vec3 tint = mix(vec3(0.012, 0.085, 0.84), vec3(0.0, 0.47, 0.76), pow(abs(x), 0.85));
        float greenAt = (uv.x - 0.76) / 0.12;
        tint = mix(tint, vec3(0.005, 0.64, 0.24), exp(-greenAt * greenAt) * 0.30);
        vec2 local = abs((fract(bent * resolution / pixelRatio / 10.0) - 0.5) * 10.0);
        vec2 arm = 1.0 - smoothstep(vec2(1.0), vec2(2.1), local);
        vec2 stroke = 1.0 - smoothstep(vec2(0.0), vec2(0.9), local);
        float cross = max(arm.x * stroke.y, arm.y * stroke.x);
        vec3 glow = tint * light * 0.75 + vec3(0.30, 0.55, 1.0) * cross * light * 0.28;
        float alpha = max(shown, light * 0.9);
        gl_FragColor = vec4((1.0 - (1.0 - color * shown) * (1.0 - glow)) * alpha, alpha);
      }`;
    const start = () => {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, preserveDrawingBuffer: true });
      if (!gl) return null;
      const program = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, 'position');
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      const uniform = Object.fromEntries(['resolution', 'pixelRatio', 'progress'].map(name => [name, gl.getUniformLocation(program, name)]));
      return { canvas, gl, uniform };
    };
    return {
      get ready() { if (state === undefined) state = start(); return Boolean(state) && !state.gl.isContextLost(); },
      texture(source) {
        const { gl } = state, texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        for (const [name, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        return texture;
      },
      release(texture) { state.gl.deleteTexture(texture); },
      draw(texture, target, ratio, progress) {
        const { canvas, gl, uniform } = state, { width, height } = target;
        if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
        gl.viewport(0, 0, width, height);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.uniform2f(uniform.resolution, width, height);
        gl.uniform1f(uniform.pixelRatio, ratio);
        gl.uniform1f(uniform.progress, progress);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const context = target.getContext('2d');
        context.clearRect(0, 0, width, height);
        context.drawImage(canvas, 0, 0);
      }
    };
  })();

  /* Copia la foto con el mismo encuadre que object-fit: cover. */
  const framed = (img, width, height) => {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
    const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
    const [px, py] = getComputedStyle(img).objectPosition.split(' ').map(value => parseFloat(value) / 100);
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(img, (width - w) * px, (height - h) * py, w, h);
    return canvas;
  };

  /* Descubre una foto con una pasada de la lente. Sin WebGL o con movimiento reducido, aparece directamente. */
  const running = new WeakMap();
  const reveal = (media, delay = 0, done = () => {}) => {
    running.get(media)?.();
    const img = media.querySelector('img');
    let canvas, texture, timer, ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      media.classList.remove('is-waiting', 'is-revealing');
      canvas?.remove();
      if (texture) lens.release(texture);
      running.delete(media);
      done();
    };
    running.set(media, end);
    if (reduce.matches || !lens.ready) return end();
    media.classList.add('is-waiting');
    const run = () => {
      if (ended) return;
      const ratio = Math.min(devicePixelRatio || 1, 2);
      const width = Math.round(media.clientWidth * ratio), height = Math.round(media.clientHeight * ratio);
      if (!img.naturalWidth || !width || !height) return end();
      canvas = document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      canvas.className = 'selection-lens';
      canvas.setAttribute('aria-hidden', 'true');
      try { texture = lens.texture(framed(img, width, height)); } catch { return end(); }
      media.append(canvas);
      media.classList.add('is-revealing');
      const from = performance.now();
      const frame = now => {
        if (ended) return;
        const p = Math.min(1, Math.max(0, now - from) / duration);
        lens.draw(texture, canvas, ratio, p * p * (3 - 2 * p));
        p < 1 ? requestAnimationFrame(frame) : end();
      };
      requestAnimationFrame(frame);
      timer = setTimeout(end, duration + 600); /* por si la pestaña deja de animar */
    };
    timer = setTimeout(() => {
      if (img.complete) run();
      else { img.addEventListener('load', run, { once: true }); img.addEventListener('error', end, { once: true }); }
    }, delay);
  };

  /* Llama una vez, cuando la selección entra en pantalla. */
  const onEnter = (element, callback) => {
    if (!('IntersectionObserver' in window)) return callback();
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { observer.disconnect(); callback(); }
    }, { threshold: .3 });
    observer.observe(element);
  };

  const photo = item => {
    const media = document.createElement('span');
    media.className = 'selection-media is-waiting';
    const img = item.img.cloneNode();
    img.loading = 'eager';
    img.decoding = 'sync';
    media.append(img);
    return media;
  };

  const caption = (item, i, total) => {
    const text = document.createElement('span');
    text.className = 'selection-caption';
    text.innerHTML = '<span class="selection-no mono"></span><span class="selection-title"></span><span class="selection-meta mono"></span>';
    text.children[0].textContent = total ? `${pad(i)} / ${pad(total - 1)}` : pad(i);
    text.children[1].textContent = item.title;
    text.children[2].textContent = item.meta;
    return text;
  };

  /* Pila de fotos: la nueva se descubre sobre la anterior, que queda debajo hasta el final. */
  const stack = (layers, medias) => {
    let current = -1, entered = false;
    const play = previous => reveal(medias[current], 0, () => layers[previous]?.classList.remove('was-active'));
    return {
      get current() { return current; },
      show(i) {
        if (i === current) return;
        const previous = current;
        current = i;
        if (medias[previous]) running.get(medias[previous])?.();
        layers.forEach((layer, j) => {
          layer.classList.toggle('is-active', j === i);
          layer.classList.toggle('was-active', entered && j === previous);
        });
        if (entered) play(previous);
      },
      enter() { entered = true; play(-1); }
    };
  };

  const build = {
    senal(grid, items) {
      const list = document.createElement('div'), screen = document.createElement('div');
      list.className = 'selection-list';
      screen.className = 'selection-screen';
      screen.setAttribute('aria-hidden', 'true');
      const medias = items.map(photo);
      const photos = stack(medias, medias);
      const show = i => {
        items.forEach((item, j) => item.a.classList.toggle('is-active', i === j));
        photos.show(i);
      };
      items.forEach((item, i) => {
        item.a.replaceChildren(caption(item, i));
        if (!touch.matches) item.a.addEventListener('pointerenter', () => show(i));
        item.a.addEventListener('focus', () => show(i));
      });
      list.append(...items.map(item => item.a));
      screen.append(...medias);
      grid.append(list, screen);
      show(0);
      onEnter(screen, photos.enter);
      /* Sin mouse, se activa el título que cruza el centro de la pantalla. */
      if (touch.matches && 'IntersectionObserver' in window) {
        const observer = new IntersectionObserver(entries => {
          for (const entry of entries) if (entry.isIntersecting) show(items.findIndex(item => item.a === entry.target));
        }, { rootMargin: '-50% 0px -49.9% 0px' });
        items.forEach(item => observer.observe(item.a));
      }
    },

    monitor(grid, items) {
      const screen = document.createElement('div'), bars = document.createElement('div');
      screen.className = 'selection-screen';
      bars.className = 'selection-bars';
      let elapsed = 0, last = performance.now(), paused = false, visible = false;
      const hold = 6500;
      const medias = items.map(photo);
      const photos = stack(items.map(item => item.a), medias);
      const show = i => {
        const next = (i + items.length) % items.length;
        elapsed = 0;
        photos.show(next);
        [...bars.children].forEach((bar, j) => bar.style.setProperty('--fill', j < next ? 1 : 0));
      };
      items.forEach((item, i) => {
        item.a.replaceChildren(medias[i], caption(item, i, items.length));
        item.a.addEventListener('focus', () => show(i));
        const bar = document.createElement('button');
        bar.type = 'button';
        bar.setAttribute('aria-label', `Mostrar ${item.title}`);
        bar.addEventListener('click', () => show(i));
        bars.append(bar);
      });
      screen.append(...items.map(item => item.a));
      grid.append(screen, bars);
      grid.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') paused = true; });
      grid.addEventListener('pointerleave', () => { paused = false; });
      grid.addEventListener('keydown', event => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        show(photos.current + step);
        items[photos.current].a.focus({ preventScroll: true });
      });
      if ('IntersectionObserver' in window) new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(grid);
      const tick = now => {
        const passed = now - last;
        last = now;
        if (!paused && visible && !reduce.matches && !document.documentElement.classList.contains('viewer-open')) {
          elapsed += passed;
          bars.children[photos.current].style.setProperty('--fill', Math.min(1, elapsed / hold));
          if (elapsed >= hold) show(photos.current + 1);
        }
        requestAnimationFrame(tick);
      };
      show(0);
      onEnter(screen, photos.enter);
      requestAnimationFrame(tick);
    },

    contactos(grid, items) {
      const medias = items.map(photo);
      items.forEach((item, i) => {
        item.a.replaceChildren(medias[i], caption(item, i));
        const on = () => items.forEach((other, j) => other.a.classList.toggle('is-active', i === j));
        if (!touch.matches) item.a.addEventListener('pointerenter', on);
        item.a.addEventListener('focus', on);
      });
      grid.append(...items.map(item => item.a));
      grid.addEventListener('pointerleave', () => items.forEach(item => item.a.classList.remove('is-active')));
      /* En fila entran escalonadas; en columna (celular), cada una al llegar a pantalla. */
      if (matchMedia('(max-width:800px)').matches) medias.forEach(media => onEnter(media, () => reveal(media)));
      else onEnter(grid, () => medias.forEach((media, i) => reveal(media, i * 110)));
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
    const items = [...grid.querySelectorAll('[data-selection-item]')].map(a => ({
      a, img: a.querySelector('img'), title: a.dataset.selectionTitle, meta: a.querySelector('.resource-kicker')?.textContent || ''
    })).filter(item => item.img);
    items.forEach(({ a }) => { a.className = 'selection-item'; });
    grid.replaceChildren();
    grid.className = `selection-view selection-${view}`;
    section.dataset.view = view;
    section.querySelector('.profile-selection-index')?.remove();
    build[view](grid, items);
  };
})();
