import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, NativeScrollEvent, NativeSyntheticEvent, ScrollView, ScrollViewInstance, useWindowDimensions, View } from 'react-native';
import { Text } from '../components/Text';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { api, errText } from '../api';
import { Keyboard, WordTiles } from '../components/WordPad';
import { StateBox } from '../components/States';
import { Btn, Card, Header, Screen } from '../components/ui';
import { liveMessage } from '../constants';
import { useApp } from '../state';
import { C } from '../theme';
import type { PracticeCheck, PracticeRound } from '../types';

const MIN = 3, MAX = 8;   // practice uses School level, like the server

const SLIDES = [
  { icon: 'sync-circle' as const, title: 'Spin the wheel', text: 'The wheel stops on a letter. Every letter has a number from 1 to 26, and the numbers change in every round.' },
  { icon: 'keypad' as const, title: 'Make a word', text: 'Build an English word that contains the spun letter before the timer ends. Tap the letters on the game keyboard. A word that is not accepted can be changed and sent again.' },
  { icon: 'add-circle' as const, title: 'Add up the points', text: 'Your points are the numbers of all the letters in your word added together. Repeated letters count every time. The highest total after all rounds wins.' },
];

function Slide({ s, w }: { s: typeof SLIDES[number]; w: number }) {
  return (
    <View style={{ width: w, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 }}>
      <Ionicons name={s.icon} size={92} color={C.gold} />
      <Text style={{ color: C.gold, fontSize: 26, fontWeight: '900', marginTop: 14, textAlign: 'center' }}>{s.title}</Text>
      <Text style={{ color: C.text, fontSize: 17, lineHeight: 25, textAlign: 'center', marginTop: 12 }}>{s.text}</Text>
      {s.title === 'Add up the points' && (
        <Card style={{ marginTop: 18, alignItems: 'center' }}>
          <WordTiles word="GOD" values={{ G: 7, O: 15, D: 4 }} letter="O" />
          <Text style={{ color: C.muted, marginTop: 8, fontWeight: '700' }}>7 + 15 + 4 = 26 points (Sampoorna)</Text>
          <Text style={{ color: C.muted, marginTop: 4, fontSize: 13, textAlign: 'center' }}>Shown with A = 1 to Z = 26. In a match the numbers change every round.</Text>
        </Card>
      )}
    </View>
  );
}

