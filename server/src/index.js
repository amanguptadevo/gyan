const env = require('./config/env');
const monitoring = require('./monitoring');   // first, so crashes during startup are reported
const { connectDB } = require('./config/db');
const { seedAdmin } = require('./services/seed');
const { app, server } = require('./app');
const tokens = require('./services/token.service');

process.on('unhandledRejection', e => { console.error('[unhandledRejection]', e); monitoring.capture(e); });
process.on('uncaughtException', e => { console.error('[uncaughtException]', e); monitoring.capture(e); monitoring.flush().finally(() => process.exit(1)); });
if (require.main === module) {
  connectDB().then(seedAdmin).then(() => server.listen(env.port, () => console.log('Gyan 26 server on :' + env.port)))
    .catch(e => { console.error('Startup failed:', e.message); process.exit(1); });
}
// Tests use the exported server directly (in-memory store, no outside services).
module.exports = { app, server, sign: u => tokens.signAccess(u) };
