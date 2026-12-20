// Gyan 26 game engine: pure functions, no network. Easy to unit test.
const crypto = require('crypto');
const words = require('an-array-of-english-words');

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

const { isBlockedWord } = require('./profanity');

// Cleaned word list: letters only, 2+ letters, offensive words removed (see profanity.js and data/blocked-words.js).
// The offensive words were found once and saved (scripts/build-removed-words.js), so the server starts in about a second.
const REMOVED = new Set(require('./data/removed-words.json'));
const DICTIONARY = new Set(words.filter(w => /^[a-z]{2,}$/.test(w)).map(w => w.toUpperCase()).filter(w => !REMOVED.has(w)));

// Common words (the 10,000 most used English words, data/common-words.txt). Only these can be shown as the
// "best word" of a round, so players never see obscure words like DORIDOID. They still must be in DICTIONARY.
const COMMON = new Set(require('fs').readFileSync(require('path').join(__dirname, 'data', 'common-words.txt'), 'utf8')
  .split(/\r?\n/).map(w => w.trim().toUpperCase()).filter(w => DICTIONARY.has(w)));

// Common words grouped by the letters they contain, so the "best word" search is fast.
const BY_LETTER = Object.fromEntries(LETTERS.map(l => [l, []]));
for (const w of COMMON) for (const l of new Set(w)) BY_LETTER[l].push(w);

// Level rules. Placeholder: word length stands in for difficulty until a
// frequency-tagged dictionary is supplied. Level never changes letter values.
const LEVELS = {
  junior:  { minLen: 2, maxLen: 5,        bonusSeconds: 30 },
  school:  { minLen: 3, maxLen: 8,        bonusSeconds: 0 },
  college: { minLen: 4, maxLen: 14,       bonusSeconds: -10 },
  phd:     { minLen: 5, maxLen: Infinity, bonusSeconds: -15 },
};

// Every round the 26 letters get a fresh random assignment of the numbers 1..26
// (a shuffle, so each number is used once). The same numbers are shown on the wheel's
// inner circle and used for scoring in that round.
function makeRoundValues() {
  const nums = Array.from({ length: 26 }, (_, i) => i + 1);
  for (let i = nums.length - 1; i > 0; i--) {      // Fisher-Yates with a secure RNG
    const j = crypto.randomInt(i + 1);
    [nums[i], nums[j]] = [nums[j], nums[i]];
  }
  const values = {};
  LETTERS.forEach((l, i) => { values[l] = nums[i]; });
  return values;
}

// Server-side secure random spin. Avoids repeating letters inside one match.
function pickLetter(used = []) {
  const pool = LETTERS.filter(l => !used.includes(l));
  const list = pool.length ? pool : LETTERS;
  return list[crypto.randomInt(list.length)];
}

function scoreWord(word, values) {
  return [...word].reduce((s, ch) => s + (values[ch] || 0), 0);
}

// Returns { ok, reason, word, points, breakdown }
function validateAndScore({ word, letter, values, level = 'school', alreadyUsed = [] }) {
  const w = String(word || '').trim().toUpperCase();
  const lvl = LEVELS[level] || LEVELS.school;
  const fail = reason => ({ ok: false, reason, word: w, points: 0, breakdown: [], letter, minLen: lvl.minLen, maxLen: Number.isFinite(lvl.maxLen) ? lvl.maxLen : null });
  if (!w) return fail('empty');
  if (!/^[A-Z]+$/.test(w)) return fail('letters_only');
  if (!w.includes(letter)) return fail('missing_letter');
  const lv = LEVELS[level] || LEVELS.school;
  if (w.length < lv.minLen) return fail('too_short');
  if (w.length > lv.maxLen) return fail('too_long');
  if (alreadyUsed.includes(w)) return fail('duplicate');
  if (!DICTIONARY.has(w)) return fail('not_in_dictionary');
  const breakdown = [...w].map(ch => ({ ch, value: values[ch] }));
  return { ok: true, reason: 'valid', word: w, points: scoreWord(w, values), breakdown };
}

// Highest-scoring COMMON word for this round's letter, within the level's length limits.
function bestWord({ letter, values, level = 'school' }) {
  const lv = LEVELS[level] || LEVELS.school;
  let best = null, bestPts = -1;
  for (const w of BY_LETTER[letter] || []) {
    if (w.length < lv.minLen || w.length > lv.maxLen) continue;
    let pts = 0; for (let i = 0; i < w.length; i++) pts += values[w[i]];
    if (pts > bestPts) { bestPts = pts; best = w; }
  }
  return best ? { word: best, points: bestPts } : null;
}

// Competition ranking: equal scores share a rank (1,2,2,4).
function rank(players) {
  const sorted = [...players].sort((a, b) => b.total - a.total);
  let prev = null, r = 0;
  return sorted.map((p, i) => {
    if (p.total !== prev) { r = i + 1; prev = p.total; }
    return { ...p, rank: r };
  });
}

// Wheel geometry: 26 slices. Server gives target angle so every phone stops on the same letter.
function spinPlan(letter, spins = 5) {
  const idx = LETTERS.indexOf(letter);
  const slice = 360 / 26;
  const jitter = (crypto.randomInt(60) - 30) / 100 * slice; // land inside slice, not always dead centre
  const finalAngle = 360 * spins + (360 - (idx * slice + slice / 2)) + jitter;
  return { index: idx, finalAngle, durationMs: 4500 };
}

// Words blocked or unblocked from the admin panel take effect at once (no restart).
const RAW = new Set(words.filter(w => /^[a-z]{2,}$/.test(w)).map(w => w.toUpperCase()));
const RAW_COMMON = new Set(require('fs').readFileSync(require('path').join(__dirname, 'data', 'common-words.txt'), 'utf8').split(/\r?\n/).map(w => w.trim().toUpperCase()).filter(Boolean));
function blockWord(word) {
  const w = String(word).toUpperCase(); DICTIONARY.delete(w);
  if (COMMON.delete(w)) for (const l of new Set(w)) BY_LETTER[l] = BY_LETTER[l].filter(x => x !== w);
}
function unblockWord(word) {
  const w = String(word).toUpperCase();
  if (!RAW.has(w) || isBlockedWord(w) || DICTIONARY.has(w)) return;
  DICTIONARY.add(w);
  if (RAW_COMMON.has(w)) { COMMON.add(w); for (const l of new Set(w)) BY_LETTER[l].push(w); }
}
module.exports = { blockWord, unblockWord, LETTERS, LEVELS, DICTIONARY, COMMON, pickLetter, makeRoundValues, scoreWord, validateAndScore, bestWord, rank, spinPlan };
