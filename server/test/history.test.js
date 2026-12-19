process.env.GYAN_FAST = '1';
const test = require('node:test'); const assert = require('node:assert');
const bcrypt = require('bcryptjs');
const { server } = require('../src/index');
const users = require('../src/repos/users');
const matches = require('../src/repos/matches');
const base = () => `http://localhost:${server.address().port}`;
const call = (p, method, body, token) => fetch(base() + p, { method: method || 'GET', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }).then(async r => ({ status: r.status, ...(await r.json().catch(() => ({}))) }));
test.before(() => new Promise(r => server.listen(0, r))); test.after(() => server.close());

test('account history: win, loss, solo, certificates stay available', async () => {
  const me = await users.create({ username: 'Hist', usernameLower: 'hist', email: 'hist@example.com', passwordHash: await bcrypt.hash('secret123', 4), emailVerified: true });
  const mk = (id, mode, rank, total, cert, when) => matches.create({ matchId: id, code: id.split('-')[0], mode, level: 'school', settings: { rounds: 5 }, date: new Date(when),
    final: [{ id: me.id, name: 'Hist', total, rank, certificate: cert }, { id: 'u_other', name: 'Other', total: 5, rank: rank === 1 ? 2 : 1, certificate: null }], history: [] });
  await mk('GYAN1001-1', 'multi', 1, 120, '/api/certificate/GYAN1001-1/' + me.id + '.png', '2026-12-01');
  await mk('GYAN1002-1', 'multi', 4, 40, null, '2026-12-02');
  await mk('GYAN1003-1', 'single', 1, 90, '/api/certificate/GYAN1003-1/' + me.id + '.png', '2026-12-03');
  assert.equal((await call('/api/me/history')).status, 401);
  const tok = (await call('/api/auth/login', 'POST', { identifier: 'hist@example.com', password: 'secret123' })).token;
  const h = await call('/api/me/history', 'GET', undefined, tok);
  assert.deepEqual(h.summary, { games: 3, wins: 1, losses: 1, solo: 1, points: 250, bestScore: 120, certificates: 2, winRate: 50 });
  assert.deepEqual(h.matches.map(m => m.result), ['solo', 'loss', 'win']);                   // newest first
  assert.equal(h.matches[1].certificate, null); assert.ok(h.matches[2].certificate);
  const png = await fetch(base() + h.matches[2].certificate);                               // the saved certificate can be opened again later
  assert.equal(png.status, 200); assert.equal(png.headers.get('content-type'), 'image/png');
});
