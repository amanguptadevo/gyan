// One place for "is this text allowed?": used for player names, room names, and for cleaning the word list.
const { RegExpMatcher, englishDataset, englishRecommendedTransformers } = require('obscenity');

const matcher = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });

// Extra words the dataset does not cover well (Hindi/Hinglish abuse used in India, plus a few more). Add to this list freely.
const EXTRA = ['chutiya', 'chutiye', 'madarchod', 'bhenchod', 'behenchod', 'bhosdi', 'bhosdike', 'lund', 'gaand', 'gandu', 'randi', 'harami',
  'haramzada', 'kamina', 'kutta', 'kutiya', 'saala', 'bsdk', 'mc', 'bc', 'mkc', 'tatti', 'hijra', 'chakka', 'raand', 'lauda', 'loda', 'bhadwa', 'bhadva', 'jhatu'];
const extraRe = new RegExp('(^|[^a-z])(' + EXTRA.join('|') + ')([^a-z]|$)', 'i');

const squash = s => String(s || '').toLowerCase().replace(/[0@]/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/[4]/g, 'a').replace(/[5$]/g, 's').replace(/[^a-z\s]/g, '');

// Words added from the admin panel (kept in the database, loaded at startup).
let custom = [];
const setCustom = list => { custom = (list || []).map(w => String(w).toLowerCase()).filter(Boolean); };
const getCustom = () => custom.slice();

/** true when the text contains an offensive word (names, room names). */
function isOffensive(text) {
  const t = String(text || '');
  if (!t.trim()) return false;
  if (custom.length) { const flat = squash(t).replace(/\s+/g, ''), low = t.toLowerCase().replace(/[^a-z0-9]/g, ''); if (custom.some(w => flat.includes(w) || low.includes(w))) return true; }
  const compact = t.replace(/[^A-Za-z0-9]/g, '');            // "f_u_c_k", "f u c k"
  return matcher.hasMatch(t) || (compact !== t && matcher.hasMatch(compact)) || extraRe.test(squash(t)) || extraRe.test(t);
}

/** Exact-word check used to clean the dictionary (no substring matching, so "class" and "assassin" stay). */
const BLOCKED_WORDS = new Set(require('./data/blocked-words'));
// Only a match that covers the WHOLE word removes it ("analgesic" and "annals" stay).
function isBlockedWord(w) {
  const lw = w.toLowerCase();
  if (BLOCKED_WORDS.has(lw) || custom.includes(lw)) return true;
  return matcher.getAllMatches(lw).some(m => m.startIndex === 0 && m.endIndex === lw.length - 1);
}

module.exports = { isOffensive, isBlockedWord, setCustom, getCustom };
