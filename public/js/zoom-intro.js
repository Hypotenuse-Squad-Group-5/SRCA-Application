/* "Rising Together" zoom intro on the home page.
   - Mouse: the symbol pattern shifts in 3 depth layers (the front layer
     moves most), smoothed so it glides instead of jittering.
   - Scroll: the section is pinned while the view flies into the "o" of
     "Together"; the photo inside the "o" grows to fill the screen, then the
     text rises in.
   - Focus point (Admin → Content → Home → opening photo): at the start the
     photo is shifted so that spot sits inside the "o"; as the visitor
     scrolls it glides back until the photo fills the screen, cropped around
     that same spot. The photo is enlarged just enough while it glides that
     its edges never show. Worked out for each screen (the "o" sits in a
     different place on a phone than on a desktop).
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
  const pattern = zoom.querySelector('.zoom-pattern');
  const cue = zoom.querySelector('.zoom-cue');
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
    measureFocus();
  }

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const span = (p, a, b) => clamp((p - a) / (b - a), 0, 1);   // 0→1 between a and b

  // Focus point as fractions (default 50% across, 40% down, as before).
  const fm = String((photo && photo.closest('.zoom-photo').dataset.focus) || '').match(/^(\d+)% (\d+)%$/);
  const fx = fm ? Number(fm[1]) / 100 : 0.5, fy = fm ? Number(fm[2]) / 100 : 0.4;
  if (photo && !fm) photo.style.objectPosition = '50% 40%';
  // Start: shift T0 and scale K0; end: no shift, scale 1.
  let T0 = { x: 0, y: 0 }, K0 = 1.15;
  function measureFocus() {
    if (!photo) return;
    const s = stage.getBoundingClientRect();
    const W = s.width, H = s.height;
    // With object-fit: cover and object-position fx fy, the focus point is
    // drawn at (fx·W, fy·H) of the photo's box. Distance from the box centre:
    const d = { x: fx * W - W / 2, y: fy * H - H / 2 };
    const h = { x: hole.x - W / 2, y: hole.y - H / 2 };   // the "o" from the centre
    // Smallest scale k at which the shift that puts the focus in the "o"
    // still leaves the photo covering the whole screen: |h − k·d| ≤ (k − 1)·size / 2.
    let k = 1.3;
    while (k < 6 && (Math.abs(h.x - k * d.x) > (k - 1) * W / 2 || Math.abs(h.y - k * d.y) > (k - 1) * H / 2)) k += 0.02;
    K0 = k;
    T0 = { x: h.x - k * d.x, y: h.y - k * d.y };
  }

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
    const fade = span(progress, 0.55, 0.62);
    // Once the photo fills the screen, stop drawing the (now invisible,
    // enormous) front layer at all. Drawing it at 50-100x size was what
    // made scrolling back up stutter.
    front.style.visibility = fade >= 1 ? 'hidden' : 'visible';
    if (fade < 1) {
      // The words and pattern scale; the hole is redrawn at the new size (a
      // scaled-up gradient would look blurry and stepped at the edge).
      zoomer.style.transform = `scale(${scale})`;
      front.style.setProperty('--zoom-mask', `radial-gradient(ellipse ${hole.rx * scale}px ${hole.ry * scale}px at ${hole.x}px ${hole.y}px, transparent calc(100% - 1.5px), #000 100%)`);
      front.style.opacity = String(1 - fade);
      // The lei has flown off-screen long before the end; skip drawing it.
      if (pattern) pattern.style.visibility = scale > 12 ? 'hidden' : 'visible';
    }
    layers.forEach((l, i) => {
      const d = i + 1;                       // depth 1..3
      l.style.transform = `translate(${-cx * d * 22}px, ${-cy * d * 16}px)`;
    });
    if (photo) {
      const e = z * z * (3 - 2 * z);   // smooth start and finish
      const k = K0 + (1 - K0) * e;
      photo.style.transform = `translate(${T0.x * (1 - e)}px, ${T0.y * (1 - e)}px) scale(${k})`;
    }
    stage.style.setProperty('--zoom-shade', String(span(progress, 0.6, 0.75)));

    // .65 → .85: the words rise in over the photo.
    const t = span(progress, 0.65, 0.85);
    text.style.opacity = String(t);
    // Not clickable until it's mostly visible (it sits over the "Scroll" button).
    text.style.pointerEvents = t > 0.6 ? 'auto' : 'none';
    if (cue) cue.style.visibility = progress > 0.5 ? 'hidden' : 'visible';
    text.style.transform = `translateY(${(1 - t) * 8}vh)`;

    // Keep easing the parallax until it settles.
    if (Math.abs(mx - cx) > 0.001 || Math.abs(my - cy) > 0.001) request();
  }
  function request() { if (!queued) { queued = true; requestAnimationFrame(frame); } }

  // While scrolling, keep the zooming layer on the graphics card (smooth);
  // once scrolling stops, let go so the browser redraws the letters sharp.
  let idle = null;
  window.addEventListener('scroll', () => {
    zoomer.style.willChange = 'transform';
    clearTimeout(idle);
    idle = setTimeout(() => { zoomer.style.willChange = 'auto'; }, 180);
    readScroll(); request();
  }, { passive: true });
  // Phones resize the window when the address bar slides in and out while
  // scrolling; only re-measure for real size changes.
  let lastW = window.innerWidth, lastH = window.innerHeight;
  window.addEventListener('resize', () => {
    if (window.innerWidth === lastW && Math.abs(window.innerHeight - lastH) < 150) return;
    lastW = window.innerWidth; lastH = window.innerHeight;
    measure(); readScroll(); request();
  });
  if (fine) window.addEventListener('pointermove', request, { passive: true });
  // Re-measure once the heading font has loaded (the "o" may move slightly).
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); request(); });

  // "Scroll" button: glide down to where the photo fills the screen and the
  // introduction is showing, at a pace that lets the zoom play out. Any
  // wheel, touch or key press by the visitor stops the glide.
  let glide = null;
  const endY = () => window.scrollY + zoom.getBoundingClientRect().top + 0.9 * (zoom.offsetHeight - window.innerHeight);
  function stopGlide() { if (glide) { cancelAnimationFrame(glide); glide = null; } }
  function glideTo(y, ms, then) {
    stopGlide();
    const y0 = window.scrollY, t0 = performance.now();
    const ease = k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
    const step = now => {
      const k = Math.min(1, (now - t0) / ms);
      window.scrollTo(0, y0 + (y - y0) * ease(k));
      if (k < 1) glide = requestAnimationFrame(step); else { glide = null; if (then) then(); }
    };
    glide = requestAnimationFrame(step);
  }
  ['wheel', 'touchstart', 'keydown'].forEach(ev => window.addEventListener(ev, stopGlide, { passive: true }));
  if (cue) cue.addEventListener('click', () => {
    glideTo(endY(), 1800, () => text.querySelector('h2').focus({ preventScroll: true }));
  });
  // Keyboard users tabbing to the buttons while they're still hidden:
  // bring the introduction into view first.
  text.addEventListener('focusin', () => { if (progress < 0.85) window.scrollTo(0, endY()); });

  measure(); readScroll(); request();
})();
