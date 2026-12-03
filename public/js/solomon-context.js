/* Accessible click-through for the Solomon Islands context deck. */
(() => {
  const deck = document.querySelector('[data-context-deck]');
  if (!deck) return;

  const slides = Array.from(deck.querySelectorAll('[data-context-slide]'));
  const dots = Array.from(deck.querySelectorAll('[data-context-to]'));
  const previous = deck.querySelector('[data-context-prev]');
  const next = deck.querySelector('[data-context-next]');
  const status = deck.querySelector('[data-context-status]');
  if (!slides.length || !previous || !next || !status) return;

  deck.classList.add('is-enhanced');
  let current = 0;

  function show(index, moveFocus = false) {
    current = Math.max(0, Math.min(slides.length - 1, index));
    slides.forEach((slide, i) => {
      const active = i === current;
      slide.hidden = !active;
      slide.classList.toggle('is-active', active);
      slide.setAttribute('aria-hidden', String(!active));
    });
    dots.forEach((dot, i) => {
      const active = i === current;
      dot.classList.toggle('is-active', active);
      if (active) dot.setAttribute('aria-current', 'step');
      else dot.removeAttribute('aria-current');
    });
    previous.disabled = current === 0;
    next.disabled = current === slides.length - 1;
    status.textContent = `Chapter ${current + 1} of ${slides.length}`;
    if (moveFocus) slides[current].querySelector('h3')?.focus();
  }

  previous.addEventListener('click', () => show(current - 1));
  next.addEventListener('click', () => show(current + 1));
  dots.forEach(dot => dot.addEventListener('click', () => show(Number(dot.dataset.contextTo))));
  slides.forEach(slide => {
    const heading = slide.querySelector('h3');
    if (heading) heading.tabIndex = -1;
  });
  deck.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft') { event.preventDefault(); show(current - 1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); show(current + 1); }
  });
  show(0);
})();
