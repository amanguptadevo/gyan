process.env.GYAN_FAST = '1';
const test = require('node:test');
const assert = require('node:assert');
const { io } = require('socket.io-client');
const { server } = require('../src/index');
const engine = require('../src/engine');
const { isOffensive } = require('../src/profanity');

const base = () => `http://localhost:${server.address().port}`;
const post = (p, b) => fetch(base() + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
const json = (p, b) => post(p, b).then(async r => ({ status: r.status, ...(await r.json()) }));
const once = (s, ev) => new Promise(r => s.once(ev, r));
const emit = (s, ev, d) => new Promise(r => s.emit(ev, d, r));
const wait = ms => new Promise(r => setTimeout(r, ms));
const WORDS = ['FINE', 'FISH', 'FLOWER', 'FOREST', 'FRIEND', 'PAINT', 'STONE', 'HOUSE', 'WATER', 'PLANT', 'QUIET', 'JUMP', 'ZONE', 'ANTS', 'BEAR', 'EXAM', 'VOICE', 'KING', 'YELLOW', 'DUSK', 'BLUE', 'GLOW', 'WIND', 'COLD'];
const pick = (letter, values, level = 'school', used = []) => WORDS.find(w => engine.validateAndScore({ word: w, letter, values, level, alreadyUsed: used }).ok) || engine.bestWord({ letter, values, level }).word;

async function client(name) {
  const g = await json('/api/auth/guest', { name });
  const s = io(base(), { auth: { token: g.token } });
  await once(s, 'connect');
  s.__id = g.user.id; s.__name = name;
  return s;
}
// wait until the room is in a phase, returning the state
const phase = (s, ph) => new Promise(r => { const f = st => { if (st.phase === ph) { s.off('room:update', f); r(st); } }; s.on('room:update', f); });

test.before(() => new Promise(r => server.listen(0, r)));
test.after(() => server.close());

test('dictionary is cleaned and the name filter works', () => {
  for (const bad of ['FUCK', 'NAZI', 'PORN', 'RAPE']) assert.equal(engine.DICTIONARY.has(bad), false, bad);
  for (const ok of ['ANALGESIC', 'CLASS', 'ASSASSIN', 'HOUSE']) assert.equal(engine.DICTIONARY.has(ok), true, ok);
  assert.equal(isOffensive('f_u_c_k'), true);
  assert.equal(isOffensive('chutiya99'), true);
  assert.equal(isOffensive('Asha_26'), false);
  assert.equal(isOffensive('Scunthorpe'), false);
});

test('best possible word is a real, valid, level-legal word with the top score', () => {
  const values = engine.makeRoundValues();
  for (const level of ['junior', 'school', 'phd']) {
    const b = engine.bestWord({ letter: 'E', values, level });
    const v = engine.validateAndScore({ word: b.word, letter: 'E', values, level });
    assert.equal(v.ok, true); assert.equal(v.points, b.points);
  }
});

test('rejections carry the details the app needs', () => {
  const values = engine.makeRoundValues();
  const r = engine.validateAndScore({ word: 'AT', letter: 'R', values, level: 'phd' });
  assert.equal(r.reason, 'missing_letter'); assert.equal(r.letter, 'R');
  const s = engine.validateAndScore({ word: 'RAT', letter: 'R', values, level: 'phd' });
  assert.equal(s.reason, 'too_short'); assert.equal(s.minLen, 5);
});

test('register and guest names are filtered', async () => {
  assert.equal((await json('/api/auth/guest', { name: 'fuck_you' })).error, 'name_not_allowed');
  assert.equal((await json('/api/auth/register', { username: 'sh1t', email: 'a@b.com', password: 'longenough1' })).error, 'name_not_allowed');
  assert.equal((await json('/api/auth/register', { username: 'admin', email: 'a2@b.com', password: 'longenough1' })).error, 'name_not_allowed');
  const room = await client('Okay'); const c = await emit(room, 'room:create', { mode: 'multi', settings: { name: 'shit room' } });
  assert.equal(c.error, 'name_not_allowed'); room.close();
});

test('word check, rejected submit can retry, drafts are auto-submitted, best word is published', async () => {
  const a = await client('Checker');
  const results = []; a.on('round:result', r => results.push(r));
  let sent = 0; const used = [];
  a.on('room:update', async st => {
    if (st.phase !== 'playing' || st.round !== sent + 1) return;
    sent = st.round;
    const bad = await emit(a, 'word:check', { word: 'ZZZQX' });
    assert.equal(bad.valid, false);
    const missing = await emit(a, 'round:submit', { word: 'ZZZQX' });
    assert.equal(missing.locked, false);                                        // rejected: not locked, can try again
    const good = pick(st.letter, st.values, 'junior', used); used.push(good);
    assert.equal((await emit(a, 'word:check', { word: good })).valid, true);
    if (st.round === 1) {
      const sub = await emit(a, 'round:submit', { word: good });
      assert.equal(sub.locked, true);
      assert.ok(['already_submitted', 'round_not_active'].includes((await emit(a, 'round:submit', { word: good })).error));   // alone, the round ends at once
    } else {
      await emit(a, 'round:draft', { word: good });                           // typed, never sent: counted when time ends
    }
  });
  const fin = once(a, 'game:final');
  await emit(a, 'room:create', { mode: 'single', settings: { rounds: 5, seconds: 30, level: 'junior' } });
  const f = await fin;
  assert.equal(results.length, 5);
  assert.equal(results[0].results[0].auto, false);
  for (const r of results.slice(1)) { assert.equal(r.results[0].auto, true); assert.equal(r.results[0].ok, true); }
  for (const r of results) { assert.ok(r.best.word); assert.ok(r.best.points >= r.results[0].points); }
  assert.ok(f.ranking[0].total > 0);
  a.close();
});

test('disconnected player: typed word still counts, host passes on, rematch resets the room', async () => {
  const h = await client('HostH'), g = await client('GuestG');
  const created = await emit(h, 'room:create', { mode: 'multi', settings: { rounds: 5, seconds: 30, level: 'junior', maxPlayers: 2 } });
  await emit(g, 'room:join', { code: created.code });
  let hostSeen = null; g.on('room:update', st => { hostSeen = st.host; });
  let dropped = false;
  h.on('room:update', async st => {
    if (st.phase === 'playing' && st.round === 1 && !dropped) {
      dropped = true;
      await emit(h, 'round:draft', { word: pick(st.letter, st.values, 'junior') });
      h.close();                                                              // host's phone dies mid-round, word unsent
    }
  });
  const resultP = once(g, 'round:result');
  g.on('room:update', st => { if (st.phase === 'playing' && !st.players.find(p => p.id === g.__id).submitted) emit(g, 'round:submit', { word: pick(st.letter, st.values, 'junior') }); });
  await emit(h, 'room:ready', { ready: true }); await emit(g, 'room:ready', { ready: true });
  const r1 = await resultP;
  const hostRow = r1.results.find(x => x.playerId === h.__id);
  assert.equal(hostRow.ok, true); assert.equal(hostRow.auto, true);           // dropped player's word was scored
  assert.equal(hostSeen, g.__id);                                            // host moved to the player still connected
  const fin = await once(g, 'game:final');
  assert.ok(fin.ranking.length === 2);
  // rematch
  const lobby = phase(g, 'lobby');
  assert.ok((await emit(g, 'room:rematch', {})).ok);
  const st = await lobby;
  assert.equal(st.players.length, 1);                                         // the dropped player is not carried over
  assert.equal(st.players[0].total, 0); assert.equal(st.round, 0); assert.equal(st.host, g.__id);
  g.close();
});

test('report a player is saved once, cannot report yourself', async () => {
  const a = await client('Rep1'), b = await client('Rep2');
  const c = await emit(a, 'room:create', { mode: 'multi', settings: { maxPlayers: 3 } });
  await emit(b, 'room:join', { code: c.code });
  assert.equal((await emit(a, 'player:report', { playerId: a.__id, reason: 'other' })).error, 'not_allowed');
  assert.ok((await emit(a, 'player:report', { playerId: b.__id, reason: 'offensive_name', note: 'x'.repeat(500) })).ok);
  assert.ok((await emit(a, 'player:report', { playerId: b.__id, reason: 'offensive_name' })).ok);   // duplicate: same answer
  assert.equal(await require('../src/repos/reports').count(), 1);
  a.close(); b.close();
});

test('delete account, privacy page, join page, practice, scorecard', async () => {
  // registered account (code is printed in the log in tests; read it from the repo instead)
  const users = require('../src/repos/users'); const bcrypt = require('bcryptjs');
  const u = await users.create({ username: 'Delme', email: 'delme@example.com', passwordHash: await bcrypt.hash('longenough1', 4), emailVerified: true });
  assert.equal((await json('/api/auth/delete-account', { identifier: 'delme@example.com', password: 'wrong' })).status, 401);
  assert.equal((await json('/api/auth/delete-account', { identifier: 'delme@example.com', password: 'longenough1' })).ok, true);
  assert.equal(await users.findById(u.id), null);
  assert.equal((await json('/api/auth/login', { identifier: 'delme@example.com', password: 'longenough1' })).status, 401);

  // banned players cannot log in or connect
  const b = await users.create({ username: 'Banned1', email: 'ban@example.com', passwordHash: await bcrypt.hash('longenough1', 4), emailVerified: true });
  await users.update(b.id, { banned: true });
  assert.equal((await json('/api/auth/login', { identifier: 'ban@example.com', password: 'longenough1' })).error, 'banned');
  const tok = require('../src/services/token.service').signAccess(b);
  const s = io(base(), { auth: { token: tok } });
  assert.equal((await once(s, 'connect_error')).message, 'banned'); s.close();

  const priv = await fetch(base() + '/privacy'); assert.equal(priv.status, 200);
  assert.match(await priv.text(), /Privacy Policy/);
  assert.equal((await fetch(base() + '/delete-account')).status, 200);
  const join = await fetch(base() + '/join/GYAN1234'); assert.match(await join.text(), /gyan26:\/\/join\/GYAN1234/);
  assert.equal((await fetch(base() + '/join/<script>')).status, 404);

  const pr = await fetch(base() + '/api/practice/round').then(r => r.json());
  assert.equal(pr.value, pr.values[pr.letter]);
  const chk = await json('/api/practice/check', { word: 'xx', letter: pr.letter, values: pr.values });
  assert.equal(chk.valid, false); assert.ok(chk.best.word);
  assert.equal((await json('/api/practice/check', { word: 'a', letter: 'A', values: { A: 1 } })).status, 400);

  // score card for a finished game
  const a = await client('Scorer'); a.on('room:update', st => { if (st.phase === 'playing' && !st.players[0].submitted) emit(a, 'round:submit', { word: pick(st.letter, st.values, 'junior') }); });
  const fin = once(a, 'game:final');
  await emit(a, 'room:create', { mode: 'single', settings: { rounds: 5, seconds: 30, level: 'junior' } });
  const f = await fin;
  const png = await fetch(`${base()}/api/scorecard/${f.matchId}/${encodeURIComponent(a.__id)}.png`);
  assert.equal(png.headers.get('content-type'), 'image/png');
  assert.ok((await png.arrayBuffer()).byteLength > 5000);
  a.close();
});

test('best word is always a common word; reactions are limited to the preset list', async () => {
  const values = engine.makeRoundValues();
  for (const level of ['junior', 'school', 'college', 'phd']) {
    const b = engine.bestWord({ letter: 'Q', values, level });
    if (b) assert.ok(engine.COMMON.has(b.word), `${b.word} should be a common word`);
    const e = engine.bestWord({ letter: 'E', values, level });
    assert.ok(e && engine.COMMON.has(e.word));
  }
  const a = await client('Reactor1'), b = await client('Reactor2');
  const made = await emit(a, 'room:create', { mode: 'multi', settings: { rounds: 5, seconds: 30, level: 'school', maxPlayers: 4, name: 'ReactRoom' } });
  await emit(b, 'room:join', { code: made.code });
  const got = once(b, 'room:reaction');
  assert.equal((await emit(a, 'room:react', { key: 'good_game' })).ok !== false, true);
  const ev = await got;
  assert.equal(ev.key, 'good_game'); assert.equal(ev.playerId, a.__id);
  assert.equal((await emit(a, 'room:react', { key: 'good_game' })).error, 'too_many_requests');   // too fast
  await wait(1100);
  assert.equal((await emit(a, 'room:react', { key: 'free text <b>hi</b>' })).error, 'invalid_input'); // not in the list
  a.close(); b.close();
});

test('rematch: waits for the other players, shows who is in, and goes back to the lobby when all tapped', async () => {
  const a = await client('RemA'), b = await client('RemB');
  const c = await emit(a, 'room:create', { mode: 'multi', settings: { rounds: 5, seconds: 30, level: 'junior', maxPlayers: 2 } });
  await emit(b, 'room:join', { code: c.code });
  // play fast: both submit something each round
  for (const s of [a, b]) s.on('room:update', st => { if (st.phase === 'playing' && !st.players.find(p => p.id === s.__id).submitted) emit(s, 'round:submit', { word: pick(st.letter, st.values, 'junior') }); });
  await emit(a, 'room:ready', { ready: true }); await emit(b, 'room:ready', { ready: true });
  await once(a, 'game:final'); await wait(100);
  const seen = once(b, 'room:update');
  assert.ok((await emit(a, 'room:rematch', {})).ok);
  const st = await seen;
  assert.equal(st.phase, 'final');
  assert.deepEqual(st.rematch.by, [a.__id]); assert.ok(st.rematch.endsAt > Date.now() - 1000);
  const lobby = phase(a, 'lobby');
  assert.ok((await emit(b, 'room:rematch', {})).ok);
  const l = await lobby;
  assert.equal(l.players.length, 2); assert.equal(l.rematch, null);
  a.close(); b.close();
});
