const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  reporterId: String, reporterName: String,
  reportedId: { type: String, index: true }, reportedName: String,
  reason: { type: String, enum: ['offensive_name', 'offensive_room', 'cheating', 'harassment', 'other'], default: 'other' },
  note: { type: String, default: '' },
  roomCode: String, roomName: String,
  status: { type: String, enum: ['open', 'reviewed'], default: 'open' },
}, { timestamps: true });
module.exports = mongoose.models.Report || mongoose.model('Report', schema);
