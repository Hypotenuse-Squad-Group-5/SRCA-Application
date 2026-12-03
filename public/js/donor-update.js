// Never put report/story text in browser persistent storage. Warn before
// leaving unsaved edits; the explicit Save action uses the existing session.
(function () {
  const form = document.getElementById('donor-update-form');
  const text = document.getElementById('text');
  if (!form || !text) return;
  let saved = text.value;
  window.addEventListener('beforeunload', event => {
    if (text.value === saved) return;
    event.preventDefault(); event.returnValue = '';
  });
  form.addEventListener('submit', event => {
    // Export/save/revise all carry the editor contents. A generate action is
    // deliberately labelled as replacing it. Server failures retain edits.
    saved = text.value;
    if (event.submitter) event.submitter.setAttribute('aria-busy', 'true');
  });
})();
