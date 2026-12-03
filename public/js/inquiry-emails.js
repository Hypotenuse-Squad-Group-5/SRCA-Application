/* Admin → Inquiry emails: toggle custom subject/body fields when switching between
   "Use the Default email" and "Use custom wording" for a specific inquiry type. */
(function () {
  const form = document.getElementById('email-template-form');
  if (!form) return;

  const modes = [...form.querySelectorAll('[data-email-mode]')];
  const customBox = form.querySelector('[data-custom-fields]');
  const defaultPreview = form.querySelector('[data-default-preview]');
  if (!modes.length || !customBox) return;

  const inputs = [...customBox.querySelectorAll('input, textarea')];

  function syncMode() {
    const selected = (modes.find(m => m.checked) || {}).value || 'default';
    const isCustom = selected === 'custom';
    customBox.hidden = !isCustom;
    if (defaultPreview) defaultPreview.hidden = isCustom;
    inputs.forEach(el => {
      el.required = isCustom;
    });
  }

  modes.forEach(m => m.addEventListener('change', syncMode));
  syncMode();
})();
