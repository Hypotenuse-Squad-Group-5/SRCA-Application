/* Shrink photos ON THE PHONE before they are stored or uploaded.
   Runs entirely on the phone, so it works with NO signal.
   A 3–5 MB camera photo becomes roughly 80–150 KB (max 1024 px on the
   long side, JPEG quality 0.65). Start small; raise MAX/QUALITY if the
   office finds photos too low quality. We also make a tiny thumbnail so the
   full photo can be dropped from the phone after it uploads. */
(function () {
  const MAX = 1024, QUALITY = 0.65, THUMB = 200;

  async function load(file) {
    if (window.createImageBitmap) {
      try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { /* fall through */ }
    }
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }

  function draw(img, max, quality) {
    const w = img.width, h = img.height;
    const scale = Math.min(1, max / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
  }

  // iPhone photos are often HEIC ("IMG_1234.HEIC"). iPhone Safari converts
  // them to JPEG when you pick or take a photo here, but Chrome, Edge,
  // Brave and Android can't open HEIC at all. Say so plainly instead of a
  // vague failure. Formats that work: JPEG, PNG, WebP, GIF (and HEIC on
  // Safari). Everything is saved as a small JPEG.
  const isHeic = f => /^image\/hei[cf]/i.test(f.type || '') || /\.hei[cf]$/i.test(f.name || '');
  const friendly = msg => Object.assign(new Error(msg), { friendly: true });

  window.compressPhoto = async function (file) {
    if (file.type && !/^image\//i.test(file.type) && !isHeic(file)) {
      throw friendly('That file isn’t a photo. Choose a JPEG, PNG or WebP picture.');
    }
    let img;
    try {
      img = await load(file);
    } catch (e) {
      if (isHeic(file)) {
        throw friendly('This photo is in Apple’s HEIC format, which this browser can’t open. ' +
          'On an iPhone, take or choose the photo from this screen in Safari (it converts automatically). ' +
          'On a computer, open the photo and save or export it as JPEG first.');
      }
      throw friendly('This phone couldn’t open that picture. JPEG, PNG and WebP photos work.');
    }
    if (!img.width || !img.height) throw friendly('That picture looks empty or damaged. Try another photo.');
    const blob = await draw(img, MAX, QUALITY);
    const thumb = await draw(img, THUMB, 0.6);
    if (img.close) img.close();
    return { blob, thumb, bytes: blob.size, original_bytes: file.size };
  };

  window.formatBytes = function (n) {
    if (n == null) return '';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
    return (n / 1024 / 1024).toFixed(1) + ' MB';
  };
})();
