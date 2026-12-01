/* Sync engine + header sync badge. Loaded on every field screen.
   - Pushes entries saved on the phone (status 'on_phone'), then their
     photos one at a time (an interrupted upload resumes at the next photo).
   - Pulls the latest project list and the review status of my entries
     ("as of last sync" — there are no push notifications, decision 9).
   - Runs on page load, when the connection returns, and every 60 s. */
(function () {
  const DB = window.FieldDB;
  let syncing = false;

  // ---------- small shared helpers (used by every field screen) -------
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TYPE_LABEL = { visit: 'Visit', people_served: 'People served', business_metrics: 'Business metrics', story: 'Story' };
  // Every status has a WORD and a symbol, never color alone.
  const STATUS = {
    draft:         { label: 'Draft',          cls: 'badge',          icon: '✎' },
    on_phone:      { label: 'On phone',       cls: 'badge badge-warn', icon: '▣' },
    uploading:     { label: 'Uploading',      cls: 'badge badge-info', icon: '↑' },
    pending:       { label: 'Pending review', cls: 'badge badge-info', icon: '◷' },
    approved:      { label: 'Approved',       cls: 'badge badge-ok',  icon: '✓' },
    needs_changes: { label: 'Needs changes',  cls: 'badge badge-bad', icon: '!' },
    rejected:      { label: 'Rejected',       cls: 'badge badge-bad', icon: '✕' },
    conflict:      { label: 'Choose version', cls: 'badge badge-bad', icon: '⇄' },
  };
  const statusBadge = s => { const x = STATUS[s] || STATUS.draft; return `<span class="${x.cls}"><span aria-hidden="true">${x.icon}</span> ${x.label}</span>`; };
  const fmtDate = d => d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '';
  const fmtTime = d => d ? new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'never';

  function csrfToken(meta) {
    return (meta && meta.csrf) || (document.querySelector('meta[name=csrf-token]') || {}).content || '';
  }

  // ---------- badge ---------------------------------------------------
  async function renderBadge(state) {
    const el = document.getElementById('sync-badge');
    if (!el) return;
    const entries = await DB.all('entries');
    const waiting = entries.filter(e => e.status === 'on_phone' || e.status === 'uploading').length;
    const last = await DB.getMeta('lastSync');
    const conflicts = entries.filter(e => e.status === 'conflict').length;
    let main;
    if (state === 'signed_out') main = '<span class="badge badge-bad"><span aria-hidden="true">!</span> Sign in to upload</span>';
    else if (!navigator.onLine) main = '<span class="badge badge-warn"><span aria-hidden="true">○</span> Offline</span>';
    else if (syncing || state === 'uploading') main = '<span class="badge badge-info"><span aria-hidden="true">↑</span> Uploading</span>';
    else if (conflicts) main = `<span class="badge badge-bad"><span aria-hidden="true">⇄</span> ${conflicts} to choose</span>`;
    else if (waiting) main = '<span class="badge badge-warn"><span aria-hidden="true">▣</span> Waiting</span>';
    else main = '<span class="badge badge-ok"><span aria-hidden="true">✓</span> All synced</span>';
    const count = waiting ? `<span class="sync-count">${waiting} saved on phone</span>` : '';
    el.innerHTML = `${main} ${count}<span class="sync-time">Last synced ${esc(fmtTime(last))}</span>`;
    document.dispatchEvent(new CustomEvent('field:changed'));
  }

  // ---------- push ----------------------------------------------------
  async function pushEntry(entry, token) {
    const photos = await DB.photosFor(entry.client_uuid);
    const payload = Object.assign({}, entry, { photos_expected: photos.length, base_version: entry.version || null });
    delete payload.photo_ids; delete payload.server_copy;
    const res = await fetch('/api/field/entries/' + entry.client_uuid, {
      method: 'PUT', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'x-csrf-token': token },
      body: JSON.stringify(payload),
    });
    if (res.status === 401) throw Object.assign(new Error('signed_out'), { signedOut: true });
    if (res.status === 403) throw Object.assign(new Error('bad_csrf'), { badCsrf: true });
    if (res.status === 409) {
      const body = await res.json();
      entry.status = 'conflict';
      entry.server_copy = body.server;
      await DB.put('entries', entry);
      return false;
    }
    if (!res.ok) throw new Error('Upload failed: ' + res.status);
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
      if (r.status === 401) throw Object.assign(new Error('signed_out'), { signedOut: true });
      if (r.status === 403) throw Object.assign(new Error('bad_csrf'), { badCsrf: true });
      if (!r.ok) throw new Error('Photo upload failed: ' + r.status);
      ph.uploaded = true;
      ph.blob = null;   // free phone storage; the thumbnail stays for the list
      await DB.put('photos', ph);
    }
    entry.status = 'pending';
    entry.uploaded_at = new Date().toISOString();
    await DB.put('entries', entry);
    return true;
  }

  // ---------- pull ----------------------------------------------------
  async function pull() {
    const res = await fetch('/api/field/bootstrap', { credentials: 'same-origin' });
    if (res.status === 401) throw Object.assign(new Error('signed_out'), { signedOut: true });
    if (!res.ok) throw new Error('Refresh failed');
    const data = await res.json();
    await DB.setMeta('bootstrap', { user: data.user, projects: data.projects, csrf: data.csrf });
    const local = await DB.all('entries');
    const byId = Object.fromEntries(local.map(e => [e.client_uuid, e]));
    for (const s of data.entries) {
      const mine = byId[s.client_uuid];
      // Never overwrite work the phone hasn't uploaded yet.
      if (mine && ['draft', 'on_phone', 'uploading', 'conflict'].includes(mine.status)) continue;
      const merged = Object.assign({}, mine || { created_at: s.updated_at, from_server: true }, s, {
        status: s.review_status,   // review status comes ONLY from the office (decision 7)
        entry_date: s.entry_date,
      });
      if (mine && mine.status === 'pending' && s.review_status === 'approved') merged.just_approved = true;
      await DB.put('entries', merged);
    }
    await DB.setMeta('lastSync', data.serverTime);
  }

  async function pushQueue(token) {
    const queue = (await DB.all('entries')).filter(e => e.status === 'on_phone' || e.status === 'uploading');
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

  async function sync() {
    if (syncing || !navigator.onLine) { renderBadge(); return; }
    syncing = true;
    renderBadge('uploading');
    let state;
    try {
      try {
        await pushQueue(csrfToken(await DB.getMeta('bootstrap')));
      } catch (err) {
        // The page may have been opened from the offline cache with an old
        // security token. Refresh it from the server and try once more.
        if (!err.badCsrf) throw err;
        await pull();
        await pushQueue(csrfToken(await DB.getMeta('bootstrap')));
      }
      await pull();
    } catch (err) {
      if (err.signedOut) state = 'signed_out';
      console.warn('Sync paused:', err.message);
    } finally {
      syncing = false;
      renderBadge(state);
    }
  }

  async function storageWarning() {
    if (!navigator.storage || !navigator.storage.estimate) return null;
    const { usage, quota } = await navigator.storage.estimate();
    return quota && usage / quota > 0.8 ? Math.round((usage / quota) * 100) : null;
  }

  window.FieldApp = { sync, renderBadge, esc, statusBadge, STATUS, TYPE_LABEL, fmtDate, fmtTime, storageWarning };

  // ---------- start ---------------------------------------------------
  window.addEventListener('online', sync);
  window.addEventListener('offline', () => renderBadge());
  document.addEventListener('DOMContentLoaded', () => {
    renderBadge();
    sync();
    setInterval(sync, 60000);
    // Pijin / English toggle: VISUAL PLACEHOLDER ONLY (spec section 2).
    document.querySelectorAll('[data-lang]').forEach(btn => btn.addEventListener('click', e => e.preventDefault()));
  });
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js', { scope: '/field' }).catch(err => console.warn('SW not registered', err));
  }
})();
