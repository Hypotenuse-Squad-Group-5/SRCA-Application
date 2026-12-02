/* Admin helpers (no framework).
   - "Open in my email app" carries the edited draft into a new email.
   - Confirm-free: risky actions use explicit buttons + server checks.
   - Bulk selection for the field entries and inquiries lists. */
(function () {
  const link = document.getElementById('mailto');
  const reply = document.getElementById('reply');
  if (link && reply) {
    link.addEventListener('click', () => {
      link.href = `mailto:${link.dataset.mailto}?subject=${encodeURIComponent('Solomon Rise & Care')}&body=${encodeURIComponent(reply.value.replace(/\n?\[AI draft[^\]]*\]\s*$/, ''))}`;
    });
  }
  // Needs changes requires a reason: reveal the box only when chosen.
  document.querySelectorAll('[data-reveal]').forEach(btn => btn.addEventListener('click', () => {
    const el = document.getElementById(btn.dataset.reveal);
    el.hidden = false;
    const f = el.querySelector('textarea, input');
    if (f) f.focus();
  }));
  // Entry review: quick-pick reasons fill the note box (you can still edit it).
  document.querySelectorAll('[data-fill]').forEach(btn => btn.addEventListener('click', () => {
    const box = document.getElementById(btn.dataset.fill);
    box.value = btn.dataset.text;
    box.dispatchEvent(new Event('input'));
    box.focus();
  }));
  // Reject: choosing "Other reason" makes the note required, and says so
  // right there, so the browser stops the form before it is sent.
  const rejectForm = document.querySelector('[data-reject-form]');
  if (rejectForm) {
    const note = rejectForm.querySelector('#reject_note');
    const hint = rejectForm.querySelector('[data-note-hint]');
    const sync = () => {
      const other = (rejectForm.querySelector('input[name=reject_reason]:checked') || {}).value === 'other';
      note.required = other;
      hint.textContent = other ? '(required — the field worker reads this instead of a standard reason)' : '(optional — required for “Other reason”)';
      hint.classList.toggle('field-error', other);
    };
    rejectForm.addEventListener('change', sync);
    sync();
  }
  // Bulk selection (field entries + inquiries): "select all", a live count,
  // and bulk buttons that only enable once something is ticked.
  const rows = [...document.querySelectorAll('[data-row-check]')];
  const all = document.querySelector('[data-select-all]');
  const count = document.getElementById('bulk-count');
  const bulkButtons = [...document.querySelectorAll('#bulk-approve, [data-bulk-btn]')];
  function updateBulk() {
    const n = rows.filter(r => r.checked).length;
    if (count) count.textContent = `${n} selected`;
    bulkButtons.forEach(b => { b.disabled = n === 0; });
    if (all) { all.checked = n > 0 && n === rows.length; all.indeterminate = n > 0 && n < rows.length; }
  }
  if (all) all.addEventListener('change', () => { rows.forEach(r => { r.checked = all.checked; }); updateBulk(); });
  rows.forEach(r => r.addEventListener('change', updateBulk));
  if (rows.length) updateBulk();
  // Bulk inquiry action: show only the extra field the chosen action needs.
  const action = document.getElementById('bulk-action');
  if (action) {
    const sync = () => document.querySelectorAll('[data-bulk-for]').forEach(el => { el.hidden = el.dataset.bulkFor !== action.value; });
    action.addEventListener('change', sync);
    sync();
  }
  // Import column mapping: nothing extra needed. Copy buttons:
  document.querySelectorAll('[data-copy]').forEach(btn => btn.addEventListener('click', async () => {
    const el = document.getElementById(btn.dataset.copy);
    try { await navigator.clipboard.writeText(el.value || el.textContent); btn.textContent = 'Copied ✓'; } catch { el.select && el.select(); }
  }));
})();
