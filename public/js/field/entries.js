/* B6 — My entries: the signed-in worker's entries only, filterable by status.
   Drafts, on-phone entries and "Needs changes" entries can be edited; the rest
   are read-only. Other accounts' entries on a shared phone never appear here. */
(function () {
  const DB = window.FieldDB;
  const { esc, statusBadge, fmtDate, fmtTime, TYPE_LABEL } = window.FieldApp;
  const EDITABLE = ['draft', 'on_phone', 'needs_changes'];

  async function render() {
    const filter = document.querySelector('input[name=filter]:checked').value;
    const meta = await DB.getMeta('bootstrap');
    const projects = Object.fromEntries(((meta && meta.projects) || []).map(p => [p.project_id, p]));
    document.getElementById('asof').textContent = 'Office review status as of last sync: ' + fmtTime(await DB.getMeta('lastSync')) + '.';
    let entries = (await FieldApp.myEntries()).sort((a, b) => String(b.entry_date).localeCompare(String(a.entry_date)) || String(b.updated_at).localeCompare(String(a.updated_at)));
    if (filter !== 'all') entries = entries.filter(e => e.status === filter || (filter === 'needs_changes' && e.status === 'conflict'));

    const items = await Promise.all(entries.map(async e => {
      const p = projects[e.project_id] || {};
      const photos = await DB.photosFor(e.client_uuid);
      const photoText = photos.length ? `${photos.length} photo${photos.length > 1 ? 's' : ''}` : (e.photos_received ? `${e.photos_received} photo(s) on server` : '');
      const reason = e.status === 'withdrawn' ? `<p class="reason"><strong>Withdrawn.</strong> ${esc(e.withdrawal_reason || 'This entry was withdrawn and will not count in public results.')}</p>`
        : e.status === 'needs_changes' ? `<p class="reason"><strong>Office says:</strong> <span data-no-translate>${esc(e.review_reason || '')}</span></p>`
        : e.status === 'rejected' ? `<div class="reason reason-calm"><p><strong>Not counted — nothing you need to do.</strong></p>
            ${e.review_reason ? `<p data-no-translate>${esc(e.review_reason)}</p>` : ''}<p class="small muted">Thanks for sending it in. Questions? Ask the office.</p>
            ${e.rejection_seen !== e.reviewed_at ? `<button type="button" class="btn btn-secondary btn-sm" data-seen="${esc(e.client_uuid)}">Got it</button>` : ''}</div>`
        : '';
      const action = e.status === 'conflict' ? `<a class="btn btn-block" href="/field/conflict?id=${e.client_uuid}">Choose a version</a>`
        : e.status === 'needs_changes' ? `<a class="btn btn-block" href="/field/new?id=${e.client_uuid}">Edit and resend</a>`
        : EDITABLE.includes(e.status) ? `<a class="btn btn-secondary btn-block" href="/field/new?id=${e.client_uuid}">Edit</a>` : '';
      const recovery = !e.entry_id && ['draft','on_phone'].includes(e.status)
        ? `<button type="button" class="btn btn-ghost btn-sm" data-delete="${esc(e.client_uuid)}">Delete unsent draft</button>`
        : e.entry_id && ['pending','approved','needs_changes'].includes(e.status)
          ? `<button type="button" class="btn btn-ghost btn-sm" data-withdraw="${esc(e.client_uuid)}">Withdraw entry</button>` : '';
      return `<li id="${e.client_uuid}" class="card entry-card">
        <div class="row-between"><strong data-no-translate>${esc(p.name || 'Entry (no project yet)')}</strong>${statusBadge(e.status)}</div>
        <p class="small muted">${esc(TYPE_LABEL[e.entry_type] || 'Type not chosen')} · ${esc(fmtDate(e.entry_date))}${photoText ? ' · ' + photoText : ''}</p>
        ${e.people_served != null ? `<p class="small">${e.entry_type === 'visit' ? 'People met' : 'People served'}: ${esc(e.people_served)}</p>` : ''}
        ${e.employees != null ? `<p class="small">Employees: ${esc(e.employees)}</p>` : ''}
        ${reason}${action}${recovery}</li>`;
    }));
    document.getElementById('list').innerHTML = items.join('') || '<li class="card empty"><p>No entries here yet.</p></li>';
    if (location.hash) { const el = document.getElementById(location.hash.slice(1)); if (el) el.classList.add('highlight'); }
  }
  // "Got it" on a Not-counted entry: hide it from the home screen's attention list.
  document.addEventListener('click', async ev => {
    const del = ev.target.closest('[data-delete]');
    if (del) {
      if (!confirm('Delete this unsent draft and its saved phone photos? This cannot be undone.')) return;
      const id = del.dataset.delete;
      const photos = await DB.photosFor(id);
      for (const ph of photos) await DB.del('photos', ph.client_uuid);
      await DB.del('entries', id);
      render();
      return;
    }
    const withdraw = ev.target.closest('[data-withdraw]');
    if (withdraw) {
      const reason = prompt('Why are you withdrawing this entry? This note is kept in the office record.');
      if (!reason || reason.trim().length < 5) { alert('Please enter a reason of at least 5 characters.'); return; }
      const boot = await DB.getMeta('bootstrap');
      try {
        const response = await fetch('/api/field/entries/' + withdraw.dataset.withdraw + '/withdraw', {
          method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'x-csrf-token': boot && boot.csrf },
          body: JSON.stringify({ reason: reason.trim() }),
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || 'withdraw_failed');
        const row = await DB.get('entries', withdraw.dataset.withdraw);
        row.status = 'withdrawn'; row.withdrawn_at = body.withdrawn_at; row.withdrawal_reason = body.withdrawal_reason;
        await DB.put('entries', row);
        render();
      } catch (err) { alert('Could not withdraw this entry. Please sync and try again, or contact the office.'); }
      return;
    }
    const btn = ev.target.closest('[data-seen]');
    if (!btn) return;
    const e = await DB.get('entries', btn.dataset.seen);
    if (!e) return;
    e.rejection_seen = e.reviewed_at;
    await DB.put('entries', e);
    render();
  });
  FieldApp.ready.then(() => {
    render();
    document.addEventListener('change', e => { if (e.target.name === 'filter') render(); });
    document.addEventListener('field:changed', render);
  });
})();
