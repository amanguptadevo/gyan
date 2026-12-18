import React, { useState } from 'react';
import { Alert, Share, View } from 'react-native';
import { Text } from '../components/Text';
import { Ionicons } from '@expo/vector-icons';
import { errText, joinUrl } from '../api';
import { Avatar, Btn, Card, Header, LevelBadge, Screen } from '../components/ui';
import PlayerMenu from '../components/PlayerMenu';
import { useDisplayName } from '../blocked';
import { ReactionBar, ReactionFeed } from '../components/Reactions';
import { useT } from '../i18n';
import { useApp } from '../state';
import { C } from '../theme';

export default function LobbyView() {
  const { room, user, send, confirmLeave } = useApp();
  const [busy, setBusy] = useState(false);
  const dn = useDisplayName();
  const t = useT();
  if (!room || !user) return null;

  const me = room.players.find(p => p.id === user.id);
  const readyCount = room.players.filter(p => p.ready).length;
  const solo = room.mode === 'single';

  async function toggleReady() {
    setBusy(true);
    try { await send('room:ready', { ready: !me?.ready }); }
    catch (e) { Alert.alert('', errText(e instanceof Error ? e.message : undefined)); }
    finally { setBusy(false); }
  }
  // The link never contains the room passcode. For a locked room the host tells friends the code separately.
  const invite = () => Share.share({ message: `Join my Gyan 26 room "${room.name}"!\n${joinUrl(room.code)}\nRoom ID: ${room.code}${room.locked ? '\n(This room needs a room code. Ask me for it.)' : ''}` });

  if (solo) {
    return (
      <Screen>
        <Header title="Single Player" />
        <Text style={{ color: C.gold, textAlign: 'center', fontSize: 26, fontWeight: '900', marginTop: 80 }}>Starting...</Text>
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <Header title={room.name} onBack={confirmLeave} />
      <Card style={{ alignItems: 'center' }}>
        <Text style={{ color: C.muted, fontWeight: '700', fontSize: 13, letterSpacing: 1 }}>{t('room_id')}</Text>
        <Text style={{ color: C.gold, fontSize: 36, fontWeight: '900', letterSpacing: 3 }}>{room.code}</Text>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          <LevelBadge level={room.settings.level} />
          <Text style={{ color: C.muted }}>{room.settings.rounds} rounds · {room.settings.seconds}s</Text>
          {room.locked && <Text style={{ color: C.orange, fontWeight: '700' }}><Ionicons name="lock-closed" size={13} color={C.orange} /> room code</Text>}
        </View>
        <Btn icon="share-social-outline" label={t('share_room')} variant="ghost" small onPress={invite} style={{ marginTop: 12, alignSelf: 'stretch' }} />
      </Card>

      <Text style={{ color: C.muted, fontSize: 13, fontWeight: '700', letterSpacing: 0.8, marginTop: 18, marginBottom: 8 }}>
        {t('players')} {room.players.length}/{room.settings.maxPlayers}
      </Text>
      {room.players.map(p => (
        <Card key={p.id} style={{ marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 12, borderColor: p.id === user.id ? C.gold : C.line }}>
          <Avatar name={dn(p.id, p.name, user.id)} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.text, fontWeight: '800', fontSize: 16 }} numberOfLines={1}>
              {dn(p.id, p.name, user.id)}{p.id === user.id ? '  (you)' : ''}{p.id === room.host ? <Text style={{ color: C.gold }}>  <Ionicons name="ribbon" size={14} color={C.gold} /> host</Text> : null}
            </Text>
            {p.guest && <Text style={{ color: C.orange, fontSize: 13, fontWeight: '700' }}>GUEST</Text>}
          </View>
          <Text style={{ color: !p.connected ? C.red : p.ready ? C.green : C.muted, fontWeight: '800' }}>
            {!p.connected ? 'OFFLINE' : p.ready ? 'READY' : 'WAITING'}
          </Text>
          <PlayerMenu id={p.id} name={p.name} />
        </Card>
      ))}

      <ReactionFeed />
      <ReactionBar />
      <View style={{ flex: 1, minHeight: 16 }} />
      <Text style={{ color: C.muted, textAlign: 'center', marginBottom: 10 }}>
        {room.players.length < 2 ? 'Waiting for at least one more player to join.' : `${readyCount} of ${room.players.length} pressed START. The 3-2-1 countdown begins when everybody is ready.`}
      </Text>
      <Btn icon={me?.ready ? 'checkmark-circle' : 'play'} label={me?.ready ? t('ready_cancel') : t('start')} variant={me?.ready ? 'green' : 'primary'} onPress={toggleReady} loading={busy} />
      <Btn label={t('leave_room')} variant="ghost" onPress={confirmLeave} style={{ marginTop: 10 }} />
    </Screen>
  );
}
