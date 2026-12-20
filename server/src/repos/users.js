// All user database access lives here. Uses MongoDB when MONGODB_URI is set, otherwise an in-memory map.
const crypto = require('crypto');
const { usingMongo } = require('../config/db');
const mem = new Map();
const M = () => require('../models/User');
const plain = d => (d && d.toObject ? d.toObject() : d) || null;
const clone = o => (o ? JSON.parse(JSON.stringify(o)) : null);

async function create({ username, email, passwordHash, role = 'user', emailVerified = false }) {
  const doc = { username, usernameLower: username.toLowerCase(), email: email.toLowerCase(), passwordHash, role, emailVerified,
    avatarUrl: '', stats: { games: 0, wins: 0, points: 0 }, sessions: [] };
  if (usingMongo()) return plain(await M().create(doc));
  const u = { id: 'u_' + crypto.randomUUID(), ...doc, createdAt: new Date().toISOString() };
  mem.set(u.id, u); return clone(u);
}
async function findOne(pred, query) {
  if (usingMongo()) return plain(await M().findOne(query).lean());
  return clone([...mem.values()].find(pred));
}
const findById = id => findOne(u => u.id === id, { id });
const findByEmail = e => findOne(u => u.email === String(e).toLowerCase(), { email: String(e).toLowerCase() });
const findByUsername = n => findOne(u => u.usernameLower === String(n).toLowerCase(), { usernameLower: String(n).toLowerCase() });
const findByIdentifier = x => (String(x).includes('@') ? findByEmail(x) : findByUsername(x));

async function update(id, patch) {
  if (usingMongo()) return plain(await M().findOneAndUpdate({ id }, { $set: patch }, { returnDocument: 'after' }).lean());
  const u = mem.get(id); if (!u) return null; Object.assign(u, patch); return clone(u);
}
async function addSession(id, s) {                           // keep the 5 newest sessions
  if (usingMongo()) return M().updateOne({ id }, { $push: { sessions: { $each: [s], $slice: -5 } } });
  const u = mem.get(id); u.sessions = [...u.sessions, s].slice(-5);
}
async function removeSession(id, tokenHash) {
  if (usingMongo()) return M().updateOne({ id }, { $pull: { sessions: { tokenHash } } });
  const u = mem.get(id); if (u) u.sessions = u.sessions.filter(x => x.tokenHash !== tokenHash);
}
async function clearSessions(id) { return update(id, { sessions: [] }); }
async function incStats(id, { games = 0, wins = 0, points = 0 }) {
  if (usingMongo()) return M().updateOne({ id }, { $inc: { 'stats.games': games, 'stats.wins': wins, 'stats.points': points } });
  const u = mem.get(id); if (u) { u.stats.games += games; u.stats.wins += wins; u.stats.points += points; }
}
async function top(n = 50) {
  if (usingMongo()) return (await M().find({ 'stats.games': { $gt: 0 } }).sort({ 'stats.points': -1 }).limit(n).lean())
    .map(u => ({ id: u.id, name: u.username, avatarUrl: u.avatarUrl, ...u.stats }));
  return [...mem.values()].filter(u => u.stats.games > 0).sort((a, b) => b.stats.points - a.stats.points).slice(0, n)
    .map(u => ({ id: u.id, name: u.username, avatarUrl: u.avatarUrl, ...u.stats }));
}
async function remove(id) {
  if (usingMongo()) return M().deleteOne({ id });
  mem.delete(id);
}

// ---------------- admin panel helpers ----------------
const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const FILTERS = { banned: u => u.banned, unverified: u => !u.emailVerified, admins: u => u.role === 'admin', all: () => true };
const mongoFilter = f => ({ banned: { banned: true }, unverified: { emailVerified: false }, admins: { role: 'admin' } }[f] || {});
const adminShape = u => ({ id: u.id, name: u.username, email: u.email, emailVerified: !!u.emailVerified, role: u.role, banned: !!u.banned, banReason: u.banReason || '',
  warnings: u.warnings || 0, lastWarning: u.lastWarning || '', stats: u.stats || { games: 0, wins: 0, points: 0 }, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt || null,
  avatarUrl: u.avatarUrl || '', devices: (u.sessions || []).map(s => ({ device: s.device || 'unknown', createdAt: s.createdAt, expiresAt: s.expiresAt })) });

