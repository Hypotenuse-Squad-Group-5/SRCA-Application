/* Field-app language switching and DOM translation runtime.
   Translation strings live in /js/field/translations.js.
   Only interface text is translated; user-entered records remain unchanged. */
(function () {
  'use strict';
  const KEY = 'srandc-field-language';
  const P = window.FieldTranslations || {};
  function currentLanguage() {
    try { return localStorage.getItem(KEY) === 'pis' ? 'pis' : 'en'; }
    catch (_) { return 'en'; }
  }

  function translateValue(value, lang) {
    if (lang !== 'pis') return value;
    const lead = value.match(/^\s*/)[0];
    const trail = value.match(/\s*$/)[0];
    const core = value.slice(lead.length, value.length - trail.length);
    let translated = P[core] || core;
    let match = core.match(/^(\d+) entries saved on phone, waiting to upload\.$/);
    if (match) translated = match[1] + ' olketa ripot save long phone, wetim upload.';
    match = core.match(/^(\d+) entry saved on phone, waiting to upload\.$/);
    if (match) translated = match[1] + ' ripot save long phone, wetim upload.';
    match = core.match(/^Step (\d+) of (\d+)$/);
    if (match) translated = 'Step ' + match[1] + ' long ' + match[2];
    match = core.match(/^(\d+) photo(s?)$/);
    if (match) translated = match[1] + (match[2] ? ' olketa photo' : ' photo');
    match = core.match(/^Last synced: (.+)\. (.+)$/);
    if (match) {
      const reason = P[match[2]] || match[2];
      translated = 'Last upload: ' + match[1] + '. ' + reason;
    }
    match = core.match(/^Office updates shown as of last sync \((.+)\)\.$/);
    if (match) translated = 'Olketa update from office show long last upload (' + match[1] + ').';
    match = core.match(/^Phone storage is (\d+)% full\.$/);
    if (match) translated = 'Storage bilong phone hem fulap ' + match[1] + '%.';
    match = core.match(/^Draft saved on phone at (.+)\.$/);
    if (match) translated = 'Draft save long phone long ' + match[1] + '.';
    match = core.match(/^Using (.+) of about (.+) available to the app\.$/);
    if (match) translated = 'Yusim ' + match[1] + ' long samting olsem ' + match[2] + ' wea app savve yusim.';
    match = core.match(/^Person (\d+) — full name$/);
    if (match) translated = 'Person ' + match[1] + ' — full nem';
    match = core.match(/^(\d+) photo(s?) still need(s?) consent\. Record consent or remove the photo to submit\. You can still save a draft\.$/);
    if (match) translated = match[1] + ' photo still needim permission. Recordim permission or aotem photo bifoa sendem. Iu savve save draft yet.';
    match = core.match(/^Office says: “(.+)”$/);
    if (match) translated = 'Office talem: “' + match[1] + '”';
    return lead + translated + trail;
  }

  function translateNode(node, lang) {
    const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    if (element && element.closest('[data-no-translate], [data-me-name], [data-me-first], [data-me-base], input, textarea, select, option, code, pre, [contenteditable="true"]')) return;
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.__fieldOriginal === undefined || (node.__fieldLastTranslation !== undefined && node.nodeValue !== node.__fieldLastTranslation)) {
        node.__fieldOriginal = node.nodeValue;
      }
      const next = translateValue(node.__fieldOriginal, lang);
      node.__fieldLastTranslation = next;
      if (node.nodeValue !== next) node.nodeValue = next;
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(node.tagName)) return;
    for (const attr of ['placeholder', 'aria-label', 'title']) {
      if (!node.hasAttribute(attr)) continue;
      const key = 'data-field-original-' + attr;
      if (!node.hasAttribute(key)) node.setAttribute(key, node.getAttribute(attr));
      const original = node.getAttribute(key);
      const next = translateValue(original, lang);
      if (node.getAttribute(attr) !== next) node.setAttribute(attr, next);
    }
    for (const child of node.childNodes) translateNode(child, lang);
  }

  function apply(lang) {
    translateNode(document.body, lang);
    document.querySelectorAll('[data-lang]').forEach(btn => {
      const selected = btn.dataset.lang === lang;
      btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
    });
    const note = document.getElementById('field-language-note');
    if (note) note.hidden = lang !== 'pis';
    document.documentElement.lang = lang === 'pis' ? 'pis' : 'en';
  }

  document.querySelectorAll('[data-lang]').forEach(btn => {
    btn.addEventListener('click', () => {
      const lang = btn.dataset.lang === 'pis' ? 'pis' : 'en';
      try { localStorage.setItem(KEY, lang); } catch (_) { /* keep choice for this page */ }
      apply(lang);
    });
  });

  const observer = new MutationObserver(records => {
    const lang = currentLanguage();
    for (const record of records) {
      if (record.type === 'childList') record.addedNodes.forEach(node => translateNode(node, lang));
      else if (record.type === 'characterData') translateNode(record.target, lang);
    }
  });
  apply(currentLanguage());
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  window.FieldLanguage = { apply, currentLanguage };
})();
