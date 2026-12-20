const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const env = require('../config/env');
const users = require('../repos/users');

const sha = t => crypto.createHash('sha256').update(t).digest('hex');
const ms = s => { const n = parseInt(s, 10), u = String(s).slice(-1); return n * ({ s: 1e3, m: 6e4, h: 36e5, d: 864e5 }[u] || 864e5); };

const signAccess = u => jwt.sign({ id: u.id, name: u.name || u.username, role: u.role || 'user', guest: !!u.guest }, env.jwt.accessSecret, { expiresIn: u.guest ? '7d' : env.jwt.accessExpires });
const verifyAccess = t => jwt.verify(t, env.jwt.accessSecret);

async function issueSession(user, device = '') {             // access + refresh pair; refresh is stored hashed
  const refresh = jwt.sign({ id: user.id, jti: crypto.randomUUID() }, env.jwt.refreshSecret, { expiresIn: env.jwt.refreshExpires });
  await users.addSession(user.id, { tokenHash: sha(refresh), device: String(device).slice(0, 60), createdAt: new Date(), expiresAt: new Date(Date.now() + ms(env.jwt.refreshExpires)) });
  return { token: signAccess(user), refreshToken: refresh };
}
async function rotate(refresh) {                             // one-time use: old refresh token is removed
  let p; try { p = jwt.verify(refresh, env.jwt.refreshSecret); } catch { return null; }
  const u = await users.findById(p.id);
  if (!u || !u.sessions.some(s => s.tokenHash === sha(refresh))) return null;
  const old = u.sessions.find(s => s.tokenHash === sha(refresh));
  await users.removeSession(u.id, sha(refresh));
  return { user: u, ...(await issueSession(u, old && old.device)) };      // the device name stays in the admin panel
}
const revoke = async (id, refresh) => users.removeSession(id, sha(refresh));
module.exports = { signAccess, verifyAccess, issueSession, rotate, revoke };
