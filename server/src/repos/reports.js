const { usingMongo } = require('../config/db');
const mem = [];
const M = () => require('../models/Report');
async function create(r) {
  if (usingMongo()) return M().create(r);
  mem.push({ ...r, status: 'open', createdAt: new Date() });
}
const count = async () => (usingMongo() ? M().countDocuments() : mem.length);
module.exports = { create, count };
