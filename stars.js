(() => {
  const sky = document.querySelector('.sky');
  const dialog = document.querySelector('dialog');
  const content = document.querySelector('main');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const stars = [];
  const seedBuffer = new Uint32Array(1);
  if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(seedBuffer);
  else seedBuffer[0] = Math.floor(Math.random() * 4294967296);
  const pageSeed = seedBuffer[0] || 1;
  let frame, timer;

  // Stable positions on resize, with a cap for very large displays.
  function populate() {
    const {width, height, left, top} = sky.getBoundingClientRect();
    if (!width || !height) return;
    const count = Math.min(260, Math.ceil(width * height / 10500));
    const clearAreas = [...document.querySelectorAll('nav, h1, .intro, .actions > *, #status')]
      .map(element => element.getBoundingClientRect());
    const cols = Math.ceil(Math.sqrt(count * width / height));
    const rows = Math.ceil(count / cols);
    const fragment = document.createDocumentFragment();
    stars.length = 0;
    for (let i = 0; i < count; i++) {
      // A fresh seed on each open gives a new field; grid jitter keeps it even.
      let seed = (pageSeed + Math.imul(i + 1, 0x9E3779B9)) >>> 0;
      const random = () => {
        seed = (seed + 0x6D2B79F5) >>> 0;
        let value = seed;
        value = Math.imul(value ^ value >>> 15, value | 1);
        value ^= value + Math.imul(value ^ value >>> 7, value | 61);
        return ((value ^ value >>> 14) >>> 0) / 4294967296;
      };
      const col = i % cols, row = Math.floor(i / cols);
      const x = (col + .15 + random() * .7) * width / cols;
      const y = (row + .15 + random() * .7) * height / rows;
      const brightness = random();
      if (clearAreas.some(box =>
        x + left > box.left - 28 && x + left < box.right + 28 &&
        y + top > box.top - 30 && y + top < box.bottom + 30)) continue;
      const el = document.createElement('i');
      el.dataset.shape = 'four';
      const shape = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      shape.setAttribute('viewBox', '0 0 100 100');
      shape.setAttribute('aria-hidden', 'true');
      const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
      const gradient = document.createElementNS('http://www.w3.org/2000/svg', 'radialGradient');
      const gradientId = 'particle-gradient-' + i;
      gradient.setAttribute('id', gradientId);
      gradient.setAttribute('cx', '38%');
      gradient.setAttribute('cy', '34%');
      gradient.setAttribute('r', '68%');
      const hue = 170 + Math.round(random() * 100);
      for (const [offset, color, opacity] of [
        ['0%', `hsl(${hue} 92% 94%)`, '.95'],
        ['36%', `hsl(${hue} 88% 78%)`, '.72'],
        ['76%', `hsl(${hue} 80% 62%)`, '.25'],
        ['100%', `hsl(${hue} 80% 62%)`, '0']
      ]) {
        const stop = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
        stop.setAttribute('offset', offset);
        stop.setAttribute('stop-color', color);
        stop.setAttribute('stop-opacity', opacity);
        gradient.append(stop);
      }
      defs.append(gradient);
      shape.append(defs);
      const point = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      point.setAttribute('d', 'M50 0 61 39 100 50 61 61 50 100 39 61 0 50 39 39Z');
      point.setAttribute('fill', `url(#${gradientId})`);
      shape.append(point);
      el.append(shape);
      const sizeDefault = 1.1 + random() * .7;
      const sizeMax = 2.6 + random() * 1.5;
      const size = sizeDefault + random() * (sizeMax - sizeDefault);
      el.style.setProperty('--tint', Math.round(random() * 100 - 45) + 'deg');
      el.style.setProperty('--turn', Math.round(random() * 359) + 'deg');
      const depth = .3 + random() * .7;
      el.style.setProperty('--depth', depth.toFixed(2));
      el.style.setProperty('--z', (depth * 30).toFixed(1) + 'px');
      el.style.setProperty('--scale', (.9 + depth * .08).toFixed(2));
      el.style.setProperty('--size-default', sizeDefault.toFixed(1) + 'px');
      el.style.setProperty('--size-max', sizeMax.toFixed(1) + 'px');
      el.style.setProperty('--delay', (-random() * 9).toFixed(2) + 's');
      el.style.setProperty('--duration', (4.5 + random() * 4).toFixed(2) + 's');
      if (random() < .18) {
        el.classList.add('drift');
        el.style.setProperty('--drift-x', (random() * 4 - 2).toFixed(1) + 'px');
        el.style.setProperty('--drift-y', (random() * 4 - 2).toFixed(1) + 'px');
        el.style.setProperty('--drift-duration', (12 + random() * 10).toFixed(1) + 's');
        el.style.setProperty('--drift-delay', (-random() * 18).toFixed(1) + 's');
      }
      if (random() < .22) el.classList.add('twinkle');
      if (brightness > .9) el.classList.add('bright');
      else if (brightness > .66) el.classList.add('medium');
      el.style.setProperty('--size', size.toFixed(1) + 'px');
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      fragment.append(el);
      stars.push({ el, x, y, depth });
    }
    sky.replaceChildren(fragment);
  }

  // Only touch a star when it crosses a distance threshold.
  function light(x, y, pulse) {
    for (const star of stars) {
      const dx = star.x - x, dy = star.y - y;
      const d = dx * dx + dy * dy;
      const glow = pulse && d < 115 ** 2 ? 'pulse'
        : d < 78 ** 2 ? 'close' : d < 145 ** 2 ? 'near' : undefined;
      if (star.glow === glow) continue;
      star.glow = glow;
      if (glow) star.el.dataset.glow = glow;
      else delete star.el.dataset.glow;
    }
  }

  function reset() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    light(-500, -500, false);
    for (const star of stars) {
      star.el.style.setProperty('--shift-x', '0px');
      star.el.style.setProperty('--shift-y', '0px');
    }
  }

  function parallax(x, y) {
    const tiltX = ((x / innerWidth) * 2 - 1) * 10;
    const tiltY = ((y / innerHeight) * 2 - 1) * 10;
    for (const star of stars) {
      star.el.style.setProperty('--shift-x', (tiltX * star.depth).toFixed(2) + 'px');
      star.el.style.setProperty('--shift-y', (tiltY * star.depth).toFixed(2) + 'px');
    }
  }

  function respond(event) {
    if (reduced.matches || dialog.open || !event.isPrimary) return;
    const pulse = event.type === 'pointerdown';
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      parallax(event.clientX, event.clientY);
      light(event.pageX, event.pageY, pulse);
      timer = setTimeout(reset, pulse ? 340 : 580);
    });
  }

  const resize = new ResizeObserver(populate);
  resize.observe(sky);
  resize.observe(content);
  resize.observe(document.querySelector('#status'));
  document.addEventListener('pointermove', respond, { passive: true });
  document.addEventListener('pointerdown', respond, { passive: true });
  document.addEventListener('visibilitychange', reset);
  window.addEventListener('blur', reset);
  reduced.addEventListener('change', reset);
})();
