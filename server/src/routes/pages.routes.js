// Public web pages the Play Store needs (privacy policy, account deletion) plus the room share link.
const router = require('express').Router();
const env = require('../config/env');

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CSP = "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src data:; form-action 'self'; base-uri 'none'";
const page = (res, title, body, extraHead = '') => res.set('Content-Security-Policy', CSP).type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>${extraHead}
<style>body{margin:0;background:#0b1437;color:#e8ecff;font:16px/1.6 system-ui,Arial,sans-serif}main{max-width:720px;margin:0 auto;padding:24px 18px 60px}
h1{color:#f6c445;margin:.2em 0}h2{color:#f6c445;margin-top:1.6em;font-size:1.15em}a{color:#7fb6ff}.bar{height:5px;background:linear-gradient(90deg,#ff9933 33%,#fff 33% 66%,#138808 66%);border-radius:3px;margin:8px 0 18px}
input,button{font:inherit;padding:12px;border-radius:10px;border:1.5px solid #2e4290;background:#111d4a;color:#fff;width:100%;box-sizing:border-box;margin:6px 0}
button{background:#f6c445;color:#0b1437;font-weight:700;border:0;cursor:pointer}.ghost{background:#182765;color:#fff;border:1.5px solid #2e4290}.card{background:#182765;border:1px solid #2e4290;border-radius:16px;padding:16px;margin:14px 0}
.big{font-size:2.2em;letter-spacing:.12em;color:#f6c445;font-weight:800;text-align:center}.msg{margin-top:10px;min-height:1.4em}</style></head><body><main><h1>${esc(title)}</h1><div class="bar"></div>${body}</main></body></html>`);

const contact = () => (env.contactEmail ? `<a href="mailto:${esc(env.contactEmail)}">${esc(env.contactEmail)}</a>` : '<em>(support email not set yet: set SUPPORT_EMAIL on the server)</em>');

router.get('/privacy', (req, res) => page(res, 'Privacy Policy - Gyan 26', `
<p>Last updated: December 2026. This policy explains what the Gyan 26 word game app ("the app") collects and why.</p>
<h2>What we collect</h2>
<p><b>Account:</b> your player name, email address and a password (stored only as a secure hash). If you play as a guest we keep only the name you type, for the duration of your session; guests are not stored in our database and do not appear on the leaderboard.</p>
<p><b>Game data:</b> games played, wins, total points, and match history (rank, score, level, the words you played and the date). This powers the leaderboard and your certificates.</p>
<p><b>Profile picture (optional):</b> an image you choose to upload.</p>
<p><b>Certificates and score cards:</b> images we generate with your player name and result.</p>
<p><b>Device session:</b> a login token and a short device description (for example the Android version) so you can stay signed in and be signed out of other devices.</p>
<p><b>Safety reports:</b> if a player reports another player, we save the report: who reported, who was reported, the room, the reason and an optional note (max 200 characters).</p>
<p><b>Crash reports:</b> if the app or server crashes, technical error details (device model, app version, error text) are sent to our error-monitoring provider. We do not send your email, password or game words.</p>
<h2>How we use it</h2>
<p>To run accounts and games, send verification and password-reset codes by email, show leaderboards and certificates, keep the game fair and safe (name filtering, reports, bans), and fix crashes. We do not sell your data and we do not show ads.</p>
<h2>Services that process data for us</h2>
<p>MongoDB Atlas (database), EmailJS (sending verification codes), Cloudinary (profile pictures and certificate images), Sentry (crash reports) and our hosting provider.</p>
<h2>What other players can see</h2>
<p>Your player name and in-game scores are visible to other players in your room and on the leaderboard. Your email is never shown to other players. You can report or mute any player from inside a game.</p>
<h2>Keeping and deleting your data</h2>
<p>You can delete your account at any time in the app (Settings, then Delete my account) or on the page <a href="/delete-account">/delete-account</a>. Deleting removes your account, login sessions, profile picture and certificate images. Past matches stay in other players' history, but your name in them is replaced with "Deleted player". Safety reports about you may be kept for a limited time to protect other players.</p>
<h2>Children</h2>
<p>The app is a general word game. If you are under the age of consent in your country, please use it with a parent or guardian. We do not knowingly collect personal data from young children; contact us and we will delete it.</p>
<h2>Security</h2>
<p>Passwords are hashed, codes expire in 10 minutes, connections use HTTPS, and login tokens are short-lived.</p>
<h2>Contact</h2>
<p>Questions or requests: ${contact()}</p>`));

router.get('/delete-account', (req, res) => page(res, 'Delete my Gyan 26 account', `
<p>You can delete your account here, or inside the app under <b>Settings, Delete my account</b>. Deleting is permanent: your account, sessions, profile picture and certificates are removed, and your name in old matches becomes "Deleted player".</p>
<div class="card"><input id="id" placeholder="Email or player name" autocomplete="username"><input id="pw" type="password" placeholder="Password" autocomplete="current-password">
<button id="go">Delete my account permanently</button><div class="msg" id="msg"></div></div>
<p>Forgot your password? Reset it in the app first (Forgot password), then come back. Need help: ${contact()}</p>
<script>
document.getElementById('go').onclick = async () => {
  const m = document.getElementById('msg'), id = document.getElementById('id').value.trim(), pw = document.getElementById('pw').value;
  if (!id || !pw) { m.textContent = 'Enter your email or name and your password.'; return; }
  if (!confirm('Delete this account permanently? This cannot be undone.')) return;
  m.textContent = 'Deleting...';
  try {
    const r = await fetch('/api/auth/delete-account', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier: id, password: pw }) });
    m.textContent = r.ok ? 'Your account has been deleted.' : r.status === 401 ? 'Wrong name/email or password.' : 'Something went wrong. Please try again later.';
  } catch (e) { m.textContent = 'Cannot reach the server. Check your internet and try again.'; }
};
</script>`));

// Share link for a room: https://your-server/join/GYAN1234  -> opens the app on that room
router.get('/join/:code', (req, res) => {
  const code = String(req.params.code || '').toUpperCase();
  if (!/^GYAN\d{4}$/.test(code)) return res.status(404).type('text').send('Room not found');
  const deep = `gyan26://join/${code}`;
  page(res, `Join room ${code}`, `<div class="card"><div class="big">${code}</div><p style="text-align:center">You were invited to play Gyan 26.</p>
<a href="${deep}"><button>OPEN IN GYAN 26</button></a>
<p style="text-align:center;opacity:.8">No app yet? Install it, open Multiplayer and type the room ID above.</p></div>
<script>setTimeout(function(){ location.href = ${JSON.stringify(deep)}; }, 400);</script>`);
});

// Admin panel page. Anyone can open the page; the data only loads after an admin signs in (see routes/admin.routes.js).
const fs = require('fs'), path = require('path');
const PANEL = fs.readFileSync(path.join(__dirname, '..', 'admin', 'panel.html'), 'utf8');
router.get('/admin', (req, res) => res.set({
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }).type('html').send(PANEL));
module.exports = router;
