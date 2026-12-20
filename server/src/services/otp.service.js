const crypto = require('crypto');
const otps = require('../repos/otps');
const email = require('./email.service');
const env = require('../config/env');

const TTL_MIN = 10, COOLDOWN_MS = 60 * 1000, MAX_ATTEMPTS = 5;
const hash = (e, c) => crypto.createHmac('sha256', env.jwt.accessSecret + ':otp').update(e.toLowerCase() + ':' + c).digest('hex');
const err = (code, status = 400) => Object.assign(new Error(code), { status, code });

async function issue({ to, name, purpose }) {
  const old = await otps.get(to, purpose);
  if (old && Date.now() - new Date(old.lastSentAt) < COOLDOWN_MS) throw err('otp_wait', 429);
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await otps.put(to, purpose, hash(to, code), new Date(Date.now() + TTL_MIN * 60 * 1000));
  try { await email.sendOtpEmail({ to, name, code, purpose, minutes: TTL_MIN }); }
  catch (e) {
    await otps.remove(to, purpose).catch(() => {});          // a failed send must not block the next try with a 60 second wait
    if (e.code) throw e;
    console.error('[email] send failed:', e.message);       // network error to EmailJS, timeout ...
    throw err('email_failed', 502);
  }
}
async function check(to, purpose, code) {                   // throws unless the code is right; a used code is deleted
  const o = await otps.get(to, purpose);
  if (!o) throw err('otp_expired');
  if (o.attempts >= MAX_ATTEMPTS) { await otps.remove(to, purpose); throw err('otp_locked', 429); }
  const a = Buffer.from(hash(to, String(code || '')), 'hex'), b = Buffer.from(o.codeHash, 'hex');
  if (!crypto.timingSafeEqual(a, b)) { await otps.addAttempt(to, purpose); throw err('otp_wrong'); }
  await otps.remove(to, purpose);
}
module.exports = { issue, check, err };
