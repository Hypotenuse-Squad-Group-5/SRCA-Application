/* A8 — show only the fields that apply to the chosen inquiry type.
   (The server ignores non-applicable fields too, so this is a convenience.) */
(function () {
  const form = document.getElementById('inquiry-form');
  if (!form) return;
  const type = document.getElementById('f-inquiry_type');
  const indiv = document.getElementById('is_individual');
  let indivTouched = false;
  indiv.addEventListener('change', () => { indivTouched = true; update(); });

  function update() {
    const t = type.value;
    form.querySelectorAll('[data-show-for]').forEach(el => { el.hidden = !el.dataset.showFor.split(' ').includes(t); });
    if (!indivTouched && t) indiv.checked = ['donor', 'volunteer', 'other'].includes(t);
    form.querySelectorAll('[data-show-when="organization"]').forEach(el => { el.hidden = indiv.checked; });
  }
  type.addEventListener('change', update);
  update();
  const summary = document.getElementById('error-summary');
  if (summary) summary.focus();
})();
