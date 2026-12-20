import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Pressable, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import { Text } from '../components/Text';
import { errText } from '../api';
import Wheel from '../components/Wheel';
import CountUp from '../components/CountUp';
import TimerRing from '../components/TimerRing';
import { FONT } from '../components/Text';
import { Keyboard, WordTiles } from '../components/WordPad';
import { buzz, play } from '../sound';
import { Btn, Card, LevelBadge, Screen } from '../components/ui';
import { effectiveSeconds, LEVEL_LEN, liveMessage, REASON } from '../constants';
import PlayerMenu from '../components/PlayerMenu';
import { useDisplayName } from '../blocked';
import { ReactionBar, ReactionFeed } from '../components/Reactions';
import { useSecondsLeft } from '../hooks';
import { useT } from '../i18n';
import { useApp } from '../state';
import { C } from '../theme';
import type { Feedback, SubmitReply, WordCheck } from '../types';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

function Pulse({ text, color }: { text: string; color: string }) {
  const sc = useRef(new Animated.Value(1.8)).current;
  useEffect(() => {
    sc.setValue(1.8);
    Animated.spring(sc, { toValue: 1, friction: 5, useNativeDriver: true }).start();
  }, [text, sc]);
  return <Animated.Text style={{ fontSize: 130, fontFamily: FONT.extrabold, includeFontPadding: false, color, transform: [{ scale: sc }] }}>{text}</Animated.Text>;
}

