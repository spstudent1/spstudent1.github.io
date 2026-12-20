// Keep the stars static. Only the lower portion of the page repaints.
(() => {
  const stars = document.querySelector('#stars').getContext('2d');
  const waves = document.querySelector('#waves').getContext('2d');
  const status = document.querySelector('#status');
  const dialog = document.querySelector('dialog');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (!stars || !waves) return;
  let width, height, spectrum, frame, previous = 0, time = 0;

  function fit(ctx) {
    const {clientWidth: w, clientHeight: h} = ctx.canvas;
    const scale = Math.min(devicePixelRatio, 2, 2400 / w);
    ctx.canvas.width = Math.round(w * scale);
    ctx.canvas.height = Math.round(h * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    return [w, h];
  }

  function drawStars() {
    const [w, h] = fit(stars);
    // A stable seed keeps the same sky when the browser changes height.
    let seed = 7117;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < w * h / 4600; i++) {
      const x = random() * w, y = random() * h;
      const size = .35 + random() ** 3;
      stars.globalAlpha = .17 + random() * .58;
      if (Math.abs(x - w / 2) < Math.min(w * .43, 380) && y / h < .72) stars.globalAlpha *= .15;
      stars.fillStyle = i % 3 ? '#c5d9ff' : '#b7aaff';
      stars.beginPath();
      stars.arc(x, y, size, 0, Math.PI * 2);
      stars.fill();
      if (size > 1.18) {
        stars.fillRect(x - 3.5, y - .35, 7, .7);
        stars.fillRect(x - .35, y - 3.5, .7, 7);
      }
    }
  }

  // Each strand runs all the way across the viewport. Two cubic curves
  // meet with matching tangents at the moving waist of the ribbon.
  function ribbon(phase, offset, intensity) {
    const lines = width < 600 ? 44 : 76;
    const sway = Math.sin(phase);
    for (let i = 0; i <= lines; i++) {
      const u = i / lines;
      const a = phase + u * 2.8;
      const x = .49 + .06 * Math.sin(a * .9) + .055 * u;
      const y = .62 + offset + .06 * Math.cos(a) - .16 * u;
      const tilt = .09 + .22 * Math.sin(a + .75);
      const left = .23 + offset + .50 * u + .12 * Math.cos(a);
      const right = .28 + offset + .53 * u + .16 * Math.sin(a);
      waves.beginPath();
      waves.moveTo(-1, left * height);
      waves.bezierCurveTo(
        (.17 + .05 * sway) * width, (left - .35 + .53 * u) * height,
        (x - .17) * width, (y + tilt) * height, x * width, y * height);
      waves.bezierCurveTo(
        (x + .17) * width, (y - tilt) * height,
        (.83 + .05 * sway) * width, (right - .36 + .58 * u) * height,
        width + 1, right * height);
      waves.globalAlpha = intensity * (.08 + .46 * (1 - u) ** 2);
      waves.stroke();
    }
  }

  function paint() {
    waves.clearRect(0, 0, width, height);
    waves.globalCompositeOperation = 'lighter';
    waves.strokeStyle = spectrum;
    waves.lineWidth = width < 600 ? .8 : 1;
    ribbon(time * .39, .03, .88);
    ribbon(3.4 - time * .31, .13, .6);
  }

  function animate(now) {
    if (now - previous >= 32) {
      time += Math.min(now - previous, 70) / 1000;
      previous = now;
      paint();
    }
    frame = requestAnimationFrame(animate);
  }

  function refresh() {
    cancelAnimationFrame(frame);
    if (document.hidden) return;
    drawStars();
    [width, height] = fit(waves);
    spectrum = waves.createLinearGradient(0, 0, width, 0);
    spectrum.addColorStop(0, '#9357ff');
    spectrum.addColorStop(.24, '#c67aff');
    spectrum.addColorStop(.49, '#6261ff');
    spectrum.addColorStop(.76, '#387fff');
    spectrum.addColorStop(1, '#54daff');
    paint();
    if (!reduced.matches && !dialog.open) frame = requestAnimationFrame(animate);
  }

  function keepTextClear() {
    const canvas = waves.canvas;
    const side = (canvas.clientWidth - status.offsetWidth) / 2 - 16;
    const bottom = status.offsetTop + status.offsetParent.offsetTop;
    canvas.style.setProperty('--safe', Math.max(0, bottom + status.offsetHeight - canvas.offsetTop) + 'px');
    canvas.style.setProperty('--side', Math.max(0, side) + 'px');
  }
  const layout = new ResizeObserver(keepTextClear);
  layout.observe(status);
  layout.observe(document.querySelector('main'));
  layout.observe(waves.canvas);
  new ResizeObserver(refresh).observe(document.body);
  new MutationObserver(refresh).observe(dialog, {attributes: true, attributeFilter: ['open']});
  reduced.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', refresh);
  refresh();
})();
