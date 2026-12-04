/* Field app core. Loaded on every field screen. Responsibilities:

   IDENTITY (shared phones)
   - Who is signed in comes ONLY from the server (/api/field/bootstrap) and is
     stored on the phone as meta.currentUser. Every entry is tagged with its
     owner; a worker only sees and uploads their own entries.
   - Sign-out locks the app on the phone immediately (works with no signal) and
     clears the server session as soon as there is signal.

   SYNC (saves battery and data)
   - No timers and no background tasks. Sync runs when: a screen opens (only if
     something is waiting or the last sync is old), signal returns, an entry is
     submitted, or the worker taps "Upload now".
   - Upload setting: auto | wifi | manual (meta.uploadMode).
   - Pushes my entries saved on the phone, then their photos one at a time,
     then pulls project list + review status of my entries ("as of last sync").

   PHONE
   - Asks Android to protect saved work from automatic storage cleanup.
   - Offers "Install SR&C Field" and handles app updates (applied on next open). */
(function () {
  const DB = window.FieldDB;
  const REFRESH_AFTER_MS = 60 * 1000;   // check for office replies on open / return if the last check is older than this
  let syncing = false;

  // ---------- small shared helpers -----------------------------------
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TYPE_LABEL = { visit: 'Visit', people_served: 'People served', business_metrics: 'Business metrics', story: 'Story' };
  // Every status has a WORD and a symbol, never color alone.
  const STATUS = {
    draft:         { label: 'Draft',          cls: 'badge',            icon: '✎' },
    on_phone:      { label: 'On phone',       cls: 'badge badge-warn', icon: '▣' },
    uploading:     { label: 'Uploading',      cls: 'badge badge-info', icon: '↑' },
    pending:       { label: 'Pending review', cls: 'badge badge-info', icon: '◷' },
    approved:      { label: 'Approved',       cls: 'badge badge-ok',   icon: '✓' },
    needs_changes: { label: 'Needs changes',  cls: 'badge badge-bad',  icon: '!' },
    // Rejected work is shown calmly: it usually means "already reported", not "you did it wrong".
    rejected:      { label: 'Not counted',    cls: 'badge',            icon: '–' },
    conflict:      { label: 'Choose version', cls: 'badge badge-bad',  icon: '⇄' },
    withdrawn:     { label: 'Withdrawn',      cls: 'badge',            icon: '↩' },
  };
  const UNFINISHED = ['draft', 'on_phone', 'uploading', 'conflict'];
  const statusBadge = s => { const x = STATUS[s] || STATUS.draft; return `<span class="${x.cls}"><span aria-hidden="true">${x.icon}</span> ${x.label}</span>`; };
  const fmtDate = d => d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '';
  const fmtTime = d => d ? new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'never';
  const signedOutError = () => Object.assign(new Error('signed_out'), { signedOut: true });
  const goLogin = () => location.replace('/field/login');

  // ---------- identity -------------------------------------------------
  const me = () => DB.getMeta('currentUser');
  async function myEntries() {
    const u = await me();
    return u ? (await DB.all('entries')).filter(e => e.owner_id === u.user_id) : [];
  }
  // Shared phones (security review M5): when someone signs out, or a different
  // person signs in, delete the work that's already safely on the server
  // (pending, approved, sent back, not counted) — it comes back from the
  // server when its owner signs in again. Unfinished work (drafts, waiting to
  // upload, conflicts) is NEVER deleted: it exists only on this phone.
  async function purgeFinished(keepOwnerId) {
    for (const e of await DB.all('entries')) {
      if (e.owner_id === keepOwnerId || UNFINISHED.includes(e.status)) continue;
      for (const ph of await DB.photosFor(e.client_uuid)) await DB.del('photos', ph.client_uuid);
      await DB.del('entries', e.client_uuid);
    }
  }
  async function setIdentity(user) {
    const u = { user_id: user.user_id, full_name: user.full_name, base_location: user.base_location };
    await purgeFinished(u.user_id);               // another person's finished work leaves the phone
    await DB.setMeta('currentUser', u);
    await DB.setMeta('locked', false);
    // Entries saved before owner-tagging existed belong to whoever signs in first after the update.
    for (const e of await DB.all('entries')) {
      if (e.owner_id == null) { e.owner_id = u.user_id; e.owner_name = u.full_name; await DB.put('entries', e); }
    }
    return u;
  }
  async function csrfToken() { const b = await DB.getMeta('bootstrap'); return (b && b.csrf) || ''; }

  // ---------- upload setting (data cost control) ----------------------
  const uploadMode = async () => (await DB.getMeta('uploadMode')) || 'auto';
  function onWifi() {
    const c = navigator.connection;
    if (!c || !c.type) return null;            // this phone/browser can't tell us
    return ['wifi', 'ethernet'].includes(c.type);
  }
  async function blockedReason(force) {
    if (!navigator.onLine) return 'offline';
    if (force) return null;
    const m = await uploadMode();
    if (m === 'manual') return 'manual';
    if (m === 'wifi' && onWifi() !== true) return 'wifi';
    return null;
  }

  // ---------- badge -----------------------------------------------------
  async function renderBadge(state) {
    const el = document.getElementById('sync-badge');
    if (!el) return;
    const mine = await myEntries();
    const waiting = mine.filter(e => e.status === 'on_phone' || e.status === 'uploading').length;
    const conflicts = mine.filter(e => e.status === 'conflict').length;
    const last = await DB.getMeta('lastSync');
    const why = state || await blockedReason(false);
    let main;
    if (why === 'signed_out') main = '<a class="badge badge-bad" href="/field/login"><span aria-hidden="true">!</span> Sign in to upload</a>';
    else if (why === 'offline') main = '<span class="badge badge-warn"><span aria-hidden="true">○</span> Offline</span>';
    else if (syncing || why === 'uploading') main = '<span class="badge badge-info"><span aria-hidden="true">↑</span> Uploading</span>';
    else if (conflicts) main = `<span class="badge badge-bad"><span aria-hidden="true">⇄</span> ${conflicts} to choose</span>`;
    else if (waiting && why === 'manual') main = '<span class="badge badge-warn"><span aria-hidden="true">❚❚</span> Uploads paused</span>';
    else if (waiting && why === 'wifi') main = '<span class="badge badge-warn"><span aria-hidden="true">❚❚</span> Waiting for Wi-Fi</span>';
    else if (waiting) main = '<span class="badge badge-warn"><span aria-hidden="true">▣</span> Waiting</span>';
    else main = '<span class="badge badge-ok"><span aria-hidden="true">✓</span> All synced</span>';
    const count = waiting ? `<span class="sync-count">${waiting} saved on phone</span>` : '';
    // Only show a reason when something is actually waiting and we're not offline or paused on purpose
    // (those states already have their own badge).
    const problem = waiting && !syncing && why !== 'offline' && why !== 'manual' && why !== 'wifi' ? await DB.getMeta('lastProblem') : null;
    el.innerHTML = `${main} ${count}<span class="sync-time">Last synced ${esc(fmtTime(last))}</span>`
      + (problem ? `<span class="sync-problem">${esc(problem)}</span>` : '');
    document.dispatchEvent(new CustomEvent('field:changed'));
  }

  // ---------- why an upload stopped (shown under the badge) -------------
  // A refused upload used to show only "Waiting". Now the phone says why, in
  // plain words, and that the work is still safe on the phone.
  // Builds an Error from a refused upload, keeping the HTTP status and the server's error code
  // (e.g. 503 + 'storage_unavailable') so problemText can explain it in plain words.
  async function httpError(res, what) {
    let code = '';
    try { code = (await res.json()).error || ''; } catch (e) { /* not JSON */ }
    const err = new Error((what === 'photo' ? 'Photo upload failed: ' : 'Upload failed: ') + res.status + (code ? ' ' + code : ''));
    err.httpStatus = res.status; err.code = code; err.what = what;
    return err;
  }
  // Maps the error to one sentence for field staff. Always says the work is safe on the phone,
  // because entries stay in IndexedDB until the office accepts them.
  function problemText(err) {
    const safe = ' Your entries are safe on this phone.';
    if (!err) return '';
    if (err.code === 'storage_unavailable') return 'Couldn\u2019t upload: the office couldn\u2019t store photos right now.' + safe + ' Tell the office if this keeps happening.';
    if (err.httpStatus === 413) return 'Couldn\u2019t upload: a photo is too large for the office.' + safe;
    if (err.httpStatus >= 500) return 'Couldn\u2019t upload: the office server had a problem.' + safe + ' Try again later.';
    if (err.httpStatus >= 400) return 'The office didn\u2019t accept an entry' + (err.code ? ' (' + err.code.replace(/_/g, ' ') + ')' : '') + '.' + safe + ' Tell the office.';
    // fetch() throws a TypeError when it can't reach the server at all (no signal, server down).
    if (err instanceof TypeError) return 'Couldn\u2019t reach the office. Check your signal.' + safe;
    return 'Upload stopped.' + safe + ' Try again later.';
  }

  // ---------- push ------------------------------------------------------
  async function pushEntry(entry, token) {
    const photos = await DB.photosFor(entry.client_uuid);
    const payload = Object.assign({}, entry, { photos_expected: photos.length, base_version: entry.version || null });
    delete payload.photo_ids; delete payload.server_copy;
    const res = await fetch('/api/field/entries/' + entry.client_uuid, {
      method: 'PUT', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'x-csrf-token': token },
      body: JSON.stringify(payload),
    });
    if (res.status === 401) throw signedOutError();
    if (res.status === 403) throw Object.assign(new Error('bad_csrf'), { badCsrf: true });
    if (res.status === 409) {
      const body = await res.json();
      if (body.error === 'withdrawn') {
        entry.status = 'withdrawn';
        entry.withdrawn_at = body.withdrawn_at;
        entry.withdrawal_reason = body.withdrawal_reason;
        await DB.put('entries', entry);
        return false;
      }
      entry.status = 'conflict';
      entry.server_copy = body.server;
      await DB.put('entries', entry);
      return false;
    }
    if (!res.ok) throw await httpError(res, 'entry');
    const body = await res.json();
    entry.entry_id = body.entry_id;
    entry.version = body.version;
    await DB.put('entries', entry);

    for (const ph of photos) {
      if (ph.uploaded) continue;
      const fd = new FormData();
      fd.append('entry_uuid', entry.client_uuid);
      fd.append('consent_status', ph.consent);
      fd.append('people', JSON.stringify(ph.people || []));
      fd.append('consent_date', ph.consent_date || '');
      fd.append('original_bytes', ph.original_bytes || '');
      fd.append('photo', ph.blob, ph.client_uuid + '.jpg');
      const r = await fetch('/api/field/photos/' + ph.client_uuid, {
        method: 'PUT', credentials: 'same-origin', headers: { 'x-csrf-token': token }, body: fd,
      });
      if (r.status === 401) throw signedOutError();
      if (r.status === 403) throw Object.assign(new Error('bad_csrf'), { badCsrf: true });
      if (!r.ok) throw await httpError(r, 'photo');
      ph.uploaded = true;
      ph.blob = null;   // free phone storage; the thumbnail stays for the list
      await DB.put('photos', ph);
    }
    entry.status = 'pending';
    entry.uploaded_at = new Date().toISOString();
    await DB.put('entries', entry);
    return true;
  }

  async function pushQueue(token) {
    const queue = (await myEntries()).filter(e => e.status === 'on_phone' || e.status === 'uploading');
    for (const entry of queue) {
      entry.status = 'uploading';
      await DB.put('entries', entry);
      renderBadge('uploading');
      try { await pushEntry(entry, token); }
      catch (err) {
        entry.status = 'on_phone';   // keep it safe on the phone; try again next time
        await DB.put('entries', entry);
        throw err;
      }
    }
  }

  // ---------- pull (also confirms who is signed in) ---------------------
  // fresh: the one-time code from a sign-in that just happened. The server
  // confirms it (fresh_ok) before this phone switches to that person.
  async function pull(fresh) {
    const res = await fetch('/api/field/bootstrap' + (fresh ? '?fresh=' + encodeURIComponent(fresh) : ''), { credentials: 'same-origin' });
    if (res.status === 401) throw signedOutError();
    if (!res.ok) throw new Error('Refresh failed');
    const data = await res.json();
    if (fresh && !data.fresh_ok) throw Object.assign(new Error('not_a_fresh_sign_in'), { notFresh: true });
    let u = await me();
    if (!u || u.user_id !== data.user.user_id) {
      // The server session belongs to someone else now (new sign-in): switch.
      u = await setIdentity(data.user);
      document.dispatchEvent(new CustomEvent('field:identity'));
    }
    await DB.setMeta('bootstrap', { projects: data.projects, csrf: data.csrf });
    const byId = Object.fromEntries((await DB.all('entries')).map(e => [e.client_uuid, e]));
    for (const s of data.entries) {
      const local = byId[s.client_uuid];
      if (local && local.owner_id !== u.user_id) continue;
      // Never overwrite work the phone hasn't uploaded yet.
      if (local && UNFINISHED.includes(local.status)) continue;
      const merged = Object.assign({}, local || { created_at: s.updated_at, from_server: true }, s, {
        owner_id: u.user_id, owner_name: u.full_name,
        status: s.withdrawn_at ? 'withdrawn' : s.review_status,   // withdrawal and review status come ONLY from the office
      });
      await DB.put('entries', merged);
    }
    await DB.setMeta('lastSync', data.serverTime);
    return u;
  }

  // ---------- sync --------------------------------------------------------
  async function sync(opts = {}) {
    if (syncing) return;
    if (!(await me()) || await DB.getMeta('locked')) return;
    const blocked = await blockedReason(opts.force);
    if (blocked) { renderBadge(blocked); return; }
    syncing = true;
    renderBadge('uploading');
    let state;
    try {
      try {
        await pushQueue(await csrfToken());
      } catch (err) {
        // A screen opened from the offline copy may hold an old security token.
        // Refresh it from the server and try once more.
        if (!err.badCsrf) throw err;
        await pull();
        await pushQueue(await csrfToken());
      }
      await pull();
      // A full successful sync clears the old reason.
      await DB.setMeta('lastProblem', null);
    } catch (err) {
      if (err.signedOut) state = 'signed_out';
      // Saved in IndexedDB (not just memory) so the reason is still shown after the app is reopened.
      else await DB.setMeta('lastProblem', problemText(err)).catch(() => {});
      console.warn('Sync paused:', err.message);
    } finally {
      syncing = false;
      renderBadge(state);
    }
  }

  // ---------- sign out (works offline) -----------------------------------
  // Finish a sign-out on the server once there's signal. It only ever signs out
  // the person who asked (meta.pendingServerLogout = their user_id), never
  // whoever happens to be signed in now.
  async function serverLogout() {
    const who = await DB.getMeta('pendingServerLogout');
    if (!who) return;
    try {
      const b = await fetch('/api/field/bootstrap', { credentials: 'same-origin' });
      if (b.status === 401) { await DB.setMeta('pendingServerLogout', null); return; }   // already signed out
      if (!b.ok) return;
      const data = await b.json();
      if (data.user.user_id !== who) { await DB.setMeta('pendingServerLogout', null); return; }   // someone else signed in since
      const r = await fetch('/field/logout', { method: 'POST', credentials: 'same-origin', headers: { 'x-csrf-token': data.csrf, Accept: 'application/json' } });
      if (r.ok || r.status === 401) await DB.setMeta('pendingServerLogout', null);
    } catch (e) { /* no signal: try again next time the app opens with signal */ }
  }
  async function logout() {
    const u = await me();
    await DB.setMeta('locked', true);                // phone is locked right now, signal or not
    await DB.setMeta('pendingServerLogout', u ? u.user_id : null);
    await DB.setMeta('currentUser', null);
    await DB.setMeta('bootstrap', null);             // project list & token belong to the session
    await purgeFinished(null);                       // finished work is on the server; only unfinished stays
    if (navigator.onLine) await serverLogout();
    location.replace('/field/login?signedout=1');
  }

  // ---------- phone storage, install, updates ------------------------------
  async function protectStorage() {
    if (!navigator.storage || !navigator.storage.persist) return null;
    if (await navigator.storage.persisted()) return true;
    return navigator.storage.persist();              // Android Chrome grants this for installed apps / engaged sites
  }
  async function storageWarning() {
    if (!navigator.storage || !navigator.storage.estimate) return null;
    const { usage, quota } = await navigator.storage.estimate();
    return quota && usage / quota > 0.8 ? Math.round((usage / quota) * 100) : null;
  }
  const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();                               // we show our own "Install SR&C Field" button instead
    FieldApp.installPrompt = e;
    document.dispatchEvent(new CustomEvent('field:installable'));
  });
  async function install() {
    const p = FieldApp.installPrompt;
    if (!p) return false;
    p.prompt();
    const { outcome } = await p.userChoice;
    FieldApp.installPrompt = null;
    return outcome === 'accepted';
  }

  function showUpdate(reg) {
    const el = document.getElementById('update-banner');
    if (!el) return;
    const midEntry = location.pathname === '/field/new';
    el.innerHTML = `<p><strong>App update ready.</strong> It turns on the next time you open the app.</p>
      ${midEntry ? '' : '<button type="button" class="btn btn-sm" id="apply-update">Restart now</button>'}`;
    el.hidden = false;
    const btn = document.getElementById('apply-update');
    if (btn) btn.addEventListener('click', () => {
      navigator.serviceWorker.addEventListener('controllerchange', () => location.reload());
      reg.waiting.postMessage('SKIP_WAITING');
    });
  }
  function registerWorker() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/field' }).then(reg => {
      if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdate(reg); });
      });
    }).catch(err => console.warn('SW not registered', err));
  }

  // ---------- start-up -------------------------------------------------------
  async function init() {
    registerWorker();
    protectStorage();
    const params = new URLSearchParams(location.search);
    const fresh = params.get('fresh');
    if (fresh) {
      // "Someone just signed in" — but only believe it if the server confirms
      // the one-time code (security review H2). Typing /field?fresh=... by hand,
      // or reloading this address, does NOT unlock the phone.
      params.delete('fresh');
      history.replaceState(null, '', location.pathname + (params.toString() ? '?' + params : ''));
      try {
        await pull(fresh);
        await DB.setMeta('pendingServerLogout', null);   // that new sign-in replaced any older session
      } catch (err) {
        if (err.notFresh && navigator.onLine) await serverLogout();   // finish any sign-out still waiting
        goLogin(); return new Promise(() => {});
      }
    } else {
      if (navigator.onLine) await serverLogout();
      if (await DB.getMeta('locked')) { goLogin(); return new Promise(() => {}); }   // signed out on this phone: never show anyone's work
    }
    let u = await me();
    if (!u) {
      if (!navigator.onLine) { goLogin(); return new Promise(() => {}); }
      try { u = await pull(); } catch (err) { goLogin(); return new Promise(() => {}); }
    }
    // Now that we're signed in (and possibly online), make sure every field
    // screen is saved on the phone — not just the ones opened so far.
    if (navigator.onLine && navigator.serviceWorker) {
      navigator.serviceWorker.ready.then(reg => reg.active && reg.active.postMessage('SAVE_MISSING')).catch(() => {});
    }
    document.querySelectorAll('[data-me-name]').forEach(el => { el.textContent = u.full_name; });
    document.querySelectorAll('[data-me-first]').forEach(el => { el.textContent = u.full_name.split(' ')[0]; });
    document.querySelectorAll('[data-me-base]').forEach(el => { el.textContent = u.base_location || ''; });
    await renderBadge();

    // Battery & data: no timers. Sync on open only if something is waiting or the last sync is old.
    const waiting = (await myEntries()).some(e => e.status === 'on_phone' || e.status === 'uploading');
    const last = await DB.getMeta('lastSync');
    if (waiting || !last || Date.now() - new Date(last) > REFRESH_AFTER_MS) sync();
    return u;
  }

  window.FieldApp = {
    sync, renderBadge, esc, statusBadge, STATUS, UNFINISHED, TYPE_LABEL, fmtDate, fmtTime, storageWarning,
    me, myEntries, logout, uploadMode, onWifi, blockedReason, protectStorage, isInstalled, install, installPrompt: null,
  };
  window.addEventListener('online', () => sync());
  // An installed app often stays open in the background, so "opening" it just
  // brings it back to the front without reloading. Check for office replies
  // (sent back, approved) then too, so a sent-back entry shows up right away.
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || !navigator.onLine) return;
    try {
      await FieldApp.ready;
      const last = await DB.getMeta('lastSync');
      if (!last || Date.now() - new Date(last) > REFRESH_AFTER_MS) sync();
    } catch (e) { /* not signed in */ }
  });
  window.addEventListener('offline', () => renderBadge());
  if (navigator.connection && navigator.connection.addEventListener) navigator.connection.addEventListener('change', () => sync());
  // Every screen waits for this before showing anything personal.
  FieldApp.ready = init();
})();
