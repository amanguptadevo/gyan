// Room state machine: lobby -> countdown(3,2,1,GO) -> [spin -> round -> result]xN -> final
// Each round the 26 letters get a fresh shuffle of the numbers 1..26 (engine.makeRoundValues).
const engine = require('./engine');
const matches = require('./repos/matches');
const users = require('./repos/users');
const cloud = require('./services/cloudinary.service');
const { certificatePNG } = require('./certificate');

const LEVEL_KEYS = Object.keys(engine.LEVELS);
const MAX_PLAYERS = 10;
const DEFAULTS = { rounds: 10, seconds: 60, level: 'school', maxPlayers: 4, passcode: '', name: '' };
const rooms = new Map();
const T = process.env.GYAN_FAST ? 0.02 : 1;   // tests run fast
const sleep = ms => new Promise(r => setTimeout(r, ms * T));

function newCode() {
  let c; do { c = 'GYAN' + String(Math.floor(1000 + Math.random() * 9000)); } while (rooms.has(c)); return c;
}

const publicSettings = s => ({ rounds: s.rounds, seconds: s.seconds, level: s.level, maxPlayers: s.maxPlayers });

function publicState(r) {
  return {
    code: r.code, name: r.name, mode: r.mode, phase: r.phase, settings: publicSettings(r.settings),
    locked: !!r.settings.passcode, host: r.host,
    round: r.round, letter: r.letter, values: r.values, value: r.letter && r.values ? r.values[r.letter] : null,
    endsAt: r.endsAt, serverNow: Date.now(),
    players: [...r.players.values()].map(p => ({
      id: p.id, name: p.name, guest: p.guest, ready: p.ready, connected: p.connected,
      total: p.total, submitted: p.submittedThisRound,
    })),
  };
}


// After a match: update each registered player's stats, and store certificate images on Cloudinary. Never blocks the game.
function afterMatch(m) {
  (async () => {
    for (const p of m.final) {
      if (p.id.startsWith('g_')) continue;                    // guests are not ranked or stored
      await users.incStats(p.id, { games: 1, points: p.total, wins: p.rank === 1 && m.mode !== 'single' ? 1 : 0 });
      if (p.certificate && cloud.enabled()) {
        const png = certificatePNG({ name: p.name, rank: m.mode === 'single' ? 'solo' : p.rank, total: p.total,
          date: m.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), matchCode: m.code });
        const url = await cloud.uploadCertificate(png, m.matchId, p.id);
        await matches.setCertificateUrl(m.matchId, p.id, url);
      }
    }
  })().catch(e => console.error('[afterMatch]', e.message));
}

