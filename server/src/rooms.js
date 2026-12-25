// Room state machine: lobby -> countdown(3,2,1,GO) -> [spin -> round -> result]xN -> final
// Each round the 26 letters get a fresh shuffle of the numbers 1..26 (engine.makeRoundValues).
const engine = require('./engine');
const matches = require('./repos/matches');
const users = require('./repos/users');
const cloud = require('./services/cloudinary.service');
const reports = require('./repos/reports');
const monitoring = require('./monitoring');
const { isOffensive } = require('./profanity');
const { certificatePNG } = require('./certificate');

const LEVEL_KEYS = Object.keys(engine.LEVELS);
const MAX_PLAYERS = 10;
const DEFAULTS = { rounds: 10, seconds: 60, level: 'school', maxPlayers: 4, passcode: '', name: '' };
const rooms = new Map();
const GRACE_MS = 120000;           // a room with nobody connected waits this long for a player to come back (phone in the background, bad network)
const REMATCH_MS = 20000;         // how long the "play again" window stays open
const AUTO_SUBMIT_DRAFT = true;   // a word typed but not sent is submitted when time ends or the player drops
const MAX_TRIES_PER_ROUND = 40;   // word checks + submits, stops dictionary guessing
const REPORT_REASONS = ['offensive_name', 'offensive_room', 'cheating', 'harassment', 'other'];
const reported = new Set(), reportCount = new Map();
// Quick reactions: a fixed list, so there is nothing to moderate. The app shows the text for each key.
const REACTIONS = ['good_game', 'nice_word', 'oops', 'so_close', 'well_played'];
const lastReaction = new Map();   // userId -> time of the last reaction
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
    rematch: r.phase === 'final' ? { by: [...(r.rematchBy || [])], endsAt: r.rematchEndsAt || null } : null,   // who wants to play again, and until when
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
      if (!p.id || String(p.id).startsWith('g_')) continue;   // guests are not ranked or stored
      try { await users.incStats(p.id, { games: 1, points: p.total, wins: p.rank === 1 && !p.left && m.mode !== 'single' ? 1 : 0 }); }
      catch (e) { console.error('[stats]', e.message); monitoring.capture(e); }
      if (p.certificate && cloud.enabled()) {          // backup copy only; the app is served by the server itself
        try {
          const png = certificatePNG({ name: p.name, rank: m.mode === 'single' ? 'solo' : p.rank, total: p.total,
            date: m.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), matchCode: m.code });
          const url = await cloud.uploadCertificate(png, m.matchId, p.id);
          await matches.setCertificateUrl(m.matchId, p.id, url);
        } catch (e) { console.error('[cloudinary certificate]', e.message); }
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
  const dropRoom = r => { clearTimeout(r.timer); clearTimeout(r.dropTimer); rooms.delete(r.code); pushList(); };
  // If the host is gone, the next connected player becomes host (works in the lobby, in a game and after it).
  function ensureHost(r) {
    const h = r.players.get(r.host);
    if (h && h.connected) return;
    const next = [...r.players.values()].find(p => p.connected);
    if (next) r.host = next.id;
  }

  function normalize(mode, input, base = DEFAULTS) {
    const s = { ...base, ...input };
    s.rounds = [5, 10, 15, 20].includes(+s.rounds) ? +s.rounds : DEFAULTS.rounds;
    s.seconds = [30, 45, 60, 90].includes(+s.seconds) ? +s.seconds : DEFAULTS.seconds;
    if (!engine.LEVELS[s.level]) s.level = DEFAULTS.level;
    s.maxPlayers = mode === 'single' ? 1 : Math.min(MAX_PLAYERS, Math.max(2, Math.floor(+s.maxPlayers) || DEFAULTS.maxPlayers));
    s.passcode = mode === 'single' ? '' : String(s.passcode || '').trim().slice(0, 12);
    s.name = String(s.name || '').replace(/[^\w .'-]/g, '').trim().slice(0, 24);
    if (isOffensive(s.name)) throw new Error('name_not_allowed');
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
      p = { id: user.id, name: user.name, guest: !!user.guest, ready: false, total: 0, words: [], submittedThisRound: false, current: null, draft: '', tries: 0 };
      r.players.set(user.id, p);
    }
    p.connected = true; p.socketId = socket.id;   // reconnect restores the same player
    socket.join(r.code); socket.data.room = r.code;
    return p;
  }

  // A player who pressed Leave in a running game (left = true) has forfeited: they can start or join another room, and are not pulled back on reconnect.
  const findUserRoom = uid => [...rooms.values()].find(r => r.players.has(uid) && !r.players.get(uid).left && r.phase !== 'final');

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
    if (r.host === uid) { r.host = null; ensureHost(r); if (!r.host) r.host = [...r.players.keys()][0]; }
    sync(r);
  }

  const connectedPlayers = r => [...r.players.values()].filter(p => p.connected);
  function maybeFinishRound(r) {
    if (r.phase !== 'playing' || !r.finish) return;
    const c = connectedPlayers(r);
    if (!c.length || c.every(p => p.submittedThisRound)) r.finish();
  }

  // Any crash inside a game is logged and reported, and the players get a message instead of a frozen room.
  function startGame(r) {
    runGame(r).catch(e => {
      console.error('[game crash]', r.code, e);
      monitoring.capture(e, { room: r.code, round: r.round });
      emit(r, 'game:error', { message: 'game_crashed' }); dropRoom(r);
    });
  }

  // Nobody is connected: wait for somebody to come back instead of throwing the game away.
  // Returns false (and drops the room) only if the wait ends with nobody, or everybody quit on purpose.
  async function waitForPlayers(r) {
    if (![...r.players.values()].some(p => !p.left)) { dropRoom(r); return false; }
    const until = Date.now() + GRACE_MS * T;
    while (!connectedPlayers(r).length && !r.closed) {
      if (Date.now() >= until) { dropRoom(r); return false; }
      await sleep(1000);
    }
    return !r.closed;
  }

  async function runGame(r) {
    r.phase = 'countdown'; sync(r);
    for (const n of [3, 2, 1]) { emit(r, 'game:countdown', { n }); await sleep(1000); }
    emit(r, 'game:go', {}); await sleep(600);

    for (let i = 1; i <= r.settings.rounds; i++) {
      if (r.closed) return;                                       // closed from the admin panel
      if (!connectedPlayers(r).length && !(await waitForPlayers(r))) return;   // everybody offline: wait (2 minutes) before giving up
      r.round = i;
      r.letter = engine.pickLetter(r.usedLetters); r.usedLetters.push(r.letter);
      r.values = engine.makeRoundValues();                        // new numbers for every letter, every round
      for (const p of r.players.values()) { p.submittedThisRound = false; p.current = null; p.draft = ''; p.tries = 0; }

      // 1. Server decides the letter, its number and the exact wheel stop; all phones animate to it.
      r.phase = 'spinning'; r.endsAt = null;
      const plan = engine.spinPlan(r.letter);
      emit(r, 'round:spin', { round: i, totalRounds: r.settings.rounds, letter: r.letter,
        value: r.values[r.letter], values: r.values, ...plan });
      sync(r); await sleep(plan.durationMs + 500);

      // 2. Players build words until the timer ends or every connected player has submitted.
      const secs = Math.max(15, r.settings.seconds + engine.LEVELS[r.settings.level].bonusSeconds);
      r.phase = 'playing'; r.endsAt = Date.now() + secs * 1000; sync(r);
      await new Promise(res => { r.finish = res; r.timer = setTimeout(res, secs * 1000 * T); maybeFinishRound(r); });
      clearTimeout(r.timer); r.finish = null;
      if (r.closed) return;

      // 3. Close submissions, score on the server, publish results.
      //    Fair play: a word that was typed but not sent (time ran out, or the phone dropped) still counts.
      r.phase = 'result'; r.endsAt = null;
      const results = [...r.players.values()].map(p => {
        let auto = false;
        if (!p.current && AUTO_SUBMIT_DRAFT && p.draft) {
          p.current = engine.validateAndScore({ word: p.draft, letter: r.letter, values: r.values, level: r.settings.level, alreadyUsed: p.words });
          auto = true;
        }
        const res = p.current || { ok: false, reason: 'no_submission', word: '', points: 0, breakdown: [] };
        p.total += res.points; if (res.ok) p.words.push(res.word);
        return { playerId: p.id, name: p.name, ...res, auto, total: p.total };
      });
      const best = engine.bestWord({ letter: r.letter, values: r.values, level: r.settings.level });   // what was possible this round
      r.history.push({ round: i, letter: r.letter, values: r.values, results, best });
      emit(r, 'round:result', { round: i, letter: r.letter, value: r.values[r.letter], results, best,
        ranking: engine.rank([...r.players.values()]).map(x => ({ id: x.id, name: x.name, total: x.total, rank: x.rank })) });
      sync(r); await sleep(5000);
    }

    if (r.closed) return;
    // Final ranking. Certificates: everyone in single player; places 1-3 in multiplayer.
    // Players who left before the end are ranked after everybody who stayed, and get no certificate or win.
    const stayed = [...r.players.values()].filter(p => !p.left), quit = [...r.players.values()].filter(p => p.left);
    if (!stayed.length) return dropRoom(r);                        // everybody quit: nothing to save
    const ranking = [...engine.rank(stayed), ...engine.rank(quit).map(x => ({ ...x, rank: stayed.length + x.rank }))];
    const matchId = r.code + '-' + Date.now();
    const final = ranking.map(p => ({ id: p.id, name: p.name, total: p.total, rank: p.rank, left: !!p.left,
      certificate: !p.left && (r.mode === 'single' || p.rank <= 3) ? `/api/certificate/${matchId}/${encodeURIComponent(p.id)}.png` : null }));
    const date = new Date();
    await matches.create({ matchId, code: r.code, mode: r.mode, level: r.settings.level, settings: publicSettings(r.settings),
      date, final, history: r.history }).catch(e => console.error('[match save]', e.message));
    afterMatch({ matchId, mode: r.mode, code: r.code, date, final });
    r.phase = 'final'; emit(r, 'game:final', { matchId, mode: r.mode, ranking: final }); sync(r);
    r.rematchBy = null; r.rematchEndsAt = null; r.dropTimer = setTimeout(() => dropRoom(r), 10 * 60 * 1000); r.dropTimer.unref();
  }

  // Back to the lobby with fresh scores. Only players who asked for the rematch (and are still connected) stay.
  const doRematch = r => {
    if (r.phase !== 'final') return;
    clearTimeout(r.dropTimer); clearTimeout(r.rematchTimer);
    const by = r.rematchBy || new Set();
    for (const [id, p] of [...r.players]) if (!p.connected || (r.mode === 'multi' && !by.has(id))) r.players.delete(id);
    for (const p of r.players.values()) Object.assign(p, { ready: false, total: 0, words: [], submittedThisRound: false, current: null, draft: '', tries: 0 });
    r.rematchBy = null; r.rematchEndsAt = null;
    ensureHost(r);
    Object.assign(r, { phase: 'lobby', round: 0, letter: null, values: null, endsAt: null, usedLetters: [], history: [] });
    if (r.mode === 'single') { const p = [...r.players.values()][0]; if (p) { p.ready = true; setTimeout(() => startGame(r), 300); } }
    sync(r);
  };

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
      if (mode === 'single') { r.players.get(user.id).ready = true; setTimeout(() => startGame(r), 300); }
      sync(r); return { code: r.code };
    }));

    // Quick join: any waiting multiplayer room without a room code, with a free seat and somebody online. Fullest first, so games can start.
    socket.on('room:quickjoin', guard(() => {
      const open = [...rooms.values()].filter(r => r.mode === 'multi' && r.phase === 'lobby' && !r.settings.passcode
        && !r.players.has(user.id) && r.players.size < r.settings.maxPlayers && [...r.players.values()].some(p => p.connected));
      if (!open.length) throw new Error('no_open_room');
      const r = open.sort((a, b) => b.players.size - a.players.size)[0];
      freeUser(user, socket);
      addPlayer(r, user, socket); sync(r); return { code: r.code };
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
      const back = r.players.get(user.id); if (back) back.left = false;      // coming back on purpose cancels the forfeit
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
      if (all.length >= 2 && all.every(p => p.ready && p.connected)) startGame(r);
      return {};
    }));

    // Check a word without sending it: the app shows "Not in the dictionary" while the player is still typing.
    const triesLeft = p => { p.tries++; return p.tries <= MAX_TRIES_PER_ROUND; };
    socket.on('word:check', guard(d => {
      const r = roomOf(); const p = r && r.players.get(user.id);
      if (!r || !p || r.phase !== 'playing') throw new Error('round_not_active');
      if (!triesLeft(p)) throw new Error('too_many_tries');
      const v = engine.validateAndScore({ word: d.word, letter: r.letter, values: r.values, level: r.settings.level, alreadyUsed: p.words });
      return { word: v.word, valid: v.ok, reason: v.reason, points: v.points, letter: r.letter, minLen: v.minLen, maxLen: v.maxLen };
    }));

    // The app tells the server what is typed so far. It is only used if the round ends before the player sends it.
    socket.on('round:draft', guard(d => {
      const r = roomOf(); const p = r && r.players.get(user.id);
      if (r && p && r.phase === 'playing' && !p.submittedThisRound) p.draft = String(d.word || '').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 30);
      return {};
    }));

    // A valid word is final. A rejected word is not: the player sees why, and can try again before the timer ends.
    socket.on('round:submit', guard(d => {
      const r = roomOf(); const p = r && r.players.get(user.id);
      if (!r || r.phase !== 'playing') throw new Error('round_not_active');
      if (p.submittedThisRound) throw new Error('already_submitted');
      if (!triesLeft(p)) throw new Error('too_many_tries');
      const v = engine.validateAndScore({ word: d.word, letter: r.letter, values: r.values, level: r.settings.level, alreadyUsed: p.words });
      if (!v.ok) return { word: v.word, valid: false, locked: false, reason: v.reason, points: 0, breakdown: [], letter: r.letter, minLen: v.minLen, maxLen: v.maxLen };
      p.current = v; p.submittedThisRound = true;
      sync(r);
      maybeFinishRound(r);
      // Feedback to the submitter only; others see just "submitted" until the round ends.
      return { word: v.word, valid: true, locked: true, reason: v.reason, points: v.points, breakdown: v.breakdown };
    }));

    // Report a player (offensive name, cheating, harassment). Reports are saved for review in MongoDB.
    socket.on('player:report', guard(d => {
      const r = roomOf(); const target = r && r.players.get(String(d.playerId || ''));
      if (!r || !target || target.id === user.id) throw new Error('not_allowed');
      const reason = REPORT_REASONS.includes(d.reason) ? d.reason : 'other';
      const key = user.id + '>' + target.id;
      const n = (reportCount.get(user.id) || 0) + 1; reportCount.set(user.id, n);
      if (n > 20) throw new Error('too_many_requests');
      if (reported.has(key)) return {};                 // same answer, no duplicate rows
      reported.add(key);
      reports.create({ reporterId: user.id, reporterName: user.name, reportedId: target.id, reportedName: target.name, reason,
        note: String(d.note || '').slice(0, 200), roomCode: r.code, roomName: r.name }).catch(e => monitoring.capture(e));
      return {};
    }));

    // Quick reaction ("Good game!"): one of a fixed list, sent to everybody in the room. At most one per second per player.
    socket.on('room:react', guard(d => {
      const r = roomOf(); if (!r || r.mode !== 'multi' || !r.players.has(user.id)) throw new Error('not_allowed');
      const key = String(d && d.key || '');
      if (!REACTIONS.includes(key)) throw new Error('invalid_input');
      const now = Date.now();
      if (now - (lastReaction.get(user.id) || 0) < 1000) throw new Error('too_many_requests');
      lastReaction.set(user.id, now);
      emit(r, 'room:reaction', { playerId: user.id, name: user.name, key, at: now });
      return {};
    }));

    // Play again with the same players. The first tap opens a 20 second window; everybody sees who is in.
    // The room goes back to the lobby (scores reset) when every connected player has tapped, or when the 20 seconds end.
    // Players who did not tap leave the room. Solo games restart at once.
    socket.on('room:rematch', guard(() => {
      const r = roomOf(); if (!r || r.phase !== 'final' || !r.players.has(user.id)) throw new Error('not_allowed');
      if (r.mode === 'single') { r.rematchBy = new Set([user.id]); doRematch(r); return {}; }
      if (!r.rematchBy) {
        r.rematchBy = new Set(); r.rematchEndsAt = Date.now() + REMATCH_MS;
        r.rematchTimer = setTimeout(() => doRematch(r), REMATCH_MS * T); if (r.rematchTimer.unref) r.rematchTimer.unref();
      }
      r.rematchBy.add(user.id);
      if (connectedPlayers(r).every(p => r.rematchBy.has(p.id))) doRematch(r); else sync(r);
      return {};
    }));

    socket.on('room:leave', guard(() => {
      const r = roomOf(); if (!r) return {};
      if (r.phase === 'lobby') removeFromLobby(r, user.id, socket);
      else {
        socket.leave(r.code); socket.data.room = null;
        const p = r.players.get(user.id); if (p) { p.connected = false; if (r.phase !== 'final') p.left = true; }   // leaving a running game = forfeit
        if (!connectedPlayers(r).length && r.phase === 'final') return dropRoom(r), {};
        ensureHost(r); sync(r); maybeFinishRound(r);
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
      ensureHost(r); sync(r); maybeFinishRound(r);
    });
  });
  // ---- used by the admin panel ----
  const adminRooms = () => [...rooms.values()].map(r => ({
    code: r.code, name: r.name, mode: r.mode, phase: r.phase, round: r.round || 0, rounds: r.settings.rounds, level: r.settings.level,
    locked: !!r.settings.passcode, host: (r.players.get(r.host) || {}).name || '',
    players: [...r.players.values()].map(p => ({ id: p.id, name: p.name, guest: !!p.guest, connected: !!p.connected, total: p.total })),
  }));
  function adminCloseRoom(code) {
    const r = rooms.get(String(code).toUpperCase()); if (!r) return false;
    r.closed = true; clearTimeout(r.timer); if (r.finish) r.finish();
    emit(r, 'game:error', { message: 'closed_by_admin' });
    io.in(r.code).socketsLeave(r.code);
    dropRoom(r); return true;
  }
  return { rooms, adminRooms, adminCloseRoom };
};
