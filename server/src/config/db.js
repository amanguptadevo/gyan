const mongoose = require('mongoose');
const env = require('./env');

let connected = false;
async function connectDB() {
  if (!env.mongoUri) { console.log('[db] MONGODB_URI not set -> using in-memory store (data is lost on restart)'); return false; }
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 10000 });
  connected = true;
  console.log('[db] MongoDB connected:', mongoose.connection.name);
  return true;
}
const usingMongo = () => !!env.mongoUri;
module.exports = { connectDB, usingMongo, isConnected: () => connected };