function Practice({ onFinish }: { onFinish: () => void }) {
  const [round, setRound] = useState<PracticeRound | null>(null);
  const [err, setErr] = useState('');
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [res, setRes] = useState<PracticeCheck | null>(null);
  const [shown, setShown] = useState(0);        // letters counted so far

  const load = useCallback(async () => {
    setRound(null); setErr(''); setWord(''); setMsg(''); setRes(null); setShown(0);
    try { setRound(await api.practiceRound()); }
    catch (e) { setErr(errText(e instanceof Error ? e.message : undefined)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  // letter-by-letter count up
  useEffect(() => {
    if (!res || !res.valid || shown >= res.word.length) return;
    const t = setTimeout(() => setShown(n => n + 1), 450);
    return () => clearTimeout(t);
  }, [res, shown]);

  if (err) return (
    <View style={{ flex: 1 }}>
      <StateBox tone="error" icon="cloud-offline-outline" title="Practice round not available" text={err} action="Retry" onAction={load} />
      <Btn label="Skip practice" variant="ghost" onPress={onFinish} />
    </View>
  );
  if (!round) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color={C.gold} size="large" /></View>;

  const { letter, values } = round;
  const clean = word;
  const local =
    !clean ? '' :
    !clean.includes(letter) ? liveMessage('missing_letter', letter, MIN, MAX) :
    clean.length < MIN ? liveMessage('too_short', letter, MIN, MAX) :
    clean.length > MAX ? liveMessage('too_long', letter, MIN, MAX) : '';
  const problem = local || msg;
  const done = !!res?.valid;
  const total = done ? res!.breakdown.slice(0, shown).reduce((a, b) => a + b.value, 0) : 0;
  const counting = done && shown < res!.word.length;

  async function check() {
    setBusy(true); setMsg('');
    try {
      const r = await api.practiceCheck(clean, letter, values);
      if (r.valid) { setRes(r); setShown(0); }
      else setMsg(liveMessage(r.reason, letter, r.minLen, r.maxLen));
    } catch (e) { setMsg(errText(e instanceof Error ? e.message : undefined)); }
    finally { setBusy(false); }
  }

  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: C.muted, textAlign: 'center', fontSize: 13, fontWeight: '700', letterSpacing: 0.8 }}>PRACTICE ROUND · NOT SCORED</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 10 }}>
        <View style={{ width: 84, height: 84, borderRadius: 18, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: C.dark, fontSize: 48, fontWeight: '900', lineHeight: 52 }}>{letter}</Text>
          <Text style={{ color: C.dark, fontSize: 13, fontWeight: '800', marginTop: -4 }}>= {round.value} pts</Text>
        </View>
        <Text style={{ flex: 1, color: C.text, fontSize: 15, lineHeight: 21 }}>Make a word with the letter {letter} ({MIN} to {MAX} letters). Then press CHECK to see your score.</Text>
      </View>

      <View style={{ flex: 1, justifyContent: 'center', minHeight: 130 }}>
        <WordTiles word={clean} values={values} letter={letter} shown={done ? shown : undefined} />
        {done ? (
          <View style={{ alignItems: 'center', marginTop: 8 }}>
            <Text style={{ color: C.gold, fontSize: 40, fontWeight: '900' }}>{total}</Text>
            <Text style={{ color: C.muted }}>{counting ? 'Counting...' : `${res!.word} = ${res!.points} points`}</Text>
            {!counting && res!.best && <Text style={{ color: C.muted, marginTop: 6, textAlign: 'center' }}>Best possible: <Text style={{ color: C.gold, fontWeight: '800' }}>{res!.best.word}</Text> ({res!.best.points} points)</Text>}
          </View>
        ) : (
          <Text style={{ textAlign: 'center', marginTop: 8, minHeight: 22, fontWeight: '800', color: problem ? C.orange : C.text, fontSize: 16 }}>
            {problem || (clean ? `= ${[...clean].reduce((a, ch) => a + (values[ch] ?? 0), 0)} points` : '')}
          </Text>
        )}
      </View>

      {done ? (
        <>
          <Btn label="TRY ANOTHER ROUND" variant="ghost" onPress={load} disabled={counting} />
          <Btn label="FINISH" onPress={onFinish} style={{ marginTop: 10 }} />
        </>
      ) : (
        <>
          <Keyboard values={values} letter={letter} onKey={ch => { setMsg(''); setWord(w => (w.length >= 20 ? w : w + ch)); }} onBackspace={() => { setMsg(''); setWord(w => w.slice(0, -1)); }} onClear={() => { setMsg(''); setWord(''); }} disabled={busy} />
          <Btn label="CHECK WORD" onPress={check} loading={busy} disabled={!clean || !!local} style={{ marginTop: 10 }} />
          <Btn label="Skip practice" variant="ghost" small onPress={onFinish} style={{ marginTop: 8 }} />
        </>
      )}
    </View>
  );
}

export default function HowToScreen() {
  const { back, go } = useApp();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);            // 0..2 slides, 3 = practice
  const pager = useRef<ScrollViewInstance>(null);
  const w = width - 32;

  // Mark as seen as soon as it opens, so it only shows by itself on the first launch.
  useEffect(() => { AsyncStorage.setItem('gyan.seenHelp', '1').catch(() => {}); }, []);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.round(e.nativeEvent.contentOffset.x / w));
  const next = () => {
    if (page < SLIDES.length - 1) pager.current?.scrollTo({ x: (page + 1) * w, animated: true });
    else setPage(SLIDES.length);
  };

  if (page >= SLIDES.length) {
    return (
      <Screen>
        <Header title="Practice" onBack={() => setPage(SLIDES.length - 1)} />
        <Practice onFinish={back} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Header title="How to play" onBack={back} right={<Text onPress={() => setPage(SLIDES.length)} style={{ color: C.muted, fontWeight: '700' }}>Skip</Text>} />
      <ScrollView ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScroll} style={{ flex: 1 }}>
        {SLIDES.map(s => <Slide key={s.title} s={s} w={w} />)}
      </ScrollView>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, marginVertical: 14 }}>
        {SLIDES.map((s, i) => <View key={s.title} style={{ width: i === page ? 24 : 8, height: 8, borderRadius: 4, backgroundColor: i === page ? C.gold : C.line }} />)}
      </View>
      <Btn label={page < SLIDES.length - 1 ? 'NEXT' : 'TRY A PRACTICE ROUND'} onPress={next} />
      <Btn label="Read the rules" variant="ghost" onPress={() => go('rules')} style={{ marginTop: 10 }} />
    </Screen>
  );
}
