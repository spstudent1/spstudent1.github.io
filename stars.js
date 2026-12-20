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
    const count = Math.min(360, Math.ceil(width * height / (width < 600 ? 4150 : 5700)));
    const clearAreas = [...document.querySelectorAll('nav, h1, .intro, .actions > *, #status')]
      .map(element => element.getBoundingClientRect());
    let seed = 731;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const cols = Math.max(1, Math.round(Math.sqrt(count * width / height)));
    const rows = Math.max(1, Math.round(count / cols));
    const fragment = document.createDocumentFragment();
    stars.length = 0;
    for (let i = 0; i < rows * cols; i++) {
      const x = (i % cols + .1 + .8 * random()) * width / cols;
      const y = (Math.floor(i / cols) + .1 + .8 * random()) * height / rows;
      const size = random();
      if (clearAreas.some(box =>
        x + left > box.left - 15 && x + left < box.right + 15 &&
        y + top > box.top - 17 && y + top < box.bottom + 17)) continue;
      const el = document.createElement('i');
      if (size > .9) el.className = 'bright';
      else if (size > .66) el.className = 'medium';
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      fragment.append(el);
      stars.push({ el, x, y });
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
  }

  function respond(event) {
    if (reduced.matches || dialog.open || !event.isPrimary) return;
    const pulse = event.type === 'pointerdown';
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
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
