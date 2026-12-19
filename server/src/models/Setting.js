const mongoose = require('mongoose');
const schema = new mongoose.Schema({ key: { type: String, unique: true, required: true }, value: mongoose.Schema.Types.Mixed }, { timestamps: true });
module.exports = mongoose.models.Setting || mongoose.model('Setting', schema);
