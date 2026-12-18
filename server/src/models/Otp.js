const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  email: { type: String, required: true, lowercase: true },
  purpose: { type: String, enum: ['verify', 'reset'], required: true },
  codeHash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
  lastSentAt: { type: Date, default: Date.now },
});
schema.index({ email: 1, purpose: 1 }, { unique: true });   // one live code per email + purpose
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });  // Mongo deletes expired codes by itself
module.exports = mongoose.models.Otp || mongoose.model('Otp', schema);
