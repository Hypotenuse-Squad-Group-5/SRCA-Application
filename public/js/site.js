/* Every public page. The header menus (phone "Menu", "About us") are
   <details> so they work without JavaScript; this adds what people expect:
   tapping or clicking anywhere else, or pressing Escape, closes them, and
   opening one closes the other. */
(function () {
  const menus = () => [...document.querySelectorAll('.site-header details')];
  document.addEventListener('click', e => {
    menus().forEach(d => { if (d.open && !d.contains(e.target)) d.open = false; });
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const open = menus().filter(d => d.open);
    if (!open.length) return;
    open.forEach(d => { d.open = false; });
    const s = open[open.length - 1].querySelector('summary');
    if (s) s.focus();
  });
  menus().forEach(d => d.addEventListener('toggle', () => {
    if (!d.open) return;
    // Opening one menu closes the others (except the one it sits inside).
    menus().forEach(o => { if (o !== d && o.open && !o.contains(d)) o.open = false; });
  }));
})();
