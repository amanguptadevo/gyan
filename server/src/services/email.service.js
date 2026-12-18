// Sends mail through the EmailJS REST API (server side).
// In EmailJS: Account > Security > turn ON "Allow EmailJS API for non-browser applications", or sends are rejected.
const env = require('../config/env');
const cfg = env.emailjs;
const enabled = () => !env.isTest && !!(cfg.serviceId && cfg.templateId && cfg.publicKey && cfg.privateKey);
const outbox = [];                                          // last messages in test / no-key mode (never exposed over HTTP)

const PURPOSE_TEXT = {
  verify: { subject: 'Verify your Gyan 26 account', line: 'Use this code to verify your email address.' },
  reset: { subject: 'Reset your Gyan 26 password', line: 'Use this code to reset your password.' },
};

async function sendOtpEmail({ to, name, code, purpose, minutes }) {
  const t = PURPOSE_TEXT[purpose];
  // Several aliases so the same values fit most EmailJS templates ({{passcode}}, {{otp}}, {{email}} ...).
  const params = { to_email: to, email: to, to_name: name, name, otp: code, otp_code: code, passcode: code, code,
    subject: t.subject, message: t.line, expires_in: `${minutes} minutes`, time: `${minutes} minutes`,
    from_name: cfg.fromName, app_name: cfg.fromName };
  if (!enabled()) { outbox.push({ to, code, purpose }); if (!env.isTest) console.log(`[email] EmailJS not configured. ${purpose} code for ${to}: ${code}`); return { sent: false }; }
  const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ service_id: cfg.serviceId, template_id: cfg.templateId, user_id: cfg.publicKey, accessToken: cfg.privateKey, template_params: params }),
  });
  if (!res.ok) throw new Error('email_failed:' + res.status + ' ' + (await res.text()).slice(0, 200));
  return { sent: true };
}
module.exports = { sendOtpEmail, enabled, outbox };
