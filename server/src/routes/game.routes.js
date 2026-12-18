const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const users = require('../repos/users');
const matches = require('../repos/matches');
const engine = require('../engine');
const env = require('../config/env');
const { certificateSVG, certificatePNG } = require('../certificate');
const { scorecardPNG } = require('../scorecard');

const practiceLimit = rateLimit({ windowMs: 60 * 1000, limit: 40, standardHeaders: true, legacyHeaders: false, skip: () => env.isTest, message: { error: 'too_many_requests' } });
const dateText = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

router.get('/leaderboard', async (req, res) => res.json(await users.top(50)));

router.get('/certificate/:matchId/:playerId.:ext', async (req, res) => {
  const { ext } = req.params;
  if (ext !== 'svg' && ext !== 'png') return res.status(404).json({ error: 'no_certificate' });
  const m = await matches.findByMatchId(req.params.matchId);
  const p = m && m.final.find(x => x.id === req.params.playerId);
  if (!p || !p.certificate) return res.status(404).json({ error: 'no_certificate' });
  if (ext === 'png' && p.certificateUrl) return res.redirect(p.certificateUrl);   // already stored on Cloudinary
  const data = { name: p.name, rank: m.mode === 'single' ? 'solo' : p.rank, total: p.total, date: dateText(m.date), matchCode: m.code };
  if (ext === 'png') return res.type('image/png').send(certificatePNG(data));
  res.type('image/svg+xml').send(certificateSVG(data));
});

// Share card: a square result image for every player (rank, points, level).
router.get('/scorecard/:matchId/:playerId.png', async (req, res) => {
  const m = await matches.findByMatchId(req.params.matchId);
  const p = m && m.final.find(x => x.id === req.params.playerId);
  if (!p) return res.status(404).json({ error: 'not_found' });
  res.set('Cache-Control', 'public, max-age=3600').type('image/png').send(scorecardPNG({
    name: p.name, rank: p.rank, total: p.total, players: m.final.length, mode: m.mode, level: m.level,
    rounds: (m.settings && m.settings.rounds) || '', date: dateText(m.date) }));
});

// Practice round for the "How to play" screen. Same rules and dictionary as a real game, but nothing is saved.
router.get('/practice/round', practiceLimit, (req, res) => {
  const letter = engine.pickLetter(), values = engine.makeRoundValues();
  res.json({ letter, value: values[letter], values, ...engine.spinPlan(letter) });
});
router.post('/practice/check', practiceLimit, (req, res) => {
  const values = req.body && req.body.values, letter = String((req.body && req.body.letter) || '').toUpperCase();
  const okValues = values && engine.LETTERS.every(l => Number.isInteger(values[l]) && values[l] >= 1 && values[l] <= 26);
  if (!okValues || !engine.LETTERS.includes(letter)) return res.status(400).json({ error: 'invalid_input' });
  const r = engine.validateAndScore({ word: req.body.word, letter, values, level: 'school' });
  res.json({ valid: r.ok, reason: r.reason, word: r.word, points: r.points, breakdown: r.breakdown, letter, minLen: r.minLen, maxLen: r.maxLen,
    best: engine.bestWord({ letter, values, level: 'school' }) });
});

router.get('/config', (req, res) => res.json({
  levels: Object.entries(engine.LEVELS).map(([key, v]) => ({ key, minLen: v.minLen, maxLen: Number.isFinite(v.maxLen) ? v.maxLen : null, bonusSeconds: v.bonusSeconds })),
  rounds: [5, 10, 15, 20], seconds: [30, 45, 60, 90], maxPlayers: 10,
}));
module.exports = router;
