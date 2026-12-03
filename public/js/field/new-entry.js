/* B3 New entry · B4 Photos & consent · B5 Review & submit.
   Rules from the spec this file enforces:
   - Save draft works at every step (and drafts can have unresolved photos).
   - Adding a photo is never blocked; the consent prompt after it can be skipped
     (skipping marks it "Needs consent").
   - Submit is blocked until every photo is "No people", "Consent recorded" or removed.
   - Consent = typed names (+ guardian for a child), never a bare yes/no.
   - Field staff never choose a review status. */
(function () {
  const DB = window.FieldDB;
  const { esc, TYPE_LABEL, fmtDate } = window.FieldApp;
  const $ = id => document.getElementById(id);
  // The phone's LOCAL date. (toISOString() is UTC, which in the Solomon Islands,
  // UTC+11, gives yesterday's date every morning before 11 AM.)
  const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const CONSENT = {
    no_people: '<span class="badge badge-ok"><span aria-hidden="true">✓</span> No people</span>',
    consent_recorded: '<span class="badge badge-ok"><span aria-hidden="true">✓</span> Consent recorded</span>',
    needs_consent: '<span class="badge badge-warn"><span aria-hidden="true">!</span> Needs consent</span>',
  };

  let entry;            // the entry being edited (saved in IndexedDB)
  let photos = [];      // its photos
  let projects = [];
  let step = 1;
  let consentPhoto = null;   // photo currently in the consent panel
  let saved = false;         // has this entry been written to the phone yet?

  // ---------------------------------------------------------------- load
  async function load() {
    const u = await FieldApp.me();
    const meta = await DB.getMeta('bootstrap');
    projects = (meta && meta.projects) || [];
    if (!projects.length) $('no-projects').hidden = false;
    fillProjects();

    const id = new URLSearchParams(location.search).get('id');
    const existing = id ? await DB.get('entries', id) : null;
    if (existing && existing.owner_id !== u.user_id) { location.replace('/field'); return; }   // someone else's work
    if (existing) {
      if (existing.status === 'conflict') { location.replace('/field/conflict?id=' + id); return; }
      if (!['draft', 'on_phone', 'needs_changes'].includes(existing.status)) { location.replace('/field/entries#' + id); return; }
      entry = existing;
      saved = true;
      photos = await DB.photosFor(entry.client_uuid);
      if (entry.status === 'needs_changes') {
        $('returned-banner').innerHTML = `<div class="alert alert-bad" role="alert"><strong>The office sent this back.</strong> “${esc(entry.review_reason || 'Please check this entry.')}” Fix it and submit again.</div>`;
      }
    } else {
      // Tagged with its owner from the very first save (shared phones).
      entry = { client_uuid: DB.uuid(), owner_id: u.user_id, owner_name: u.full_name, status: 'draft', entry_date: today(), created_at: new Date().toISOString(), story_people: [], story_consent_confirmed: false };
    }
    toForm();
    renderPhotos();
    markSaved(null);
    // Reopening a draft: start at the first step that still needs something.
    show(existing ? firstIncomplete() : 1);
    locate();
  }

  function fillProjects() {
    const sel = $('project_id');
    const groups = {};
    projects.forEach(p => (groups[p.pillar_name] = groups[p.pillar_name] || []).push(p));
    Object.entries(groups).forEach(([pillar, list]) => {
      const og = document.createElement('optgroup');
      og.label = pillar;
      list.forEach(p => og.appendChild(new Option(`${p.name} (${p.place_name})`, p.project_id)));
      sel.appendChild(og);
    });
    sel.addEventListener('change', projectInfo);
  }

  // "Last entry: date, by name" — cached offline so staff don't duplicate work.
  function projectInfo() {
    const p = projects.find(x => String(x.project_id) === $('project_id').value);
    $('project-info').hidden = !p;
    if (!p) return;
    $('pillar-name').textContent = p.pillar_name + ' (set by the project)';
    $('last-entry').innerHTML = p.last_entry_date
      ? `<span class="label">Last entry:</span> ${esc(fmtDate(p.last_entry_date))}, by ${esc(p.last_entry_by)}`
      : '<span class="label">Last entry:</span> none yet';
    if (entry.location_source !== 'gps') setProjectLocation();
  }

  // ---------------------------------------------------------- form <-> entry
  const FIELDS = ['project_id', 'entry_date', 'people_served', 'employees', 'hours_worked', 'monthly_revenue', 'story_text', 'note'];
  function toForm() {
    FIELDS.forEach(f => { if (entry[f] != null) $(f).value = entry[f]; });
    const t = document.querySelector(`input[name=entry_type][value="${entry.entry_type}"]`);
    if (t) t.checked = true;
    renderPeople($('story-people'), entry.story_people && entry.story_people.length ? entry.story_people : [{}]);
    $('story-consent-confirm').checked = entry.story_consent_confirmed === true;
    typeChanged();
    projectInfo();
  }
  function fromForm() {
    FIELDS.forEach(f => { entry[f] = $(f).value === '' ? null : $(f).value; });
    entry.project_id = entry.project_id ? Number(entry.project_id) : null;
    const t = document.querySelector('input[name=entry_type]:checked');
    entry.entry_type = t ? t.value : null;
    entry.story_people = readPeople($('story-people'));
    entry.story_consent_confirmed = $('story-consent-confirm').checked;
  }

  function typeChanged() {
    const t = (document.querySelector('input[name=entry_type]:checked') || {}).value;
    document.querySelectorAll('[data-for-type]').forEach(el => { el.hidden = !t || !el.dataset.forType.split(' ').includes(t); });
    $('people-label').innerHTML = t === 'visit' ? 'Number of people met (optional)' : 'New people served since the previous report <span class="req">*</span>';
  }
  document.querySelectorAll('input[name=entry_type]').forEach(r => r.addEventListener('change', typeChanged));

  // ------------------------------------------------------------- location
  // GPS status is always shown in words: Finding GPS… / GPS found / GPS not
  // found / Location is off / No GPS on this phone. In airplane mode the phone
  // can't use Wi-Fi or cell towers, so a first GPS fix can take a minute or more
  // (outdoors) and may never come indoors. We keep listening for up to
  // GPS_WAIT_MS, take the best reading, and never block saving: until GPS is
  // found the entry uses the project's location, and says so.
  const GPS_WAIT_MS = 90 * 1000;
  const GOOD_ENOUGH_M = 50;
  let lastGpsState = 'not_found', gpsWatch = null, gpsTimer = null, gpsTick = null, gpsBest = null, gpsStarted = 0;
  const badge = (cls, text) => `<span class="badge ${cls}"><span aria-hidden="true">⌖</span> ${text}</span>`;
  function setProjectLocation(reason) {
    const p = projects.find(x => x.project_id === Number($('project_id').value));
    entry.location_source = 'project';
    entry.latitude = p ? p.lat : null;
    entry.longitude = p ? p.lng : null;
    if (gpsWatch != null) return;   // still searching: keep showing "Finding GPS…"
    if (reason) lastGpsState = reason;
    showGpsStatus(lastGpsState);
  }
  function showGpsStatus(state, extra) {
    const p = projects.find(x => x.project_id === Number($('project_id').value));
    const fallback = p ? ` Using the project's location for now (${esc(p.place_name)}).` : ' Choose a project to use its location.';
    const html = {
      searching: badge('badge-info', 'Finding GPS…') + ` ${extra || ''}<span class="small muted">This can take a minute outdoors, longer in airplane mode. You can keep working.</span>`,
      found: badge('badge-ok', 'GPS found') + ` ${extra || ''}`,
      not_found: badge('badge-warn', 'GPS not found') + `${fallback} <span class="small muted">Go outside, away from buildings, and tap “Try GPS again”.</span>`,
      denied: badge('badge-bad', 'Location is off for this app') + `${fallback} <span class="small muted">Turn on Location for this app in the phone's settings, then tap “Try GPS again”.</span>`,
      unsupported: badge('badge-warn', 'No GPS on this phone') + fallback,
    }[state];
    $('location-status').innerHTML = html;
    $('location-status').dataset.state = state;
    $('retry-gps').hidden = state === 'searching' || state === 'found';
  }
  function stopGps() {
    if (gpsWatch != null) navigator.geolocation.clearWatch(gpsWatch);
    clearTimeout(gpsTimer); clearInterval(gpsTick);
    gpsWatch = null;
  }
  async function useFix(pos) {
    entry.latitude = +pos.coords.latitude.toFixed(5);
    entry.longitude = +pos.coords.longitude.toFixed(5);
    entry.location_source = 'gps';
    showGpsStatus('found', `±${Math.round(pos.coords.accuracy)} m`);
    // The worker may have saved before GPS arrived: keep the phone's copy up to date.
    if (saved && entry.status === 'draft') { try { await DB.put('entries', entry); } catch (e) { /* next save writes it */ } }
  }
  function locate() {
    if (entry.location_source === 'gps' && entry.latitude) {
      showGpsStatus('found', `${Number(entry.latitude).toFixed(4)}, ${Number(entry.longitude).toFixed(4)}`);
      return;
    }
    if (!navigator.geolocation) return setProjectLocation('unsupported');
    stopGps();
    gpsBest = null;
    gpsStarted = Date.now();
    showGpsStatus('searching', '0 s. ');
    gpsTick = setInterval(() => {
      if (gpsWatch != null && !gpsBest) showGpsStatus('searching', Math.round((Date.now() - gpsStarted) / 1000) + ' s. ');
    }, 5000);
    const finish = state => { stopGps(); if (gpsBest) useFix(gpsBest); else setProjectLocation(state); };
    gpsWatch = navigator.geolocation.watchPosition(pos => {
      if (!gpsBest || pos.coords.accuracy < gpsBest.coords.accuracy) gpsBest = pos;
      useFix(gpsBest);
      if (gpsBest.coords.accuracy <= GOOD_ENOUGH_M) stopGps();
    }, err => {
      if (err.code === 1) return finish('denied');   // permission refused: waiting won't help
      // "Unavailable" or a timeout: keep listening until GPS_WAIT_MS is up.
    }, { enableHighAccuracy: true, maximumAge: 5 * 60 * 1000, timeout: GPS_WAIT_MS });
    gpsTimer = setTimeout(() => finish('not_found'), GPS_WAIT_MS);
    // Meanwhile the project's location is used, so saving is never blocked.
    if (entry.location_source !== 'gps') { entry.location_source = 'project'; const p = projects.find(x => x.project_id === Number($('project_id').value)); entry.latitude = p ? p.lat : null; entry.longitude = p ? p.lng : null; }
  }
  $('retry-gps').addEventListener('click', () => { entry.location_source = null; locate(); });

  // --------------------------------------------- people rows (consent names)
  function renderPeople(container, people) {
    container.innerHTML = '';
    people.forEach(p => addPersonRow(container, p));
  }
  function addPersonRow(container, p = {}) {
    const n = container.children.length + 1;
    const id = container.id + '-' + n + '-' + Math.random().toString(36).slice(2, 6);
    const row = document.createElement('div');
    row.className = 'person-row';
    row.innerHTML = `
      <div class="field"><label for="${id}-name">Person ${n} — full name</label><input id="${id}-name" type="text" data-k="name" value="${esc(p.name || '')}" autocomplete="off"></div>
      <label class="check"><input type="checkbox" data-k="is_child" ${p.is_child ? 'checked' : ''}> <span>This person is a child (under 18)</span></label>
      <div class="field" data-guardian ${p.is_child ? '' : 'hidden'}><label for="${id}-g">Parent or guardian's name</label><input id="${id}-g" type="text" data-k="guardian" value="${esc(p.guardian || '')}" autocomplete="off"></div>`;
    row.querySelector('[data-k=is_child]').addEventListener('change', e => { row.querySelector('[data-guardian]').hidden = !e.target.checked; });
    container.appendChild(row);
  }
  function readPeople(container) {
    return [...container.querySelectorAll('.person-row')].map(r => ({
      name: r.querySelector('[data-k=name]').value.trim(),
      is_child: r.querySelector('[data-k=is_child]').checked,
      guardian: r.querySelector('[data-k=guardian]').value.trim(),
      date: today(),
    })).filter(p => p.name);
  }
  $('add-story-person').addEventListener('click', () => addPersonRow($('story-people')));
  $('add-photo-person').addEventListener('click', () => addPersonRow($('photo-people')));

  // ----------------------------------------------------------------- steps
  function show(n) {
    step = n;
    document.querySelectorAll('[data-step]').forEach(s => { s.hidden = Number(s.dataset.step) !== n; });
    renderDots();
    $('step-count').textContent = `Step ${n} of 4`;
    $('back').hidden = n === 1;
    $('next').hidden = n === 4;
    $('submit').hidden = n !== 4;
    $('form-errors').innerHTML = '';
    if (n === 4) review();
    const h = document.querySelector(`[data-step="${n}"] h1`);
    if (h) { h.setAttribute('tabindex', '-1'); h.focus(); }
  }

  function errorsFor(n) {
    fromForm();
    const e = [];
    if (n >= 1 && !entry.project_id) e.push([1, 'Choose a project or business.']);
    if (n >= 2) {
      if (!entry.entry_type) e.push([2, 'Choose an entry type.']);
      if (!entry.entry_date) e.push([2, 'Add the date.']);
      if (entry.entry_type === 'people_served' && entry.people_served == null) e.push([2, 'Add how many people were served.']);
      if (entry.entry_type === 'business_metrics' && entry.employees == null) e.push([2, 'Add the number of employees.']);
      if (entry.entry_type === 'story') {
        if (!entry.story_text) e.push([2, 'Write the story.']);
        if (!entry.story_people.length) e.push([2, 'Type the name of each person who agreed to share the story.']);
        if (!entry.story_consent_confirmed) e.push([2, 'Confirm that each named person (or their parent or guardian) agreed to share this story.']);
        if (entry.story_people.some(p => p.is_child && !p.guardian)) e.push([2, 'Add a parent or guardian for each child.']);
      }
    }
    return e;
  }
  function showErrors(list) {
    $('form-errors').innerHTML = list.length
      ? `<div class="alert alert-bad"><strong>Please fix:</strong><ul>${list.map(x => `<li>${esc(x[1])}</li>`).join('')}</ul></div>` : '';
    if (list.length) $('form-errors').scrollIntoView({ block: 'start' });
  }

  // ------------------------------------------------- progress (step dots)
  // Each step shows what's really done, not just "steps before this one":
  // ✓ complete · ! needs something · plain = not started. Tap a step to go there.
  function stepStates() {
    const errs = errorsFor(2);
    const has = n => errs.some(e => e[0] === n);
    const started2 = !!(entry.entry_type || entry.people_served != null || entry.employees != null || entry.story_text);
    const needConsent = photos.some(p => p.consent === 'needs_consent');
    return {
      1: has(1) ? '' : 'done',
      2: has(2) ? (started2 ? 'warn' : '') : 'done',
      3: needConsent ? 'warn' : (photos.length || (!has(1) && !has(2)) ? 'done' : ''),
      4: '',
    };
  }
  const STATE_TEXT = { done: 'done', warn: 'needs something', '': 'not done yet' };
  function renderDots() {
    const st = stepStates();
    document.querySelectorAll('[data-dot]').forEach(d => {
      const k = Number(d.dataset.dot);
      d.className = [k === step ? 'current' : '', st[k]].filter(Boolean).join(' ');
      const btn = d.querySelector('button');
      if (k === step) btn.setAttribute('aria-current', 'step'); else btn.removeAttribute('aria-current');
      d.querySelector('[data-dot-state]').textContent = k === step ? ' (this step)' : k === 4 ? '' : ' (' + STATE_TEXT[st[k]] + ')';
    });
  }
  function firstIncomplete() {
    const st = stepStates();
    for (const k of [1, 2, 3]) if (st[k] !== 'done') return k;
    return 4;
  }
  document.querySelectorAll('[data-dot] button').forEach(b => b.addEventListener('click', () => {
    fromForm();
    show(Number(b.closest('[data-dot]').dataset.dot));
  }));

  $('next').addEventListener('click', async () => {
    const errs = errorsFor(step).filter(e => e[0] <= step);
    if (errs.length) return showErrors(errs);
    await save(true);
    show(step + 1);
  });
  $('back').addEventListener('click', () => { fromForm(); show(step - 1); });

  // --------------------------------------------------------------- saving
  // "Save draft" is only active when something changed since the last save,
  // so its state tells the worker at a glance whether the phone has it.
  let savedSnap = null;
  function snapshot() {
    fromForm();
    const e = {}; FIELDS.concat(['entry_type']).forEach(f => { e[f] = entry[f] == null ? '' : String(entry[f]); });
    e.story_people = entry.entry_type === 'story' ? entry.story_people.map(p => [p.name, p.is_child, p.guardian]) : [];
    e.story_consent_confirmed = entry.entry_type === 'story' && entry.story_consent_confirmed === true;
    e.story_consent_confirmed = entry.entry_type === 'story' && entry.story_consent_confirmed;
    e.photos = photos.map(p => [p.client_uuid, p.consent, (p.people || []).map(x => x.name)]);
    return JSON.stringify(e);
  }
  function markSaved(when) {
    savedSnap = snapshot();
    refreshSaveButton(when);
  }
  function refreshSaveButton(justSaved) {
    const changed = snapshot() !== savedSnap;
    const btn = $('save-draft');
    btn.disabled = !changed;
    btn.textContent = changed ? 'Save draft' : (saved ? 'Saved ✓' : 'Save draft');
    btn.title = changed ? '' : saved ? 'No changes since the last save' : 'Nothing to save yet';
    if (changed) $('draft-saved').textContent = saved ? 'Changes not saved yet.' : '';
    else if (justSaved) $('draft-saved').textContent = 'Draft saved on phone at ' + justSaved.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '.';
    renderDots();
  }
  // Re-check after every keystroke / choice anywhere in the form.
  ['input', 'change'].forEach(ev => $('entry-form').addEventListener(ev, () => refreshSaveButton(null)));

  async function save(quiet) {
    fromForm();
    entry.updated_at = new Date().toISOString();
    // A needs_changes / on_phone entry being edited goes back to draft until re-submitted.
    if (entry.status !== 'draft') entry.status = 'draft';
    entry.photo_ids = photos.map(p => p.client_uuid);
    try {
      await DB.put('entries', entry);
      saved = true;
      markSaved(new Date());
      if (!location.search.includes(entry.client_uuid)) history.replaceState(null, '', '/field/new?id=' + entry.client_uuid);
    } catch (err) {
      $('form-errors').innerHTML = `<div class="alert alert-bad" role="alert"><strong>Couldn't save.</strong> The phone may be full. ${esc(err.message)}</div>`;
      throw err;
    }
  }
  $('save-draft').addEventListener('click', async () => {
    await save(false);
    $('save-draft').focus();   // keep focus on the (now "Saved ✓") button
  });

  // ---------------------------------------------------------------- photos
  // Take photo (camera) or Choose from gallery (one or several at once).
  const MAX_PHOTOS = 30;   // same limit as the server
  async function addFiles(files) {
    files = files.filter(Boolean);
    if (!files.length) return;
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) { $('photo-status').innerHTML = `<div class="alert alert-warn" role="alert">This entry already has ${MAX_PHOTOS} photos, the most one entry can hold.</div>`; return; }
    const skipped = files.length - room;
    files = files.slice(0, room);
    const added = [];
    const problems = []; let before = 0, after = 0;
    if (!saved) await save(true);   // photos need their entry on the phone first
    for (let i = 0; i < files.length; i++) {
      $('photo-status').innerHTML = `<p class="muted">Making ${files.length > 1 ? `photo ${i + 1} of ${files.length}` : 'the photo'} smaller…</p>`;
      try {
        const c = await window.compressPhoto(files[i]);
        const photo = {
          client_uuid: DB.uuid(), entry_uuid: entry.client_uuid, blob: c.blob, thumb: c.thumb,
          bytes: c.bytes, original_bytes: c.original_bytes, consent: 'needs_consent', people: [], uploaded: false,
          added_at: new Date().toISOString(),
        };
        await DB.put('photos', photo);
        photos.push(photo);
        added.push(photo);
        before += c.original_bytes; after += c.bytes;
      } catch (err) { problems.push(err.friendly ? err.message : 'Try another photo, or take a new one.'); }
    }
    if (added.length) await save(true);
    renderPhotos();
    let msg = '';
    if (added.length) msg += `<p class="small"><span class="badge badge-ok"><span aria-hidden="true">✓</span> ${added.length === 1 ? 'Photo added' : added.length + ' photos added'}</span> ${window.formatBytes(before)} → <strong>${window.formatBytes(after)}</strong></p>`;
    if (added.length > 1) msg += '<p class="small">Each one needs a consent answer. Tap <strong>Record consent</strong> on each photo below.</p>';
    if (problems.length) msg += `<div class="alert alert-bad" role="alert"><strong>${problems.length === 1 ? "Couldn't add that photo." : `Couldn't add ${problems.length} photos.`}</strong> ${[...new Set(problems)].map(esc).join(' ')}</div>`;
    if (skipped > 0) msg += `<div class="alert alert-warn" role="alert">${skipped} photo${skipped > 1 ? 's were' : ' was'} not added: one entry can hold ${MAX_PHOTOS}.</div>`;
    $('photo-status').innerHTML = msg;
    if (added.length) openConsent(added[0]);
  }
  ['photo-input', 'gallery-input'].forEach(id => $(id).addEventListener('change', e => {
    const files = [...e.target.files];
    e.target.value = '';
    addFiles(files);
  }));

  function renderPhotos() {
    $('photo-list').innerHTML = photos.map(p => `
      <li class="photo-item">
        <img src="${URL.createObjectURL(p.thumb)}" alt="Photo added ${esc(new Date(p.added_at).toLocaleTimeString())}" width="72" height="72">
        <div class="photo-meta">
          ${CONSENT[p.consent]}
          <span class="small muted">${window.formatBytes(p.bytes)}${p.people && p.people.length ? ' · ' + esc(p.people.map(x => x.name).join(', ')) : ''}</span>
          <div class="row">
            <button type="button" class="btn btn-ghost btn-sm" data-consent-edit="${p.client_uuid}">${p.consent === 'needs_consent' ? 'Record consent' : 'Change'}</button>
            <button type="button" class="btn btn-ghost btn-sm danger-text" data-remove="${p.client_uuid}">Remove</button>
          </div>
        </div>
      </li>`).join('') || '<li class="muted small">No photos yet. Photos are optional.</li>';
  }
  document.addEventListener('click', async e => {
    const edit = e.target.closest('[data-consent-edit]');
    const rm = e.target.closest('[data-remove]');
    if (edit) openConsent(photos.find(p => p.client_uuid === edit.dataset.consentEdit));
    if (rm) {
      if (!confirmRemove()) return;
      await DB.del('photos', rm.dataset.remove);
      photos = photos.filter(p => p.client_uuid !== rm.dataset.remove);
      await save(true);
      renderPhotos();
      if (step === 4) review();
    }
  });
  // Native confirm() is avoided (it blocks the page); a simple second tap is enough here.
  let armed = null;
  function confirmRemove() {
    if (armed && Date.now() - armed < 4000) { armed = null; return true; }
    armed = Date.now();
    $('photo-status').innerHTML = '<p class="small"><strong>Tap Remove again</strong> to delete that photo from the phone.</p>';
    return false;
  }

  function openConsent(photo) {
    consentPhoto = photo;
    if (step !== 3) show(3);
    $('consent-thumb').src = URL.createObjectURL(photo.thumb);
    $('consent-choice').hidden = false;
    $('consent-form').hidden = true;
    $('consent-error').textContent = '';
    $('consent-panel').hidden = false;
    $('consent-panel').focus();
    if (photo.consent === 'consent_recorded') startConsentForm();
  }
  function startConsentForm() {
    $('consent-choice').hidden = true;
    $('consent-form').hidden = false;
    $('consent-date').textContent = fmtDate(today());
    renderPeople($('photo-people'), consentPhoto.people && consentPhoto.people.length ? consentPhoto.people : [{}]);
    $('photo-confirm').checked = consentPhoto.consent === 'consent_recorded';
    $('photo-people').querySelector('input').focus();
  }
  document.querySelectorAll('[data-consent]').forEach(b => b.addEventListener('click', async () => {
    const choice = b.dataset.consent;
    if (choice === 'yes') return startConsentForm();
    if (choice === 'no_people') { consentPhoto.consent = 'no_people'; consentPhoto.people = []; }
    if (choice === 'skip') consentPhoto.consent = 'needs_consent';
    await closeConsent();
  }));
  $('save-consent').addEventListener('click', async () => {
    const people = readPeople($('photo-people'));
    const err = !people.length ? 'Type the name of at least one person.'
      : people.some(p => p.is_child && !p.guardian) ? 'Add a parent or guardian for each child.'
      : !$('photo-confirm').checked ? 'Confirm that each person agreed.' : '';
    if (err) { $('consent-error').textContent = err; return; }
    consentPhoto.consent = 'consent_recorded';
    consentPhoto.people = people;
    consentPhoto.consent_date = today();
    await closeConsent();
  });
  $('cancel-consent').addEventListener('click', () => { $('consent-choice').hidden = false; $('consent-form').hidden = true; });
  async function closeConsent() {
    await DB.put('photos', consentPhoto);
    $('consent-panel').hidden = true;
    consentPhoto = null;
    renderPhotos();
    refreshSaveButton(null);
    if (step === 4) review();
  }

  // ---------------------------------------------------------------- review
  function review() {
    fromForm();
    const p = projects.find(x => x.project_id === entry.project_id) || {};
    const rows = [
      ['Project', p.name], ['Pillar', p.pillar_name], ['Type', TYPE_LABEL[entry.entry_type]], ['Date', fmtDate(entry.entry_date)],
      ['Location', entry.location_source === 'gps' ? 'GPS' : `Project location (${p.place_name || '—'}), GPS not found`],
      [entry.entry_type === 'visit' ? 'Number of people met' : 'People served', entry.people_served], ['Employees', entry.employees], ['Hours worked', entry.hours_worked],
      ['Money earned (SBD)', entry.monthly_revenue], ['Story', entry.entry_type === 'story' ? entry.story_text : null],
      ['Story consent', entry.entry_type === 'story' ? entry.story_people.map(x => x.name + (x.is_child ? ` (guardian: ${x.guardian})` : '')).join(', ') : null],
      ['Consent confirmed', entry.entry_type === 'story' ? (entry.story_consent_confirmed ? 'Yes' : 'No') : null],
      ['Note', entry.note], ['Photos', photos.length],
    ].filter(r => r[1] != null && r[1] !== '');
    $('summary').innerHTML = rows.map(r => `<div><dt>${r[0]}</dt><dd>${esc(r[1])}</dd></div>`).join('');

    const needs = photos.filter(x => x.consent === 'needs_consent');
    const errs = errorsFor(2);
    let html = '';
    if (errs.length) {
      html += `<div class="alert alert-bad"><strong>Missing details:</strong><ul>${errs.map(x => `<li>${esc(x[1])} <button type="button" class="btn btn-ghost btn-sm" data-goto="${x[0]}">Fix</button></li>`).join('')}</ul></div>`;
    }
    if (needs.length) {
      html += `<div class="alert alert-warn checkpoint"><h2 class="h-small">Consent check</h2>
        <p>${needs.length} photo${needs.length > 1 ? 's' : ''} still need${needs.length > 1 ? '' : 's'} consent. Record consent or remove the photo to submit. You can still save a draft.</p>
        <ul class="photo-list">${needs.map(ph => `<li class="photo-item"><img src="${URL.createObjectURL(ph.thumb)}" alt="Photo needing consent" width="56" height="56">
          <div class="row"><button type="button" class="btn btn-sm" data-consent-edit="${ph.client_uuid}">Record consent</button>
          <button type="button" class="btn btn-ghost btn-sm danger-text" data-remove="${ph.client_uuid}">Remove</button></div></li>`).join('')}</ul></div>`;
    } else if (photos.length) {
      html += '<p><span class="badge badge-ok"><span aria-hidden="true">✓</span> Consent checked</span> Every photo is cleared.</p>';
    }
    $('checkpoint').innerHTML = html;
    const blocked = !!(needs.length || errs.length);
    $('submit').setAttribute('aria-disabled', blocked ? 'true' : 'false');
    $('submit').setAttribute('aria-describedby', 'checkpoint');
  }
  document.addEventListener('click', e => { const g = e.target.closest('[data-goto]'); if (g) show(Number(g.dataset.goto)); });

  $('submit').addEventListener('click', async () => {
    review();
    if ($('submit').getAttribute('aria-disabled') === 'true') { $('checkpoint').scrollIntoView({ block: 'start' }); return; }
    await save(true);
    entry.status = 'on_phone';         // saved on phone, waiting to upload
    entry.edit_id = DB.uuid();         // lets the server spot a harmless re-send
    entry.submitted_at = new Date().toISOString();
    delete entry.review_reason;
    await DB.put('entries', entry);
    document.querySelectorAll('[data-step], .steps, #step-count, #form-actions, #draft-saved, #returned-banner').forEach(el => { el.hidden = true; });
    $('done').hidden = false;
    $('done-h').focus();
    window.FieldApp.sync();
  });

  FieldApp.ready.then(load);
})();
