/* Selección por perfil: hoja de contactos. Cuatro cuadros en fila; el señalado se agranda.
   Al señalarlo, la lente del inicio nace en su centro y se abre con él hacia los costados.
   Sin mouse, la pasada ocurre una vez, cuando el cuadro llega a la pantalla.
   Conserva los enlaces (data-selection-item, href) que usan interaction.js y profiles.js. */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(hover: none)');
  const duration = 1200;

  /* Un único contexto WebGL dibuja todas las pasadas y se copia al lienzo de cada cuadro. */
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
      uniform vec4 crop; /* encuadre de object-fit: origen y tamaño */
      vec4 at(vec2 uv) {
        vec2 p = crop.xy + clamp(uv, 0.0, 1.0) * crop.zw;
        vec2 inside = step(vec2(0.0), p) * step(p, vec2(1.0));
        return texture2D(photo, p) * inside.x * inside.y; /* con contain, negro alrededor */
      }
      void main() {
        vec2 uv = gl_FragCoord.xy / resolution;
        /* Dos frentes simétricos salen del centro. Distancias en alturas del cuadro, para que
           la lente mida lo mismo mientras se agranda; soft evita una costura en el medio. */
        float aspect = resolution.x / resolution.y;
        float x = (uv.x - 0.5) * aspect;
        float y = (uv.y - 0.5) * 2.0;
        float soft = sqrt(x * x + 0.012);
        float side = x / soft;
        float width = 0.22;
        float front = mix(-0.42, aspect * 0.5 + 0.55, progress) - 0.10 * y * y;
        float d = soft - front;
        float n = d / width;
        float light = exp(-n * n * 1.35);
        vec2 bent = vec2(uv.x - side * d * light * 0.55 / aspect, 0.5 + (uv.y - 0.5) / (1.0 + 0.14 * light));
        vec2 split = vec2(side * (0.007 + 0.014 * abs(y)) / aspect, 0.004 * y) * light;
        vec3 color = vec3(at(bent + split).r, at(bent).g, at(bent - split).b);
        /* Colores y cruces finas del campo de luz del inicio. */
        vec3 tint = mix(vec3(0.012, 0.085, 0.84), vec3(0.0, 0.47, 0.76), pow(abs(y), 0.85));
        float greenAt = (uv.y - 0.76) / 0.12;
        tint = mix(tint, vec3(0.005, 0.64, 0.24), exp(-greenAt * greenAt) * 0.30);
        vec2 local = abs((fract(bent * resolution / pixelRatio / 10.0) - 0.5) * 10.0);
        vec2 arm = 1.0 - smoothstep(vec2(1.0), vec2(2.1), local);
        vec2 stroke = 1.0 - smoothstep(vec2(0.0), vec2(0.9), local);
        float cross = max(arm.x * stroke.y, arm.y * stroke.x);
        vec3 glow = tint * light * 0.62 + vec3(0.30, 0.55, 1.0) * cross * light * 0.30;
        gl_FragColor = vec4(1.0 - (1.0 - color) * (1.0 - glow), 1.0);
      }`;
    const start = () => {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false });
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
      const uniform = Object.fromEntries(['resolution', 'pixelRatio', 'progress', 'crop'].map(name => [name, gl.getUniformLocation(program, name)]));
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
      draw(texture, target, { ratio, progress, crop }) {
        const { canvas, gl, uniform } = state, { width, height } = target;
        if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
        gl.viewport(0, 0, width, height);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.uniform2f(uniform.resolution, width, height);
        gl.uniform1f(uniform.pixelRatio, ratio);
        gl.uniform1f(uniform.progress, progress);
        gl.uniform4f(uniform.crop, ...crop);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        target.getContext('2d').drawImage(canvas, 0, 0);
      }
    };
  })();

  /* Reduce la foto al tamaño en que se va a ver, para que la lente no la muestre dentada. */
  const scaled = (img, width, height, fit) => {
    const scale = Math.min(1, fit(width / img.naturalWidth, height / img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  };

  /* Una pasada de la lente. La foto queda siempre debajo: si algo falla, no cambia nada. */
  const running = new WeakMap();
  const pass = (media, finalWidth) => {
    running.get(media)?.();
    const img = media.querySelector('img');
    if (reduce.matches || !img.complete || !img.naturalWidth || !lens.ready) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const imageAspect = img.naturalWidth / img.naturalHeight;
    const style = getComputedStyle(img);
    /* cover recorta la foto; contain (imágenes «completa») la muestra entera. */
    const [fit, frameFit] = style.objectFit === 'contain' ? [Math.min, Math.max] : [Math.max, Math.min];
    const [px, py] = style.objectPosition.split(' ').map(value => parseFloat(value) / 100);
    let texture;
    try { texture = lens.texture(scaled(img, finalWidth * ratio, media.clientHeight * ratio, fit)); } catch { return; }
    const canvas = document.createElement('canvas');
    canvas.className = 'selection-lens';
    canvas.setAttribute('aria-hidden', 'true');
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      canvas.remove();
      lens.release(texture);
      running.delete(media);
    };
    const timer = setTimeout(end, duration + 600); /* por si la pestaña deja de animar */
    running.set(media, end);
    let from;
    const frame = now => {
      if (ended) return;
      from ??= now;
      const p = Math.min(1, (now - from) / duration);
      const width = Math.round(media.clientWidth * ratio), height = Math.round(media.clientHeight * ratio);
      if (p >= 1 || !width || !height) return end();
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      const w = frameFit(1, width / height / imageAspect), h = frameFit(1, imageAspect / (width / height));
      lens.draw(texture, canvas, { ratio, progress: 1 - (1 - p) ** 2, crop: [(1 - w) * px, (1 - h) * (1 - py), w, h] });
      if (!canvas.isConnected) media.append(canvas);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  };

  window.portfolioSelectionView = section => {
    const grid = section.querySelector('.development-projects');
    if (!grid) return;
    const items = [...grid.querySelectorAll('[data-selection-item]')].filter(item => item.querySelector('img'));
    const medias = items.map((item, i) => {
      const media = document.createElement('span'), text = document.createElement('span');
      const img = item.querySelector('img').cloneNode();
      img.loading = 'eager';
      media.className = 'selection-media';
      media.append(img);
      text.className = 'selection-caption';
      text.innerHTML = '<span class="selection-no mono"></span><span class="selection-title"></span><span class="selection-meta mono"></span>';
      text.children[0].textContent = String(i + 1).padStart(2, '0');
      text.children[1].textContent = item.dataset.selectionTitle;
      text.children[2].textContent = item.querySelector('.resource-kicker')?.textContent || '';
      item.className = 'selection-item';
      item.replaceChildren(media, text);
      return media;
    });
    grid.className = 'selection-view';
    grid.replaceChildren(...items);
    section.querySelector('.profile-selection-index')?.remove();

    const stacked = matchMedia('(max-width:800px)');
    const activate = i => {
      if (items[i].classList.contains('is-active')) return;
      items.forEach((item, j) => item.classList.toggle('is-active', i === j));
      /* 2.6 es el flex-grow del cuadro activo en selection-views.css. */
      pass(medias[i], stacked.matches ? medias[i].clientWidth : grid.clientWidth * 2.6 / (items.length + 1.6));
    };
    items.forEach((item, i) => {
      item.addEventListener('pointerenter', event => {
        if (event.pointerType === 'mouse') activate(i);
      });
      item.addEventListener('focus', () => { if (item.matches(':focus-visible')) activate(i); });
    });
    const rest = () => items.forEach(item => item.classList.remove('is-active'));
    grid.addEventListener('pointerleave', rest);
    grid.addEventListener('focusout', event => { if (!grid.contains(event.relatedTarget)) rest(); });

    if (touch.matches && 'IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        const media = entry.target;
        media.querySelector('img').decode().then(() => pass(media, media.clientWidth), () => {});
      }), { threshold: .8 });
      medias.forEach(media => observer.observe(media));
    }
  };
})();