module.exports = function attach(io) {
  const emit = (r, ev, data) => io.to(r.code).emit(ev, data);

  // ---- live room list (rooms anybody can see and enter) ----
  function listRooms() {
    return [...rooms.values()]
      .filter(r => r.mode === 'multi' && r.phase !== 'final')
      .map(r => ({
        code: r.code, name: r.name, level: r.settings.level, rounds: r.settings.rounds, seconds: r.settings.seconds,
        players: r.players.size, maxPlayers: r.settings.maxPlayers, locked: !!r.settings.passcode,
        status: r.phase === 'lobby' ? 'waiting' : 'playing',
        host: (r.players.get(r.host) || {}).name || '',
      }))
      .sort((a, b) => (a.status === b.status ? 0 : a.status === 'waiting' ? -1 : 1));
  }
  let feedQueued = false;
  function pushList() {                      // coalesce bursts of changes into one push
    if (feedQueued) return; feedQueued = true;
    setImmediate(() => { feedQueued = false; io.to('rooms-feed').emit('rooms:changed', listRooms()); });
  }
  const sync = r => { emit(r, 'room:update', publicState(r)); pushList(); };
  const dropRoom = r => { clearTimeout(r.timer); rooms.delete(r.code); pushList(); };

  function normalize(mode, input, base = DEFAULTS) {
    const s = { ...base, ...input };
    s.rounds = [5, 10, 15, 20].includes(+s.rounds) ? +s.rounds : DEFAULTS.rounds;
    s.seconds = [30, 45, 60, 90].includes(+s.seconds) ? +s.seconds : DEFAULTS.seconds;
    if (!engine.LEVELS[s.level]) s.level = DEFAULTS.level;
    s.maxPlayers = mode === 'single' ? 1 : Math.min(MAX_PLAYERS, Math.max(2, Math.floor(+s.maxPlayers) || DEFAULTS.maxPlayers));
    s.passcode = mode === 'single' ? '' : String(s.passcode || '').trim().slice(0, 12);
    s.name = String(s.name || '').replace(/[^\w .'-]/g, '').trim().slice(0, 24);
    return s;
  }

  function createRoom(user, mode, settings) {
    const s = normalize(mode, settings);
    const r = { code: newCode(), name: s.name || `${user.name}'s room`, mode, settings: s, host: user.id, players: new Map(),
      phase: 'lobby', round: 0, letter: null, values: null, endsAt: null, usedLetters: [], history: [] };
    rooms.set(r.code, r);
    return r;
  }

  function addPlayer(r, user, socket) {
    let p = r.players.get(user.id);
    if (!p) {
      if (r.phase !== 'lobby') throw new Error('game_already_started');
      if (r.players.size >= r.settings.maxPlayers) throw new Error('room_full');
      p = { id: user.id, name: user.name, guest: !!user.guest, ready: false, total: 0, words: [], submittedThisRound: false, current: null };
      r.players.set(user.id, p);
    }
    p.connected = true; p.socketId = socket.id;   // reconnect restores the same player
    socket.join(r.code); socket.data.room = r.code;
    return p;
  }

  const findUserRoom = uid => [...rooms.values()].find(r => r.players.has(uid) && r.phase !== 'final');

  // A player may be in one live room at a time: leaving a lobby is automatic, leaving a running game is not.
  function freeUser(user, socket) {
    const cur = findUserRoom(user.id);
    if (!cur) return;
    if (cur.phase !== 'lobby') throw new Error('already_in_game');
    removeFromLobby(cur, user.id, socket);
  }

  function removeFromLobby(r, uid, socket) {
    r.players.delete(uid);
    if (socket) { socket.leave(r.code); if (socket.data.room === r.code) socket.data.room = null; }
    if (!r.players.size) return dropRoom(r);
    if (r.host === uid) r.host = [...r.players.keys()][0];
    sync(r);
  }

  const connectedPlayers = r => [...r.players.values()].filter(p => p.connected);
  function maybeFinishRound(r) {
    if (r.phase !== 'playing' || !r.finish) return;
    const c = connectedPlayers(r);
    if (!c.length || c.every(p => p.submittedThisRound)) r.finish();
  }

  async function runGame(r) {
    r.phase = 'countdown'; sync(r);
    for (const n of [3, 2, 1]) { emit(r, 'game:countdown', { n }); await sleep(1000); }
    emit(r, 'game:go', {}); await sleep(600);

    for (let i = 1; i <= r.settings.rounds; i++) {
      if (!connectedPlayers(r).length) return dropRoom(r);        // everybody left: abandon the match
      r.round = i;
      r.letter = engine.pickLetter(r.usedLetters); r.usedLetters.push(r.letter);
      r.values = engine.makeRoundValues();                        // new numbers for every letter, every round
      for (const p of r.players.values()) { p.submittedThisRound = false; p.current = null; }

      // 1. Server decides the letter, its number and the exact wheel stop; all phones animate to it.
      r.phase = 'spinning'; r.endsAt = null;
      const plan = engine.spinPlan(r.letter);
      emit(r, 'round:spin', { round: i, totalRounds: r.settings.rounds, letter: r.letter,
        value: r.values[r.letter], values: r.values, ...plan });
      sync(r); await sleep(plan.durationMs + 500);

      // 2. Players build words until the timer ends or every connected player has submitted.
      const secs = Math.max(15, r.settings.seconds + engine.LEVELS[r.settings.level].bonusSeconds);
      r.phase = 'playing'; r.endsAt = Date.now() + secs * 1000; sync(r);
      await new Promise(res => { r.finish = res; r.timer = setTimeout(res, secs * 1000); maybeFinishRound(r); });
      clearTimeout(r.timer); r.finish = null;

      // 3. Close submissions, score on the server, publish results.
      r.phase = 'result'; r.endsAt = null;
      const results = [...r.players.values()].map(p => {
        const res = p.current || { ok: false, reason: 'no_submission', word: '', points: 0, breakdown: [] };
        p.total += res.points; if (res.ok) p.words.push(res.word);
        return { playerId: p.id, name: p.name, ...res, total: p.total };
      });
      r.history.push({ round: i, letter: r.letter, values: r.values, results });
      emit(r, 'round:result', { round: i, letter: r.letter, value: r.values[r.letter], results,
        ranking: engine.rank([...r.players.values()]).map(x => ({ id: x.id, name: x.name, total: x.total, rank: x.rank })) });
      sync(r); await sleep(5000);
    }

    // Final ranking. Certificates: everyone in single player; places 1-3 in multiplayer.
    const ranking = engine.rank([...r.players.values()]);
    const matchId = r.code + '-' + Date.now();
    const final = ranking.map(p => ({ id: p.id, name: p.name, total: p.total, rank: p.rank,
      certificate: (r.mode === 'single' || p.rank <= 3) ? `/api/certificate/${matchId}/${encodeURIComponent(p.id)}.png` : null }));
    const date = new Date();
    await matches.create({ matchId, code: r.code, mode: r.mode, level: r.settings.level, settings: publicSettings(r.settings),
      date, final, history: r.history }).catch(e => console.error('[match save]', e.message));
    afterMatch({ matchId, mode: r.mode, code: r.code, date, final });
    r.phase = 'final'; emit(r, 'game:final', { matchId, mode: r.mode, ranking: final }); sync(r);
    setTimeout(() => dropRoom(r), 10 * 60 * 1000).unref();
  }

  io.on('connection', socket => {
    const user = socket.data.user;
    const roomOf = () => rooms.get(socket.data.room);
    const guard = fn => (data, ack) => {
      try { const out = fn(data || {}); typeof ack === 'function' && ack({ ok: true, ...out }); }
      catch (e) { typeof ack === 'function' ? ack({ ok: false, error: e.message }) : socket.emit('error:msg', e.message); }
    };

    // Reconnect (app came back from background, network drop): put the player back in their live room.
    const mine = findUserRoom(user.id);
    if (mine) { const p = addPlayer(mine, user, socket); p.name = user.name; sync(mine); }

    socket.on('rooms:list', guard(() => ({ rooms: listRooms() })));
    socket.on('rooms:subscribe', guard(() => { socket.join('rooms-feed'); return { rooms: listRooms() }; }));
    socket.on('rooms:unsubscribe', guard(() => { socket.leave('rooms-feed'); return {}; }));

    socket.on('room:create', guard(d => {
      const mode = d.mode === 'single' ? 'single' : 'multi';
      freeUser(user, socket);
      const r = createRoom(user, mode, d.settings); addPlayer(r, user, socket);
      if (mode === 'single') { r.players.get(user.id).ready = true; setTimeout(() => runGame(r), 300); }
      sync(r); return { code: r.code };
    }));

    socket.on('room:join', guard(d => {
      const r = rooms.get(String(d.code || '').toUpperCase().trim());
      if (!r || r.mode === 'single') throw new Error('room_not_found');
      if (!r.players.has(user.id)) {
        if (r.settings.passcode && String(d.passcode || '').trim() !== r.settings.passcode) throw new Error('wrong_code');
        if (r.phase !== 'lobby') throw new Error('game_already_started');
        if (r.players.size >= r.settings.maxPlayers) throw new Error('room_full');
        freeUser(user, socket);
      }
      addPlayer(r, user, socket); sync(r); return { code: r.code };
    }));

    socket.on('room:settings', guard(d => {   // host only, lobby only
      const r = roomOf(); if (!r || r.host !== user.id || r.phase !== 'lobby') throw new Error('not_allowed');
      const next = normalize(r.mode, { ...r.settings, ...d.settings });
      next.maxPlayers = Math.max(r.players.size, next.maxPlayers);
      r.settings = next; if (d.settings && d.settings.name) r.name = next.name;
      sync(r); return {};
    }));

    // Everyone presses START (ready). When ALL are ready and there are 2+ players, the 3-2-1 countdown begins.
    socket.on('room:ready', guard(d => {
      const r = roomOf(); if (!r || r.phase !== 'lobby') throw new Error('not_allowed');
      r.players.get(user.id).ready = !!d.ready; sync(r);
      const all = [...r.players.values()];
      if (all.length >= 2 && all.every(p => p.ready && p.connected)) runGame(r);
      return {};
    }));

    socket.on('round:submit', guard(d => {
      const r = roomOf(); const p = r && r.players.get(user.id);
      if (!r || r.phase !== 'playing') throw new Error('round_not_active');
      if (p.submittedThisRound) throw new Error('already_submitted');
      p.current = engine.validateAndScore({ word: d.word, letter: r.letter, values: r.values, level: r.settings.level, alreadyUsed: p.words });
      p.submittedThisRound = true;
      sync(r);
      maybeFinishRound(r);
      // Feedback to the submitter only; others see just "submitted" until the round ends.
      return { word: p.current.word, valid: p.current.ok, reason: p.current.reason, points: p.current.points, breakdown: p.current.breakdown };
    }));

    socket.on('room:leave', guard(() => {
      const r = roomOf(); if (!r) return {};
      if (r.phase === 'lobby') removeFromLobby(r, user.id, socket);
      else {
        socket.leave(r.code); socket.data.room = null;
        const p = r.players.get(user.id); if (p) p.connected = false;
        sync(r); maybeFinishRound(r);
      }
      return {};
    }));

    socket.on('disconnect', () => {
      const r = roomOf(); if (!r) return; const p = r.players.get(user.id); if (!p || p.socketId !== socket.id) return;
      p.connected = false;
      if (r.phase === 'lobby') {
        p.ready = false;
        setTimeout(() => { if (!p.connected && r.phase === 'lobby' && r.players.get(user.id) === p) removeFromLobby(r, user.id); }, 30000).unref();
      }
      sync(r); maybeFinishRound(r);
    });
  });
  return { rooms };
};
