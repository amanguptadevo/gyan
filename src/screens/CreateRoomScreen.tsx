import React, { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Text } from '../components/Text';
import { Ionicons } from '@expo/vector-icons';
import { errText } from '../api';
import { Btn, Card, Chips, Field, Header, Label, Screen } from '../components/ui';
import { effectiveSeconds, LEVELS, LevelKey, MAX_PLAYERS, ROUNDS, SECONDS } from '../constants';
import { useApp } from '../state';
import { C } from '../theme';

function Step({ icon, onPress, off }: { icon: 'add' | 'remove'; onPress: () => void; off: boolean }) {
  return (
    <Pressable onPress={off ? undefined : onPress} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: off ? C.bg2 : C.gold, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={26} color={off ? C.muted : C.dark} />
    </Pressable>
  );
}

export default function CreateRoomScreen() {
  const { back, send, openRoom, user } = useApp();
  const [name, setName] = useState('');
  const [level, setLevel] = useState<LevelKey>('school');
  const [players, setPlayers] = useState(4);
  const [rounds, setRounds] = useState(10);
  const [seconds, setSeconds] = useState(60);
  const [passcode, setPasscode] = useState('');
  const [busy, setBusy] = useState(false);
  const lv = LEVELS.find(l => l.key === level)!;

  async function create() {
    if (busy) return;                    // a fast double tap must not create two rooms
    setBusy(true);
    try {
      await send('room:create', { mode: 'multi', settings: { name: name.trim(), level, maxPlayers: players, rounds, seconds, passcode: passcode.trim() } });
      openRoom();
    } catch (e) { Alert.alert('Could not create the room', errText(e instanceof Error ? e.message : undefined)); }
    finally { setBusy(false); }
  }

  return (
    <Screen scroll>
      <Header title="Create Room" onBack={back} />
      <Card>
        <Label>Room name (optional)</Label>
        <Field placeholder={`${user?.name ?? 'My'}'s room`} value={name} onChangeText={setName} maxLength={24} />

        <Label>Level</Label>
        <Chips options={LEVELS.map(l => l.key)} value={level} onChange={setLevel} render={k => LEVELS.find(l => l.key === k)!.label} />
        <Text style={{ color: C.muted, marginTop: 8 }}>{lv.hint}</Text>

        <Label>Number of players</Label>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          <Step icon="remove" off={players <= 2} onPress={() => setPlayers(p => Math.max(2, p - 1))} />
          <Text style={{ color: C.text, fontSize: 30, fontWeight: '900', minWidth: 44, textAlign: 'center' }}>{players}</Text>
          <Step icon="add" off={players >= MAX_PLAYERS} onPress={() => setPlayers(p => Math.min(MAX_PLAYERS, p + 1))} />
        </View>

        <Label>Rounds</Label>
        <Chips options={ROUNDS} value={rounds} onChange={setRounds} />

        <Label>Time for each word</Label>
        <Chips options={SECONDS} value={seconds} onChange={setSeconds} render={v => `${v}s`} />
        <Text style={{ color: C.muted, marginTop: 8 }}>{effectiveSeconds(level, seconds)} seconds per round at {lv.label} level.</Text>

        <Label>Room code (optional)</Label>
        <Field placeholder="Leave empty so anyone can join" value={passcode} onChangeText={setPasscode} autoCapitalize="none" autoCorrect={false} maxLength={12} />
        <Text style={{ color: C.muted, marginTop: 8, fontSize: 13 }}>
          {passcode.trim() ? 'Players must type this code to enter. The room shows a lock in the live list.' : 'No code: every player can see and enter this room.'}
        </Text>
      </Card>
      <Btn label="CREATE ROOM" onPress={create} loading={busy} style={{ marginTop: 18 }} />
    </Screen>
  );
}
