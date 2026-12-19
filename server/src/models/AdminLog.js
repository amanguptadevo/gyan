const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  adminId: String, adminName: String, action: String,
  targetType: String, targetId: String, targetName: String, detail: { type: String, default: '' },
}, { timestamps: { createdAt: true, updatedAt: false } });
schema.index({ createdAt: -1 });
module.exports = mongoose.models.AdminLog || mongoose.model('AdminLog', schema);
