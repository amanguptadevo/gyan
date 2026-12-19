const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { Server } = require('socket.io');
const env = require('./config/env');
const tokens = require('./services/token.service');
const users = require('./repos/users');
const monitoring = require('./monitoring');

const app = express();
app.set('trust proxy', 1);
app.use(helmet());
const origin = env.corsOrigins.length && !env.corsOrigins.includes('*') ? env.corsOrigins : true;
app.use(cors({ origin })); app.use(express.json({ limit: '100kb' }));

app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/me', require('./routes/user.routes'));
app.use('/api', require('./routes/game.routes'));
app.use('/', require('./routes/pages.routes'));

const server = http.createServer(app);
const io = new Server(server, { cors: { origin } });
io.use(async (socket, next) => {
  let u; try { u = tokens.verifyAccess(socket.handshake.auth?.token); } catch { return next(new Error('unauthorized')); }
  if (!u.guest) { const row = await users.findById(u.id).catch(() => null); if (!row) return next(new Error('unauthorized')); if (row.banned) return next(new Error('banned')); }   // deleted or banned accounts cannot connect
  socket.data.user = u; next();
});
const roomsApi = require('./rooms')(io);
app.use('/api/admin', require('./routes/admin.routes')({ io, roomsApi }));     // admin panel API (the page itself is /admin)

// Open /health in a browser to see which services this server is really using (no secrets are shown).
app.get('/health', (_, res) => res.json({ ok: true,
  database: require('./config/db').isConnected() ? 'mongodb connected' : (env.mongoUri ? 'mongodb NOT connected' : 'memory only (data is lost on restart)'),
  email: require('./services/email.service').enabled() ? 'emailjs configured' : 'emailjs NOT configured (codes only print in the server log)',
  cloudinary: require('./services/cloudinary.service').enabled() ? 'configured' : 'not configured',
  adminSeed: !!(env.seedAdmin.email && env.seedAdmin.password),
  loginSecrets: /change-me/.test(env.jwt.accessSecret + env.jwt.refreshSecret) ? 'DEFAULT - UNSAFE: set JWT_ACCESS_SECRET and JWT_REFRESH_SECRET to long random values' : 'custom (good)' }));

// Errors from services (otp_wrong, otp_expired ...) become clean JSON for the app. Must stay LAST.
app.use((e, req, res, next) => {
  if (e.status && e.code) return res.status(e.status).json({ error: e.code });
  if (e.code === 11000) return res.status(409).json({ error: e.keyPattern && e.keyPattern.email ? 'email_taken' : 'name_taken' });   // two sign-ups at once
  console.error('[error]', e.message); monitoring.capture(e, { path: req.path });
  res.status(e.type === 'entity.parse.failed' ? 400 : 500).json({ error: e.type === 'entity.parse.failed' ? 'invalid_input' : 'server_error' });
});
module.exports = { app, server, io };
