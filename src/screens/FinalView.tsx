import React from 'react';
import { Text, View } from 'react-native';
import { Btn, Card, Header, Screen } from '../components/ui';
import { useApp } from '../state';
import { C } from '../theme';

const medal = (r: number) => (r === 1 ? '🥇' : r === 2 ? '🥈' : r === 3 ? '🥉' : String(r));

export default function FinalView() {
  const { room, final, user, go, leaveRoom } = useApp();
  if (!room || !user) return null;

  // `final` carries ranks and certificate links; before it arrives, fall back to the room totals
  const ranking = final?.ranking ?? [...room.players].sort((a, b) => b.total - a.total).map((p, i) => ({ id: p.id, name: p.name, total: p.total, rank: i + 1, certificate: null as string | null }));
  const me = ranking.find(r => r.id === user.id);
  const solo = room.mode === 'single';

  return (
    <Screen scroll>
      <Header title="Game Over" />
      <View style={{ alignItems: 'center', marginBottom: 16 }}>
        <Text style={{ fontSize: 64 }}>{solo ? '🎉' : medal(me?.rank ?? 0)}</Text>
        <Text style={{ color: C.gold, fontSize: 28, fontWeight: '900', marginTop: 4 }}>
          {solo ? 'Well played!' : me && me.rank <= 3 ? `You finished #${me.rank}!` : 'Match finished'}
        </Text>
        <Text style={{ color: C.text, fontSize: 18, marginTop: 4 }}>Your score: <Text style={{ fontWeight: '900', color: C.gold }}>{me?.total ?? 0}</Text> points</Text>
      </View>

      {!solo && ranking.map(r => (
        <Card key={r.id} style={{ marginBottom: 8, flexDirection: 'row', alignItems: 'center', borderColor: r.id === user.id ? C.gold : C.line }}>
          <Text style={{ width: 44, fontSize: 24, color: C.muted, fontWeight: '900' }}>{medal(r.rank)}</Text>
          <Text style={{ flex: 1, color: C.text, fontWeight: '800', fontSize: 16 }} numberOfLines={1}>{r.name}{r.id === user.id ? ' (you)' : ''}</Text>
          <Text style={{ color: C.gold, fontWeight: '900', fontSize: 20 }}>{r.total}</Text>
        </Card>
      ))}

      <View style={{ flex: 1, minHeight: 20 }} />
      {me?.certificate ? (
        <Btn label="🎓  VIEW CERTIFICATE" onPress={() => go('certificate', { path: me.certificate })} />
      ) : !solo && (
        <Text style={{ color: C.muted, textAlign: 'center', marginBottom: 6 }}>Certificates are given to places 1, 2 and 3.</Text>
      )}
      <Btn label="Back to Home" variant="ghost" onPress={leaveRoom} style={{ marginTop: 10 }} />
    </Screen>
  );
}
