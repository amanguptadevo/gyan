const test = require('node:test');
const assert = require('node:assert');
const e = require('../src/engine');

// Fixed table used only to test the scoring maths: letter position + 4 (E=9, F=10, I=13, N=18 ...)
const V = Object.fromEntries(e.LETTERS.map((l, i) => [l, i + 5]));

test('round values are a shuffle of 1..26 and differ between rounds', () => {
  const a = e.makeRoundValues(), b = e.makeRoundValues();
  for (const v of [a, b]) {
    assert.deepEqual(Object.keys(v), e.LETTERS);
    assert.deepEqual(Object.values(v).sort((x, y) => x - y), Array.from({ length: 26 }, (_, i) => i + 1));
  }
  assert.notDeepEqual(a, b);   // 1 in 26! chance of equal
});
test('score = sum of the letter values: FINE = 10+13+18+9', () => {
  const r = e.validateAndScore({ word: 'fine', letter: 'F', values: V });
  assert.equal(r.ok, true); assert.equal(r.points, 50);
  assert.deepEqual(r.breakdown.map(b => b.value), [10, 13, 18, 9]);
});
test('repeated letters count each time: FEED', () => {
  assert.equal(e.scoreWord('FEED', V), 10 + 9 + 9 + 8);
});
test('must contain spun letter', () => {
  assert.equal(e.validateAndScore({ word: 'apple', letter: 'F', values: V }).reason, 'missing_letter');
});
test('not a dictionary word', () => {
  assert.equal(e.validateAndScore({ word: 'FXYZ', letter: 'F', values: V }).reason, 'not_in_dictionary');
});
test('duplicate word rejected', () => {
  assert.equal(e.validateAndScore({ word: 'FISH', letter: 'F', values: V, alreadyUsed: ['FISH'] }).reason, 'duplicate');
});
test('level limits length', () => {
  assert.equal(e.validateAndScore({ word: 'FLOWER', letter: 'F', values: V, level: 'junior' }).reason, 'too_long');
  assert.equal(e.validateAndScore({ word: 'FINE', letter: 'F', values: V, level: 'phd' }).reason, 'too_short');
});
test('letters-only', () => {
  assert.equal(e.validateAndScore({ word: 'F1NE', letter: 'F', values: V }).reason, 'letters_only');
});
test('ties share rank', () => {
  const r = e.rank([{ name: 'a', total: 50 }, { name: 'b', total: 50 }, { name: 'c', total: 10 }]);
  assert.deepEqual(r.map(x => x.rank), [1, 1, 3]);
});
test('pickLetter avoids used letters', () => {
  const used = e.LETTERS.filter(l => l !== 'Q');
  assert.equal(e.pickLetter(used), 'Q');
});
test('spin plan lands inside the letter slice', () => {
  for (const letter of ['A', 'M', 'Z']) {
    const { finalAngle } = e.spinPlan(letter);
    const slice = 360 / 26, at = (360 - (finalAngle % 360)) % 360;   // wheel angle under the pointer
    assert.equal(Math.floor(at / slice), e.LETTERS.indexOf(letter));
  }
});
