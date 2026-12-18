const env = require('./config/env');
const { connectDB } = require('./config/db');
const { seedAdmin } = require('./services/seed');
const { app, server } = require('./app');
const tokens = require('./services/token.service');

if (require.main === module) {
  connectDB().then(seedAdmin).then(() => server.listen(env.port, () => console.log('Gyan 26 server on :' + env.port)))
    .catch(e => { console.error('Startup failed:', e.message); process.exit(1); });
}
// Tests use the exported server directly (in-memory store, no outside services).
module.exports = { app, server, sign: u => tokens.signAccess(u) };
