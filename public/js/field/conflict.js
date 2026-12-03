/* B7 — Conflict. "Keep mine" re-sends my version on top of the office's
   newer version (so the server accepts it). "Keep office version" replaces
   what's on the phone. The admin's edit is also kept in the audit log. */
(function () {
  const DB = window.FieldDB;
  const { esc, fmtDate, fmtTime, TYPE_LABEL } = window.FieldApp;
  const $ = id => document.getElementById(id);
  const FIELDS = [['entry_type', 'Type', v => TYPE_LABEL[v] || v], ['entry_date', 'Date', fmtDate], ['people_served', 'People served'],
    ['employees', 'Employees'], ['hours_worked', 'Hours worked'], ['monthly_revenue', 'Money earned (SBD)'], ['story_text', 'Story'], ['note', 'Note']];

  async function render() {
    const id = new URLSearchParams(location.search).get('id');
    const u = await FieldApp.me();
    const mine = id && await DB.get('entries', id);
    if (!mine || mine.owner_id !== u.user_id || mine.status !== 'conflict' || !mine.server_copy) {
      $('conflict').innerHTML = '<div class="card"><p>Nothing to choose here.</p><a class="btn" href="/field/entries">My entries</a></div>';
      return;
    }
    const office = mine.server_copy;
    if (['approved', 'rejected'].includes(office.review_status)) {
      $('conflict').innerHTML = `<div class="alert alert-warn"><p>The office already <strong>${office.review_status === 'approved' ? 'approved' : 'rejected'}</strong> this entry, so it can't be changed from the phone. Your version is kept below — make a new entry if something is missing.</p></div>` + table(mine, office) +
        '<button type="button" class="btn btn-block" id="keep-office">OK, use the office version</button>';
    } else {
      $('conflict').innerHTML = table(mine, office) + `
        <div class="stack">
          <button type="button" class="btn btn-lg btn-block" id="keep-mine">Keep my version</button>
          <button type="button" class="btn btn-lg btn-block btn-secondary" id="keep-office">Keep office version</button>
        </div>`;
      $('keep-mine').addEventListener('click', async () => {
        mine.version = office.version;          // build on top of the office version
        mine.edit_id = DB.uuid();
        mine.status = 'on_phone';
        delete mine.server_copy;
        await DB.put('entries', mine);
        window.FieldApp.sync();
        location.href = '/field/entries#' + mine.client_uuid;
      });
    }
    $('keep-office').addEventListener('click', async () => {
      // A locked entry (already approved/rejected) is simply replaced locally.
      // For a normal conflict, record the worker's choice before replacing it.
      if (!['approved', 'rejected'].includes(office.review_status)) {
        const meta = await DB.getMeta('bootstrap');
        const token = (meta && meta.csrf) || (document.querySelector('meta[name=csrf-token]') || {}).content || '';
        const response = await fetch('/api/field/entries/' + mine.client_uuid + '/conflict/resolve', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'x-csrf-token': token },
        });
        if (!response.ok) {
          alert('We could not record your choice yet. Please try again when you have a connection.');
          return;
        }
      }
      const replaced = Object.assign({}, mine, office, { status: office.review_status });
      delete replaced.server_copy;
      await DB.put('entries', replaced);
      location.href = '/field/entries#' + mine.client_uuid;
    });
  }

  function table(mine, office) {
    const rows = FIELDS.map(([k, label, f]) => {
      const a = mine[k] == null || mine[k] === '' ? '—' : (f ? f(mine[k]) : mine[k]);
      const b = office[k] == null || office[k] === '' ? '—' : (f ? f(office[k]) : office[k]);
      if (String(a) === String(b) && a === '—') return '';
      const diff = String(a) !== String(b);
      return `<tr class="${diff ? 'diff' : ''}"><th scope="row">${label}${diff ? ' <span class="badge badge-warn">Different</span>' : ''}</th><td data-no-translate>${esc(a)}</td><td data-no-translate>${esc(b)}</td></tr>`;
    }).join('');
    return `<div class="table-wrap"><table class="conflict-table"><thead><tr><th scope="col">Field</th><th scope="col">On your phone</th>
      <th scope="col">In the office${office.changed_by ? ' (<span data-no-translate>' + esc(office.changed_by) + '</span>)' : ''}<br><span class="small muted">${esc(fmtTime(office.updated_at))}</span></th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  FieldApp.ready.then(render);
})();
