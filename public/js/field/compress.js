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

  window.compressPhoto = async function (file) {
    const img = await load(file);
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
