/* A3 — makes the static map interactive on tap: a pin opens its card in a
   popup by the map instead of jumping down the page. Without JS the pins
   are plain links to the cards, so nothing is lost. */
(function () {
  const filter = document.getElementById('map-filter');
  if (filter) {
    document.getElementById('pillar').addEventListener('change', () => filter.submit());
    document.getElementById('filter-btn').classList.add('visually-hidden');
  }
  const popup = document.getElementById('pin-popup');
  if (!popup) return;
  let lastPin = null;
  document.querySelectorAll('[data-pin]').forEach(pin => {
    pin.addEventListener('click', e => {
      e.preventDefault();
      const card = document.querySelector(`[data-pin-card="${pin.dataset.pin}"]`);
      if (!card) return;
      lastPin = pin;
      popup.innerHTML = `<button type="button" class="btn btn-ghost btn-sm popup-close" aria-label="Close">✕ Close</button>${card.innerHTML.replace(/id="title-/, 'id="popup-title" data-x="')}`;
      popup.hidden = false;
      popup.focus();
      popup.querySelector('.popup-close').addEventListener('click', close);
    });
  });
  function close() { popup.hidden = true; if (lastPin) lastPin.focus(); }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !popup.hidden) close(); });
})();
