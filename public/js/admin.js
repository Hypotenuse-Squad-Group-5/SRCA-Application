/* Admin helpers (no framework).
   - "Open in my email app" carries the edited draft into a new email.
   - Confirm-free: risky actions use explicit buttons + server checks. */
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
  // Import column mapping: nothing extra needed. Copy buttons:
  document.querySelectorAll('[data-copy]').forEach(btn => btn.addEventListener('click', async () => {
    const el = document.getElementById(btn.dataset.copy);
    try { await navigator.clipboard.writeText(el.value || el.textContent); btn.textContent = 'Copied ✓'; } catch { el.select && el.select(); }
  }));
})();
