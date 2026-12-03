/* Service worker for the field app (scope /field). It saves the field screens,
   styles, scripts and icons ON THE PHONE so the app opens with NO signal.
   Data never lives here — entries and photos are in IndexedDB.

   CACHE-FIRST: screens load from the phone every time, so normal use costs
   zero data. The screens hold nothing personal (see routes/field.js), so this
   is safe on shared phones.

   UPDATES (team rule): when you change ANY field-app file, bump VERSION below.
   The phone notices the new version next time it opens with signal, downloads
   the files in the background (tens of KB), and switches over the NEXT time the
   app is opened — never in the middle of an entry. "Restart now" in the app
   switches immediately.
   Dev tip: in Chrome DevTools → Application → Service Workers, tick
   "Update on reload" while developing.
   IndexedDB rule: if you change how entries are STORED on the phone, add
   upgrade code in public/js/field/db.js (onupgradeneeded), or old saved
   entries could break. */
const VERSION = 'srandc-field-v15';
const SHELL = [
  '/field', '/field/new', '/field/entries', '/field/conflict', '/field/account',
  '/field/login', '/field/login/help',
  '/css/base.css', '/css/field.css',
  '/js/field/db.js', '/js/field/sync.js', '/js/field/translations.js', '/js/field/i18n.js', '/js/field/home.js', '/js/field/new-entry.js',
  '/js/field/compress.js', '/js/field/entries.js', '/js/field/conflict.js', '/js/field/account.js', '/js/field/login.js',
  '/img/mark-96.png', '/img/favicon-48.png', '/img/icon-192.png', '/img/icon-512.png', '/manifest.webmanifest',
];

// Save every field file we don't have yet. Screens that need sign-in are
// skipped when signed out (they redirect) and fetched again after sign-in.
async function saveMissing() {
  const cache = await caches.open(VERSION);
  await Promise.all(SHELL.map(async url => {
    if (await cache.match(url)) return;
    try {
      // cache: 'reload' skips the browser's HTTP cache so we never save an old file.
      const res = await fetch(url, { credentials: 'same-origin', cache: 'reload' });
      if (res.ok && !res.redirected) await cache.put(url, res);
    } catch (e) { /* offline — try again next time */ }
  }));
}

self.addEventListener('install', event => {
  event.waitUntil(saveMissing());
  // No skipWaiting() here: a new version waits until the app is next opened.
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();                 // "Restart now" button
  if (event.data === 'SAVE_MISSING') event.waitUntil(saveMissing());    // sent right after sign-in
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== VERSION) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/')) return;            // data goes through sync.js, never cached
  if (!(url.pathname.startsWith('/field') || SHELL.includes(url.pathname))) return;

  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const cached = await cache.match(url.pathname, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const res = await fetch(event.request);
      // Save screens we didn't have yet (e.g. first visit after signing in).
      // Never save a redirect to the login page in place of a real screen.
      if (res.ok && !res.redirected && SHELL.includes(url.pathname)) cache.put(url.pathname, res.clone());
      return res;
    } catch (e) {
      return new Response('<!doctype html><meta name="viewport" content="width=device-width"><h1>No signal</h1><p>Open SR&amp;C Field once with signal so it can save itself on this phone.</p>',
        { headers: { 'Content-Type': 'text/html' } });
    }
  })());
});
