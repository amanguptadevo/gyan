const { usingMongo } = require('../config/db');
const mem = []; let seq = 0;
const M = () => require('../models/Report');
const shape = r => ({ id: String(r._id || r.id), reporterId: r.reporterId, reporterName: r.reporterName, reportedId: r.reportedId, reportedName: r.reportedName,
  reason: r.reason, note: r.note || '', roomCode: r.roomCode, roomName: r.roomName, status: r.status, action: r.action || '', adminNote: r.adminNote || '',
  reviewedBy: r.reviewedBy || '', reviewedAt: r.reviewedAt || null, createdAt: r.createdAt });
async function create(r) {
  if (usingMongo()) return M().create(r);
  mem.unshift({ ...r, id: 'r_' + (++seq), status: 'open', action: '', createdAt: new Date() });
}
const count = async () => (usingMongo() ? M().countDocuments() : mem.length);
const countOpen = async () => (usingMongo() ? M().countDocuments({ status: 'open' }) : mem.filter(r => r.status === 'open').length);

async function list({ status = 'open', page = 1, limit = 20 } = {}) {
  const skip = (page - 1) * limit, f = status === 'all' ? {} : { status };
  if (usingMongo()) { const [rows, total] = await Promise.all([M().find(f).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(), M().countDocuments(f)]); return { rows: rows.map(shape), total }; }
  const all = mem.filter(r => status === 'all' || r.status === status);
  return { rows: all.slice(skip, skip + limit).map(shape), total: all.length };
}
async function get(id) {
  if (usingMongo()) { try { const r = await M().findById(id).lean(); return r ? shape(r) : null; } catch { return null; } }
  const r = mem.find(x => x.id === id); return r ? shape(r) : null;
}
async function forTarget(reportedId, limit = 30) {
  if (usingMongo()) return (await M().find({ reportedId }).sort({ createdAt: -1 }).limit(limit).lean()).map(shape);
  return mem.filter(r => r.reportedId === reportedId).slice(0, limit).map(shape);
}
async function review(id, { action, note, adminName }) {
  const patch = { status: 'reviewed', action, adminNote: String(note || '').slice(0, 300), reviewedBy: adminName, reviewedAt: new Date() };
  if (usingMongo()) { try { await M().updateOne({ _id: id }, { $set: patch }); } catch { /* bad id */ } return; }
  const r = mem.find(x => x.id === id); if (r) Object.assign(r, patch);
}
module.exports = { create, count, countOpen, list, get, forTarget, review };
