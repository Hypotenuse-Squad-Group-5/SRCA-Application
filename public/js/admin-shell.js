/* Loaded on every admin page.
   1. Tables: copy each column heading onto its cells (data-label) so that on
      phones every row shows as a small stacked card instead of a wide table.
   2. Forms marked data-dirty: their Save button (data-needs-change) stays
      greyed out until something in the form actually changes, and goes grey
      again if you change it back. */
(function () {
  document.querySelectorAll('.admin-main table').forEach(table => {
    if (table.hasAttribute('data-no-stack')) return;
    const heads = table.querySelectorAll('thead tr:first-child th');
    if (!heads.length) return;
    const labels = [...heads].flatMap(th => Array(th.colSpan || 1).fill(th.textContent.trim()));
    table.querySelectorAll('tbody tr').forEach(tr => {
      let i = 0;
      [...tr.children].forEach(td => {
        if (!td.hasAttribute('data-label')) td.setAttribute('data-label', labels[i] || '');
        i += td.colSpan || 1;
      });
    });
    table.classList.add('stacked');
  });

  // A link to #something inside a closed <details> (e.g. "Withdraw…") opens it.
  function openTarget() {
    const el = location.hash && document.getElementById(location.hash.slice(1));
    if (el && el.tagName === 'DETAILS') { el.open = true; el.scrollIntoView({ block: 'start' }); }
  }
  openTarget();
  window.addEventListener('hashchange', openTarget);

  // Users: "Edit details" opens a full-width panel under that person's row.
  document.querySelectorAll('[data-edit-row]').forEach(row => { row.hidden = true; });
  document.querySelectorAll('[data-edit-toggle]').forEach(btn => btn.addEventListener('click', () => {
    const row = document.getElementById(btn.dataset.editToggle);
    if (!row) return;
    row.hidden = !row.hidden;
    btn.setAttribute('aria-expanded', String(!row.hidden));
    if (!row.hidden) { const f = row.querySelector('input:not([type=hidden])'); if (f) f.focus(); }
  }));
  document.querySelectorAll('[data-edit-close]').forEach(btn => btn.addEventListener('click', () => {
    const row = document.getElementById(btn.dataset.editClose);
    const toggle = document.querySelector('[data-edit-toggle="' + btn.dataset.editClose + '"]');
    if (row) row.hidden = true;
    if (toggle) { toggle.setAttribute('aria-expanded', 'false'); toggle.focus(); }
  }));

  // "Do it" buttons that need a confirm tick (data-confirm-btn) stay greyed
  // out until the box (data-confirm-box) in the same form is ticked.
  document.querySelectorAll('form').forEach(form => {
    const box = form.querySelector('[data-confirm-box]');
    const btns = form.querySelectorAll('[data-confirm-btn]');
    if (!box || !btns.length) return;
    const sync = () => btns.forEach(b => { b.disabled = !box.checked; b.title = box.checked ? '' : 'Tick the box above first'; });
    box.addEventListener('change', sync);
    sync();
  });

  const read = form => JSON.stringify([...new FormData(form)].filter(([k]) => k !== '_csrf').map(([k, v]) => [k, typeof v === 'string' ? v : v.name]));
  document.querySelectorAll('form[data-dirty]').forEach(form => {
    const start = read(form);
    const buttons = form.querySelectorAll('[data-needs-change]');
    const note = form.querySelector('[data-dirty-note]');
    const update = () => {
      const changed = read(form) !== start;
      buttons.forEach(b => { b.disabled = !changed; b.title = changed ? '' : 'Nothing has changed yet'; });
      if (note) note.hidden = changed;
    };
    form.addEventListener('input', update);
    form.addEventListener('change', update);
    form.addEventListener('reset', () => setTimeout(update));
    update();
  });
})();
