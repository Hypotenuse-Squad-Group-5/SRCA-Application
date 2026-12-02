/* Home page: the "Our impact" numbers count up once when they first scroll
   into view. The real number is already in the page (and read out by screen
   readers from a hidden copy), so without JavaScript, or for people who
   prefer less motion, nothing changes. */
(function () {
  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const nums = document.querySelectorAll('[data-count]');
  const fmt = new Intl.NumberFormat('en-US');
  const run = el => {
    const end = Number(el.dataset.count);
    if (!end) return;
    const ms = 1200;
    const t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / ms);
      const eased = 1 - Math.pow(1 - k, 3);          // fast start, gentle finish
      el.textContent = fmt.format(Math.round(end * eased));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      run(e.target);
    });
  }, { threshold: 0.6 });
  nums.forEach(el => {
    // Only animate numbers that start off-screen (no flicker on load).
    if (el.getBoundingClientRect().top > window.innerHeight) { el.textContent = '0'; io.observe(el); }
  });
})();
