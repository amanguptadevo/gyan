import React, { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Modal, Pressable, View } from 'react-native';
import { Text } from '../components/Text';
import { errText } from '../api';
import { Ionicons } from '@expo/vector-icons';
import { StateBox } from '../components/States';
import { Btn, Card, Field, Header, LevelBadge, Screen } from '../components/ui';
import { SkeletonList } from '../components/Skeleton';
import { useT } from '../i18n';
import { useApp } from '../state';
import { C } from '../theme';
import type { LiveRoom } from '../types';

export default function MultiScreen() {
  const { back, go, send, socket, connected, openRoom, route } = useApp();
  const t = useT();
  const [rooms, setRooms] = useState<LiveRoom[]>([]);
  const [loaded, setLoaded] = useState(false);          // first list received (until then: skeleton cards)
  const [joinCode, setJoinCode] = useState('');
  const [ask, setAsk] = useState<{ code: string; name: string } | null>(null);
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [listErr, setListErr] = useState(false);
  const [tries, setTries] = useState(0);

  // opened from a shared link to a locked room: ask for the room code
  const askCode = route.params?.ask as string | undefined;
  useEffect(() => { if (askCode) setAsk({ code: askCode, name: askCode }); }, [askCode]);

  // live list: the server pushes a fresh list whenever a room is created, filled, started or closed
  useEffect(() => {
    if (!socket || !connected) return;
    const onChange = (l: LiveRoom[]) => setRooms(l);
    socket.on('rooms:changed', onChange);
    setListErr(false);
    send<{ rooms: LiveRoom[] }>('rooms:subscribe').then(r => { setRooms(r.rooms); setLoaded(true); }).catch(() => { setListErr(true); setLoaded(true); });
    return () => { socket.off('rooms:changed', onChange); send('rooms:unsubscribe').catch(() => {}); };
  }, [socket, connected, send, tries]);

  const retry = () => { if (socket && !socket.connected) socket.connect(); setTries(n => n + 1); };

  const join = useCallback(async (code: string, passcode?: string, name?: string) => {
    setBusy(true);
    try {
      await send('room:join', { code, passcode });
      setAsk(null); setPass('');
      openRoom();
    } catch (e) {
      const m = e instanceof Error ? e.message : '';
      if (m === 'wrong_code' && !passcode) { setAsk({ code, name: name || code }); }   // locked room: ask for the room code
      else Alert.alert('Cannot join', errText(m));
    } finally { setBusy(false); }
  }, [send, openRoom]);

  const quickJoin = useCallback(async () => {
    setBusy(true);
    try {
      await send('room:quickjoin');
      openRoom();
    } catch (e) {
      const m = e instanceof Error ? e.message : '';
      if (m === 'no_open_room') Alert.alert('No open room right now', 'Create one and others can join you.', [{ text: 'Cancel', style: 'cancel' }, { text: t('create_room'), onPress: () => go('create') }]);
      else Alert.alert('Cannot join', errText(m));
    } finally { setBusy(false); }
  }, [send, openRoom, go, t]);

  const renderRoom = ({ item }: { item: LiveRoom }) => {
    const playing = item.status === 'playing';
    const full = item.players >= item.maxPlayers;
    const disabled = playing || full;
    return (
      <Pressable disabled={disabled} onPress={() => (item.locked ? setAsk({ code: item.code, name: item.name }) : join(item.code, undefined, item.name))} style={{ opacity: disabled ? 0.55 : 1, marginBottom: 10 }}>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ color: C.text, fontSize: 17, fontWeight: '800', flexShrink: 1 }} numberOfLines={1}>{item.locked ? <Ionicons name="lock-closed" size={15} color={C.orange} /> : null}{item.locked ? ' ' : ''}{item.name}</Text>
            <LevelBadge level={item.level} />
          </View>
          <View style={{ flexDirection: 'row', marginTop: 8, alignItems: 'center' }}>
            <Text style={{ color: C.muted, flex: 1 }}>{item.rounds} rounds · {item.seconds}s · host {item.host}</Text>
            <Text style={{ color: full ? C.red : C.gold, fontWeight: '800' }}>{item.players}/{item.maxPlayers}</Text>
          </View>
          <Text style={{ color: playing ? C.orange : C.green, fontWeight: '800', fontSize: 13, marginTop: 6 }}>
            {playing ? 'GAME IN PROGRESS' : full ? 'ROOM FULL' : 'WAITING FOR PLAYERS · TAP TO JOIN'}
          </Text>
        </Card>
      </Pressable>
    );
  };

  return (
    <Screen>
      <Header title={t('multi')} onBack={back} />
      <Btn icon="flash" label={t('quick_join')} variant="green" loading={busy} disabled={!connected} onPress={quickJoin} style={{ marginBottom: 10 }} />
      <Btn icon="add-circle" label={t('create_room')} onPress={() => go('create')} />
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        <Field placeholder="Room ID, e.g. GYAN1024" value={joinCode} onChangeText={t => setJoinCode(t.toUpperCase())} autoCapitalize="characters" autoCorrect={false} style={{ flex: 1 }} />
        <Btn label={t('join')} variant="green" small disabled={joinCode.trim().length < 4} loading={busy} onPress={() => join(joinCode.trim())} style={{ alignSelf: 'stretch' }} />
      </View>

      <Text style={{ color: C.muted, fontSize: 13, fontWeight: '700', letterSpacing: 0.8, marginTop: 20, marginBottom: 8 }}>{t('live_rooms')} ({rooms.length})</Text>
      <FlatList
        data={rooms}
        keyExtractor={r => r.code}
        renderItem={renderRoom}
        ListEmptyComponent={
          !loaded && connected ? <SkeletonList rows={4} height={92} /> :
          !connected ? <StateBox tone="error" icon="cloud-offline-outline" title="No connection" text="Cannot reach the server. Check your internet and the server address." action="Retry" onAction={retry} />
          : listErr ? <StateBox tone="error" icon="alert-circle-outline" title="Could not load rooms" text="Something went wrong while loading the live rooms." action="Retry" onAction={retry} />
          : <StateBox icon="people-outline" title="No rooms yet" text="Create one and others can join it from here." action="Create a room" onAction={() => go('create')} />
        }
        contentContainerStyle={{ flexGrow: 1 }}
      />

      <Modal visible={!!ask} transparent animationType="fade" onRequestClose={() => setAsk(null)}>
        <View style={{ flex: 1, backgroundColor: '#000b', justifyContent: 'center', padding: 24 }}>
          <View style={{ backgroundColor: C.bg2, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: C.line }}>
            <Text style={{ color: C.text, fontSize: 18, fontWeight: '800' }}><Ionicons name="lock-closed" size={17} color={C.orange} /> {ask?.name}</Text>
            <Text style={{ color: C.muted, marginTop: 6, marginBottom: 12 }}>This room needs a room code to enter.</Text>
            <Field placeholder="Room code" value={pass} onChangeText={setPass} autoCapitalize="none" autoCorrect={false} autoFocus />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <Btn label="Cancel" variant="ghost" onPress={() => { setAsk(null); setPass(''); }} style={{ flex: 1 }} />
              <Btn label="Enter" onPress={() => ask && join(ask.code, pass, ask.name)} loading={busy} disabled={!pass.trim()} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
