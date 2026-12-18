const router = require('express').Router();
const users = require('../repos/users');
const matches = require('../repos/matches');
const engine = require('../engine');
const { certificateSVG, certificatePNG } = require('../certificate');

router.get('/leaderboard', async (req, res) => res.json(await users.top(50)));
router.get('/certificate/:matchId/:playerId.:ext', async (req, res) => {
  const { ext } = req.params;
  if (ext !== 'svg' && ext !== 'png') return res.status(404).json({ error: 'no_certificate' });
  const m = await matches.findByMatchId(req.params.matchId);
  const p = m && m.final.find(x => x.id === req.params.playerId);
  if (!p || !p.certificate) return res.status(404).json({ error: 'no_certificate' });
  if (ext === 'png' && p.certificateUrl) return res.redirect(p.certificateUrl);   // already stored on Cloudinary
  const data = { name: p.name, rank: m.mode === 'single' ? 'solo' : p.rank, total: p.total,
    date: new Date(m.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), matchCode: m.code };
  if (ext === 'png') return res.type('image/png').send(certificatePNG(data));
  res.type('image/svg+xml').send(certificateSVG(data));
});
router.get('/config', (req, res) => res.json({
  levels: Object.entries(engine.LEVELS).map(([key, v]) => ({ key, minLen: v.minLen, maxLen: Number.isFinite(v.maxLen) ? v.maxLen : null, bonusSeconds: v.bonusSeconds })),
  rounds: [5, 10, 15, 20], seconds: [30, 45, 60, 90], maxPlayers: 10,
}));
module.exports = router;
