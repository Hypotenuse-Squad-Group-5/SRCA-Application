/* Public forms (inquiry, removal request):
   - Phone boxes keep only digits, spaces and + ( ) - . as you type.
   - A message box with data-count shows how many characters are left near the limit.
   The server checks the same rules again. */
(function () {
  document.querySelectorAll('input[data-phone]').forEach(input => {
    input.addEventListener('input', () => {
      const clean = input.value.replace(/[^\d\s()+.-]/g, '');
      if (clean !== input.value) {
        const at = input.selectionStart - (input.value.length - clean.length);
        input.value = clean;
        try { input.setSelectionRange(at, at); } catch (e) { /* some input types don't allow it */ }
      }
    });
  });
  document.querySelectorAll('textarea[data-count][maxlength]').forEach(box => {
    const note = document.getElementById(box.dataset.count);
    if (!note) return;
    const max = Number(box.getAttribute('maxlength'));
    const base = note.textContent;
    const update = () => {
      const left = max - box.value.length;
      note.textContent = left < 500 ? left.toLocaleString('en-US') + ' characters left.' : base;
    };
    box.addEventListener('input', update);
    update();
  });
})();
