// Where field photos (and import scratch files) are kept on disk.
//
// WHY THIS EXISTS: by default they live in <app>/uploads. On Elastic
// Beanstalk every deploy replaces the app folder, so photos saved there are
// DELETED on the next push to main. On AWS set the environment property
// UPLOAD_DIR=/var/app/uploads (outside the app folder; .ebextensions/uploads.config
// creates it). Then photos survive deploys. They still live on one server's
// disk, so the long-term fix is S3 (see DEPLOYMENT.md).
//
// If UPLOAD_DIR is set but can't be created/written, we log a warning and
// fall back to <app>/uploads instead of crashing the site.
const fs = require('fs');
const path = require('path');

const DEFAULT = path.join(__dirname, '..', 'uploads');

function pick() {
  const wanted = process.env.UPLOAD_DIR;
  if (wanted) {
    try {
      fs.mkdirSync(path.join(wanted, 'tmp'), { recursive: true });
      fs.accessSync(wanted, fs.constants.W_OK);
      return path.resolve(wanted);
    } catch (err) {
      console.warn(`[uploads] UPLOAD_DIR "${wanted}" is not usable (${err.code || err.message}); using ${DEFAULT}`);
    }
  }
  fs.mkdirSync(path.join(DEFAULT, 'tmp'), { recursive: true });
  return DEFAULT;
}

const UPLOAD_DIR = pick();
module.exports = { UPLOAD_DIR, TMP_DIR: path.join(UPLOAD_DIR, 'tmp') };
