(() => {
  const sky = document.querySelector('.sky');
  const dialog = document.querySelector('dialog');
  const content = document.querySelector('main');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const stars = [];
  let frame, timer;

  // Stable positions on resize, with a cap for very large displays.
  function populate() {
    const {width, height, left, top} = sky.getBoundingClientRect();
    if (!width || !height) return;
    const count = Math.min(260, Math.ceil(width * height / 10500));
    const clearAreas = [...document.querySelectorAll('nav, h1, .intro, .actions > *, #status')]
      .map(element => element.getBoundingClientRect());
    const fragment = document.createDocumentFragment();
    stars.length = 0;
    for (let i = 0; i < count; i++) {
      // Each point gets its own deterministic sequence so viewport dimensions
      // change only the scale and count, not the field's overall character.
      let seed = (731 + i) >>> 0;
      const random = () => {
        seed = (seed + 0x6D2B79F5) >>> 0;
        let value = seed;
        value = Math.imul(value ^ value >>> 15, value | 1);
        value ^= value + Math.imul(value ^ value >>> 7, value | 61);
        return ((value ^ value >>> 14) >>> 0) / 4294967296;
      };
      const x = random() * width;
      const y = random() * height;
      const brightness = random();
      if (clearAreas.some(box =>
        x + left > box.left - 15 && x + left < box.right + 15 &&
        y + top > box.top - 17 && y + top < box.bottom + 17)) continue;
      const el = document.createElement('i');
      el.dataset.shape = 'circle';
      const shape = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      shape.setAttribute('viewBox', '0 0 100 100');
      shape.setAttribute('aria-hidden', 'true');
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', '50');
      circle.setAttribute('cy', '50');
      circle.setAttribute('r', '38');
      shape.append(circle);
      el.append(shape);
      const sizeDefault = 1.8 + random() * 1.4;
      const sizeMax = 4.8 + random() * 2.4;
      const size = sizeDefault + random() * (sizeMax - sizeDefault);
      el.style.setProperty('--tint', Math.round(random() * 52 - 26) + 'deg');
      const depth = .3 + random() * .7;
      el.style.setProperty('--depth', depth.toFixed(2));
      el.style.setProperty('--z', (depth * 30).toFixed(1) + 'px');
      el.style.setProperty('--scale', (.9 + depth * .08).toFixed(2));
      el.style.setProperty('--size-default', sizeDefault.toFixed(1) + 'px');
      el.style.setProperty('--size-max', sizeMax.toFixed(1) + 'px');
      el.style.setProperty('--delay', (-random() * 9).toFixed(2) + 's');
      el.style.setProperty('--duration', (4.5 + random() * 4).toFixed(2) + 's');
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
    const tiltX = ((x / innerWidth) * 2 - 1) * 12;
    const tiltY = ((y / innerHeight) * 2 - 1) * 12;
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