async function adminList({ q = '', filter = 'all', page = 1, limit = 20 } = {}) {
  const skip = (page - 1) * limit;
  if (usingMongo()) {
    const f = mongoFilter(filter);
    if (q) { const rx = new RegExp(esc(q), 'i'); f.$or = [{ username: rx }, { email: rx }]; }
    const [rows, total] = await Promise.all([M().find(f).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(), M().countDocuments(f)]);
    return { rows: rows.map(adminShape), total };
  }
  const ql = q.toLowerCase();
  const all = [...mem.values()].filter(FILTERS[filter] || FILTERS.all).filter(u => !ql || u.username.toLowerCase().includes(ql) || u.email.includes(ql))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return { rows: all.slice(skip, skip + limit).map(adminShape), total: all.length };
}
async function adminGet(id) { const u = await findById(id); return u ? adminShape(u) : null; }

// day boundaries in the admin's time zone (default India, +05:30)
const TZ_MIN = Number(process.env.ADMIN_TZ_OFFSET_MIN || 330);
const tzString = () => { const a = Math.abs(TZ_MIN); return (TZ_MIN < 0 ? '-' : '+') + String(Math.floor(a / 60)).padStart(2, '0') + ':' + String(a % 60).padStart(2, '0'); };
function startOfToday() { const now = Date.now() + TZ_MIN * 60000; return new Date(now - (now % 864e5) - TZ_MIN * 60000); }
const daysAgo = n => new Date(startOfToday().getTime() - n * 864e5);
const dayKey = d => new Date(new Date(d).getTime() + TZ_MIN * 60000).toISOString().slice(0, 10);
function lastDays(n) { return Array.from({ length: n }, (_, i) => dayKey(daysAgo(n - 1 - i))); }

async function counts() {
  const today = startOfToday(), week = daysAgo(6);
  if (usingMongo()) {
    const c = f => M().countDocuments(f);
    const [total, verified, banned, admins, newToday, newWeek] = await Promise.all([c({}), c({ emailVerified: true }), c({ banned: true }), c({ role: 'admin' }), c({ createdAt: { $gte: today } }), c({ createdAt: { $gte: week } })]);
    return { total, verified, banned, admins, newToday, newWeek };
  }
  const all = [...mem.values()];
  return { total: all.length, verified: all.filter(u => u.emailVerified).length, banned: all.filter(u => u.banned).length, admins: all.filter(u => u.role === 'admin').length,
    newToday: all.filter(u => new Date(u.createdAt) >= today).length, newWeek: all.filter(u => new Date(u.createdAt) >= week).length };
}
async function perDay(n = 14) {
  const keys = lastDays(n), out = Object.fromEntries(keys.map(k => [k, 0]));
  if (usingMongo()) {
    const rows = await M().aggregate([{ $match: { createdAt: { $gte: daysAgo(n - 1) } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: tzString() } }, c: { $sum: 1 } } }]);
    for (const r of rows) if (r._id in out) out[r._id] = r.c;
  } else for (const u of mem.values()) { const k = dayKey(u.createdAt); if (k in out) out[k]++; }
  return keys.map(k => ({ day: k, count: out[k] }));
}
const allUsers = async () => (usingMongo() ? (await M().find().sort({ createdAt: -1 }).lean()) : [...mem.values()]).map(adminShape);

// Of these account ids, the ones that are banned or no longer exist (used to close their open connections).
async function invalidAmong(ids) {
  if (!ids.length) return new Set();
  if (usingMongo()) {
    const ok = new Set((await M().find({ id: { $in: ids }, banned: { $ne: true } }).select('id').lean()).map(u => u.id));
    return new Set(ids.filter(id => !ok.has(id)));
  }
  return new Set(ids.filter(id => { const u = mem.get(id); return !u || u.banned; }));
}
module.exports = { invalidAmong, adminList, adminGet, counts, perDay, allUsers, startOfToday, daysAgo, dayKey, lastDays, tzString, remove, create, findById, findByEmail, findByUsername, findByIdentifier, update, addSession, removeSession, clearSessions, incStats, top };