export default function GameView() {
  const { room, spin, countdown, result, feedback, setFeedback, send, serverOffset, user, confirmLeave } = useApp();
  const { width } = useWindowDimensions();
  const dn = useDisplayName();
  const t = useT();
  useKeepAwake('gyan-game');        // the screen stays on while a game is running
  const [word, setWord] = useState('');
  const [sending, setSending] = useState(false);
  const [spinDone, setSpinDone] = useState(false);
  const [check, setCheck] = useState<WordCheck | null>(null);          // last dictionary check from the server
  const [rejected, setRejected] = useState<{ word: string; msg: string } | null>(null);   // last rejected submit
  const [checksOff, setChecksOff] = useState(false);                    // server said too_many_tries
  const lastDraft = useRef('');
  const rtt = useRef(350);          // how long the last dictionary check took (ms): slow network => wait longer before asking
  const checks = useRef(0);        // dictionary checks used this round (the server allows 40 checks + submits)
  const secsLeft = useSecondsLeft(room?.endsAt ?? null, serverOffset);

  const round = room?.round ?? 0;
  useEffect(() => { setWord(''); setSpinDone(false); setCheck(null); setRejected(null); setChecksOff(false); lastDraft.current = ''; checks.current = 0; }, [round]);

  const values = room?.values ?? spin?.values ?? null;
  const letter = room?.letter ?? spin?.letter ?? null;
  const spinData = useMemo(() => {
    if (!room || !values || !letter) return null;
    if (spin && spin.round === room.round) return { ...spin, still: false };
    // joined or reconnected in the middle of a round: show the wheel already stopped on the letter
    const idx = LETTERS.indexOf(letter), slice = 360 / 26;
    return { round: room.round, letter, value: values[letter], values, index: idx, finalAngle: 360 - (idx * slice + slice / 2), durationMs: 0, totalRounds: room.settings.rounds, still: true };
  }, [room, spin, values, letter]);

  const total = room ? effectiveSeconds(room.settings.level, room.settings.seconds) : 60;
  const [minLen, maxLen] = LEVEL_LEN[room?.settings.level ?? ''] ?? [2, 99];
  const playing = room?.phase === 'playing';
  const locked = !!feedback?.valid;          // a valid word is final
  const clean = word.toUpperCase();

  // Instant local rules (no network needed)
  const local =
    !clean ? '' :
    !letter || !clean.includes(letter) ? liveMessage('missing_letter', letter ?? '', minLen, maxLen) :
    clean.length < minLen ? liveMessage('too_short', letter, minLen, maxLen) :
    clean.length > maxLen ? liveMessage('too_long', letter, minLen, maxLen) : '';

  // Draft: tell the server what is typed (about 300 ms after the last key). It is scored if the player never submits.
  useEffect(() => {
    if (!playing || locked || lastDraft.current === clean) return;
    const t = setTimeout(() => { lastDraft.current = clean; send('round:draft', { word: clean }).catch(() => {}); }, 300);
    return () => clearTimeout(t);
  }, [clean, playing, locked, send]);

  // Dictionary check (about 350 ms after the last key), only for words that already pass the local rules.
  useEffect(() => {
    if (!playing || locked || checksOff || !clean || local) return;
    let live = true;
    // wait a little longer when the network is slow (about 1.2x the last round-trip, between 250 and 800 ms)
    const wait = Math.max(250, Math.min(800, Math.round(rtt.current * 1.2)));
    const timer = setTimeout(() => {
      if (checks.current >= 32) { setChecksOff(true); return; }      // keep a few tries for submitting
      checks.current += 1;
      const t0 = Date.now();
      send<WordCheck>('word:check', { word: clean })
        .then(r => { rtt.current = Math.round(rtt.current * 0.5 + (Date.now() - t0) * 0.5); if (live) setCheck(r); })
        .catch(e => { if (live && e instanceof Error && e.message === 'too_many_tries') setChecksOff(true); });
    }, wait);
    return () => { live = false; clearTimeout(timer); };
  }, [clean, local, playing, locked, checksOff, send]);

  // countdown beeps 3-2-1, then GO
  useEffect(() => { if (countdown === null) return; play(countdown === 0 ? 'go' : 'beep'); if (countdown === 0) buzz.heavy(); }, [countdown]);
  // timer beep every second in the last 5 seconds
  useEffect(() => { if (playing && !locked && secsLeft >= 1 && secsLeft <= 5) play('timer'); }, [secsLeft, playing, locked]);

  // stable functions (declared before the early return): the keyboard below is memoized and only redraws when its keys change
  const typeKey = useCallback((ch: string) => { buzz.key(); setWord(w => (w.length >= 20 ? w : w + ch)); }, []);
  const backspace = useCallback(() => setWord(w => w.slice(0, -1)), []);
  const clearWord = useCallback(() => setWord(''), []);

  if (!room || !user) return null;
  const me = room.players.find(p => p.id === user.id);
  const wheelSize = Math.min(width - 32, 340);

  const verdict = check && check.word === clean ? check : null;
  const rej = rejected && rejected.word === clean ? rejected.msg : '';
  const problem = local || rej || (verdict && !verdict.valid ? liveMessage(verdict.reason, letter ?? '', minLen, maxLen) : '');
  const sum = values ? [...clean].reduce((acc, ch) => acc + (values[ch] ?? 0), 0) : 0;

  async function submit() {
    setSending(true);
    try {
      const r = await send<SubmitReply>('round:submit', { word: clean });
      if (r.locked) { play('correct'); buzz.success(); setFeedback({ word: r.word, valid: true, reason: r.reason, points: r.points, breakdown: r.breakdown }); }
      else { play('wrong'); buzz.error(); setRejected({ word: clean, msg: liveMessage(r.reason, letter ?? '', r.minLen ?? minLen, r.maxLen ?? null) }); }   // not final: the player can try again
    } catch (e) {
      const m = e instanceof Error ? e.message : undefined;
      if (m === 'too_many_tries') { setChecksOff(true); setRejected({ word: clean, msg: liveMessage('too_many_tries', letter ?? '', minLen, maxLen) }); }
      else if (m === 'already_submitted') setFeedback({ word: clean, valid: true, reason: 'valid', points: sum, breakdown: [...clean].map(ch => ({ ch, value: values?.[ch] ?? 0 })) });
      else Alert.alert('Could not send', errText(m));
    } finally { setSending(false); }
  }

  // ---------- top bar ----------
  const top = (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 10 }}>
      <Pressable onPress={confirmLeave} hitSlop={10} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="close" size={22} color={C.muted} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.text, fontWeight: '800', fontSize: 16 }}>{t('round')} {round > 0 ? round : '-'} / {room.settings.rounds}</Text>
        <View style={{ flexDirection: 'row', marginTop: 2 }}><LevelBadge level={room.settings.level} /></View>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ color: C.muted, fontSize: 13, fontWeight: '700' }}>{t('your_score')}</Text>
        <CountUp value={me?.total ?? 0} style={{ color: C.gold, fontSize: 26, fontWeight: '900' }} />
      </View>
    </View>
  );

  // ---------- phases ----------
  let body: React.ReactNode = null;

  if (room.phase === 'countdown') {
    const text = countdown === null ? 'Get ready' : countdown === 0 ? 'GO!' : String(countdown);
    body = (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Pulse text={text} color={countdown === 0 ? C.green : C.gold} />
        <Text style={{ color: C.muted, fontSize: 16, marginTop: 8 }}>{room.players.length > 1 ? 'Everybody is ready' : 'The game is starting'}</Text>
      </View>
    );
  } else if (room.phase === 'spinning' && spinData) {
    body = (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Wheel size={wheelSize} values={spinData.values} letter={spinData.letter} finalAngle={spinData.finalAngle} durationMs={spinData.durationMs} runKey={spinData.round} still={spinData.still} onDone={() => setSpinDone(true)} />
        <Text style={{ color: C.gold, fontSize: 24, fontWeight: '900', marginTop: 18, textAlign: 'center' }}>
          {spinDone || spinData.still ? `${spinData.letter}  =  ${spinData.value} points` : 'Spinning...'}
        </Text>
        <Text style={{ color: C.muted, marginTop: 4 }}>Make a word with the letter {spinDone || spinData.still ? spinData.letter : '...'}</Text>
      </View>
    );
  } else if (room.phase === 'playing' && values && letter) {
    body = (
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <View style={{ width: 84, height: 84, borderRadius: 18, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: C.dark, fontSize: 48, fontWeight: '900', lineHeight: 52 }}>{letter}</Text>
            <Text style={{ color: C.dark, fontSize: 13, fontWeight: '800', marginTop: -4 }}>= {values[letter]} pts</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.text, fontSize: 15, fontWeight: '800' }}>Make a word with {letter}</Text>
            <Text style={{ color: C.muted, fontSize: 13, marginTop: 2 }}>{minLen}{maxLen < 99 ? `-${maxLen}` : '+'} letters at this level</Text>
          </View>
          <TimerRing secs={secsLeft} total={total} size={92} />
        </View>

        {room.players.length > 1 && (
          <Text style={{ color: C.muted, fontWeight: '800', fontSize: 13, textAlign: 'center', marginTop: 8 }}>
            {t('submitted_count', { m: room.players.filter(p => p.submitted).length, n: room.players.length })}
          </Text>
        )}
        {room.players.length > 1 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4, justifyContent: 'center' }}>
            {room.players.map(p => (
              <Text key={p.id} style={{ color: p.submitted ? C.green : C.muted, fontWeight: '700', fontSize: 13, backgroundColor: C.card, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8 }} numberOfLines={1}>
                {p.submitted ? <Ionicons name="checkmark" size={11} color={C.green} /> : null}{p.submitted ? ' ' : ''}{dn(p.id, p.name, user?.id)}
              </Text>
            ))}
          </View>
        )}

        <View style={{ flex: 1, justifyContent: 'center', minHeight: 110 }}>
          {feedback ? (
            <FeedbackCard fb={feedback} />
          ) : (
            <>
              <WordTiles word={clean} values={values} letter={letter} />
              <Text style={{ textAlign: 'center', marginTop: 8, minHeight: 22, fontWeight: '800', color: problem ? C.orange : verdict?.valid ? C.green : C.text, fontSize: 16 }}>
                {problem ? problem : clean ? <>{verdict?.valid ? <Ionicons name="checkmark-circle" size={16} color={C.green} /> : null}{verdict?.valid ? ' ' : ''}= {sum} points</> : ''}
              </Text>
            </>
          )}
        </View>

        {!feedback && (
          <>
            <Keyboard values={values} letter={letter} onKey={typeKey} onBackspace={backspace} onClear={clearWord} disabled={sending || secsLeft <= 0} />
            <Btn label={t('submit')} onPress={submit} loading={sending} disabled={!clean || !!problem || secsLeft <= 0} style={{ marginTop: 10 }} />
          </>
        )}
      </View>
    );
  } else if (room.phase === 'result') {
    const rows = result ? [...result.results].sort((a, b) => b.points - a.points) : [];
    body = (
      <>
        <Text style={{ color: C.gold, fontSize: 22, fontWeight: '900', textAlign: 'center' }}>Round {result?.round ?? round} result</Text>
        {result && <Text style={{ color: C.muted, textAlign: 'center', marginBottom: 12 }}>Letter {result.letter} = {result.value} points</Text>}
        {result?.best && (
          <Card style={{ marginBottom: 10, borderColor: C.gold, alignItems: 'center' }}>
            <Text style={{ color: C.muted, fontSize: 13, fontWeight: '700', letterSpacing: 0.8 }}>BEST COMMON WORD</Text>
            <Text style={{ color: C.gold, fontSize: 24, fontWeight: '900', letterSpacing: 2, marginTop: 2 }}>{result.best.word}</Text>
            <Text style={{ color: C.muted, marginTop: 2 }}>{result.best.points} points</Text>
          </Card>
        )}
        {rows.map(r => (
          <Card key={r.playerId} style={{ marginBottom: 8, borderColor: r.playerId === user.id ? C.gold : C.line }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ flex: 1, color: C.text, fontWeight: '800', fontSize: 16 }} numberOfLines={1}>{dn(r.playerId, r.name, user.id)}{r.playerId === user.id ? ' (you)' : ''}</Text>
              <PlayerMenu id={r.playerId} name={r.name} />
              {r.ok ? <CountUp value={r.points} prefix="+" style={{ color: C.green, fontWeight: '900', fontSize: 20 }} /> : <Text style={{ color: C.red, fontWeight: '900', fontSize: 20 }}>0</Text>}
            </View>
            <Text style={{ color: r.ok ? C.text : C.muted, marginTop: 4, fontSize: 16, fontWeight: '700', letterSpacing: r.ok ? 2 : 0 }}>
              {r.ok ? r.word : `${r.word ? r.word + ' — ' : ''}${r.reason === 'no_submission' ? REASON.no_submission : liveMessage(r.reason, r.letter ?? result?.letter ?? '', r.minLen ?? 0, r.maxLen ?? null)}`}
            </Text>
            {r.auto && r.word !== '' && (
              <View style={{ alignSelf: 'flex-start', marginTop: 6, borderWidth: 1, borderColor: C.orange, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
                <Text style={{ color: C.orange, fontSize: 13, fontWeight: '800' }}>AUTO-SUBMITTED · time ran out</Text>
              </View>
            )}
            {r.ok && <Text style={{ color: C.muted, fontSize: 13, marginTop: 4 }}>{r.breakdown.map(b => `${b.ch}${b.value}`).join(' + ')} = {r.points}</Text>}
            <View style={{ flexDirection: 'row', marginTop: 4 }}><Text style={{ color: C.muted, fontSize: 13 }}>Total: </Text><CountUp value={r.total} style={{ color: C.muted, fontSize: 13 }} /></View>
          </Card>
        ))}
        <ReactionFeed />
        <ReactionBar />
        <Text style={{ color: C.muted, textAlign: 'center', marginTop: 10 }}>{round >= room.settings.rounds ? 'Final results coming up...' : 'Next round starting soon...'}</Text>
      </>
    );
  } else {
    body = <Text style={{ color: C.muted, textAlign: 'center', marginTop: 60 }}>Getting the round ready...</Text>;
  }

  return <Screen scroll={room.phase !== 'playing'} style={{ flexGrow: 1 }}>{top}{body}</Screen>;
}

function FeedbackCard({ fb }: { fb: Feedback }) {
  return (
    <Card style={{ marginTop: 12, borderColor: fb.valid ? C.green : C.red }}>
      <Text style={{ color: fb.valid ? C.green : C.red, fontSize: 18, fontWeight: '900', textAlign: 'center' }}>
        {fb.valid ? <><Ionicons name="checkmark-circle" size={20} color={C.green} /> {fb.word}  +{fb.points} points</> : fb.word || 'No word'}
      </Text>
      <Text style={{ color: C.muted, textAlign: 'center', marginTop: 4 }}>
        {fb.valid ? fb.breakdown.map(b => `${b.ch}${b.value}`).join(' + ') + ' = ' + fb.points : REASON[fb.reason] ?? 'Not accepted'}
      </Text>
      <Text style={{ color: C.muted, textAlign: 'center', marginTop: 8, fontSize: 13 }}>Word locked in. Waiting for the round to end...</Text>
    </Card>
  );
}
