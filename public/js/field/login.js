/* Field login page (inside the installed app).
   - Shows a clear note when there's no signal (signing in needs a connection).
   - Shows "You're signed out" after sign-out, even when this screen is loaded
     from the copy saved on the phone.
   - Registers the service worker early, so after the FIRST sign-in on this
     phone the whole field app is saved for offline use. */
(function () {
  const note = document.getElementById('offline-note');
  const update = () => { note.hidden = navigator.onLine; };
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  update();
  if (new URLSearchParams(location.search).get('signedout') === '1' && !document.querySelector('.alert-ok')) {
    const msg = document.createElement('div');
    msg.className = 'alert alert-ok';
    msg.setAttribute('role', 'status');
    msg.innerHTML = '<strong>You\'re signed out.</strong> Any unfinished work stays saved on this phone for its owner.';
    const h1 = document.querySelector('.auth-title');
    if (h1) h1.after(msg);
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js', { scope: '/field' }).catch(() => {});
})();
