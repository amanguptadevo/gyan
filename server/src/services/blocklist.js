// Bad words edited in the admin panel: stored in the database, applied to names and to the word list.
const settings = require('../repos/settings');
const profanity = require('../profanity');
const engine = require('../engine');
const KEY = 'blockedWords';
const valid = w => /^[a-z]{2,30}$/.test(w);
async function load() {
  const list = (await settings.get(KEY, [])) || [];
  profanity.setCustom(list); list.forEach(engine.blockWord);
  return list;
}
async function add(word) {
  const w = String(word || '').trim().toLowerCase(); if (!valid(w)) throw Object.assign(new Error('invalid_input'), { status: 400, code: 'invalid_input' });
  const list = profanity.getCustom(); if (!list.includes(w)) list.push(w);
  await settings.set(KEY, list); profanity.setCustom(list); engine.blockWord(w); return list;
}
async function remove(word) {
  const w = String(word || '').trim().toLowerCase();
  const list = profanity.getCustom().filter(x => x !== w);
  await settings.set(KEY, list); profanity.setCustom(list); engine.unblockWord(w); return list;
}
module.exports = { load, add, remove, list: () => profanity.getCustom() };
