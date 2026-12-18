const { usingMongo } = require('../config/db');
const mem = [];
const M = () => require('../models/Match');

async function create(m) { if (usingMongo()) return M().create(m); mem.push(m); }
async function findByMatchId(matchId) {
  if (usingMongo()) return M().findOne({ matchId }).lean();
  return mem.find(x => x.matchId === matchId) || null;
}
async function setCertificateUrl(matchId, playerId, url) {
  if (usingMongo()) return M().updateOne({ matchId, 'final.id': playerId }, { $set: { 'final.$.certificateUrl': url } });
  const p = mem.find(x => x.matchId === matchId)?.final.find(f => f.id === playerId); if (p) p.certificateUrl = url;
}
async function forPlayer(playerId, limit = 20) {              // match history for one user (no round-by-round detail)
  const pick = m => { const me = m.final.find(f => f.id === playerId);
    return { matchId: m.matchId, mode: m.mode, level: m.level, date: m.date, rank: me.rank, total: me.total, players: m.final.length, certificate: me.certificate, certificateUrl: me.certificateUrl || null }; };
  if (usingMongo()) return (await M().find({ 'final.id': playerId }).sort({ date: -1 }).limit(limit).select('-history').lean()).map(pick);
  return mem.filter(m => m.final.some(f => f.id === playerId)).sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, limit).map(pick);
}
module.exports = { create, findByMatchId, setCertificateUrl, forPlayer };
