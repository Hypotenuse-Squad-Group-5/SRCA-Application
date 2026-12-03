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

  // Show the optional state selector only for visitors in the United States.
  const country = document.getElementById('f-country');
  const stateField = document.getElementById('country-state-field');
  if (country && stateField) {
    const updateState = () => {
      const isUS = country.value.trim() === 'United States';
      stateField.hidden = !isUS;
      if (!isUS) {
        const state = document.getElementById('f-state');
        if (state) state.value = '';
      }
    };
    country.addEventListener('input', updateState);
    country.addEventListener('change', updateState);
    updateState();
  }

  // Optional giving allocations: when any percentage is entered, the total
  // should equal 100. The server repeats this validation before saving.
  const allocationInputs = Array.from(form.querySelectorAll('[name^="allocation_"]'));
  const allocationTotal = document.getElementById('allocation-total');
  function updateAllocationTotal() {
    if (!allocationInputs.length || !allocationTotal) return;
    const entered = allocationInputs.filter(input => input.value.trim() !== '');
    if (!entered.length) {
      allocationTotal.textContent = 'Optional. Leave all three blank if you do not have a preference.';
      return;
    }
    const values = allocationInputs.map(input => input.value.trim() === '' ? null : Number(input.value));
    const complete = values.every(value => Number.isInteger(value) && value >= 0 && value <= 100);
    const total = values.reduce((sum, value) => sum + (value || 0), 0);
    allocationTotal.textContent = !complete
      ? 'Enter a whole percentage from 0 to 100 for each area.'
      : total === 100 ? 'Total: 100%. Thank you.' : 'Total: ' + total + '%. The three areas must add up to 100%.';
  }
  allocationInputs.forEach(input => input.addEventListener('input', updateAllocationTotal));
  updateAllocationTotal();

  const summary = document.getElementById('error-summary');
  if (summary) summary.focus();
})();
