/* Service worker for the field app (scope /field). It keeps a copy of the
   field screens, styles and scripts on the phone so the app opens with NO
   signal. Data never lives here — entries and photos are in IndexedDB.
   Strategy: show the saved copy instantly, refresh it in the background
   when online ("stale-while-revalidate"). Bump VERSION when you deploy
   field changes so phones pick them up. */
const VERSION = 'srca-field-v1';
const SHELL = [
  '/field', '/field/new', '/field/entries', '/field/conflict',
  '/css/base.css', '/css/field.css',
  '/js/field/db.js', '/js/field/sync.js', '/js/field/home.js', '/js/field/new-entry.js',
  '/js/field/compress.js', '/js/field/entries.js', '/js/field/conflict.js',
  '/img/icon.svg', '/manifest.webmanifest',
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    // One by one, so a single failure (e.g. signed out) doesn't break install.
    await Promise.all(SHELL.map(async url => {
      try {
        const res = await fetch(url, { credentials: 'same-origin' });
        if (res.ok && !res.redirected) await cache.put(url, res);
      } catch (e) { /* offline during install — fine */ }
    }));
    self.skipWaiting();
  })());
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
  const isShell = url.pathname.startsWith('/field') || SHELL.includes(url.pathname);
  if (!isShell) return;

  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const cached = await cache.match(url.pathname, { ignoreSearch: true });
    const network = fetch(event.request).then(res => {
      // Don't cache a redirect to /login (session ended) over the real screen.
      if (res.ok && !res.redirected) cache.put(url.pathname, res.clone());
      return res;
    }).catch(() => null);
    if (cached) { event.waitUntil(network); return cached; }
    return (await network) || new Response('<h1>Offline</h1><p>Open the app once with signal so it can save itself on this phone.</p>',
      { headers: { 'Content-Type': 'text/html' } });
  })());
});
