process.env.GYAN_FAST = '1';
const test = require('node:test'); const assert = require('node:assert');
const bcrypt = require('bcryptjs');
const { io } = require('socket.io-client');
const { server } = require('../src/index');
const users = require('../src/repos/users');
const reports = require('../src/repos/reports');
const matches = require('../src/repos/matches');
const engine = require('../src/engine');
const base = () => `http://localhost:${server.address().port}`;
const call = (p, method, body, token) => fetch(base() + p, { method: method || 'GET', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })
  .then(async r => ({ status: r.status, ...(await r.json().catch(() => ({}))) }));
const raw = (p, token) => fetch(base() + p, { headers: { authorization: 'Bearer ' + token } }).then(r => r.json());   // for answers that are arrays
const emit = (s, ev, d) => new Promise(r => s.emit(ev, d, r));
const mk = async (username, role = 'user') => users.create({ username, usernameLower: username.toLowerCase(), email: username.toLowerCase() + '@example.com', passwordHash: await bcrypt.hash('secret123', 4), emailVerified: true, role });
let T, admin;   // admin token

test.before(async () => { await new Promise(r => server.listen(0, r)); admin = await mk('Boss', 'admin'); T = (await call('/api/admin/login', 'POST', { identifier: 'boss@example.com', password: 'secret123' })).token; });
test.after(() => server.close());

test('only admins get in', async () => {
  await mk('Plain');
  assert.equal((await call('/api/admin/login', 'POST', { identifier: 'plain@example.com', password: 'secret123' })).status, 401);   // right password, not an admin
  assert.equal((await call('/api/admin/login', 'POST', { identifier: 'boss@example.com', password: 'wrong' })).status, 401);
  assert.equal((await call('/api/admin/overview')).status, 401);                                                                   // no token
  const plainTok = (await call('/api/auth/login', 'POST', { identifier: 'plain@example.com', password: 'secret123' })).token;
  assert.equal((await call('/api/admin/overview', 'GET', undefined, plainTok)).status, 403);                                       // normal player token
  assert.ok(T);
  assert.equal((await fetch(base() + '/admin')).status, 200);
});

test('dashboard, players list, search, detail', async () => {
  const o = await call('/api/admin/overview', 'GET', undefined, T);
  assert.ok(o.players.total >= 2 && o.players.verified >= 2); assert.equal(o.usersPerDay.length, 14); assert.equal(o.gamesPerDay.length, 14);
  assert.equal(typeof o.online, 'number'); assert.equal(typeof o.openReports, 'number');
  const l = await call('/api/admin/users?q=plain', 'GET', undefined, T); assert.equal(l.rows.length, 1); assert.equal(l.rows[0].email, 'plain@example.com');
  assert.equal(l.rows[0].passwordHash, undefined);                                         // never sent to the panel
  const d = await call('/api/admin/users/' + l.rows[0].id, 'GET', undefined, T); assert.equal(d.user.name, 'Plain'); assert.ok(Array.isArray(d.matches) && Array.isArray(d.reports));
});

test('ban, unban, logout, warn, rename, reset, role, delete', async () => {
  const u = await mk('Victim'), id = u.id, tok = (await call('/api/auth/login', 'POST', { identifier: 'victim@example.com', password: 'secret123' })).token;
  assert.equal((await call(`/api/admin/users/${id}/ban`, 'POST', {}, T)).error, 'reason_needed');
  assert.equal((await call(`/api/admin/users/${id}/ban`, 'POST', { reason: 'abusive name' }, T)).ok, true);
  assert.equal((await call('/api/auth/login', 'POST', { identifier: 'victim@example.com', password: 'secret123' })).error, 'banned');
  const s = io(base(), { auth: { token: tok } }); assert.equal((await new Promise(r => s.once('connect_error', r))).message, 'banned'); s.close();
  assert.equal((await call(`/api/admin/users/${id}/unban`, 'POST', {}, T)).ok, true);
  assert.equal((await call('/api/auth/login', 'POST', { identifier: 'victim@example.com', password: 'secret123' })).status, 200);
  assert.equal((await call(`/api/admin/users/${id}/logout`, 'POST', {}, T)).ok, true); assert.equal((await users.findById(id)).sessions.length, 0);
  assert.equal((await call(`/api/admin/users/${id}/warn`, 'POST', { note: 'be nice' }, T)).ok, true); assert.equal((await users.findById(id)).warnings, 1);
  assert.equal((await call(`/api/admin/users/${id}/rename`, 'POST', { name: 'fuck_you' }, T)).error, 'name_not_allowed');
  assert.equal((await call(`/api/admin/users/${id}/rename`, 'POST', { name: 'Plain' }, T)).error, 'name_taken');
  assert.equal((await call(`/api/admin/users/${id}/rename`, 'POST', { name: 'Kind Name' }, T)).ok, true); assert.equal((await users.findById(id)).username, 'Kind Name');
  await users.incStats(id, { games: 3, points: 99, wins: 1 });
  assert.equal((await call(`/api/admin/users/${id}/reset-stats`, 'POST', {}, T)).ok, true); assert.equal((await users.findById(id)).stats.points, 0);
  // admin safety rules
  assert.equal((await call(`/api/admin/users/${admin.id}/ban`, 'POST', { reason: 'x' }, T)).error, 'cannot_do_to_yourself');
  assert.equal((await call(`/api/admin/users/${admin.id}/role`, 'POST', { role: 'user' }, T)).error, 'cannot_do_to_yourself');
  assert.equal((await call(`/api/admin/users/${id}/role`, 'POST', { role: 'admin' }, T)).ok, true);
  assert.equal((await call(`/api/admin/users/${id}`, 'DELETE', undefined, T)).error, 'remove_admin_first');
  assert.equal((await call(`/api/admin/users/${id}/role`, 'POST', { role: 'user' }, T)).ok, true);
  assert.equal((await call(`/api/admin/users/${id}`, 'DELETE', undefined, T)).ok, true); assert.equal(await users.findById(id), null);
  assert.equal((await call('/api/admin/users/nope', 'GET', undefined, T)).status, 404);
});

