/* Field Account screen: upload setting (data cost control), install the app,
   storage protection, and sign out with a clear warning about unfinished work. */
(function () {
  const $ = id => document.getElementById(id);
  const DB = window.FieldDB;
  const { esc } = window.FieldApp;

  async function renderUploads() {
    const mode = await FieldApp.uploadMode();
    document.querySelectorAll('input[name=upload_mode]').forEach(r => { r.checked = r.value === mode; });
    const wifi = FieldApp.onWifi();
    $('wifi-note').hidden = mode !== 'wifi';
    $('wifi-note').innerHTML = wifi === null
      ? '<span class="badge badge-warn"><span aria-hidden="true">!</span> Note</span> This phone can\'t tell the app when it\'s on Wi-Fi, so nothing will upload by itself. Use “Upload now” on the home screen when you\'re on Wi-Fi.'
      : wifi ? '<span class="badge badge-ok"><span aria-hidden="true">✓</span> On Wi-Fi now</span>' : '<span class="badge badge-warn"><span aria-hidden="true">○</span> Not on Wi-Fi now</span>';
  }
  document.querySelectorAll('input[name=upload_mode]').forEach(r => r.addEventListener('change', async () => {
    await DB.setMeta('uploadMode', r.value);
    $('mode-saved').textContent = 'Saved.';
    renderUploads();
    FieldApp.renderBadge();
    FieldApp.sync();
  }));

  async function renderPhone() {
    // Install
    const installed = FieldApp.isInstalled();
    if (installed) $('install-area').innerHTML = '<p><span class="badge badge-ok"><span aria-hidden="true">✓</span> Installed</span> SR&amp;C Field is on this phone\'s home screen.</p>';
    else if (FieldApp.installPrompt) {
      $('install-area').innerHTML = '<button type="button" class="btn btn-block" id="install">Install SR&amp;C Field</button><p class="small muted">Adds an icon that opens straight to your reports, even with no signal.</p>';
      $('install').addEventListener('click', async () => { await FieldApp.install(); renderPhone(); });
    } else {
      $('install-area').innerHTML = '<p class="small">To install: open the browser menu <strong>⋮</strong> and tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>';
    }
    // Storage
    if (navigator.storage && navigator.storage.estimate) {
      const { usage, quota } = await navigator.storage.estimate();
      $('storage-info').textContent = `Using ${window.formatBytes ? window.formatBytes(usage) : Math.round(usage / 1048576) + ' MB'} of about ${Math.round(quota / 1048576)} MB available to the app.`;
    }
    const persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null;
    $('persist-info').innerHTML = persisted
      ? '<span class="badge badge-ok"><span aria-hidden="true">✓</span> Protected</span> The phone won\'t delete saved work to free up space.'
      : '<span class="badge badge-warn"><span aria-hidden="true">!</span> Not protected yet</span> Installing the app usually turns this on. Upload regularly to be safe.';
    $('app-version').textContent = 'Field app version: ' + (await caches.keys().then(k => k.find(x => x.startsWith('srandc-field')) || 'not saved for offline yet'));
  }

  // Sign out: warn about MY unfinished work, then lock the phone.
  async function unfinished() {
    const mine = await FieldApp.myEntries();
    return {
      drafts: mine.filter(e => e.status === 'draft').length,
      waiting: mine.filter(e => ['on_phone', 'uploading', 'conflict'].includes(e.status)).length,
    };
  }
  async function renderWarning() {
    const { drafts, waiting } = await unfinished();
    if (!drafts && !waiting) { $('logout-warning').innerHTML = '<p class="small"><span class="badge badge-ok"><span aria-hidden="true">✓</span> Nothing unfinished</span> All your work is uploaded.</p>'; return; }
    const parts = [];
    if (drafts) parts.push(`<strong>${drafts} draft${drafts > 1 ? 's' : ''}</strong>`);
    if (waiting) parts.push(`<strong>${waiting} entr${waiting > 1 ? 'ies' : 'y'} not uploaded yet</strong>`);
    $('logout-warning').innerHTML = `<div class="alert alert-warn" role="alert">
      <p>You have ${parts.join(' and ')}.</p>
      <p>They are saved on <strong>this phone only</strong>. They will upload the next time you sign in <strong>on this phone</strong>. You can't open them from another phone, and other people who sign in here can't see them.</p></div>`;
  }
  $('logout').addEventListener('click', async () => {
    const { drafts, waiting } = await unfinished();
    if (!drafts && !waiting) return FieldApp.logout();
    await renderWarning();
    $('logout').hidden = true;
    $('logout-confirm').hidden = false;
    $('upload-first').hidden = !waiting || !navigator.onLine;
    $('logout-warning').scrollIntoView({ block: 'start' });
  });
  $('logout-cancel').addEventListener('click', () => { $('logout').hidden = false; $('logout-confirm').hidden = true; });
  $('logout-anyway').addEventListener('click', () => FieldApp.logout());
  $('upload-first').addEventListener('click', async () => {
    $('upload-first').textContent = 'Uploading…';
    await FieldApp.sync({ force: true });
    const { waiting } = await unfinished();
    if (!waiting) return FieldApp.logout();
    $('upload-first').textContent = 'Upload first, then sign out';
    await renderWarning();
  });

  FieldApp.ready.then(() => {
    renderUploads(); renderPhone(); renderWarning();
    document.addEventListener('field:installable', renderPhone);
    document.addEventListener('field:changed', renderWarning);
  });
})();
