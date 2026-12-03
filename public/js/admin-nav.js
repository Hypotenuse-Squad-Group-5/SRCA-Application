/* Admin menu on phones and small tablets: collapsed by default behind a
   "Menu" button, so the page itself is the first thing you see. Loaded right
   after the menu (not at the end of the page) so it never flashes open.
   Without JavaScript the menu simply stays open. */
(function () {
  const btn = document.getElementById('nav-toggle');
  const menu = document.getElementById('admin-menu');
  if (!btn || !menu) return;
  const small = window.matchMedia('(max-width: 980px)');
  function set(open) {
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  function apply() {
    btn.hidden = !small.matches;
    set(!small.matches);   // phones: closed · desktop: always open
  }
  btn.addEventListener('click', () => set(menu.hidden));
  // Phones: tapping anywhere outside the open menu closes it.
  document.addEventListener('click', e => {
    if (small.matches && !menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) set(false);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && small.matches && !menu.hidden) { set(false); btn.focus(); }
  });
  if (small.addEventListener) small.addEventListener('change', apply); else small.addListener(apply);
  apply();
})();
