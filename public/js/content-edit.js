/* Admin → Content editor: photo boxes.
   - Picking a different photo updates the preview straight away (and resets
     its focus point to automatic, since the old spot was for the old photo).
   - Clicking the preview sets the focus point (the spot a crop must keep in
     view); the Across / Down boxes do the same by keyboard. The three small
     frames show how wide, tall and square crops will look. */
(function () {
  const clamp = v => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
  document.querySelectorAll('[data-photo-field]').forEach(field => {
    const picker = field.querySelector('[data-focus-picker]');
    const img = field.querySelector('[data-focus-img]');
    const dot = field.querySelector('[data-focus-dot]');
    const hidden = field.querySelector('[data-focus-value]');
    const xIn = field.querySelector('[data-focus-x]');
    const yIn = field.querySelector('[data-focus-y]');
    const status = field.querySelector('[data-focus-status]');
    const prevs = [...field.querySelectorAll('[data-focus-prev]')];
    const name = field.querySelector('[data-photo-name]');
    if (!picker || !hidden) return;
    const readOnly = xIn && xIn.readOnly;

    function show() {
      const v = hidden.value;
      const m = v.match(/^(\d+)% (\d+)%$/);
      const x = m ? Number(m[1]) : 50, y = m ? Number(m[2]) : 50;
      dot.style.left = x + '%'; dot.style.top = y + '%';
      dot.classList.toggle('is-auto', !m);
      if (xIn) xIn.value = x;
      if (yIn) yIn.value = y;
      prevs.forEach(p => { p.src = img.src; p.style.objectPosition = x + '% ' + y + '%'; });
      if (status) status.textContent = m ? 'Set to ' + x + '% across, ' + y + '% down.' : 'Automatic (the middle of the photo).';
    }
    function set(x, y) {
      hidden.value = clamp(x) + '% ' + clamp(y) + '%';
      hidden.dispatchEvent(new Event('change', { bubbles: true }));   // lets Save light up
      show();
    }
    if (!readOnly) {
      img.addEventListener('click', e => {
        const r = img.getBoundingClientRect();
        set((e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100);
      });
      [xIn, yIn].forEach(i => i && i.addEventListener('change', () => set(xIn.value, yIn.value)));
      const reset = field.querySelector('[data-focus-reset]');
      if (reset) reset.addEventListener('click', () => { hidden.value = ''; hidden.dispatchEvent(new Event('change', { bubbles: true })); show(); });
    }
    // Delegated, so photos uploaded on this page (photo-upload.js) work too.
    field.addEventListener('change', e => {
      const r = e.target.closest && e.target.closest('[data-photo-choice]');
      if (!r || !r.checked) return;
      if (name) name.textContent = r.dataset.alt || r.value;
      picker.hidden = !r.value;
      if (r.value) { img.src = '/img/photos/' + r.value + '-960.jpg'; img.alt = r.dataset.alt || ''; }
      hidden.value = '';
      hidden.dispatchEvent(new Event('change', { bubbles: true }));
      show();
    });
    show();
  });
})();
