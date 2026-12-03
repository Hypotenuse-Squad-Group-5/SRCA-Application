/* Field-app interface language support.
   English is the source language. Pijin strings are a starter translation and
   should be reviewed by a fluent Solomon Islands Pijin speaker before launch.
   Only interface labels are translated; names, stories and submitted records
   stay exactly as entered. Works offline and stores the choice on this phone. */
(function () {
  'use strict';
  const KEY = 'srandc-field-language';
  const P = {
    'Skip to content': 'Go long main content',
    'Language': 'Toktok',
    'Home': 'Hom',
    'New entry': 'Niu ripot',
    'My entries': 'Olketa ripot bilong mi',
    'Account': 'Akaon',
    'Field app': 'Field app',
    'Hi': 'Halo',
    'Sync': 'Upload',
    'Loading…': 'Wet lelebet…',
    'Upload now': 'Upload distaem',
    'Upload now (no signal)': 'Upload distaem (no signal)',
    'Upload settings': 'Upload setting',
    'Needs attention': 'Samting wea need lukluk',
    'Other people\'s work on this phone': 'Wok bilong olketa nara man long disfala phone',
    'These belong to other accounts. They stay on this phone and upload when their owner signs in here.': 'Olketa hia bilong olketa nara account. Olketa stap long disfala phone and bae upload taem owner bilong olketa login long hia.',
    'Owner': 'Owner',
    'Drafts': 'Draft',
    'Not uploaded': 'No upload yet',
    'Oldest': 'Oldfala',
    'When to upload': 'Taem for upload',
    'Mobile data can be expensive. Entries are always saved on the phone first, whatever you choose.': 'Mobile data savve kostim selen. Olketa ripot bae save first long phone, nomata wanem iu chusim.',
    'Upload setting': 'Upload setting',
    'Automatically': 'Automatic',
    'Upload whenever there is signal.': 'Upload enitaem signal hem stap.',
    'Only on Wi-Fi': 'Wi-Fi nomoa',
    'Wait for Wi-Fi, e.g. at the office.': 'Wetim Wi-Fi, olsem long office.',
    'Only when I tap “Upload now”': 'Taem mi presim “Upload distaem” nomoa',
    'Nothing uploads until you say so.': 'No eniting bae upload go kasem taem iu talem.',
    'This phone': 'Disfala phone',
    'Password': 'Password',
    'Change my password': 'Changeim password bilong mi',
    'Needs a connection.': 'Needim internet connection.',
    'Sign out': 'Sign out',
    'Upload first, then sign out': 'Upload first, then sign out',
    'Sign out anyway — keep my work on this phone': 'Sign out nomata olsem — keepim wok bilong mi long disfala phone',
    'Stay signed in': 'Stap login yet',
    'New entry': 'Niu ripot',
    'My entries': 'Olketa ripot bilong mi',
    'Which project or business?': 'Which project or bisnis?',
    'Project or business': 'Project or bisnis',
    'Choose…': 'Chusim…',
    'Pillar:': 'Pillar:',
    'What happened?': 'Wanem nao happen?',
    'Entry type': 'Kaen ripot',
    'Visit': 'Visit',
    'People served': 'Olketa pipol wea kasem help',
    'Business numbers': 'Namba bilong bisnis',
    'Story': 'Story',
    'Date': 'Date',
    'Location': 'Place',
    'Getting location…': 'Kisim location…',
    'Try GPS again': 'Traem GPS moa',
    'Employees': 'Olketa waka',
    'Hours worked (this month)': 'Olketa hour waka (disfala month)',
    'Money earned this month (SBD)': 'Selen kasem disfala month (SBD)',
    'The story': 'Story',
    'In their words, if you can. Short is fine.': 'Raitim long toktok bilong olketa, sapos iu savve. Short story hem oraet.',
    'Note': 'Note',
    'Recorded by': 'Ripotim by',
    'Photos': 'Olketa photo',
    'Get consent before you leave the site. You can add photos now and record consent after.': 'Askem permission bifoa iu lusim ples. Iu savve addim photo distaem and recordim permission bihaen.',
    'Add photo': 'Addim photo',
    'Photos are made smaller on the phone to save data.': 'Phone bae mekem olketa photo for smol mekem data hem no tumas.',
    'Can someone be recognised in this photo?': 'Eniwan savve luksave long man long disfala photo?',
    'No identifiable people': 'No pipol wea man savve luksave',
    'Yes — record consent': 'Yes — recordim permission',
    'Skip for now': 'Skipim distaem',
    'Save consent': 'Save permission',
    'Back': 'Go bak',
    'Check and submit': 'Checkim and sendem',
    'Saved on phone': 'Save finis long phone',
    'It uploads automatically when there is signal. You don\'t need to do anything else.': 'Bae hem upload seleva taem signal hem stap. Iu no need for duim eni samting moa.',
    'Submit': 'Sendem',
    'Save draft': 'Save draft',
    'Step 1 of 4': 'Step 1 long 4',
    'Project': 'Project',
    'Details': 'Details',
    'Review': 'Review',
    'My entries': 'Olketa ripot bilong mi',
    'All': 'Evriwan',
    'Draft': 'Draft',
    'On phone': 'Long phone',
    'Uploading': 'Upload go',
    'Pending review': 'Wetim review',
    'Approved': 'Approve finis',
    'Needs changes': 'Needim change',
    'Not counted': 'No count',
    'This entry changed in two places': 'Disfala ripot change long tufala ples',
    'Someone in the office changed this entry before your phone could upload your changes. Look at both and choose which to keep.': 'Samwan long office changeim disfala ripot bifoa phone bilong iu uploadim change bilong iu. Lukim tufala and chusim wanem for keepim.',
    'Choose a version': 'Chusim wanfala version',
    'All clear.': 'Evri samting hem oraet.',
    'Nothing needs your attention.': 'No samting wea needim iu for lukluk.',
    'Nothing you need to do.': 'No samting iu need for duim.',
    'No entries here yet.': 'No eni ripot hia yet.',
    'Office says:': 'Office talem:',
    'Questions? Ask the office.': 'Garem kwestin? Askem office.',
    'Got it': 'Mi minim',
    'Edit': 'Changeim',
    'Edit and resend': 'Changeim and sendem moa',
    'Choose a version': 'Chusim version',
    'Your report is live': 'Ripot bilong iu hem live',
    'All synced': 'Upload finis',
    'Offline': 'No internet',
    'Waiting': 'Wet yet',
    'Waiting for Wi-Fi': 'Wetim Wi-Fi',
    'Uploads paused': 'Upload stop lelebet',
    'Sign in to upload': 'Login for upload',
    'App update ready.': 'New app update hem redi.',
    'Restart now': 'Start moa distaem',
    'Install SR&C Field on this phone': 'Installim SR&C Field long disfala phone',
    'Install': 'Installim',
    'Not now': 'No distaem',
    'All your work is uploaded.': 'Evri waka bilong iu upload finis.',
    'You have': 'Iu garem',
    'draft': 'draft',
    'drafts': 'drafts',
    'entry': 'ripot',
    'entries': 'olketa ripot',
    'photo': 'photo',
    'photos': 'olketa photo'
  };

  function currentLanguage() {
    try { return localStorage.getItem(KEY) === 'pis' ? 'pis' : 'en'; }
    catch (_) { return 'en'; }
  }

  function translateValue(value, lang) {
    if (lang !== 'pis') return value;
    const lead = value.match(/^\\s*/)[0];
    const trail = value.match(/\\s*$/)[0];
    const core = value.slice(lead.length, value.length - trail.length);
    let translated = P[core] || core;
    let match = core.match(/^(\\d+) entries saved on phone, waiting to upload\\.$/);
    if (match) translated = match[1] + ' olketa ripot save long phone, wetim upload.';
    match = core.match(/^(\\d+) entry saved on phone, waiting to upload\\.$/);
    if (match) translated = match[1] + ' ripot save long phone, wetim upload.';
    return lead + translated + trail;
  }

  function translateNode(node, lang) {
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
