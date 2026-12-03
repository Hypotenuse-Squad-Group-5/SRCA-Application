/* Offer low-data mode on a slow or data-saving connection. Shown once; either
   button saves the choice (a cookie), so it doesn't come back. Phones that
   don't report their connection never see it; the footer switch is always there. */
(function () {
  const box = document.getElementById('lowdata-hint');
  const c = navigator.connection;
  if (!box || !c) return;
  if (c.saveData || ['slow-2g', '2g', '3g'].includes(c.effectiveType)) box.hidden = false;
})();
