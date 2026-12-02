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

  // Someone signed out with no signal earlier? Their sign-in is still open on
  // the server. Close it now that this screen has signal, before anyone else
  // uses the phone (security review H2). Only ever signs out THAT person.
  async function finishPendingSignOut() {
    const DB = window.FieldDB;
    if (!DB || !navigator.onLine) return;
    const who = await DB.getMeta('pendingServerLogout');
    if (!who) return;
    try {
      const b = await fetch('/api/field/bootstrap', { credentials: 'same-origin' });
      if (b.status === 401) { await DB.setMeta('pendingServerLogout', null); return; }
      if (!b.ok) return;
      const data = await b.json();
      if (data.user.user_id !== who) { await DB.setMeta('pendingServerLogout', null); return; }
      const r = await fetch('/field/logout', { method: 'POST', credentials: 'same-origin', headers: { 'x-csrf-token': data.csrf, Accept: 'application/json' } });
      if (r.ok || r.status === 401) await DB.setMeta('pendingServerLogout', null);
    } catch (e) { /* no signal after all: the app tries again next time */ }
  }
  finishPendingSignOut();
  window.addEventListener('online', finishPendingSignOut);
})();
