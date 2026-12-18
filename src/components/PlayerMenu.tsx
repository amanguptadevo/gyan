import React, { useState } from 'react';
import { Alert, Modal, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import { Btn, Field } from './ui';
import { blockPlayer, unblockPlayer, useBlocked } from '../blocked';
import { errText } from '../api';
import { useApp } from '../state';
import { C } from '../theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
export const REPORT_REASONS: { key: string; label: string; icon: IconName }[] = [
  { key: 'offensive_name', label: 'Offensive name', icon: 'text-outline' },
  { key: 'offensive_room', label: 'Offensive room name', icon: 'home-outline' },
  { key: 'cheating', label: 'Cheating', icon: 'warning-outline' },
  { key: 'harassment', label: 'Harassment', icon: 'hand-left-outline' },
  { key: 'other', label: 'Something else', icon: 'ellipsis-horizontal-circle-outline' },
];

// The "..." button on a player row. Opens a small menu: Report player, Mute player.
// `name` is the real name (used in the menu); rows themselves show "Blocked player" for muted players.
export default function PlayerMenu({ id, name }: { id: string; name: string }) {
  const { user, send } = useApp();
  const blocked = useBlocked();
  const [open, setOpen] = useState<null | 'menu' | 'report'>(null);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  if (!user || id === user.id) return null;     // nobody reports or mutes themselves
  const muted = blocked.some(b => b.id === id);
  const close = () => { setOpen(null); setReason(''); setNote(''); };

  async function submit() {
    setBusy(true);
    try {
      await send('player:report', { playerId: id, reason, note: note.trim() });
      close();
      Alert.alert('Report sent', 'Thank you. We will look at it. You can also mute this player so you do not see their name.');
    } catch (e) {
      Alert.alert('Could not send the report', errText(e instanceof Error ? e.message : undefined));
    } finally { setBusy(false); }
  }

  return (
    <>
      <Pressable onPress={() => setOpen('menu')} hitSlop={10} accessibilityLabel={`Options for ${name}`} style={{ width: 44, height: 44, marginRight: -8, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="ellipsis-vertical" size={20} color={C.muted} />
      </Pressable>
      <Modal visible={open !== null} transparent animationType="fade" onRequestClose={close}>
        <Pressable onPress={close} style={{ flex: 1, backgroundColor: '#000b', justifyContent: 'center', padding: 24 }}>
          <Pressable onPress={() => {}} style={{ backgroundColor: C.bg2, borderRadius: 20, padding: 18, borderWidth: 1, borderColor: C.line }}>
            {open === 'menu' ? (
              <>
                <Text style={{ color: C.text, fontSize: 18, fontWeight: '800', marginBottom: 10 }} numberOfLines={1}>{muted ? 'Blocked player' : name}</Text>
                <Row icon="flag-outline" label="Report player" onPress={() => setOpen('report')} />
                {muted
                  ? <Row icon="volume-high-outline" label="Unmute player" onPress={() => { unblockPlayer(id); close(); }} />
                  : <Row icon="volume-mute-outline" label="Mute player" hint="Hides their name on this phone only" onPress={() => { blockPlayer(id, name); close(); }} />}
                <Btn label="Cancel" variant="ghost" small onPress={close} style={{ marginTop: 8 }} />
              </>
            ) : (
              <>
                <Text style={{ color: C.text, fontSize: 18, fontWeight: '800' }}>Report {muted ? 'this player' : name}</Text>
                <Text style={{ color: C.muted, marginTop: 4, marginBottom: 10 }}>What is the problem?</Text>
                {REPORT_REASONS.map(r => (
                  <Pressable key={r.key} onPress={() => setReason(r.key)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, marginBottom: 6,
                    backgroundColor: reason === r.key ? C.gold : C.card, borderWidth: 1, borderColor: reason === r.key ? C.gold : C.line }}>
                    <Ionicons name={r.icon} size={20} color={reason === r.key ? C.dark : C.muted} />
                    <Text style={{ color: reason === r.key ? C.dark : C.text, fontWeight: '700', fontSize: 15 }}>{r.label}</Text>
                  </Pressable>
                ))}
                <Field placeholder="Add a note (optional)" value={note} onChangeText={setNote} maxLength={200} multiline style={{ marginTop: 6, minHeight: 60, textAlignVertical: 'top' }} />
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                  <Btn label="Cancel" variant="ghost" onPress={close} style={{ flex: 1 }} />
                  <Btn label="Send" onPress={submit} loading={busy} disabled={!reason} style={{ flex: 1 }} />
                </View>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

function Row({ icon, label, hint, onPress }: { icon: IconName; label: string; hint?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 12, backgroundColor: pressed ? C.cardHi : C.card, marginBottom: 6 })}>
      <Ionicons name={icon} size={22} color={C.gold} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.text, fontWeight: '800', fontSize: 16 }}>{label}</Text>
        {!!hint && <Text style={{ color: C.muted, fontSize: 13 }}>{hint}</Text>}
      </View>
    </Pressable>
  );
}
