/* Admin → Content: upload a new photo (update 15).
   The browser makes 480, 960 and (for big photos) 1600 px JPEG copies, then
   uploads them. Inside a page's photo picker the new photo is added to the
   choices and chosen; on the Photo library page the list reloads. */
(function () {
  'use strict';
  function load(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }
  function draw(img, max) {
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return new Promise(resolve => c.toBlob(resolve, 'image/jpeg', 0.82));
  }
  const token = () => { const t = document.querySelector('input[name="_csrf"]'); return t ? t.value : ''; };

  function addChoice(name, alt, src, target) {
    // Every single-photo picker on the page gets the new photo; the one it
    // was uploaded from also selects it.
    document.querySelectorAll('.photo-picker .photo-grid').forEach(grid => {
      const first = grid.querySelector('input[type="radio"]');
      if (!first) return;
      const label = document.createElement('label');
      label.className = 'photo-choice';
      const input = document.createElement('input');
      input.type = 'radio'; input.name = first.name; input.value = name;
      input.setAttribute('data-photo-choice', ''); input.dataset.alt = alt;
      const img = document.createElement('img');
      img.src = src; img.alt = ''; img.width = 160; img.height = 120;
      const span = document.createElement('span'); span.textContent = alt;
      label.append(input, img, span);
      const none = grid.querySelector('.photo-none');
      if (none && none.nextSibling) grid.insertBefore(label, none.nextSibling); else grid.append(label);
      if (first.name === target) { input.checked = true; input.dispatchEvent(new Event('change', { bubbles: true })); }
    });
  }

  document.querySelectorAll('[data-photo-upload]').forEach(box => {
    const file = box.querySelector('[data-up-file]');
    const alt = box.querySelector('[data-up-alt]');
    const go = box.querySelector('[data-up-go]');
    const status = box.querySelector('[data-up-status]');
    const say = (msg, bad) => { status.textContent = msg; status.classList.toggle('error-text', !!bad); };
    go.addEventListener('click', async () => {
      const f = file.files && file.files[0];
      const consent = box.querySelector('[data-up-consent]:checked');
      if (!f) { say('Choose a photo first.', true); file.focus(); return; }
      if (alt.value.trim().length < 5) { say('Describe the photo in a few words.', true); alt.focus(); return; }
      if (!consent) { say('Say whether anyone can be recognised in the photo.', true); box.querySelector('[data-up-consent]').focus(); return; }
      go.disabled = true;
      say('Preparing the photo…');
      try {
        let img;
        try { img = await load(f); } catch (e) { throw new Error('This browser couldn’t open that file. JPEG, PNG and WebP photos work.'); }
        if (Math.max(img.width, img.height) < 400) throw new Error('That photo is too small for the website (at least 400 px wide).');
        const fd = new FormData();
        fd.append('_csrf', token());
        fd.append('alt', alt.value.trim());
        fd.append('consent', consent.value);
        fd.append('p480', await draw(img, 480), 'p480.jpg');
        fd.append('p960', await draw(img, 960), 'p960.jpg');
        if (Math.max(img.width, img.height) >= 1200) fd.append('p1600', await draw(img, 1600), 'p1600.jpg');
        say('Uploading…');
        const res = await fetch('/admin/content/photos', { method: 'POST', body: fd, credentials: 'same-origin', headers: { Accept: 'application/json', 'x-csrf-token': token() } });
        let data = {};
        try { data = await res.json(); } catch (e) { /* not JSON */ }
        if (!res.ok) throw new Error(data.error || 'The photo couldn’t be uploaded. Please try again.');
        if (!box.dataset.target) { say('Uploaded. Refreshing the list…'); location.reload(); return; }
        addChoice(data.name, data.alt, data.src, box.dataset.target);
        say('Uploaded and chosen. Save your draft to keep it.');
        file.value = ''; alt.value = ''; consent.checked = false;
      } catch (err) {
        say(err.message, true);
      } finally {
        go.disabled = false;
      }
    });
  });
})();
