import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { Text } from '../components/Text';
import { errText } from '../api';
import { Btn, Card, Chips, Header, Label, Screen } from '../components/ui';
import { effectiveSeconds, LEVELS, LevelKey, ROUNDS, SECONDS } from '../constants';
import { useApp } from '../state';
import { C } from '../theme';

export default function SingleScreen() {
  const { back, send, openRoom } = useApp();
  const [level, setLevel] = useState<LevelKey>('school');
  const [rounds, setRounds] = useState(10);
  const [seconds, setSeconds] = useState(60);
  const [busy, setBusy] = useState(false);
  const lv = LEVELS.find(l => l.key === level)!;

  async function start() {
    if (busy) return;                    // a fast double tap must not start two games
    setBusy(true);
    try {
      await send('room:create', { mode: 'single', settings: { level, rounds, seconds } });
      openRoom();
    } catch (e) { Alert.alert('Could not start', errText(e instanceof Error ? e.message : undefined)); }
    finally { setBusy(false); }
  }

  return (
    <Screen scroll>
      <Header title="Single Player" onBack={back} />
      <Card>
        <Label>Level</Label>
        <Chips options={LEVELS.map(l => l.key)} value={level} onChange={setLevel} render={k => LEVELS.find(l => l.key === k)!.label} />
        <Text style={{ color: C.muted, marginTop: 8 }}>{lv.hint}</Text>

        <Label>Rounds</Label>
        <Chips options={ROUNDS} value={rounds} onChange={setRounds} />

        <Label>Time for each word</Label>
        <Chips options={SECONDS} value={seconds} onChange={setSeconds} render={v => `${v}s`} />
        <Text style={{ color: C.muted, marginTop: 8 }}>You get {effectiveSeconds(level, seconds)} seconds per round at {lv.label} level.</Text>
      </Card>
      <View style={{ flex: 1 }} />
      <Btn label="START GAME" onPress={start} loading={busy} style={{ marginTop: 20 }} />
    </Screen>
  );
}
