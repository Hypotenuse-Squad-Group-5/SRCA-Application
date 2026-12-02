/* "Rising Together" zoom intro on the home page.
   - Mouse: the symbol pattern shifts in 3 depth layers (the front layer
     moves most), smoothed so it glides instead of jittering.
   - Scroll: the section is pinned while the view flies into the "o" of
     "Together"; the photo inside the "o" grows to fill the screen, then the
     text rises in.
   Stays a still picture for: no JavaScript, "reduce motion", low-data mode
   (no photo), or very old browsers. All motion uses transform/opacity only
   (cheap for phones). */
(function () {
  const zoom = document.querySelector('.zoom');
  if (!zoom || zoom.classList.contains('no-photo')) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const stage = zoom.querySelector('.zoom-stage');
  const front = zoom.querySelector('.zoom-front');
  const zoomer = zoom.querySelector('.zoom-zoomer');
  const o = zoom.querySelector('.zw-o');
  const photo = zoom.querySelector('.zoom-photo img');
  const text = zoom.querySelector('.zoom-text');
  const layers = [...zoom.querySelectorAll('.zp-layer')];
  if (!stage || !front || !zoomer || !o || !text) return;

  zoom.classList.add('zoom-live');

  // The hole: the inside of the "o", measured from the drawn letter
  // (its path is in a 56 × 52 box; the counter is centred at 28.5, 26
  // with radii 15 × 19).
  let hole = { x: 0, y: 0, rx: 1, ry: 1 }, maxScale = 40;
  function measure() {
    zoomer.style.transform = 'none';
    const s = stage.getBoundingClientRect(), r = o.getBoundingClientRect();
    hole = {
      x: r.left - s.left + r.width * 28.5 / 56,
      y: r.top - s.top + r.height * 26 / 52,
      rx: r.width * 15.6 / 56, ry: r.height * 19.6 / 52,   // a hair larger than the drawn counter, so no navy sliver shows
    };
    zoomer.style.setProperty('--zoom-ox', hole.x + 'px');
    zoomer.style.setProperty('--zoom-oy', hole.y + 'px');
    // Big enough that the hole covers the farthest corner of the screen.
    const far = Math.max(
      Math.hypot(hole.x, hole.y), Math.hypot(s.width - hole.x, hole.y),
      Math.hypot(hole.x, s.height - hole.y), Math.hypot(s.width - hole.x, s.height - hole.y));
    maxScale = Math.max(far / hole.rx, far / hole.ry) * 1.15;
  }

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const span = (p, a, b) => clamp((p - a) / (b - a), 0, 1);   // 0→1 between a and b

  // Mouse parallax (fine pointers only), eased toward the target each frame.
  const fine = window.matchMedia('(pointer: fine)').matches;
  let mx = 0, my = 0, cx = 0, cy = 0;
  if (fine) {
    window.addEventListener('pointermove', e => {
      mx = e.clientX / window.innerWidth - 0.5;
      my = e.clientY / window.innerHeight - 0.5;
    }, { passive: true });
  }

  let progress = 0, queued = false;
  function readScroll() {
    const r = zoom.getBoundingClientRect();
    const total = zoom.offsetHeight - window.innerHeight;
    progress = clamp(-r.top / total, 0, 1);
  }

  function frame() {
    queued = false;
    cx += (mx - cx) * 0.08; cy += (my - cy) * 0.08;

    // 0 → .6: fly into the "o" (ease-in so it starts gently, then rushes).
    const z = span(progress, 0, 0.6);
    const scale = 1 + Math.pow(z, 3) * (maxScale - 1);
    // The words and pattern scale; the hole is redrawn at the new size (a
    // scaled-up gradient would look blurry and stepped at the edge).
    zoomer.style.transform = `scale(${scale})`;
    front.style.setProperty('--zoom-mask', `radial-gradient(ellipse ${hole.rx * scale}px ${hole.ry * scale}px at ${hole.x}px ${hole.y}px, transparent calc(100% - 1.5px), #000 100%)`);
    front.style.opacity = String(1 - span(progress, 0.55, 0.62));
    layers.forEach((l, i) => {
      const d = i + 1;                       // depth 1..3
      l.style.transform = `translate(${-cx * d * 22}px, ${-cy * d * 16}px)`;
    });
    if (photo) photo.style.transform = `scale(${1.15 - 0.15 * z})`;
    stage.style.setProperty('--zoom-shade', String(span(progress, 0.6, 0.75)));

    // .65 → .85: the words rise in over the photo.
    const t = span(progress, 0.65, 0.85);
    text.style.opacity = String(t);
    text.style.transform = `translateY(${(1 - t) * 8}vh)`;

    // Keep easing the parallax until it settles.
    if (Math.abs(mx - cx) > 0.001 || Math.abs(my - cy) > 0.001) request();
  }
  function request() { if (!queued) { queued = true; requestAnimationFrame(frame); } }

  window.addEventListener('scroll', () => { readScroll(); request(); }, { passive: true });
  window.addEventListener('resize', () => { measure(); readScroll(); request(); });
  if (fine) window.addEventListener('pointermove', request, { passive: true });
  // Re-measure once the heading font has loaded (the "o" may move slightly).
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); request(); });

  measure(); readScroll(); request();
})();
