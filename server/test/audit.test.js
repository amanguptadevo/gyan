process.env.GYAN_FAST = '1';
const test = require('node:test'); const assert = require('node:assert');
const bcrypt = require('bcryptjs');
const { io } = require('socket.io-client');
const { server } = require('../src/index');
const users = require('../src/repos/users');
const engine = require('../src/engine');
const base = () => `http://localhost:${server.address().port}`;
const call = (p, method, body, token, headers = {}) => fetch(base() + p, { method: method || 'GET', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }).then(async r => ({ status: r.status, ...(await r.json().catch(() => ({}))) }));
const emit = (s, ev, d) => new Promise(r => s.emit(ev, d, r));
const client = async name => { const g = await call('/api/auth/guest', 'POST', { name }); const s = io(base(), { auth: { token: g.token } }); await new Promise(r => s.once('connect', r)); s.__id = g.user.id; return s; };
const word = (st, used = []) => ['FINE', 'FISH', 'WATER', 'HOUSE', 'PLANT', 'STONE', 'PAINT', 'FLOWER', 'FOREST', 'FRIEND'].find(w => !used.includes(w) && engine.validateAndScore({ word: w, letter: st.letter, values: st.values, level: 'junior' }).ok) || engine.bestWord({ letter: st.letter, values: st.values, level: 'junior' }).word;
test.before(() => new Promise(r => server.listen(0, r))); test.after(() => server.close());

test('quitting a running game forfeits: ranked last, no certificate, free to join another room', async () => {
  const a = await client('Stayer'), b = await client('Quitter');
  const c = await emit(a, 'room:create', { mode: 'multi', settings: { rounds: 5, seconds: 30, level: 'junior', maxPlayers: 2 } });
  await emit(b, 'room:join', { code: c.code });
  let left = false;
  b.on('room:update', async st => {
    if (st.phase === 'playing' && !left) { left = true; await emit(b, 'round:submit', { word: word(st) }); await emit(b, 'room:leave', {}); }   // scores points, then quits
  });
  const fin = new Promise(r => a.once('game:final', r));
  await emit(a, 'room:ready', { ready: true }); await emit(b, 'room:ready', { ready: true });
  await new Promise(r => setTimeout(r, 900));
  const other = await emit(b, 'room:create', { mode: 'multi', settings: {} });               // used to fail with "already_in_game"
  assert.equal(other.ok, true);
  const f = await fin;
  const A = f.ranking.find(x => x.id === a.__id), B = f.ranking.find(x => x.id === b.__id);
  assert.equal(A.rank, 1); assert.ok(A.certificate);                                         // the player who stayed wins, even with fewer points
  assert.equal(B.rank, 2); assert.equal(B.certificate, null); assert.equal(B.left, true);
  a.close(); b.close();
});

test('deleted or banned accounts stop working at once; refresh keeps the device name', async () => {
  const u = await users.create({ username: 'Live', email: 'live@example.com', passwordHash: await bcrypt.hash('secret123', 4), emailVerified: true });
  const login = await call('/api/auth/login', 'POST', { identifier: 'live@example.com', password: 'secret123' }, null, { 'user-agent': 'TestPhone/1.0' });
  assert.equal((await call('/api/me', 'GET', undefined, login.token)).status, 200);
  const r = await call('/api/auth/refresh', 'POST', { refreshToken: login.refreshToken });
  assert.equal((await users.findById(u.id)).sessions.at(-1).device, 'TestPhone/1.0');
  assert.equal((await call('/api/auth/refresh', 'POST', { refreshToken: login.refreshToken })).status, 401);   // a refresh token works once
  await users.update(u.id, { banned: true });
  assert.equal((await call('/api/me', 'GET', undefined, r.token)).error, 'banned');
  await users.remove(u.id);
  assert.equal((await call('/api/me/history', 'GET', undefined, r.token)).status, 401);
});

test('everybody offline for a moment: the game waits and is still saved', async () => {
  const g = await call('/api/auth/guest', 'POST', { name: 'Blinker' });
  const mkSock = () => io(base(), { auth: { token: g.token }, forceNew: true });
  let s = mkSock(); await new Promise(r => s.once('connect', r));
  const used = []; let dropped = false;
  const play = sock => sock.on('room:update', st => {
    if (st.phase !== 'playing') return;
    if (!dropped && st.round === 1) { dropped = true; sock.close(); setTimeout(() => { s = mkSock(); play(s); s.once('game:final', f => finals(f)); }, 400); return; }   // phone goes to the background in round 1, comes back
    if (!st.players[0].submitted) { const w = word(st, used); used.push(w); sock.emit('round:submit', { word: w }, () => {}); }
  });
  let finals; const fin = new Promise(r => { finals = r; });
  play(s); s.once('game:final', f => finals(f));
  assert.equal((await emit(s, 'room:create', { mode: 'single', settings: { rounds: 5, seconds: 30, level: 'junior' } })).ok, true);
  const f = await Promise.race([fin, new Promise((_, j) => setTimeout(() => j(new Error('game was dropped')), 8000))]);
  assert.ok(f.matchId); assert.equal(f.ranking.length, 1);
  assert.ok((await fetch(base() + f.ranking[0].certificate)).ok);                      // saved: the certificate can be drawn
  s.close();
});

test('banned or deleted players are disconnected by the minute check', async () => {
  const { sweep } = require('../src/services/sweep'); const { io: ioServer } = require('../src/app');
  const u = await users.create({ username: 'Sweepy', email: 'sweepy@example.com', passwordHash: await bcrypt.hash('secret123', 4), emailVerified: true });
  const login = await call('/api/auth/login', 'POST', { identifier: 'sweepy@example.com', password: 'secret123' });
  const s = io(base(), { auth: { token: login.token } }); await new Promise(r => s.once('connect', r));
  assert.equal(await sweep(ioServer), 0);                                              // a normal player stays connected
  const gone = new Promise(r => s.once('disconnect', r));
  await users.update(u.id, { banned: true });                                          // banned directly in the database
  assert.equal(await sweep(ioServer), 1); await gone; s.close();
});

test('the saved offensive-word list is up to date (server starts fast)', () => {
  const words = require('an-array-of-english-words'); const { isBlockedWord } = require('../src/profanity');
  const fresh = words.filter(w => /^[a-z]{2,}$/.test(w) && isBlockedWord(w)).map(w => w.toUpperCase()).sort();
  assert.deepEqual(require('../src/data/removed-words.json'), fresh, 'run: npm run build:words');
  for (const w of ['FUCK', 'NAZI', 'PORN']) assert.equal(engine.DICTIONARY.has(w), false);
  assert.equal(engine.DICTIONARY.has('ANALGESIC'), true);
});
