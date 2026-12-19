const { usingMongo } = require('../config/db');
const mem = [];
const M = () => require('../models/Match');

// Last 300 finished matches are also kept in memory: a certificate can always be drawn right after a game,
// even if the database is slow or the save failed.
const recent = new Map();
const remember = m => { recent.set(m.matchId, m); if (recent.size > 300) recent.delete(recent.keys().next().value); };

async function create(m) {
  remember(m);
  if (usingMongo()) return M().create(m);
  mem.push(m);
}
async function findByMatchId(matchId) {
  if (recent.has(matchId)) return recent.get(matchId);
  if (usingMongo()) return M().findOne({ matchId }).lean();
  return mem.find(x => x.matchId === matchId) || null;
}
async function setCertificateUrl(matchId, playerId, url) {
  const rm = recent.get(matchId)?.final.find(f => f.id === playerId); if (rm) rm.certificateUrl = url;
  if (usingMongo()) return M().updateOne({ matchId, 'final.id': playerId }, { $set: { 'final.$.certificateUrl': url } });
  const p = mem.find(x => x.matchId === matchId)?.final.find(f => f.id === playerId); if (p) p.certificateUrl = url;
}
async function forPlayer(playerId, limit = 20) {              // match history for one user (no round-by-round detail)
  // result: "win" = first place in a multiplayer game, "loss" = any other place, "solo" = single-player run
  const pick = m => { const me = m.final.find(f => f.id === playerId);
    return { matchId: m.matchId, code: m.code, mode: m.mode, level: m.level, date: m.date, rounds: (m.settings && m.settings.rounds) || null, rank: me.rank, total: me.total, players: m.final.length,
      result: m.mode === 'single' ? 'solo' : me.rank === 1 ? 'win' : 'loss', certificate: me.certificate && me.certificate !== 'false' ? me.certificate : null, certificateUrl: me.certificateUrl || null }; };
  if (usingMongo()) return (await M().find({ 'final.id': playerId }).sort({ date: -1 }).limit(limit).select('-history').lean()).map(pick);
  return mem.filter(m => m.final.some(f => f.id === playerId)).sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, limit).map(pick);
}
// Account deletion: keep the match (other players' history), but remove this player's name from it.
async function anonymize(playerId) {
  const ANON = 'Deleted player';
  if (usingMongo()) {
    await M().updateMany({ 'final.id': playerId }, { $set: { 'final.$[f].name': ANON, 'final.$[f].certificateUrl': null } }, { arrayFilters: [{ 'f.id': playerId }] });
    return M().updateMany({ 'history.results.playerId': playerId }, { $set: { 'history.$[].results.$[r].name': ANON } }, { arrayFilters: [{ 'r.playerId': playerId }] }).catch(() => {});
  }
  for (const x of mem) for (const f of x.final) if (f.id === playerId) { f.name = ANON; f.certificateUrl = null; }
}

// ---------------- admin panel helpers ----------------
const users = require('./users');
const brief = m => ({ matchId: m.matchId, code: m.code, mode: m.mode, level: m.level, date: m.date, rounds: (m.settings && m.settings.rounds) || null,
  players: (m.final || []).map(f => ({ id: f.id, name: f.name, total: f.total, rank: f.rank, certificate: !!f.certificate })) });
const filterOf = ({ mode, level, from, to }) => {
  const f = {};
  if (mode === 'single' || mode === 'multi') f.mode = mode;
  if (['junior', 'school', 'college', 'phd'].includes(level)) f.level = level;
  const d = {}; if (from && !isNaN(new Date(from))) d.$gte = new Date(from); if (to && !isNaN(new Date(to))) d.$lte = new Date(new Date(to).getTime() + 864e5 - 1);
  if (Object.keys(d).length) f.date = d;
  return f;
};
const inMem = f => m => (!f.mode || m.mode === f.mode) && (!f.level || m.level === f.level) && (!f.date || ((!f.date.$gte || new Date(m.date) >= f.date.$gte) && (!f.date.$lte || new Date(m.date) <= f.date.$lte)));
async function adminList(q = {}, page = 1, limit = 20) {
  const f = filterOf(q), skip = (page - 1) * limit;
  if (usingMongo()) { const [rows, total] = await Promise.all([M().find(f).sort({ date: -1 }).skip(skip).limit(limit).select('-history').lean(), M().countDocuments(f)]); return { rows: rows.map(brief), total }; }
  const all = mem.filter(inMem(f)).sort((a, b) => new Date(b.date) - new Date(a.date));
  return { rows: all.slice(skip, skip + limit).map(brief), total: all.length };
}
async function adminGet(matchId) { const m = await findByMatchId(matchId); return m ? { ...brief(m), history: m.history || [] } : null; }
async function countSince(date) { return usingMongo() ? M().countDocuments(date ? { date: { $gte: date } } : {}) : mem.filter(m => !date || new Date(m.date) >= date).length; }
async function perDay(n = 14) {
  const keys = users.lastDays(n), out = Object.fromEntries(keys.map(k => [k, 0]));
  if (usingMongo()) {
    const rows = await M().aggregate([{ $match: { date: { $gte: users.daysAgo(n - 1) } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$date', timezone: users.tzString() } }, c: { $sum: 1 } } }]);
    for (const r of rows) if (r._id in out) out[r._id] = r.c;
  } else for (const m of mem) { const k = users.dayKey(m.date); if (k in out) out[k]++; }
  return keys.map(k => ({ day: k, count: out[k] }));
}
async function exportAll(limit = 5000) {
  if (usingMongo()) return (await M().find().sort({ date: -1 }).limit(limit).select('-history').lean()).map(brief);
  return [...mem].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, limit).map(brief);
}
module.exports = { adminList, adminGet, countSince, perDay, exportAll, anonymize, create, findByMatchId, setCertificateUrl, forPlayer };
