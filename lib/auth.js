// Role-based access. Roles (spec decision 2):
//   admin  – everything, incl. CSV export and user management
//   editor – edit + publish content, work inquiries and field entries
//   viewer – read only
//   field  – field app only
const STAFF_ROLES = ['admin', 'editor', 'viewer'];

function requireLogin(req, res, next) {
  if (req.session.user) return next();
  // API calls get a 401 instead of a redirect so the field app can show
  // "Sign in to upload" without losing anything saved on the phone.
  if (req.originalUrl.startsWith('/api/')) return res.status(401).json({ error: 'signed_out' });
  // Field app pages send people to the field login, which lives INSIDE the
  // installed app (/field/...), so Android never drops them into a browser bar.
  if (req.originalUrl.startsWith('/field')) return res.redirect('/field/login');
  req.session.returnTo = req.originalUrl;
  return res.redirect('/login');
}

// requireRole('admin','editor') -> only those roles may continue.
function requireRole(...roles) {
  return (req, res, next) => {
    const user = req.session.user;
    if (!user) return requireLogin(req, res, next);
    if (roles.includes(user.role)) return next();
    if (req.originalUrl.startsWith('/api/')) return res.status(403).json({ error: 'forbidden' });
    // Field staff who wander into /admin land back in their app.
    if (user.role === 'field') return res.redirect('/field');
    return res.status(403).render('admin/forbidden', { title: 'Not allowed' });
  };
}

const can = {
  edit: u => ['admin', 'editor'].includes(u?.role),     // change inquiries, entries, content
  publish: u => ['admin', 'editor'].includes(u?.role),
  admin: u => u?.role === 'admin',                       // export, users, audit, import
};

module.exports = { requireLogin, requireRole, can, STAFF_ROLES };
