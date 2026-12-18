const { verifyAccess } = require('../services/token.service');
function requireAuth(req, res, next) {
  const h = req.headers.authorization || '';
  try { req.user = verifyAccess(h.startsWith('Bearer ') ? h.slice(7) : ''); }
  catch { return res.status(401).json({ error: 'unauthorized' }); }
  if (req.user.guest) return res.status(403).json({ error: 'guest_not_allowed' });
  next();
}
const requireAdmin = (req, res, next) => (req.user?.role === 'admin' ? next() : res.status(403).json({ error: 'not_allowed' }));
module.exports = { requireAuth, requireAdmin };
