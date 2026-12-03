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


  // Additional interface copy found during the page-by-page field-app audit.
  // These are starter Pijin translations and need fluent local-speaker review.
  Object.assign(P, {
    'Signed in as': 'Login olsem',
    'Show entries': 'Showim olketa ripot',
    'Drafts not finished': 'Olketa draft wea no finis',
    'Saved on phone, not uploaded yet': 'Save long phone, no upload yet',
    'Returned by the office': 'Office sendem bak',
    'Not counted (no action needed)': 'No count (no samting for duim)',
    'Recently approved': 'Approve finis',
    'Drafts not finished': 'Olketa draft wea no finis',
    'Changed in the office too — choose a version': 'Office changeim tu — chusim wanfala version',
    'Draft saved on phone at': 'Draft save long phone long',
    'Changes not saved yet.': 'Olketa change no save yet.',
    'No changes since the last save': 'No change bihaen last save',
    'Nothing to save yet': 'No samting for save yet',
    'Saved.': 'Save finis.',
    'Installed': 'Install finis',
    'Protected': 'Safe',
    'Not protected yet': 'No safe yet',
    'Using': 'Yusim',
    'of about': 'long samting olsem',
    'available to the app.': 'available for app.',
    'Adds an icon that opens straight to your reports and works with no signal.': 'Addim icon wea open stret long olketa ripot bilong iu and waka taem no signal.',
    'To install: open the browser menu': 'For installim: openim menu bilong browser',
    'and tap': 'and presim',
    'Install app': 'Installim app',
    'Add to Home screen': 'Addim long Home screen',
    'The phone won\'t delete saved work to free up space.': 'Phone bae no deleteim olketa saved waka for mekem space.',
    'Not protected yet': 'No safe yet',
    'Nothing unfinished': 'No waka wea no finis',
    'All your work is uploaded.': 'Evri waka bilong iu upload finis.',
    'You have': 'Iu garem',
    'They are saved on': 'Olketa save long',
    'this phone only': 'disfala phone nomoa',
    'They will upload the next time you sign in': 'Bae olketa upload next taem iu login',
    'You can\'t open them from another phone, and other people who sign in here can\'t see them.': 'Iu no savve openim olketa from nara phone, and olketa nara man wea login hia no savve lukim olketa.',
    'Uploading…': 'Upload go…',
    'Please fix:': 'Plis stretim:',
    'Missing details:': 'Details wea no stap:',
    'Consent check': 'Checkim permission',
    'Consent checked': 'Checkim permission finis',
    'Every photo is cleared.': 'Evri photo hem oraet finis.',
    'No photos yet. Photos are optional.': 'No photo yet. Photo hem optional.',
    'Photo added': 'Addim photo finis',
    'Making the photo smaller…': 'Mekem photo for smol…',
    'Couldn\'t add that photo.': 'No savve addim datfala photo.',
    'Try another photo, or take a new one.': 'Traem nara photo, or tekem niu wan.',
    'Tap Remove again': 'Presim Remove moa',
    'to delete that photo from the phone.': 'for deleteim datfala photo from phone.',
    'Record consent': 'Recordim permission',
    'Change': 'Changeim',
    'Person': 'Person',
    'full name': 'full nem',
    'This person is a child (under 18)': 'Disfala person hem pikinini (anda 18)',
    'Parent or guardian\'s name': 'Nem bilong parent or guardian',
    'People you met (optional)': 'Olketa pipol wea iu meetim (optional)',
    'New people served since the previous report': 'Niu pipol wea kasem help bihaen last ripot',
    'Using project location': 'Yusim location bilong project',
    'No GPS yet': 'No GPS yet',
    'Choose a project to use its location.': 'Chusim project for yusim location bilong hem.',
    'GPS saved': 'GPS save finis',
    'GPS not available on this phone': 'GPS no available long disfala phone',
    'GPS not found': 'No faendem GPS',
    'Project location': 'Location bilong project',
    'set by the project': 'project nao setim',
    'none yet': 'no eni yet',
    'The office sent this back.': 'Office sendem diswan bak.',
    'Fix it and submit again.': 'Stretim and sendem moa.',
    'Choose a project or business.': 'Chusim project or bisnis.',
    'Choose an entry type.': 'Chusim kaen ripot.',
    'Add the date.': 'Addim date.',
    'Add how many people were served.': 'Addim hamas pipol kasem help.',
    'Write the story.': 'Raitim story.',
    'Type the name of each person who agreed to share the story.': 'Typeim nem bilong each person wea agree for shareim story.',
    'Confirm that each named person (or their parent or guardian) agreed to share this story.': 'Confirmim each person (or parent or guardian bilong hem) agree for shareim disfala story.',
    'Add a parent or guardian for each child.': 'Addim parent or guardian bilong each pikinini.',
    'Please fix': 'Plis stretim',
    'done': 'finis',
    'needs something': 'needim samting',
    'not done yet': 'no finis yet',
    '(this step)': '(disfala step)',
    'No people': 'No pipol',
    'Consent recorded': 'Permission record finis',
    'Needs consent': 'Needim permission',
    'Different': 'Difren',
    'Field': 'Field',
    'On your phone': 'Long phone bilong iu',
    'In the office': 'Long office',
    'Nothing to choose here.': 'No samting for chusim hia.',
    'OK, use the office version': 'Oraet, yusim version bilong office',
    'Keep my version': 'Keepim version bilong mi',
    'Keep office version': 'Keepim version bilong office',
    'We could not record your choice yet. Please try again when you have a connection.': 'Mifala no savve recordim choice bilong iu yet. Traem moa taem internet hem stap.',
    'approved': 'approve finis',
    'rejected': 'reject finis',
    'so it can\'t be changed from the phone. Your version is kept below — make a new entry if something is missing.': 'so phone no savve changeim. Version bilong iu stap andanit — mekem niu ripot sapos samting hem lus.',
    'Field login': 'Login bilong field staff',
    'No signal.': 'No signal.',
    'Signing in needs a connection. Work saved on this phone is safe.': 'For login iu needim internet. Wok wea save long disfala phone hem safe.',
    'You\'re signed out.': 'Iu sign out finis.',
    'Any unfinished work stays saved on this phone for its owner.': 'Eni waka wea no finis bae stap save long phone bilong owner.',
    'Not saved yet.': 'No save yet.',
    'Two quick steps': 'Tufala step kwiktaem',
    'One quick step': 'Wanfala step kwiktaem',
    'then you\'re in. Only you will know these.': 'then iu insaed. Iu nomoa bae save long olketa.',
    'At least': 'Minimum',
    'characters. A short sentence is easy to remember, like': ' olketa character. Wanfala short sentence hem isi for remember, olsem',
    'Install': 'Installim',
    'Google Authenticator': 'Google Authenticator',
    'Microsoft Authenticator': 'Microsoft Authenticator',
    'It makes a new 6-digit code every 30 seconds, even with no signal.': 'Hem mekem niu 6-digit code evri 30 second, nomata no gat signal.',
    'Add SR&C to the authenticator app on this phone': 'Addim SR&C long authenticator app long disfala phone',
    'Or scan this code with another phone:': 'Or scanim disfala code witim nara phone:',
    'In the app, tap': 'Long app, presim',
    'then': 'then',
    'Scan a QR code': 'Scanim QR code',
    'Can\'t scan? Choose': 'No savve scan? Chusim',
    'Enter a setup key': 'Enterim setup key',
    'name it': 'nemim',
    'and type:': 'and typeim:',
    'The 6-digit code the app shows now': '6-digit code wea app showim distaem',
    'Save and sign in': 'Save and sign in',
    'Enter your code': 'Enterim code bilong iu',
    'Open your authenticator app and type the 6-digit code for': 'Openim authenticator app bilong iu and typeim 6-digit code bilong',
    'The code changes every 30 seconds. You only need it when you sign in.': 'Code change evri 30 second. Iu needim nomoa taem iu login.',
    'Lost your authenticator?': 'Iu lusim authenticator?',
    'Forgot your username or password?': 'Iu forgetim username or password?',
    'An admin resets your password in': 'Admin bae resetim password bilong iu long',
    'and tells you a new one.': 'and talem iu niu wan.',
    'Lost your phone or authenticator app? Tell the admin — they will set it up again.': 'Iu lusim phone or authenticator app? Talem admin — olketa bae setim moa.',
    'Change your password': 'Changeim password bilong iu',
    'You\'ve been signed out on every other phone and computer.': 'Iu sign out finis from evri nara phone and computer.',
    'Current password': 'Password wea iu yusim distaem',
    'Type the new password again': 'Typeim niu password moa',
    'At least': 'Minimum',
    'characters. A short sentence is easy to remember.': ' olketa character. Wanfala short sentence hem isi for remember.',
    'Change password': 'Changeim password',
    'The two passwords don\'t match.': 'Tufala password no match.',
    'Password is too short.': 'Password hem short tumas.',
    'Password must be at least': 'Password mas garem minimum',
    'characters.': ' olketa character.',
    'Username is required.': 'Needim username.',
    'Password is required.': 'Needim password.',
    'Try again.': 'Traem moa.',
    'Call or text the SR&C contact team:': 'Call or textim SR&C contact team:',
    'Email:': 'Email:',
    'Temporary sample contact details — these are not real SR&C contacts. Replace them with verified details before launch.': 'Temporary sample contact details — olketa hia no real contact bilong SR&C. Replace witim verified details bifoa launch.'
  });


  // Fine-grained fragments used when JavaScript inserts text around HTML tags.
  Object.assign(P, {
    'Please fix:': 'Plis stretim:',
    'Couldn\'t save.': 'No savve save.',
    'The phone may be full.': 'Phone savve hem fulap.',
    'Type the name of at least one person.': 'Typeim nem bilong at least wanfala person.',
    'Confirm that each person agreed.': 'Confirmim each person hem agree.',
    'Confirm that each named person (or their parent or guardian) agreed to share this story.': 'Confirmim each person wea nem bilong hem stap (or parent or guardian bilong hem) agree for shareim disfala story.',
    'Upload your entries so photos can be cleared from the phone.': 'Uploadim olketa ripot bilong iu mekem olketa photo savve lusim phone.',
    'Opens straight to your reports and works with no signal.': 'Open stret long olketa ripot bilong iu and waka taem no signal.',
    'Saved ✓': 'Save finis ✓',
    'Changes not saved yet.': 'Olketa change no save yet.',
    'They are saved on': 'Olketa save long',
    'They will upload the next time you sign in': 'Bae olketa upload next taem iu login',
    'on this phone': 'long disfala phone',
    'You can\'t open them from another phone, and other people who sign in here can\'t see them.': 'Iu no savve openim olketa from nara phone, and olketa nara man wea login hia no savve lukim olketa.',
    'This person is a child (under 18)': 'Disfala person hem pikinini (anda 18)',
    'Please check this entry.': 'Plis checkim disfala ripot.',
    'Fix it and submit again.': 'Stretim and sendem moa.',
    'Try another photo, or take a new one.': 'Traem nara photo, or tekem niu wan.',
    'Date recorded automatically:': 'Date record seleva:',
    'Photo you just added': 'Photo wea iu addim jes',
    'Photo needing consent': 'Photo wea needim permission',
    'No changes since the last save': 'No change bihaen last save',
    'Nothing to save yet': 'No samting for save yet',
    'Last entry: none yet': 'Last ripot: no eni yet',
    'People you met (optional)': 'Olketa pipol wea iu meetim (optional)',
    'New people served since the previous report': 'Niu pipol wea kasem help bihaen last ripot',
    'Please wait.': 'Plis wet lelebet.',
    'The upload is still running.': 'Upload hem waka yet.',
    'Not signed in.': 'Iu no sign in yet.'
  });


  Object.assign(P, {
    'Choose version': 'Chusim version',
    'Business metrics': 'Namba bilong bisnis',
    'never': 'no enitaem',
    'Entry (no project yet)': 'Ripot (no project yet)',
    'Type not chosen': 'No chusim kaen yet',
    'Phone storage is': 'Storage bilong phone hem',
    'full. Upload your entries so photos can be cleared from the phone.': 'fulap. Uploadim olketa ripot bilong iu mekem olketa photo savve lusim phone.'
  });


  // Translator-assisted Pijin wording supplied by the project user.
  // These entries intentionally override the earlier starter translations.
  Object.assign(P, {
    'Field app': 'Fild ap',
    'Home': 'Houm',
    'New entry': 'Niu entri',
    'My entries': 'Mi olketa entri',
    'Account': 'Akaont',
    'Language': 'Langwis',
    'Sync': 'Sink',
    'Upload now': 'Uplod nao',
    'Upload settings': 'Seting blong uplod',
    'Needs attention': 'Nidim atenshen',
    'Drafts': 'Draft',
    'Not uploaded': 'No uplod',
    'When to upload': 'Wen for uplod',
    'Automatically': 'Otomatikli',
    'Only on Wi-Fi': 'Onli long Wi-Fi',
    'Only when I tap “Upload now”': 'Onli taem mi tapim Uplod nao',
    'This phone': 'Dis fon',
    'Password': 'Paswod',
    'Change my password': 'Senisim mi paswod',
    'Sign out': 'Saen aot',
    'Stay signed in': 'Stap saen in',
    'Loading…': 'Lodim…',
    'All clear.': 'Olgeta klin.',
    'Nothing needs your attention.': 'Nating nidim atenshen blong iu.',
    'Nothing you need to do.': 'Nating iu nid for duim.'
  });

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
