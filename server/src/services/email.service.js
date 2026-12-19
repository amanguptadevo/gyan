// Sends mail through the EmailJS REST API (server side).
// In EmailJS: Account > Security > turn ON "Allow EmailJS API for non-browser applications", or sends are rejected.
//
// EmailJS template setup (Email Templates > GYAN-26) - fill the fields exactly like this:
//   Subject      {{subject}}
//   Content      {{{html_content}}}  (3 braces = the server-built HTML body is shown as-is)
//   To Email     {{to_email}}
//   From Name    {{from_name}}
//   From Email   leave "Use Default Email Address" ticked (EmailJS sends from your connected service)
//   Reply To     set directly in EmailJS (not sent from code)
//   Bcc / Cc     leave empty (or {{bcc}} / {{cc}} if you ever need them)
const env = require('../config/env');
const cfg = env.emailjs;
const enabled = () => !env.isTest && !!(cfg.serviceId && cfg.templateId && cfg.publicKey && cfg.privateKey);
const outbox = [];                                          // last messages in test / no-key mode (never exposed over HTTP)

const PURPOSE_TEXT = {
  verify: { subject: 'Verify your Gyan 26 account', title: 'Verify your email', line: 'Use this code to verify your email address.' },
  reset: { subject: 'Reset your Gyan 26 password', title: 'Reset your password', line: 'Use this code to reset your password.' },
};

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Complete HTML body, so the EmailJS template only needs {{{html_content}}} in its Content box.
function buildHtml({ app, name, code, title, line, minutes }) {
  return `<div style="margin:0;padding:24px;background:#f3f6fb;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0">
<tr><td style="background:#1d4ed8;padding:20px 24px;color:#ffffff;font-size:20px;font-weight:bold">${esc(app)}</td></tr>
<tr><td style="padding:28px 24px">
<p style="margin:0 0 8px;font-size:18px;font-weight:bold">${esc(title)}</p>
<p style="margin:0 0 16px;font-size:15px;line-height:1.5">Hi ${esc(name || 'there')},<br>${esc(line)}</p>
<p style="margin:0 0 16px;text-align:center"><span style="display:inline-block;padding:14px 28px;background:#eff6ff;border:1px dashed #2563eb;border-radius:12px;font-size:32px;letter-spacing:8px;font-weight:bold;color:#1d4ed8">${esc(code)}</span></p>
<p style="margin:0 0 8px;font-size:13px;color:#475569">This code expires in ${esc(minutes)} minutes. Do not share it with anyone.</p>
<p style="margin:0;font-size:13px;color:#475569">If you did not request this, you can safely ignore this email.</p>
</td></tr>
<tr><td style="padding:14px 24px;background:#f8fafc;font-size:12px;color:#64748b;text-align:center">&copy; ${esc(app)}</td></tr>
</table></div>`;
}

async function sendOtpEmail({ to, name, code, purpose, minutes }) {
  const t = PURPOSE_TEXT[purpose];
  const app = cfg.fromName;
  const text = `Hi ${name || 'there'}, ${t.line} Your code is ${code}. It expires in ${minutes} minutes. If you did not request this, ignore this email.`;
  // Every field of the EmailJS template (Subject, Content, To Email, From Name) is fed here.
  // The extra aliases keep older templates working ({{passcode}}, {{otp}}, {{email}} ...).
  const params = {
    to_email: to, to_name: name || '', email: to, name: name || '',
    subject: t.subject,
    html_content: buildHtml({ app, name, code, title: t.title, line: t.line, minutes }),   // use as {{{html_content}}}
    message: text,                                                                 // plain-text version / {{message}}
    from_name: app, app_name: app,
    cc: '', bcc: '',
    otp: code, otp_code: code, passcode: code, code,
    expires_in: `${minutes} minutes`, time: `${minutes} minutes`,
  };
  if (!enabled()) { outbox.push({ to, code, purpose }); if (!env.isTest) console.log(`[email] EmailJS not configured. ${purpose} code for ${to}: ${code}`); return { sent: false }; }
  const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ service_id: cfg.serviceId, template_id: cfg.templateId, user_id: cfg.publicKey, accessToken: cfg.privateKey, template_params: params }),
  });
  if (!res.ok) {
    const body = (await res.text()).slice(0, 300);
    const hint = res.status === 403 ? 'Turn ON "Allow EmailJS API for non-browser applications" (EmailJS > Account > Security) and check the private key.'
      : res.status === 400 || res.status === 412 || res.status === 422 ? 'Check the template: To Email must be {{to_email}}, Subject {{subject}}, Content {{{html_content}}}. Check the service and template IDs.'
      : res.status === 429 ? 'EmailJS monthly/rate limit reached.' : '';
    console.error(`[email] EmailJS rejected the message: ${res.status} ${body}. ${hint}`);
    require('../monitoring').note(`EmailJS ${res.status}: ${body} ${hint}`, 'email');
    throw Object.assign(new Error('email_failed'), { status: 502, code: 'email_failed', detail: `${res.status} ${body} ${hint}`.trim() });
  }
  return { sent: true };
}
module.exports = { sendOtpEmail, enabled, outbox };
