const { usingMongo } = require('../config/db');
const mem = [];
const M = () => require('../models/AdminLog');
async function add(e) {
  if (usingMongo()) return M().create(e);
  mem.unshift({ ...e, createdAt: new Date() }); if (mem.length > 1000) mem.pop();
}
async function list(page = 1, limit = 50) {
  const skip = (page - 1) * limit;
  if (usingMongo()) { const [rows, total] = await Promise.all([M().find().sort({ createdAt: -1 }).skip(skip).limit(limit).lean(), M().countDocuments()]); return { rows, total }; }
  return { rows: mem.slice(skip, skip + limit), total: mem.length };
}
module.exports = { add, list };
