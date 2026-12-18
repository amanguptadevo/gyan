const mongoose = require('mongoose');
const { Schema } = mongoose;
const schema = new Schema({
  matchId: { type: String, unique: true, required: true },
  code: String, mode: String, level: String,
  settings: Schema.Types.Mixed,
  date: { type: Date, default: Date.now },
  final: [{ _id: false, id: String, name: String, total: Number, rank: Number, certificate: String, certificateUrl: String }],
  history: Schema.Types.Mixed,
});
schema.index({ 'final.id': 1, date: -1 });                  // "my match history"
module.exports = mongoose.models.Match || mongoose.model('Match', schema);
