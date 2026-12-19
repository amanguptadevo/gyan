// Admin panel API. Every route except /login needs a signed-in account whose role is "admin" IN THE DATABASE
// (a demoted or banned admin loses access immediately, not when the token expires).
const express = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');
const users = require('../repos/users');
const matches = require('../repos/matches');
const reports = require('../repos/reports');
const adminlog = require('../repos/adminlog');
const settings = require('../repos/settings');
const tokens = require('../services/token.service');
const account = require('../services/account.service');
const blocklist = require('../services/blocklist');
const email = require('../services/email.service');
const cloud = require('../services/cloudinary.service');
const monitoring = require('../monitoring');
const { requireAuth } = require('../middleware/auth');
const { isOffensive } = require('../profanity');

const USERNAME = /^[A-Za-z0-9_ ]{3,20}$/;
const bad = (res, status, error) => res.status(status).json({ error });
const clean = s => String(s || '').trim();
const page = q => Math.max(1, parseInt(q.page, 10) || 1);
const limitFor = (windowMin, max) => rateLimit({ windowMs: windowMin * 60 * 1000, limit: max, standardHeaders: true, legacyHeaders: false, skip: () => env.isTest, message: { error: 'too_many_requests' } });
const loginLimiter = limitFor(15, 10);          // stricter than the normal login: admin accounts are the best target
const apiLimiter = limitFor(15, 600);

