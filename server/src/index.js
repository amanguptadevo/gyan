const env = require('./config/env');
const monitoring = require('./monitoring');   // first, so crashes during startup are reported
const { connectDB } = require('./config/db');
const { seedAdmin } = require('./services/seed');
const { app, server, io } = require('./app');
const tokens = require('./services/token.service');

process.on('unhandledRejection', e => { console.error('[unhandledRejection]', e); monitoring.capture(e); });
process.on('uncaughtException', e => { console.error('[uncaughtException]', e); monitoring.capture(e); monitoring.flush().finally(() => process.exit(1)); });
if (require.main === module) {
  // Open the port first so the host (Render) sees the server as up, then connect to the database.
  // If the database cannot be reached the real reason is printed and the process exits.
  server.listen(env.port, '0.0.0.0', () => {
    console.log('Gyan 26 server on :' + env.port);
    if (env.isProd && /change-me/.test(env.jwt.accessSecret + env.jwt.refreshSecret)) console.error('[SECURITY] JWT_ACCESS_SECRET / JWT_REFRESH_SECRET are not set. Anyone can forge a login (even admin). Set both to long random values now.');
    require('./services/sweep').start(io);
    connectDB().then(seedAdmin).then(() => require('./services/blocklist').load())
      .catch(e => { console.error('Startup failed (database): ' + e.message + '\nCheck MONGODB_URI and that Atlas Network Access allows 0.0.0.0/0.'); monitoring.flush().finally(() => process.exit(1)); });
  });
}
// Tests use the exported server directly (in-memory store, no outside services).
module.exports = { app, server, sign: u => tokens.signAccess(u) };
