// Small key/value store for panel settings (announcement, extra blocked words).
const { usingMongo } = require('../config/db');
const mem = new Map();
const M = () => require('../models/Setting');
async function get(key, fallback = null) {
  if (usingMongo()) { const d = await M().findOne({ key }).lean(); return d ? d.value : fallback; }
  return mem.has(key) ? mem.get(key) : fallback;
}
async function set(key, value) {
  if (usingMongo()) return M().findOneAndUpdate({ key }, { $set: { key, value } }, { upsert: true, returnDocument: 'after' });
  mem.set(key, value);
}
module.exports = { get, set };
