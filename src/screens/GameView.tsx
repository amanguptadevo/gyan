import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { errText } from '../api';
import Wheel from '../components/Wheel';
import { Btn, Card, Field, LevelBadge, Screen } from '../components/ui';
import { effectiveSeconds, LEVEL_LEN, REASON } from '../constants';
import { useApp } from '../state';
import { C } from '../theme';
import type { Feedback } from '../types';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

function useSecondsLeft(endsAt: number | null, offset: number) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!endsAt) { setT(0); return; }
    const tick = () => setT(Math.max(0, Math.ceil((endsAt - (Date.now() + offset)) / 1000)));
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [endsAt, offset]);
  return t;
}

function Pulse({ text, color }: { text: string; color: string }) {
  const sc = useRef(new Animated.Value(1.8)).current;
  useEffect(() => {
    sc.setValue(1.8);
    Animated.spring(sc, { toValue: 1, friction: 5, useNativeDriver: true }).start();
  }, [text, sc]);
  return <Animated.Text style={{ fontSize: 130, fontWeight: '900', color, transform: [{ scale: sc }] }}>{text}</Animated.Text>;
}

export default function GameView() {
  const { room, spin, countdown, result, feedback, setFeedback, send, serverOffset, user, confirmLeave } = useApp();
  const { width } = useWindowDimensions();
  const [word, setWord] = useState('');
  const [sending, setSending] = useState(false);
  const [spinDone, setSpinDone] = useState(false);
  const secsLeft = useSecondsLeft(room?.endsAt ?? null, serverOffset);

  const round = room?.round ?? 0;
  useEffect(() => { setWord(''); setSpinDone(false); }, [round]);

  const values = room?.values ?? spin?.values ?? null;
  const letter = room?.letter ?? spin?.letter ?? null;
  const spinData = useMemo(() => {
    if (!room || !values || !letter) return null;
    if (spin && spin.round === room.round) return { ...spin, still: false };
    // joined or reconnected in the middle of a round: show the wheel already stopped on the letter
    const idx = LETTERS.indexOf(letter), slice = 360 / 26;
    return { round: room.round, letter, value: values[letter], values, index: idx, finalAngle: 360 - (idx * slice + slice / 2), durationMs: 0, totalRounds: room.settings.rounds, still: true };
  }, [room, spin, values, letter]);

  if (!room || !user) return null;
  const me = room.players.find(p => p.id === user.id);
  const total = effectiveSeconds(room.settings.level, room.settings.seconds);
  const [minLen, maxLen] = LEVEL_LEN[room.settings.level] ?? [2, 99];
  const wheelSize = Math.min(width - 32, 340);

  const clean = word.toUpperCase();
  const problem =
    !clean ? '' :
    !letter || !clean.includes(letter) ? `Your word must contain ${letter}` :
    clean.length < minLen ? `At least ${minLen} letters at this level` :
    clean.length > maxLen ? `At most ${maxLen} letters at this level` : '';
  const sum = values ? [...clean].reduce((s, ch) => s + (values[ch] ?? 0), 0) : 0;

  async function submit() {
    setSending(true);
    try {
      const r = await send<Feedback & { ok: boolean }>('round:submit', { word: clean });
      setFeedback({ word: r.word, valid: r.valid, reason: r.reason, points: r.points, breakdown: r.breakdown });
    } catch (e) {
      Alert.alert('Could not send', errText(e instanceof Error ? e.message : undefined));
    } finally { setSending(false); }
  }

  // ---------- top bar ----------
  const top = (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 10 }}>
      <Pressable onPress={confirmLeave} hitSlop={10} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: C.muted, fontSize: 18, fontWeight: '800' }}>✕</Text>
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.text, fontWeight: '800', fontSize: 16 }}>Round {round > 0 ? round : '-'} / {room.settings.rounds}</Text>
        <View style={{ flexDirection: 'row', marginTop: 2 }}><LevelBadge level={room.settings.level} /></View>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ color: C.muted, fontSize: 11, fontWeight: '700' }}>YOUR SCORE</Text>
        <Text style={{ color: C.gold, fontSize: 26, fontWeight: '900' }}>{me?.total ?? 0}</Text>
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
    const pct = Math.min(1, secsLeft / total);
    const urgent = secsLeft <= 10;
    body = (
      <>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <View style={{ width: 92, height: 92, borderRadius: 18, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: C.dark, fontSize: 52, fontWeight: '900', lineHeight: 56 }}>{letter}</Text>
            <Text style={{ color: C.dark, fontSize: 14, fontWeight: '800', marginTop: -4 }}>= {values[letter]} pts</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: urgent ? C.red : C.text, fontSize: 34, fontWeight: '900' }}>{secsLeft}s</Text>
            <View style={{ height: 10, borderRadius: 5, backgroundColor: C.bg2, overflow: 'hidden', marginTop: 4 }}>
              <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: urgent ? C.red : C.green }} />
            </View>
            <Text style={{ color: C.muted, fontSize: 12, marginTop: 6 }}>Word must contain {letter} · {minLen}{maxLen < 99 ? `-${maxLen}` : '+'} letters</Text>
          </View>
        </View>

        <Text style={{ color: C.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.8, marginTop: 14, marginBottom: 6 }}>LETTER POINTS THIS ROUND</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {LETTERS.map(L => (
            <View key={L} style={{ width: '13%', marginHorizontal: '0.55%', marginBottom: 5, paddingVertical: 4, borderRadius: 8, alignItems: 'center', backgroundColor: L === letter ? C.gold : C.card }}>
              <Text style={{ color: L === letter ? C.dark : C.text, fontWeight: '900', fontSize: 14 }}>{L}</Text>
              <Text style={{ color: L === letter ? C.dark : C.gold, fontWeight: '700', fontSize: 12 }}>{values[L]}</Text>
            </View>
          ))}
        </View>

        {feedback ? (
          <FeedbackCard fb={feedback} />
        ) : (
          <View style={{ marginTop: 10 }}>
            <Field
              placeholder={`Type a word with ${letter}`} value={word}
              onChangeText={t => setWord(t.replace(/[^a-zA-Z]/g, '').toUpperCase())}
              autoCapitalize="characters" autoCorrect={false} autoComplete="off" spellCheck={false}
              keyboardType="visible-password" maxLength={20} editable={!sending}
              style={{ fontSize: 22, fontWeight: '800', letterSpacing: 2, textAlign: 'center' }}
            />
            {clean.length > 0 && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 5, marginTop: 10 }}>
                {[...clean].map((ch, i) => (
                  <View key={i} style={{ minWidth: 34, paddingVertical: 4, paddingHorizontal: 6, borderRadius: 8, alignItems: 'center', backgroundColor: ch === letter ? C.gold : C.cardHi }}>
                    <Text style={{ color: ch === letter ? C.dark : C.text, fontWeight: '900', fontSize: 16 }}>{ch}</Text>
                    <Text style={{ color: ch === letter ? C.dark : C.gold, fontSize: 11, fontWeight: '800' }}>{values[ch]}</Text>
                  </View>
                ))}
              </View>
            )}
            <Text style={{ textAlign: 'center', marginTop: 8, fontWeight: '800', color: problem ? C.orange : C.text, fontSize: 16 }}>
              {problem || (clean ? `= ${sum} points` : '')}
            </Text>
            <Btn label="SUBMIT WORD" onPress={submit} loading={sending} disabled={!clean || !!problem || secsLeft <= 0} style={{ marginTop: 10 }} />
            <Text style={{ color: C.muted, textAlign: 'center', fontSize: 12, marginTop: 6 }}>You can send only one word each round.</Text>
          </View>
        )}

        {room.players.length > 1 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12, justifyContent: 'center' }}>
            {room.players.map(p => (
              <Text key={p.id} style={{ color: p.submitted ? C.green : C.muted, fontWeight: '700', fontSize: 12, backgroundColor: C.card, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 }}>
                {p.submitted ? '✓ ' : ''}{p.name}
              </Text>
            ))}
          </View>
        )}
      </>
    );
  } else if (room.phase === 'result') {
    const rows = result ? [...result.results].sort((a, b) => b.points - a.points) : [];
    body = (
      <>
        <Text style={{ color: C.gold, fontSize: 22, fontWeight: '900', textAlign: 'center' }}>Round {result?.round ?? round} result</Text>
        {result && <Text style={{ color: C.muted, textAlign: 'center', marginBottom: 12 }}>Letter {result.letter} = {result.value} points</Text>}
        {rows.map(r => (
          <Card key={r.playerId} style={{ marginBottom: 8, borderColor: r.playerId === user.id ? C.gold : C.line }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ flex: 1, color: C.text, fontWeight: '800', fontSize: 16 }} numberOfLines={1}>{r.name}{r.playerId === user.id ? ' (you)' : ''}</Text>
              <Text style={{ color: r.ok ? C.green : C.red, fontWeight: '900', fontSize: 20 }}>{r.ok ? `+${r.points}` : '0'}</Text>
            </View>
            <Text style={{ color: r.ok ? C.text : C.muted, marginTop: 4, fontSize: 16, fontWeight: '700', letterSpacing: r.ok ? 2 : 0 }}>
              {r.ok ? r.word : `${r.word ? r.word + ' — ' : ''}${REASON[r.reason] ?? 'Not accepted'}`}
            </Text>
            {r.ok && <Text style={{ color: C.muted, fontSize: 12, marginTop: 2 }}>{r.breakdown.map(b => `${b.ch}${b.value}`).join(' + ')} = {r.points}</Text>}
            <Text style={{ color: C.muted, fontSize: 12, marginTop: 4 }}>Total: {r.total}</Text>
          </Card>
        ))}
        <Text style={{ color: C.muted, textAlign: 'center', marginTop: 8 }}>{round >= room.settings.rounds ? 'Final results coming up...' : 'Next round starting soon...'}</Text>
      </>
    );
  } else {
    body = <Text style={{ color: C.muted, textAlign: 'center', marginTop: 60 }}>Getting the round ready...</Text>;
  }

  return <Screen scroll style={{ flexGrow: 1 }}>{top}{body}</Screen>;
}

function FeedbackCard({ fb }: { fb: Feedback }) {
  return (
    <Card style={{ marginTop: 12, borderColor: fb.valid ? C.green : C.red }}>
      <Text style={{ color: fb.valid ? C.green : C.red, fontSize: 18, fontWeight: '900', textAlign: 'center' }}>
        {fb.valid ? `✓ ${fb.word}  +${fb.points} points` : `✗ ${fb.word || 'No word'}`}
      </Text>
      <Text style={{ color: C.muted, textAlign: 'center', marginTop: 4 }}>
        {fb.valid ? fb.breakdown.map(b => `${b.ch}${b.value}`).join(' + ') + ' = ' + fb.points : REASON[fb.reason] ?? 'Not accepted'}
      </Text>
      <Text style={{ color: C.muted, textAlign: 'center', marginTop: 8, fontSize: 12 }}>Waiting for the round to end...</Text>
    </Card>
  );
}
