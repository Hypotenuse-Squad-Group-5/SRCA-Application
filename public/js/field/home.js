/* B2 — Field home: sync summary + "Needs attention" list so workers can
   manage their own work. Returned/approved items only change when the
   phone syncs, so they're labelled "as of last sync". */
(function () {
  const { esc, statusBadge, fmtDate, fmtTime, TYPE_LABEL } = window.FieldApp;
  const DB = window.FieldDB;

  async function render() {
    const entries = await DB.all('entries');
    const meta = await DB.getMeta('bootstrap');
    const projects = Object.fromEntries(((meta && meta.projects) || []).map(p => [p.project_id, p]));
    const last = await DB.getMeta('lastSync');
    const name = e => esc((projects[e.project_id] || {}).name || 'Entry');

    const onPhone = entries.filter(e => e.status === 'on_phone' || e.status === 'uploading');
    document.getElementById('sync-summary').innerHTML =
      `<p><strong>${onPhone.length}</strong> ${onPhone.length === 1 ? 'entry' : 'entries'} saved on phone, waiting to upload.</p>
       <p class="small muted">Last synced: ${esc(fmtTime(last))}. Uploads start by themselves when there is signal.</p>`;
    document.getElementById('attn-asof').textContent = 'Office updates shown as of last sync (' + fmtTime(last) + ').';

    // Drafts, with photos still needing consent
    const drafts = entries.filter(e => e.status === 'draft');
    const draftItems = await Promise.all(drafts.map(async e => {
      const photos = await DB.photosFor(e.client_uuid);
      const need = photos.filter(p => p.consent === 'needs_consent').length;
      return item(`/field/new?id=${e.client_uuid}`, name(e), `${TYPE_LABEL[e.entry_type] || 'Not finished'} · ${fmtDate(e.entry_date)}`,
        statusBadge('draft') + (need ? ` <span class="badge badge-warn"><span aria-hidden="true">!</span> ${need} photo${need > 1 ? 's' : ''} need consent</span>` : ''));
    }));
    const conflicts = entries.filter(e => e.status === 'conflict')
      .map(e => item(`/field/conflict?id=${e.client_uuid}`, name(e), 'Changed in the office too — choose a version', statusBadge('conflict')));
    const waiting = onPhone.map(e => item(`/field/entries#${e.client_uuid}`, name(e), `${TYPE_LABEL[e.entry_type]} · ${fmtDate(e.entry_date)}`, statusBadge(e.status)));
    const returned = entries.filter(e => e.status === 'needs_changes')
      .map(e => item(`/field/new?id=${e.client_uuid}`, name(e), `Office says: “${esc(e.review_reason || 'Please check this entry')}”`, statusBadge('needs_changes')));
    const live = entries.filter(e => e.status === 'approved' && e.updated_at && (Date.now() - new Date(e.updated_at)) < 14 * 864e5)
      .map(e => item(`/field/entries#${e.client_uuid}`, name(e), 'Your report is live', statusBadge('approved')));

    const groups = [
      ['Choose a version', conflicts], ['Drafts not finished', draftItems], ['Saved on phone, not uploaded yet', waiting],
      ['Returned by the office', returned], ['Recently approved', live],
    ].filter(g => g[1].length);
    document.getElementById('attention').innerHTML = groups.length
      ? groups.map(([h, list]) => `<h3 class="attn-group">${h}</h3><ul class="entry-list">${list.join('')}</ul>`).join('')
      : '<div class="card empty"><p><strong>All clear.</strong> Nothing needs your attention.</p></div>';

    const pct = await window.FieldApp.storageWarning();
    document.getElementById('storage-warning').innerHTML = pct
      ? `<div class="alert alert-warn" role="alert"><strong>Phone storage is ${pct}% full.</strong> Connect to upload your entries so photos can be cleared from the phone.</div>` : '';
  }

  function item(href, title, sub, badge) {
    return `<li><a class="entry-item" href="${href}"><span class="entry-main"><strong>${title}</strong><span class="small muted">${sub}</span></span><span class="entry-badge">${badge}</span></a></li>`;
  }

  document.addEventListener('field:changed', render);
  document.addEventListener('DOMContentLoaded', () => {
    render();
    document.getElementById('sync-now').addEventListener('click', () => window.FieldApp.sync());
  });
})();
