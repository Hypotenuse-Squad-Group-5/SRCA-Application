/* B2 — Field home: sync summary, "Needs attention" (MY work only), an install
   card, and on shared phones a counts-only table of other people's
   unfinished work saved on this phone. */
(function () {
  const { esc, statusBadge, fmtDate, fmtTime, TYPE_LABEL, UNFINISHED } = window.FieldApp;
  const DB = window.FieldDB;
  const $ = id => document.getElementById(id);

  async function render() {
    const u = await FieldApp.me();
    if (!u) return;
    const all = await DB.all('entries');
    const entries = all.filter(e => e.owner_id === u.user_id);
    const meta = await DB.getMeta('bootstrap');
    const projects = Object.fromEntries(((meta && meta.projects) || []).map(p => [p.project_id, p]));
    const last = await DB.getMeta('lastSync');
    const name = e => esc((projects[e.project_id] || {}).name || 'Entry');

    // Sync card
    const onPhone = entries.filter(e => e.status === 'on_phone' || e.status === 'uploading');
    const blocked = await FieldApp.blockedReason(false);
    const why = { manual: 'Uploads are paused until you tap “Upload now”.', wifi: 'Waiting for Wi-Fi before uploading.', offline: 'Uploads start by themselves when there is signal.' }[blocked]
      || 'Uploads start by themselves when there is signal.';
    $('sync-summary').innerHTML =
      `<p><strong>${onPhone.length}</strong> ${onPhone.length === 1 ? 'entry' : 'entries'} saved on phone, waiting to upload.</p>
       <p class="small muted">Last synced: ${esc(fmtTime(last))}. ${why}</p>`;
    $('sync-now').disabled = !navigator.onLine;
    $('sync-now').textContent = navigator.onLine ? 'Upload now' : 'Upload now (no signal)';
    $('attn-asof').textContent = 'Office updates shown as of last sync (' + fmtTime(last) + ').';

    // Needs attention
    const drafts = await Promise.all(entries.filter(e => e.status === 'draft').map(async e => {
      const need = (await DB.photosFor(e.client_uuid)).filter(p => p.consent === 'needs_consent').length;
      return item(`/field/new?id=${e.client_uuid}`, name(e), `${TYPE_LABEL[e.entry_type] || 'Not finished'} · ${fmtDate(e.entry_date)}`,
        statusBadge('draft') + (need ? ` <span class="badge badge-warn"><span aria-hidden="true">!</span> ${need} photo${need > 1 ? 's' : ''} need consent</span>` : ''));
    }));
    const conflicts = entries.filter(e => e.status === 'conflict')
      .map(e => item(`/field/conflict?id=${e.client_uuid}`, name(e), 'Changed in the office too — choose a version', statusBadge('conflict')));
    const waiting = onPhone.map(e => item(`/field/entries#${e.client_uuid}`, name(e), `${TYPE_LABEL[e.entry_type]} · ${fmtDate(e.entry_date)}`, statusBadge(e.status)));
    const returned = entries.filter(e => e.status === 'needs_changes')
      .map(e => item(`/field/new?id=${e.client_uuid}`, name(e), `Office says: “<span data-no-translate>${esc(e.review_reason || 'Please check this entry')}</span>”`, statusBadge('needs_changes')));
    // Rejected ("Not counted") — shown until the worker taps "Got it" on My entries.
    const notCounted = entries.filter(e => e.status === 'rejected' && e.rejection_seen !== e.reviewed_at)
      .map(e => item(`/field/entries#${e.client_uuid}`, name(e), `Nothing you need to do. ${esc(e.review_reason || '')}`, statusBadge('rejected')));
    const live = entries.filter(e => e.status === 'approved' && e.updated_at && (Date.now() - new Date(e.updated_at)) < 14 * 864e5)
      .map(e => item(`/field/entries#${e.client_uuid}`, name(e), 'Your report is live', statusBadge('approved')));
    const groups = [
      ['Choose a version', conflicts], ['Drafts not finished', drafts], ['Saved on phone, not uploaded yet', waiting],
      ['Returned by the office', returned], ['Not counted (no action needed)', notCounted], ['Recently approved', live],
    ].filter(g => g[1].length);
    $('attention').innerHTML = groups.length
      ? groups.map(([h, list]) => `<h3 class="attn-group">${h}</h3><ul class="entry-list">${list.join('')}</ul>`).join('')
      : '<div class="card empty"><p><strong>All clear.</strong> Nothing needs your attention.</p></div>';

    // Other people's unfinished work on this phone — counts only, never content.
    const owners = {};
    all.filter(e => e.owner_id != null && e.owner_id !== u.user_id && UNFINISHED.includes(e.status)).forEach(e => {
      const o = owners[e.owner_id] = owners[e.owner_id] || { name: e.owner_name || 'Another account', drafts: 0, waiting: 0, oldest: null };
      if (e.status === 'draft') o.drafts++; else o.waiting++;
      const d = e.created_at || e.entry_date;
      if (d && (!o.oldest || d < o.oldest)) o.oldest = d;
    });
    const rows = Object.values(owners);
    $('others').hidden = !rows.length;
    $('others-body').innerHTML = rows.map(o => `<tr><td data-no-translate>${esc(o.name)}</td><td>${o.drafts}</td><td>${o.waiting}</td><td>${esc(fmtDate(o.oldest))}</td></tr>`).join('');

    const pct = await FieldApp.storageWarning();
    $('storage-warning').innerHTML = pct
      ? `<div class="alert alert-warn" role="alert"><strong>Phone storage is ${pct}% full.</strong> Upload your entries so photos can be cleared from the phone.</div>` : '';
    renderInstall();
  }

  function renderInstall() {
    const show = FieldApp.installPrompt && !FieldApp.isInstalled() && !localStorage.getItem('srandc-install-dismissed');
    $('install-card').innerHTML = show ? `<div class="card install-card">
        <p><strong>Install SR&amp;C Field on this phone</strong><br><span class="small">Opens straight to your reports and works with no signal.</span></p>
        <div class="row"><button type="button" class="btn btn-sm" id="install-btn">Install</button><button type="button" class="btn btn-ghost btn-sm" id="install-later">Not now</button></div></div>` : '';
    if (!show) return;
    $('install-btn').addEventListener('click', async () => { await FieldApp.install(); renderInstall(); });
    $('install-later').addEventListener('click', () => { try { localStorage.setItem('srandc-install-dismissed', '1'); } catch (e) { /* ignore */ } renderInstall(); });
  }

  function item(href, title, sub, badge) {
    return `<li><a class="entry-item" href="${href}"><span class="entry-main"><strong data-no-translate>${title}</strong><span class="small muted">${sub}</span></span><span class="entry-badge">${badge}</span></a></li>`;
  }

  FieldApp.ready.then(() => {
    render();
    document.addEventListener('field:changed', render);
    document.addEventListener('field:installable', renderInstall);
    window.addEventListener('online', render);
    window.addEventListener('offline', render);
    // "Upload now" ignores the Wi-Fi / manual setting once — the worker chose to spend the data.
    $('sync-now').addEventListener('click', () => FieldApp.sync({ force: true }));
  });
})();