test('a demoted admin loses access at once', async () => {
  const a2 = await mk('Second', 'admin'); const t2 = (await call('/api/admin/login', 'POST', { identifier: 'second@example.com', password: 'secret123' })).token;
  assert.equal((await call('/api/admin/me', 'GET', undefined, t2)).status, 200);
  await call(`/api/admin/users/${a2.id}/role`, 'POST', { role: 'user' }, T);
  assert.equal((await call('/api/admin/me', 'GET', undefined, t2)).status, 403);
});

test('reports: list, dismiss, warn, ban, guests', async () => {
  const bad1 = await mk('Rude1'), bad2 = await mk('Rude2');
  for (const [t, n] of [[bad1, 'dismiss'], [bad1, 'warn'], [bad2, 'ban']]) await reports.create({ reporterId: 'u_x', reporterName: 'Reporter', reportedId: t.id, reportedName: t.username, reason: 'harassment', note: n, roomCode: 'GYAN1111', roomName: 'Room' });
  await reports.create({ reporterId: 'u_x', reporterName: 'Reporter', reportedId: 'g_guest', reportedName: 'Guesty', reason: 'other', note: '', roomCode: 'GYAN1', roomName: 'R' });
  const open = await call('/api/admin/reports?status=open', 'GET', undefined, T); assert.ok(open.total >= 4);
  const by = n => open.rows.find(r => r.note === n);
  assert.equal((await call('/api/admin/reports/' + by('dismiss').id, 'POST', { action: 'dismiss' }, T)).ok, true);
  assert.equal((await call('/api/admin/reports/' + by('dismiss').id, 'POST', { action: 'dismiss' }, T)).error, 'already_reviewed');
  assert.equal((await call('/api/admin/reports/' + by('warn').id, 'POST', { action: 'warn', note: 'last warning' }, T)).ok, true); assert.equal((await users.findById(bad1.id)).warnings, 1);
  assert.equal((await call('/api/admin/reports/' + by('ban').id, 'POST', { action: 'ban', note: 'harassing' }, T)).ok, true); assert.equal((await users.findById(bad2.id)).banned, true);
  const g = open.rows.find(r => r.reportedId === 'g_guest'); assert.equal((await call('/api/admin/reports/' + g.id, 'POST', { action: 'ban' }, T)).error, 'no_account');
  assert.equal((await call('/api/admin/reports/' + g.id, 'POST', { action: 'dismiss' }, T)).ok, true);
  const done = await call('/api/admin/reports?status=reviewed', 'GET', undefined, T); assert.ok(done.rows.length >= 4 && done.rows.every(r => r.status === 'reviewed' && r.reviewedBy === 'Boss'));
});

