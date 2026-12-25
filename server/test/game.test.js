process.env.GYAN_FAST = '1';
const test = require('node:test');
const assert = require('node:assert');
const { io } = require('socket.io-client');
const { server } = require('../src/index');
const engine = require('../src/engine');

const base = () => `http://localhost:${server.address().port}`;
const post = (p, b) => fetch(base() + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
const once = (s, ev) => new Promise(r => s.once(ev, r));
const emit = (s, ev, d) => new Promise(r => s.emit(ev, d, r));
const WORDS = ['FINE', 'FISH', 'FLOWER', 'FOREST', 'FRIEND', 'PAINT', 'STONE', 'HOUSE', 'WATER', 'PLANT', 'QUIET', 'JUMP', 'ZONE', 'ANTS', 'BEAR', 'EXAM', 'VOICE', 'KING', 'YELLOW', 'DUSK', 'BLUE', 'GLOW', 'WIND', 'COLD'];
const pick = (letter, values, level = 'school', used = []) => WORDS.find(w => engine.validateAndScore({ word: w, letter, values, level, alreadyUsed: used }).ok) || engine.bestWord({ letter, values, level }).word;

async function client(name) {
  const g = await post('/api/auth/guest', { name });
  const s = io(base(), { auth: { token: g.token } });
  await once(s, 'connect');
  return s;
}
// Auto-play: submit a valid word every round
function autoplay(s, level) {
  const used = [];                                   // never repeat a word (a repeat is rejected and the round waits)
  s.on('room:update', st => {
    const me = st.players.find(p => p.id && p.connected && s.__name === p.name);
    if (st.phase === 'playing' && me && !me.submitted) { const w = pick(st.letter, st.values, level, used); used.push(w); emit(s, 'round:submit', { word: w }); }
  });
}

test.before(() => new Promise(r => server.listen(0, r)));
test.after(() => server.close());

test('multiplayer: live list, locked code, ready -> countdown -> spin -> words -> final -> certificates', async () => {
  const sa = await client('Asha'), sb = await client('Ravi'), sc = await client('Meera');
  sa.__name = 'Asha'; sb.__name = 'Ravi'; sc.__name = 'Meera';

  // Ravi watches the live room list
  const feed = await emit(sb, 'rooms:subscribe', {});
  assert.deepEqual(feed.rooms, []);
  const changed = once(sb, 'rooms:changed');

  const created = await emit(sa, 'room:create', { mode: 'multi', settings: { rounds: 5, seconds: 30, level: 'junior', maxPlayers: 3, passcode: 'abc1', name: 'Asha room' } });
  assert.ok(created.ok);
  const live = await changed;
  assert.equal(live.length, 1);
  assert.deepEqual({ ...live[0], host: undefined }, { code: created.code, name: 'Asha room', level: 'junior', rounds: 5, seconds: 30, players: 1, maxPlayers: 3, locked: true, status: 'waiting', host: undefined });

  // locked room: wrong / missing code refused, right code accepted
  assert.equal((await emit(sb, 'room:join', { code: created.code })).error, 'wrong_code');
  assert.equal((await emit(sb, 'room:join', { code: created.code, passcode: 'nope' })).error, 'wrong_code');
  assert.ok((await emit(sb, 'room:join', { code: created.code, passcode: 'abc1' })).ok);
  assert.ok((await emit(sc, 'room:join', { code: created.code, passcode: 'abc1' })).ok);

  for (const s of [sa, sb, sc]) autoplay(s, 'junior');
  const counts = []; sa.on('game:countdown', d => counts.push(d.n));
  const spins = [], spinsB = [];
  sa.on('round:spin', d => spins.push(d)); sb.on('round:spin', d => spinsB.push(d));
  const finalP = once(sa, 'game:final');

  // Countdown starts only after EVERYONE pressed START
  await emit(sa, 'room:ready', { ready: true }); await emit(sb, 'room:ready', { ready: true });
  await new Promise(r => setTimeout(r, 50));
  assert.deepEqual(counts, []);
  await emit(sc, 'room:ready', { ready: true });

  const final = await finalP;
  assert.deepEqual(counts, [3, 2, 1]);
  assert.deepEqual(spins.map(s => s.letter), spinsB.map(s => s.letter));        // same letter for everyone
  assert.equal(new Set(spins.map(s => s.letter)).size, 5);                       // no repeated letter
  assert.notDeepEqual(spins[0].values, spins[1].values);                         // different numbers each round
  for (const s of spins) assert.equal(s.value, s.values[s.letter]);              // wheel value = table value
  assert.equal(final.ranking.length, 3);
  assert.equal(final.ranking.filter(r => r.certificate).length, 3);              // places 1-3
  const png = await fetch(base() + final.ranking[0].certificate);
  assert.equal(png.headers.get('content-type'), 'image/png');
  assert.equal((await png.arrayBuffer()).byteLength > 20000, true);
  sa.close(); sb.close(); sc.close();
});

test('room is full / game started / one room per player', async () => {
  const a = await client('P1'), b = await client('P2'), c = await client('P3');
  const r = await emit(a, 'room:create', { mode: 'multi', settings: { maxPlayers: 2 } });
  assert.ok((await emit(b, 'room:join', { code: r.code })).ok);
  assert.equal((await emit(c, 'room:join', { code: r.code })).error, 'room_full');
  assert.equal((await emit(c, 'room:join', { code: 'GYAN0000' })).error, 'room_not_found');
  // creating a second room frees the lobby the player was in
  const r2 = await emit(b, 'room:create', { mode: 'multi', settings: { maxPlayers: 5 } });
  assert.ok(r2.ok);
  a.close(); b.close(); c.close();
});

test('single player: starts alone, gets a certificate', async () => {
  const s = await client('Solo'); s.__name = 'Solo';
  autoplay(s, 'school');
  const counts = []; s.on('game:countdown', d => counts.push(d.n));
  const finalP = once(s, 'game:final');
  const created = await emit(s, 'room:create', { mode: 'single', settings: { rounds: 5, seconds: 30, level: 'school' } });
  assert.ok(created.ok);
  const final = await finalP;
  assert.deepEqual(counts, [3, 2, 1]);
  assert.equal(final.mode, 'single');
  assert.equal(final.ranking.length, 1);
  assert.ok(final.ranking[0].certificate);
  const svg = await fetch(base() + final.ranking[0].certificate.replace('.png', '.svg')).then(r => r.text());
  assert.match(svg, /GOD - A to Z/);
  s.close();
});

test('quick join: skips locked rooms, joins an open one', async () => {
  const host = await client('Lock'), open = await client('Open'), q = await client('Quick');
  const locked = await emit(host, 'room:create', { mode: 'multi', settings: { passcode: 'x1' } });
  const made = await emit(open, 'room:create', { mode: 'multi', settings: {} });
  const res = await emit(q, 'room:quickjoin', {});
  assert.equal(res.code, made.code);
  assert.notEqual(res.code, locked.code);
  for (const s of [host, open, q]) { await emit(s, 'room:leave', {}); s.close(); }
});
