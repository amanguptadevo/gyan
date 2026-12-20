const router = require('express').Router();
const multer = require('multer');
const users = require('../repos/users');
const matches = require('../repos/matches');
const cloud = require('../services/cloudinary.service');
const { requireAuth } = require('../middleware/auth');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (_, f, cb) => cb(/^image\/(jpeg|png|webp)$/.test(f.mimetype) ? null : new Error('bad_image'), true) });
const shape = u => ({ id: u.id, name: u.username, email: u.email, avatarUrl: u.avatarUrl || '', emailVerified: u.emailVerified, role: u.role, stats: u.stats });

router.use(requireAuth, async (req, res, next) => {            // a deleted or banned account stops working at once, not when its token expires
  const u = await users.findById(req.user.id);
  if (!u) return res.status(401).json({ error: 'unauthorized' });
  if (u.banned) return res.status(403).json({ error: 'banned' });
  next();
});
router.get('/', async (req, res) => { const u = await users.findById(req.user.id); u ? res.json(shape(u)) : res.status(404).json({ error: 'not_found' }); });
router.get('/matches', async (req, res) => res.json(await matches.forPlayer(req.user.id)));
// Account history: the last 100 matches with win / loss / solo, plus totals. Certificates are drawn from the saved match,
// so every certificate stays available for as long as the account exists.
router.get('/history', async (req, res) => {
  const list = await matches.forPlayer(req.user.id, 100);
  const multi = list.filter(m => m.result !== 'solo');
  const summary = { games: list.length, wins: multi.filter(m => m.result === 'win').length, losses: multi.filter(m => m.result === 'loss').length, solo: list.length - multi.length,
    points: list.reduce((n, m) => n + m.total, 0), bestScore: list.reduce((n, m) => Math.max(n, m.total), 0), certificates: list.filter(m => m.certificate).length };
  summary.winRate = multi.length ? Math.round((summary.wins / multi.length) * 100) : 0;
  res.json({ summary, matches: list });
});
router.post('/avatar', (req, res, next) => upload.single('avatar')(req, res, e => (e ? res.status(400).json({ error: e.code === 'LIMIT_FILE_SIZE' ? 'image_too_big' : 'bad_image' }) : next())),
  async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'bad_image' });
    if (!cloud.enabled()) return res.status(503).json({ error: 'uploads_unavailable' });
    const url = await cloud.uploadAvatar(req.file.buffer, req.user.id);
    await users.update(req.user.id, { avatarUrl: url });
    res.json({ avatarUrl: url });
  });
module.exports = router;
