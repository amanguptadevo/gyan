const { usingMongo } = require('../config/db');
const mem = new Map();
const key = (e, p) => e.toLowerCase() + '|' + p;
const M = () => require('../models/Otp');

async function get(email, purpose) {
  if (usingMongo()) return M().findOne({ email: email.toLowerCase(), purpose }).lean();
  const o = mem.get(key(email, purpose)); return o && o.expiresAt > new Date() ? { ...o } : null;
}
async function put(email, purpose, codeHash, expiresAt) {
  const doc = { email: email.toLowerCase(), purpose, codeHash, attempts: 0, expiresAt, lastSentAt: new Date() };
  if (usingMongo()) return M().findOneAndUpdate({ email: doc.email, purpose }, { $set: doc }, { upsert: true, returnDocument: 'after' });
  mem.set(key(email, purpose), doc);
}
async function addAttempt(email, purpose) {
  if (usingMongo()) return M().updateOne({ email: email.toLowerCase(), purpose }, { $inc: { attempts: 1 } });
  const o = mem.get(key(email, purpose)); if (o) o.attempts++;
}
async function remove(email, purpose) {
  if (usingMongo()) return M().deleteOne({ email: email.toLowerCase(), purpose });
  mem.delete(key(email, purpose));
}
async function removeAllFor(email) { await remove(email, 'verify'); await remove(email, 'reset'); }
module.exports = { get, put, addAttempt, remove, removeAllFor };
