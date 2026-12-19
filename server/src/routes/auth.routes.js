const router = require('express').Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const users = require('../repos/users');
const otp = require('../services/otp.service');
const tokens = require('../services/token.service');
const matches = require('../repos/matches');
const otps = require('../repos/otps');
const cloud = require('../services/cloudinary.service');
const { isOffensive } = require('../profanity');
const { authLimiter, otpLimiter } = require('../middleware/limits');

const RESERVED = /^(admin|administrator|support|moderator|mod|staff|official|gyan ?26?|system)$/i;
const nameAllowed = n => !isOffensive(n) && !RESERVED.test(String(n).trim());

const USERNAME = /^[A-Za-z0-9_ ]{3,20}$/, EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const fail = (res, status, error) => res.status(status).json({ error });
const publicUser = u => ({ id: u.id, name: u.username, email: u.email, avatarUrl: u.avatarUrl || '', emailVerified: !!u.emailVerified, role: u.role, guest: false });
const session = async (u, req) => { users.update(u.id, { lastLoginAt: new Date() }).catch(() => {}); return { ...(await tokens.issueSession(u, req.headers['user-agent'])), user: publicUser(u) }; };
const clean = s => String(s || '').trim();

router.use(authLimiter);

// 1) Register -> creates an unverified account and emails a 6-digit code
router.post('/register', async (req, res) => {
  const username = clean(req.body.username), email = clean(req.body.email).toLowerCase(), password = String(req.body.password || '');
  if (!USERNAME.test(username) || !EMAIL.test(email) || password.length < 8) return fail(res, 400, 'invalid_input');
  if (!nameAllowed(username)) return fail(res, 400, 'name_not_allowed');
  const byName = await users.findByUsername(username), byMail = await users.findByEmail(email);
  if (byMail?.emailVerified) return fail(res, 409, 'email_taken');
  if (byName && byName.id !== byMail?.id) {
    if (byName.emailVerified) return fail(res, 409, 'name_taken');
    await users.remove(byName.id);                              // abandoned, never verified: the name is free again
  }
  const passwordHash = await bcrypt.hash(password, 12);
  if (byMail) await users.update(byMail.id, { username, usernameLower: username.toLowerCase(), passwordHash });   // unverified retry
  else await users.create({ username, email, passwordHash });
  await otp.issue({ to: email, name: username, purpose: 'verify' });
  res.status(201).json({ needsVerification: true, email });
});

// 2) Verify email with the code -> signs the user in
router.post('/verify-email', otpLimiter, async (req, res) => {
  const email = clean(req.body.email).toLowerCase();
  const u = await users.findByEmail(email);
  if (!u) return fail(res, 400, 'otp_expired');
  await otp.check(email, 'verify', req.body.otp);
  const v = await users.update(u.id, { emailVerified: true });
  res.json(await session(v, req));
});

router.post('/resend-otp', otpLimiter, async (req, res) => {
  const email = clean(req.body.email).toLowerCase(), u = await users.findByEmail(email);
  if (u && !u.emailVerified) await otp.issue({ to: email, name: u.username, purpose: 'verify' });
  res.json({ ok: true });                                    // same answer either way (does not reveal which emails exist)
});

// 3) Login with email OR username
router.post('/login', async (req, res) => {
  const u = await users.findByIdentifier(clean(req.body.identifier || req.body.username || req.body.email));
  const ok = !!u?.id && !!u.passwordHash && (await bcrypt.compare(String(req.body.password || ''), u.passwordHash));
  if (!ok) return fail(res, 401, 'wrong_credentials');
  if (u.banned) return fail(res, 403, 'banned');
  if (!u.emailVerified) { await otp.issue({ to: u.email, name: u.username, purpose: 'verify' }).catch(() => {}); return res.status(403).json({ error: 'email_not_verified', email: u.email }); }
  res.json(await session(u, req));
});

// 4) Token refresh / logout
router.post('/refresh', async (req, res) => {
  const r = await tokens.rotate(String(req.body.refreshToken || ''));
  if (!r) return fail(res, 401, 'unauthorized');
  if (r.user.banned) { await tokens.revoke(r.user.id, r.refreshToken); return fail(res, 403, 'banned'); }
  users.update(r.user.id, { lastLoginAt: new Date() }).catch(() => {});      // the app refreshes on every launch = last seen
  res.json({ token: r.token, refreshToken: r.refreshToken, user: publicUser(r.user) });
});
router.post('/logout', async (req, res) => {
  try { const p = require('jsonwebtoken').decode(String(req.body.refreshToken || '')); if (p?.id) await tokens.revoke(p.id, req.body.refreshToken); } catch {}
  res.json({ ok: true });
});

// 5) Forgot / reset password
router.post('/forgot-password', otpLimiter, async (req, res) => {
  const email = clean(req.body.email).toLowerCase(), u = await users.findByEmail(email);
  if (u?.emailVerified) await otp.issue({ to: email, name: u.username, purpose: 'reset' }).catch(e => { if (e.code !== 'otp_wait') throw e; });
  res.json({ ok: true });
});
router.post('/reset-password', otpLimiter, async (req, res) => {
  const email = clean(req.body.email).toLowerCase(), password = String(req.body.password || '');
  if (password.length < 8) return fail(res, 400, 'invalid_input');
  const u = await users.findByEmail(email);
  if (!u) return fail(res, 400, 'otp_expired');
  await otp.check(email, 'reset', req.body.otp);
  await users.update(u.id, { passwordHash: await bcrypt.hash(password, 12), sessions: [] });   // logs out every device
  res.json({ ok: true });
});

// Guest: no email, no database record, no leaderboard
router.post('/guest', (req, res) => {
  const typed = String(req.body?.name || '').replace(/[^A-Za-z0-9_ ]/g, '').slice(0, 20);
  if (typed && !nameAllowed(typed)) return fail(res, 400, 'name_not_allowed');
  const name = typed || 'Guest' + Math.floor(Math.random() * 9000 + 1000);
  const u = { id: 'g_' + crypto.randomUUID(), name, guest: true };
  res.json({ token: tokens.signAccess(u), user: u });
});

// 6) Delete my account (Google Play requires this, also reachable from the web page /delete-account).
//    Needs the password, so nobody else can delete an account. Removes the account, its sessions, codes, avatar and certificates.
//    Match history stays for the other players, with this player's name replaced by "Deleted player".
router.post('/delete-account', async (req, res) => {
  const u = await users.findByIdentifier(clean(req.body.identifier || req.body.email));
  const ok = !!u?.id && !!u.passwordHash && (await bcrypt.compare(String(req.body.password || ''), u.passwordHash));
  if (!ok) return fail(res, 401, 'wrong_credentials');
  await require('../services/account.service').deleteAccount(u);
  res.json({ ok: true });
});
module.exports = router;
