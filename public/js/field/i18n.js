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
    'photos': 'olketa photo',
    'Username': 'Username',
    'Password': 'Password',
    'Next': 'Next',
    'Forgot username or password?': 'Forgot username or password?',
    'Forgot your username or password?': 'Iu forgetim username or password?',
    'For your safety, only an SR&C admin can reset staff accounts.': 'For safety bilong iu, SR&C admin nomoa savve resetim account bilong olketa waka.',
    'Back to login': 'Go bak long login',
    'Set up your account': 'Mekem redi account bilong iu',
    'Choose your password': 'Chusim password bilong iu',
    'New password': 'Niu password',
    'Type it again': 'Typeim moa',
    'Connect your authenticator app': 'Joinim authenticator app bilong iu',
    'Save and sign in': 'Save and sign in',
    'Cancel': 'Cancel',
    'Enter your code': 'Raitim code bilong iu',
    '6-digit code': '6-digit code',
    'Sign in': 'Sign in',
    'Back': 'Go bak',
    'Need help?': 'Needim help?',
    'Change your password': 'Changeim password bilong iu',
    'Password changed.': 'Password change finis.',
    'Done': 'Finis',
    'Not changed.': 'No change.',
    'Current password': 'Password wea iu yusim distaem',
    'Type the new password again': 'Typeim niu password moa',
    'Change password': 'Changeim password',
    'Forgot your authenticator?': 'Iu lusim authenticator?',
    'That username and password don\'t match. Try again.': 'Username and password no match. Traem moa.',
    'That took too long. Start again with your password.': 'Hem tek long tumas. Stat moa witim password bilong iu.',
    'Not signed in.': 'Iu no sign in yet.',
    'Code not accepted.': 'Code no accept.',
    'The two passwords don\'t match. Type the same password in both boxes.': 'Tufala password no match. Typeim sem password long tufala box.',
    'Too many wrong codes. Start again with your password.': 'Wrong code tumas. Stat moa witim password bilong iu.',
    'That code didn\'t work. Codes change every 30 seconds — try the newest one.': 'Disfala code no waka. Code change evri 30 second — traem latest code.',
    'That code was already used. Wait for the next code in your app (up to 30 seconds), then enter it.': 'Olketa yusim finis disfala code. Wetim next code long app bilong iu (kasem 30 second), then enterim.',
    'Temporary sample contact details — these are not real SR&C contacts. Replace them with verified details before launch.': 'Temporary sample contact details — olketa hia no real contact bilong SR&C. Replace witim verified details bifoa launch.',
    'Call or text the SR&C contact team:': 'Call or textim SR&C contact team:',
    'Email:': 'Email:',
    'No project list on this phone yet.': 'No list bilong olketa project long disfala phone yet.',
    'Connect once so the app can download your projects, then you can work offline.': 'Connectim once mekem app savve downloadim olketa project bilong iu, then iu savve waka taem no internet.',
    'Choose…': 'Chusim…',
    'Project or business': 'Project or bisnis',
    'Last entry:': 'Last ripot:',
    'For a People served report, enter only additional people served since the previous report for this project. Do not repeat a running total or count the same people again.': 'For report bilong pipol wea kasem help, enterim olketa extra pipol nomoa bihaen last ripot bilong disfala project. No repeatim total wea iu countim finis or countim sem pipol moa.',
    'Who agreed to share this story?': 'Hu nao agree for shareim disfala story?',
    'Type each person\'s name. For a child, also type a parent or guardian\'s name.': 'Typeim nem bilong each person. Sapos hem pikinini, typeim nem bilong parent or guardian tu.',
    '＋ Add another person': '＋ Addim nara person',
    'I confirm that each named person agreed to share this story, and that a parent or guardian agreed for each child.': 'Mi confirmim each person wea nem bilong hem stap hem agree for shareim disfala story, and parent or guardian agree for each pikinini.',
    'Get consent before you leave the site.': 'Askem permission bifoa iu lusim ples.',
    'You can add photos now and record consent after.': 'Iu savve addim photo distaem and recordim permission bihaen.',
    'Photos are made smaller on the phone to save data.': 'Phone bae mekem olketa photo for smol mekem data hem no tumas.',
    'Type the name of each person shown. Never tick a box without names.': 'Typeim nem bilong each person wea stap long photo. No tickim box sapos no gat nem.',
    'Each person (and guardian, for a child) agreed that SR&C can use this photo.': 'Each person (and guardian for pikinini) agree for SR&C yusim disfala photo.',
    'Date recorded automatically:': 'Date record seleva:',
    'Photos in this entry': 'Olketa photo long disfala ripot',
    'No projects on this phone yet.': 'No project long disfala phone yet.',
    'People served': 'Olketa pipol wea kasem help',
    'Employees': 'Olketa waka',
    'Hours worked': 'Olketa hour waka',
    'Story': 'Story',
    'Type': 'Kaen',
    'Date': 'Date',
    'Location': 'Ples',
    'Note': 'Note',
    'The phone won\'t delete saved work to free up space.': 'Phone bae no deleteim olketa saved waka for mekem space.',
    'Installing the app usually turns this on. Upload regularly to be safe.': 'Taem iu installim app, diswan savve turn on. Upload evritaem for keepim waka bilong iu safe.',
    'Nothing unfinished': 'No waka wea no finis',
    'All your work is uploaded.': 'Evri waka bilong iu upload finis.',
    'On Wi-Fi now': 'Yusim Wi-Fi distaem',
    'Not on Wi-Fi now': 'No yusim Wi-Fi distaem',
    'This phone can\'t tell the app when it\'s on Wi-Fi, so nothing will upload by itself. Use “Upload now” on the home screen when you\'re on Wi-Fi.': 'Disfala phone no savve talem app taem hem yusim Wi-Fi, so no samting bae upload seleva. Yusim “Upload distaem” long hom screen taem iu stap long Wi-Fi.',
    'Waiting for Wi-Fi before uploading.': 'Wetim Wi-Fi bifoa upload.',
    'Uploads are paused until you tap “Upload now”.': 'Upload stop go kasem iu presim “Upload distaem”.',
    'Uploads start by themselves when there is signal.': 'Upload bae start seleva taem signal hem stap.',
    'Phone storage is': 'Storage bilong phone hem',
    'full. Upload your entries so photos can be cleared from the phone.': 'fulap. Uploadim olketa ripot bilong iu mekem olketa photo savve lusim phone.',
    'Office review status as of last sync:': 'Office review status long last sync:',
    'Office updates shown as of last sync': 'Olketa update from office wea show long last sync',
    'No entries here yet.': 'No eni ripot hia yet.',
    'Thanks for sending it in.': 'Thank iu for sendem.',
    'Questions? Ask the office.': 'Garem kwestin? Askem office.',
    'Not counted — nothing you need to do.': 'No count — no samting iu need for duim.',
    'Choose a version': 'Chusim version',
    'Changed in the office too — choose a version': 'Office changeim tu — chusim wanfala version',
    'Your report is live': 'Ripot bilong iu hem live',
    'No identifiable people': 'No pipol wea man savve luksave',
    'Can someone be recognised in this photo?': 'Eniwan savve luksave long man long disfala photo?',
    'No people': 'No pipol',
    'Consent recorded': 'Permission record finis',
    'Needs consent': 'Needim permission',
    'Save draft': 'Save draft',
    'Try GPS again': 'Traem GPS moa',
    'Location unavailable': 'Location no available',
    'Use this location': 'Yusim disfala location',
    'Remove': 'Aotem',
    'Delete': 'Delete',
    'Save': 'Save',
    'Search': 'Lukaotem',
    'Submit': 'Sendem',
    'Next': 'Next',
    'Step': 'Step',
    'Review': 'Review',
    'Details': 'Details',
    'Photos': 'Olketa photo',
    'Home': 'Hom'
  };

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
