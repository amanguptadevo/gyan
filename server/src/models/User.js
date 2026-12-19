const mongoose = require('mongoose');
const crypto = require('crypto');
const { Schema } = mongoose;

const schema = new Schema({
  id: { type: String, unique: true, default: () => 'u_' + crypto.randomUUID() },
  username: { type: String, required: true },
  usernameLower: { type: String, required: true, unique: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  emailVerified: { type: Boolean, default: false },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  avatarUrl: { type: String, default: '' },
  banned: { type: Boolean, default: false },
  banReason: { type: String, default: '' }, bannedAt: Date,
  warnings: { type: Number, default: 0 }, lastWarning: { type: String, default: '' },
  lastLoginAt: Date,            // set to true in MongoDB Atlas to ban a player
  stats: { games: { type: Number, default: 0 }, wins: { type: Number, default: 0 }, points: { type: Number, default: 0 } },
  sessions: [{ _id: false, tokenHash: String, device: String, createdAt: Date, expiresAt: Date }],
}, { timestamps: true });

schema.index({ 'stats.points': -1 });                      // fast leaderboard
module.exports = mongoose.models.User || mongoose.model('User', schema);
