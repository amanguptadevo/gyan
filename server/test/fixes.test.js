process.env.GYAN_FAST = '1';
const test = require('node:test'); const assert = require('node:assert');
const { server } = require('../src/index');
const matches = require('../src/repos/matches');
const base = () => `http://localhost:${server.address().port}`;
const call = (p, b) => fetch(base() + p, { method: b === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json' }, body: b === undefined ? undefined : JSON.stringify(b) }).then(async r => ({ status: r.status, ...(await r.json().catch(() => ({}))) }));
test.before(() => new Promise(r => server.listen(0, r))); test.after(() => server.close());

test('a name held by an abandoned, unverified sign-up becomes free again', async () => {
  assert.equal((await call('/api/auth/register', { username: 'Stuck', email: 'first@example.com', password: 'secret123' })).status, 201);
  const again = await call('/api/auth/register', { username: 'Stuck', email: 'second@example.com', password: 'secret123' });
  assert.equal(again.status, 201);                                   // used to be "name_taken" forever
});

test('certificate is drawn by the server even when a Cloudinary link is saved (no redirect)', async () => {
  await matches.create({ matchId: 'GYAN0001-1', code: 'GYAN0001', mode: 'single', level: 'junior', settings: { rounds: 5 }, date: new Date(),
    final: [{ id: 'u_abc', name: 'Real Player', total: 120, rank: 1, certificate: '/api/certificate/GYAN0001-1/u_abc.png', certificateUrl: 'https://res.cloudinary.com/none/broken.png' }], history: [] });
  const r = await fetch(base() + '/api/certificate/GYAN0001-1/u_abc.png', { redirect: 'manual' });
  assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/png');
  assert.ok((await r.arrayBuffer()).byteLength > 5000);
  assert.equal((await fetch(base() + '/api/certificate/NOPE/u_abc.png')).status, 404);
});

test('health page reports the services in use', async () => {
  const h = await call('/health'); assert.equal(h.ok, true); assert.ok(h.database && h.email);
});
