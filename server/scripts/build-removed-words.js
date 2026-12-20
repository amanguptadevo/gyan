// Finds the offensive words in the big English word list and saves them to src/data/removed-words.json.
// The server reads that small file at start-up instead of checking 275,000 words every time it boots
// (that check took 6+ seconds on a fast PC and could freeze a small host for a minute).
// Run again (npm run build:words) if you change src/data/blocked-words.js or update the packages.
const fs = require('fs'), path = require('path');
const words = require('an-array-of-english-words');
const { isBlockedWord } = require('../src/profanity');
const removed = words.filter(w => /^[a-z]{2,}$/.test(w) && isBlockedWord(w)).map(w => w.toUpperCase()).sort();
fs.writeFileSync(path.join(__dirname, '..', 'src', 'data', 'removed-words.json'), JSON.stringify(removed));
console.log('removed words saved:', removed.length);