// CSV cell: quotes escaped, and a leading = + - @ is neutralised so a spreadsheet never runs it as a formula
const cell = v => { let s = v == null ? '' : v instanceof Date ? v.toISOString() : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
const csv = (head, rows) => [head.map(cell).join(','), ...rows.map(r => r.map(cell).join(','))].join('\r\n');

module.exports = ({ io, roomsApi }) => {
  const r = express.Router();
  r.use(express.json({ limit: '20kb' }));

  const log = (req, action, target, detail = '') => adminlog.add({ adminId: req.admin.id, adminName: req.admin.username, action,
    targetType: target.type || '', targetId: target.id || '', targetName: target.name || '', detail: String(detail).slice(0, 300) }).catch(e => monitoring.capture(e));
  const kick = id => { for (const s of io.sockets.sockets.values()) if (s.data.user && s.data.user.id === id) s.disconnect(true); };

  // ---- login (separate from the app's login, with a stricter limit) ----
  r.post('/login', loginLimiter, async (req, res) => {
    const u = await users.findByIdentifier(clean(req.body.identifier));
    const ok = u && (await bcrypt.compare(String(req.body.password || ''), u.passwordHash));
    if (!ok || u.role !== 'admin' || u.banned || !u.emailVerified) {                // same answer for every failure
      adminlog.add({ adminId: u && u.id || '', adminName: clean(req.body.identifier).slice(0, 40), action: 'login_failed', targetType: 'admin', detail: req.ip || '' }).catch(() => {});
      return bad(res, 401, 'wrong_credentials');
    }
    users.update(u.id, { lastLoginAt: new Date() }).catch(() => {});
    adminlog.add({ adminId: u.id, adminName: u.username, action: 'login', targetType: 'admin', targetId: u.id, targetName: u.username }).catch(() => {});
    res.json({ ...(await tokens.issueSession(u, 'admin panel')), name: u.username });
  });

  // ---- everything below needs an admin ----
  r.use(apiLimiter, requireAuth, async (req, res, next) => {
    const u = await users.findById(req.user.id);
    if (!u || u.role !== 'admin' || u.banned) return bad(res, 403, 'not_allowed');
    req.admin = u; next();
  });

  r.get('/me', (req, res) => res.json({ id: req.admin.id, name: req.admin.username }));

  // Dashboard + charts
  r.get('/overview', async (req, res) => {
    const today = users.startOfToday(), week = users.daysAgo(6);
    const [uc, gToday, gWeek, gTotal, openReports, usersPerDay, gamesPerDay] = await Promise.all([users.counts(), matches.countSince(today), matches.countSince(week), matches.countSince(null),
      reports.countOpen(), users.perDay(14), matches.perDay(14)]);
    const live = roomsApi.adminRooms();
    res.json({ players: uc, games: { today: gToday, week: gWeek, total: gTotal }, online: io.engine.clientsCount, liveRooms: live.length, playersInRooms: live.reduce((n, x) => n + x.players.filter(p => p.connected).length, 0),
      openReports, usersPerDay, gamesPerDay });
  });

  // Players
  r.get('/users', async (req, res) => res.json(await users.adminList({ q: clean(req.query.q).slice(0, 60), filter: String(req.query.filter || 'all'), page: page(req.query) })));
  r.get('/users/:id', async (req, res) => {
    const u = await users.adminGet(req.params.id); if (!u) return bad(res, 404, 'not_found');
    const [history, reps] = await Promise.all([matches.forPlayer(u.id, 20), reports.forTarget(u.id)]);
    const online = [...io.sockets.sockets.values()].some(s => s.data.user && s.data.user.id === u.id);
    res.json({ user: u, online, matches: history, reports: reps });
  });
  const target = async (req, res) => { const u = await users.findById(req.params.id); if (!u) { bad(res, 404, 'not_found'); return null; } return u; };
  const ref = u => ({ type: 'user', id: u.id, name: u.username });
  const isLastAdmin = async () => (await users.counts()).admins <= 1;

  r.post('/users/:id/ban', async (req, res) => {
    const u = await target(req, res); if (!u) return;
    if (u.id === req.admin.id) return bad(res, 400, 'cannot_do_to_yourself');
    if (u.role === 'admin') return bad(res, 400, 'remove_admin_first');
    const reason = clean(req.body.reason).slice(0, 200); if (!reason) return bad(res, 400, 'reason_needed');
    await users.update(u.id, { banned: true, banReason: reason, bannedAt: new Date(), sessions: [] }); kick(u.id);
    await log(req, 'ban', ref(u), reason); res.json({ ok: true });
  });
  r.post('/users/:id/unban', async (req, res) => {
    const u = await target(req, res); if (!u) return;
    await users.update(u.id, { banned: false, banReason: '', bannedAt: null }); await log(req, 'unban', ref(u)); res.json({ ok: true });
  });
  r.post('/users/:id/logout', async (req, res) => {
    const u = await target(req, res); if (!u) return;
    await users.update(u.id, { sessions: [] }); kick(u.id); await log(req, 'logout_all_devices', ref(u)); res.json({ ok: true });
  });
  r.post('/users/:id/role', async (req, res) => {
    const u = await target(req, res); if (!u) return;
    const role = req.body.role === 'admin' ? 'admin' : 'user';
    if (u.id === req.admin.id) return bad(res, 400, 'cannot_do_to_yourself');
    if (role === 'user' && u.role === 'admin' && (await isLastAdmin())) return bad(res, 400, 'last_admin');
    if (role === 'admin' && (u.banned || !u.emailVerified)) return bad(res, 400, 'not_allowed');
    await users.update(u.id, { role, sessions: [] }); kick(u.id); await log(req, role === 'admin' ? 'make_admin' : 'remove_admin', ref(u)); res.json({ ok: true });
  });
  r.post('/users/:id/rename', async (req, res) => {
    const u = await target(req, res); if (!u) return;
    const name = clean(req.body.name);
    if (!USERNAME.test(name) || isOffensive(name)) return bad(res, 400, 'name_not_allowed');
    const other = await users.findByUsername(name); if (other && other.id !== u.id) return bad(res, 409, 'name_taken');
    await users.update(u.id, { username: name, usernameLower: name.toLowerCase() });
    await log(req, 'rename', ref(u), `${u.username} -> ${name}`); res.json({ ok: true });
  });
  r.post('/users/:id/reset-stats', async (req, res) => {
    const u = await target(req, res); if (!u) return;
    await users.update(u.id, { stats: { games: 0, wins: 0, points: 0 } }); await log(req, 'reset_stats', ref(u)); res.json({ ok: true });
  });
  const warn = async (req, u, note) => {
    const n = clean(note).slice(0, 200) || 'Please follow the game rules.';
    await users.update(u.id, { warnings: (u.warnings || 0) + 1, lastWarning: n });
    for (const s of io.sockets.sockets.values()) if (s.data.user && s.data.user.id === u.id) s.emit('admin:warning', { message: n });
    await log(req, 'warn', ref(u), n);
  };
  r.post('/users/:id/warn', async (req, res) => { const u = await target(req, res); if (!u) return; await warn(req, u, req.body.note); res.json({ ok: true }); });
  r.delete('/users/:id', async (req, res) => {
    const u = await target(req, res); if (!u) return;
    if (u.id === req.admin.id) return bad(res, 400, 'cannot_do_to_yourself');
    if (u.role === 'admin') return bad(res, 400, 'remove_admin_first');
    kick(u.id); await account.deleteAccount(u); await log(req, 'delete_account', ref(u), u.email); res.json({ ok: true });
  });

  // Reports: dismiss / warn / ban. Every action marks the report reviewed.
  r.get('/reports', async (req, res) => res.json(await reports.list({ status: ['open', 'reviewed', 'all'].includes(req.query.status) ? req.query.status : 'open', page: page(req.query) })));
  r.post('/reports/:id', async (req, res) => {
    const rep = await reports.get(req.params.id); if (!rep) return bad(res, 404, 'not_found');
    if (rep.status === 'reviewed') return bad(res, 409, 'already_reviewed');
    const action = String(req.body.action || ''); if (!['dismiss', 'warn', 'ban'].includes(action)) return bad(res, 400, 'invalid_input');
    const note = clean(req.body.note);
    if (action !== 'dismiss') {
      const u = await users.findById(rep.reportedId);
      if (!u) return bad(res, 400, 'no_account');                       // guests have no account to warn or ban
      if (action === 'warn') await warn(req, u, note || 'A player reported you: ' + rep.reason.replace(/_/g, ' '));
      else {
        if (u.role === 'admin' || u.id === req.admin.id) return bad(res, 400, 'remove_admin_first');
        await users.update(u.id, { banned: true, banReason: note || 'Reported: ' + rep.reason.replace(/_/g, ' '), bannedAt: new Date(), sessions: [] }); kick(u.id);
        await log(req, 'ban', ref(u), 'from report ' + rep.id);
      }
    }
    await reports.review(rep.id, { action, note, adminName: req.admin.username });
    await log(req, 'report_' + action, { type: 'report', id: rep.id, name: rep.reportedName }, note); res.json({ ok: true });
  });

  // Leaderboard and matches
  r.get('/leaderboard', async (req, res) => res.json(await users.top(100)));
  r.get('/matches', async (req, res) => res.json(await matches.adminList({ mode: req.query.mode, level: req.query.level, from: req.query.from, to: req.query.to }, page(req.query))));
  r.get('/matches/:matchId', async (req, res) => { const m = await matches.adminGet(req.params.matchId); m ? res.json(m) : bad(res, 404, 'not_found'); });

  // Live rooms
  r.get('/rooms', (req, res) => res.json(roomsApi.adminRooms()));
  r.post('/rooms/:code/close', async (req, res) => {
    if (!roomsApi.adminCloseRoom(req.params.code)) return bad(res, 404, 'not_found');
    await log(req, 'close_room', { type: 'room', id: req.params.code.toUpperCase(), name: req.params.code.toUpperCase() }); res.json({ ok: true });
  });

  // Health + email test
  r.get('/health', async (req, res) => {
    const db = require('../config/db');
    res.json({ database: db.isConnected() ? 'MongoDB connected' : env.mongoUri ? 'MongoDB NOT connected' : 'Memory only (data is lost on restart)',
      email: email.enabled() ? 'EmailJS configured' : 'EmailJS NOT configured', cloudinary: cloud.enabled() ? 'Cloudinary configured' : 'Cloudinary not configured',
      sentry: monitoring.sentryOn() ? 'Sentry on' : 'Sentry off', loginSecrets: /change-me/.test(env.jwt.accessSecret + env.jwt.refreshSecret) ? 'DEFAULT - UNSAFE' : 'custom (good)',
      uptimeMinutes: Math.round(process.uptime() / 60), memoryMB: Math.round(process.memoryUsage().rss / 1048576), node: process.version, errors: monitoring.recentErrors() });
  });
  r.post('/test-email', async (req, res) => {
    const to = clean(req.body.to).toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to)) return bad(res, 400, 'invalid_input');
    try { const out = await email.sendOtpEmail({ to, name: 'Admin test', code: '123456', purpose: 'verify', minutes: 10 }); await log(req, 'test_email', { type: 'email', name: to });
      res.json({ ok: true, sent: !!out.sent, note: out.sent ? 'Email sent. Check the inbox and spam.' : 'EmailJS is not configured: nothing was sent.' });
    } catch (e) { res.status(502).json({ error: 'email_failed', detail: e.detail || e.message }); }
  });

  // Announcement shown in the app
  r.get('/announcement', async (req, res) => res.json(await settings.get('announcement', { text: '', active: false })));
  r.put('/announcement', async (req, res) => {
    const a = { text: clean(req.body.text).slice(0, 200), active: !!req.body.active && !!clean(req.body.text), updatedAt: new Date() };
    await settings.set('announcement', a); await log(req, 'announcement', { type: 'setting', name: 'announcement' }, a.active ? a.text : '(turned off)'); res.json(a);
  });

  // Bad words
  r.get('/badwords', (req, res) => res.json({ words: blocklist.list() }));
  r.post('/badwords', async (req, res) => { const list = await blocklist.add(req.body.word); await log(req, 'badword_add', { type: 'setting', name: clean(req.body.word) }); res.json({ words: list }); });
  r.delete('/badwords/:word', async (req, res) => { const list = await blocklist.remove(req.params.word); await log(req, 'badword_remove', { type: 'setting', name: req.params.word }); res.json({ words: list }); });
  r.get('/banned', async (req, res) => res.json(await users.adminList({ filter: 'banned', page: page(req.query), limit: 50 })));

  // Action log and CSV exports
  r.get('/log', async (req, res) => res.json(await adminlog.list(page(req.query))));
  r.get('/export/players.csv', async (req, res) => {
    const rows = await users.allUsers(); await log(req, 'export', { type: 'export', name: 'players' });
    res.type('text/csv').set('Content-Disposition', 'attachment; filename="gyan26-players.csv"').send(csv(
      ['id', 'name', 'email', 'verified', 'role', 'banned', 'games', 'wins', 'points', 'joined', 'last_login'],
      rows.map(u => [u.id, u.name, u.email, u.emailVerified, u.role, u.banned, u.stats.games, u.stats.wins, u.stats.points, u.createdAt, u.lastLoginAt])));
  });
  r.get('/export/matches.csv', async (req, res) => {
    const rows = await matches.exportAll(); await log(req, 'export', { type: 'export', name: 'matches' });
    res.type('text/csv').set('Content-Disposition', 'attachment; filename="gyan26-matches.csv"').send(csv(
      ['match', 'room', 'date', 'mode', 'level', 'rounds', 'players', 'winner', 'winner_points'],
      rows.map(m => { const w = m.players.find(p => p.rank === 1) || {}; return [m.matchId, m.code, m.date, m.mode, m.level, m.rounds, m.players.map(p => p.name).join(' | '), w.name, w.total]; })));
  });

  r.use((e, req, res, next) => {
    if (e.status && e.code) return res.status(e.status).json({ error: e.code });
    monitoring.capture(e, { path: req.path }); console.error('[admin]', e.message); res.status(500).json({ error: 'server_error' });
  });
  return r;
};