test('matches list with filters, detail, leaderboard, banned list', async () => {
  await matches.create({ matchId: 'GYAN7001-1', code: 'GYAN7001', mode: 'multi', level: 'phd', settings: { rounds: 5 }, date: new Date(),
    final: [{ id: 'u_a', name: 'Aa', total: 50, rank: 1, certificate: '/api/certificate/GYAN7001-1/u_a.png' }, { id: 'u_b', name: 'Bb', total: 20, rank: 2, certificate: '/x' }],
    history: [{ round: 1, letter: 'R', values: { R: 7 }, results: [{ playerId: 'u_a', name: 'Aa', word: 'RAIN', points: 30, ok: true }], best: { word: 'RESTAURANT', points: 99 } }] });
  const f = await call('/api/admin/matches?mode=multi&level=phd', 'GET', undefined, T); assert.ok(f.rows.some(m => m.matchId === 'GYAN7001-1'));
  assert.equal((await call('/api/admin/matches?mode=single&level=phd', 'GET', undefined, T)).rows.some(m => m.matchId === 'GYAN7001-1'), false);
  assert.equal((await call('/api/admin/matches?from=2999-01-01', 'GET', undefined, T)).rows.length, 0);
  const d = await call('/api/admin/matches/GYAN7001-1', 'GET', undefined, T); assert.equal(d.history[0].results[0].word, 'RAIN'); assert.equal(d.players.length, 2);
  assert.ok(Array.isArray(await raw('/api/admin/leaderboard', T)));
  assert.ok((await call('/api/admin/banned', 'GET', undefined, T)).rows.every(u => u.banned));
});

test('live rooms and closing a room', async () => {
  const g = await call('/api/auth/guest', 'POST', { name: 'Roomy' }); const s = io(base(), { auth: { token: g.token } }); await new Promise(r => s.once('connect', r));
  const c = await emit(s, 'room:create', { mode: 'multi', settings: { name: 'Admin look', maxPlayers: 3 } });
  const rooms = await raw('/api/admin/rooms', T); const mine = rooms.find(r => r.code === c.code);
  assert.ok(mine && mine.host === 'Roomy' && mine.players.length === 1);
  assert.equal((await call('/api/admin/overview', 'GET', undefined, T)).liveRooms >= 1, true);
  const closed = new Promise(r => s.once('game:error', r));
  assert.equal((await call(`/api/admin/rooms/${c.code}/close`, 'POST', {}, T)).ok, true); assert.equal((await closed).message, 'closed_by_admin');
  assert.equal((await raw('/api/admin/rooms', T)).some(r => r.code === c.code), false);
  assert.equal((await call(`/api/admin/rooms/${c.code}/close`, 'POST', {}, T)).status, 404); s.close();
});

test('bad words, announcement, health, test email, log, exports', async () => {
  assert.equal(engine.DICTIONARY.has('HOUSE'), true);
  assert.deepEqual((await call('/api/admin/badwords', 'POST', { word: 'House' }, T)).words, ['house']);
  assert.equal(engine.DICTIONARY.has('HOUSE'), false);                                                   // gone from the game word list at once
  assert.equal((await call('/api/auth/guest', 'POST', { name: 'MyHouse' })).error, 'name_not_allowed'); // and from player names
  assert.equal((await call('/api/admin/badwords', 'POST', { word: 'a b' }, T)).status, 400);
  assert.deepEqual((await call('/api/admin/badwords/house', 'DELETE', undefined, T)).words, []);
  assert.equal(engine.DICTIONARY.has('HOUSE'), true);                                                    // restored
  assert.equal((await call('/api/announcement')).text, '');
  await call('/api/admin/announcement', 'PUT', { text: 'Maintenance at 10 PM', active: true }, T);
  assert.equal((await call('/api/announcement')).text, 'Maintenance at 10 PM');
  await call('/api/admin/announcement', 'PUT', { text: 'Maintenance at 10 PM', active: false }, T); assert.equal((await call('/api/announcement')).text, '');
  const h = await call('/api/admin/health', 'GET', undefined, T); assert.ok(h.database && h.email && Array.isArray(h.errors)); assert.equal(h.passwordHash, undefined);
  const te = await call('/api/admin/test-email', 'POST', { to: 'me@example.com' }, T); assert.equal(te.ok, true); assert.equal((await call('/api/admin/test-email', 'POST', { to: 'nope' }, T)).status, 400);
  const log = await call('/api/admin/log', 'GET', undefined, T); const acts = log.rows.map(r => r.action);
  for (const a of ['login', 'ban', 'unban', 'warn', 'rename', 'delete_account', 'close_room', 'announcement', 'report_ban']) assert.ok(acts.includes(a), a);
  await mk('=cmd|calc');
  const csvRes = await fetch(base() + '/api/admin/export/players.csv', { headers: { authorization: 'Bearer ' + T } }); const text = await csvRes.text();
  assert.match(csvRes.headers.get('content-type'), /csv/); assert.ok(text.startsWith('"id","name"')); assert.ok(text.includes(`"'=cmd|calc"`)); assert.equal(text.includes(',"=cmd'), false);   // formula neutralised
  assert.equal((await fetch(base() + '/api/admin/export/matches.csv', { headers: { authorization: 'Bearer ' + T } })).status, 200);
  assert.equal((await fetch(base() + '/api/admin/export/players.csv')).status, 401);
});
