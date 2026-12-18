const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { Server } = require('socket.io');
const env = require('./config/env');
const tokens = require('./services/token.service');

const app = express();
app.set('trust proxy', 1);
app.use(helmet());
const origin = env.corsOrigins.length && !env.corsOrigins.includes('*') ? env.corsOrigins : true;
app.use(cors({ origin })); app.use(express.json({ limit: '100kb' }));

app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/me', require('./routes/user.routes'));
app.use('/api', require('./routes/game.routes'));
app.get('/health', (_, res) => res.json({ ok: true }));

// Errors from services (otp_wrong, otp_expired ...) become clean JSON for the app
app.use((e, req, res, next) => {
  if (e.status && e.code) return res.status(e.status).json({ error: e.code });
  console.error('[error]', e.message); res.status(500).json({ error: 'server_error' });
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin } });
io.use((socket, next) => { try { socket.data.user = tokens.verifyAccess(socket.handshake.auth?.token); next(); } catch { next(new Error('unauthorized')); } });
require('./rooms')(io);
module.exports = { app, server, io };
