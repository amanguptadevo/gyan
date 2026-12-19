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
module.exports = { remove, create, findById, findByEmail, findByUsername, findByIdentifier, update, addSession, removeSession, clearSessions, incStats, top };
