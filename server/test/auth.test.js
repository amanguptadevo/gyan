process.env.GYAN_FAST = '1';
const test = require('node:test');
const assert = require('node:assert');
const { server } = require('../src/index');
const { outbox } = require('../src/services/email.service');

const base = () => `http://localhost:${server.address().port}`;
const call = (p, b, h = {}) => fetch(base() + p, { method: b === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', ...h }, body: b === undefined ? undefined : JSON.stringify(b) })
  .then(async r => ({ status: r.status, ...(await r.json()) }));
const lastCode = (email, purpose) => [...outbox].reverse().find(m => m.to === email && m.purpose === purpose).code;

test.before(() => new Promise(r => server.listen(0, r)));
test.after(() => server.close());

test('register -> email OTP -> verify -> login -> refresh -> me -> reset password', async () => {
  const email = 'asha@example.com';
  assert.equal((await call('/api/auth/register', { username: 'a', email, password: '12345678' })).error, 'invalid_input');
  const reg = await call('/api/auth/register', { username: 'Asha', email, password: 'secret123' });
  assert.equal(reg.status, 201); assert.equal(reg.needsVerification, true);

  // cannot log in before verifying
  const early = await call('/api/auth/login', { identifier: 'Asha', password: 'secret123' });
  assert.equal(early.status, 403); assert.equal(early.error, 'email_not_verified');

  assert.equal((await call('/api/auth/verify-email', { email, otp: '000000' })).error, 'otp_wrong');
  const v = await call('/api/auth/verify-email', { email, otp: lastCode(email, 'verify') });
  assert.ok(v.token && v.refreshToken); assert.equal(v.user.emailVerified, true);

  assert.equal((await call('/api/auth/register', { username: 'Other', email, password: 'secret123' })).error, 'email_taken');
  assert.equal((await call('/api/auth/register', { username: 'asha', email: 'x@example.com', password: 'secret123' })).error, 'name_taken');

  const byMail = await call('/api/auth/login', { identifier: email, password: 'secret123' });
  assert.ok(byMail.token);
  assert.equal((await call('/api/auth/login', { identifier: 'Asha', password: 'nope' })).status, 401);

  const me = await call('/api/me', undefined, { authorization: 'Bearer ' + byMail.token });
  assert.equal(me.name, 'Asha');
  assert.equal((await call('/api/me')).status, 401);

  const r1 = await call('/api/auth/refresh', { refreshToken: byMail.refreshToken });
  assert.ok(r1.token);
  assert.equal((await call('/api/auth/refresh', { refreshToken: byMail.refreshToken })).status, 401); // one-time use

  // guests cannot use account endpoints
  const g = await call('/api/auth/guest', { name: 'Guesty' });
  assert.equal((await call('/api/me', undefined, { authorization: 'Bearer ' + g.token })).status, 403);

  // password reset
  await call('/api/auth/forgot-password', { email });
  const rs = await call('/api/auth/reset-password', { email, otp: lastCode(email, 'reset'), password: 'newpass123' });
  assert.equal(rs.ok, true);
  assert.equal((await call('/api/auth/login', { identifier: email, password: 'secret123' })).status, 401);
  assert.ok((await call('/api/auth/login', { identifier: email, password: 'newpass123' })).token);
  assert.equal((await call('/api/auth/refresh', { refreshToken: r1.refreshToken })).status, 401);   // old sessions were revoked
});
