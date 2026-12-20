import React, { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { errText, scorecardUrl } from '../api';
import Confetti from '../components/Confetti';
import CountUp from '../components/CountUp';
import Medal from '../components/Medal';
import { Text } from '../components/Text';
import { Btn, Card, Header, Screen } from '../components/ui';
import { shareImage } from '../share';
import { buzz, play } from '../sound';
import PlayerMenu from '../components/PlayerMenu';
import { useDisplayName } from '../blocked';
import { ReactionBar, ReactionFeed } from '../components/Reactions';
import { useSecondsLeft } from '../hooks';
import { useT } from '../i18n';
import { useApp } from '../state';
import { C } from '../theme';

export default function FinalView() {
  const { room, final, user, go, leaveRoom, rematch, serverOffset } = useApp();
  const t = useT();
  const secsLeft = useSecondsLeft(room?.rematch?.endsAt ?? null, serverOffset);
  const [busy, setBusy] = useState<'share' | 'again' | null>(null);
  const dn = useDisplayName();

  // `final` carries ranks and certificate links; before it arrives, fall back to the room totals
  const ranking = final?.ranking ?? (room ? [...room.players].sort((a, b) => b.total - a.total).map((p, i) => ({ id: p.id, name: p.name, total: p.total, rank: i + 1, certificate: null as string | null })) : []);
  const me = ranking.find(r => r.id === user?.id);
  const podium = !!final && !!me && me.rank <= 3;      // confetti and the win sound for ranks 1 to 3

  useEffect(() => { if (podium) { play('win'); buzz.success(); } }, [podium]);

  if (!room || !user) return null;
  const solo = room.mode === 'single';
  const by = room.rematch?.by ?? [];
  const iVoted = by.includes(user.id);
  const open = !solo && by.length > 0;                  // somebody tapped: the play-again window is open
  const total = room.players.filter(p => p.connected).length;
  const here = new Set(room.players.filter(p => p.connected).map(p => p.id));
  const readyNow = by.filter(id => here.has(id)).length;       // a player who already left must not count as "ready"

  async function shareCard() {
    if (!final) return;
    setBusy('share');
    await shareImage(scorecardUrl(final.matchId, user!.id), 'gyan26-score.png', 'Share your Gyan 26 result');
    setBusy(null);
  }
  async function again() {
    setBusy('again');
    try { await rematch(); }      // the room goes back to the lobby with fresh scores
    catch (e) { Alert.alert('Cannot start a rematch', errText(e instanceof Error ? e.message : undefined)); }
    finally { setBusy(null); }
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Screen scroll>
        <Header title={t('game_over')} />
        <View style={{ alignItems: 'center', marginBottom: 16 }}>
          {solo || !me ? <Ionicons name="sparkles" size={64} color={C.gold} /> : <Medal rank={me.rank} size={72} />}
          <Text style={{ color: C.gold, fontSize: 28, fontWeight: '900', marginTop: 4 }}>
            {solo ? 'Well played!' : me && me.rank <= 3 ? `You finished #${me.rank}!` : 'Match finished'}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 4 }}>
            <Text style={{ color: C.text, fontSize: 18 }}>Your score: </Text>
            <CountUp value={me?.total ?? 0} duration={1400} style={{ fontWeight: '900', color: C.gold, fontSize: 30 }} />
            <Text style={{ color: C.text, fontSize: 18 }}> points</Text>
          </View>
        </View>

        {!solo && ranking.map(r => (
          <Card key={r.id} style={{ marginBottom: 8, flexDirection: 'row', alignItems: 'center', borderColor: r.id === user.id ? C.gold : C.line }}>
            <View style={{ width: 44, alignItems: 'flex-start' }}><Medal rank={r.rank} /></View>
            <Text style={{ flex: 1, color: C.text, fontWeight: '800', fontSize: 16 }} numberOfLines={1}>{dn(r.id, r.name, user.id)}{r.id === user.id ? ' (you)' : ''}{'left' in r && r.left ? '  · left early' : ''}</Text>
            {open && by.includes(r.id) && <Ionicons name="refresh-circle" size={22} color={C.green} style={{ marginRight: 8 }} />}
            <CountUp value={r.total} duration={1200} style={{ color: C.gold, fontWeight: '900', fontSize: 20 }} />
            <PlayerMenu id={r.id} name={r.name} />
          </Card>
        ))}

        <ReactionFeed />
        <ReactionBar />
        <View style={{ flex: 1, minHeight: 20 }} />
        {open && (
          <Card style={{ marginBottom: 10, borderColor: C.green, alignItems: 'center' }}>
            <Text style={{ color: C.text, fontWeight: '800', fontSize: 16, textAlign: 'center' }}>{t('play_again_prompt')}</Text>
            <Text style={{ color: C.green, fontWeight: '900', fontSize: 30, marginTop: 2 }}>{secsLeft}s</Text>
            <Text style={{ color: C.muted, fontSize: 13, textAlign: 'center' }}>
              {readyNow} of {total} ready. {iVoted ? 'Waiting for the others...' : 'Tap PLAY AGAIN to stay in the room.'} Players who do not tap leave when the time ends.
            </Text>
          </Card>
        )}
        {me?.certificate ? (
          <Btn icon="school" label={t('view_cert')} onPress={() => go('certificate', { path: me.certificate })} />
        ) : !solo && (
          <Text style={{ color: C.muted, textAlign: 'center', marginBottom: 6 }}>Certificates are given to places 1, 2 and 3.</Text>
        )}
        <Btn icon="share-social-outline" label={t('share_result')} variant="ghost" onPress={shareCard} loading={busy === 'share'} disabled={!final} style={{ marginTop: 10 }} />
        <Btn icon="refresh" label={solo ? 'PLAY AGAIN' : iVoted ? 'WAITING FOR OTHERS' : t('rematch')} variant="green" onPress={again} loading={busy === 'again'} disabled={iVoted} style={{ marginTop: 10 }} />
        <Btn label={t('home')} variant="ghost" onPress={leaveRoom} style={{ marginTop: 10 }} />
      </Screen>
      {podium && <Confetti />}
    </View>
  );
}
