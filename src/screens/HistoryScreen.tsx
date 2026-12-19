import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../components/Text';
import { errText, History, HistoryMatch } from '../api';
import { StateBox } from '../components/States';
import { SkeletonList } from '../components/Skeleton';
import { Card, Chips, Header, Screen } from '../components/ui';
import { useApp } from '../state';
import { C } from '../theme';

type Filter = 'All' | 'Wins' | 'Losses' | 'Solo';
const ord = (n: number) => n + (['th', 'st', 'nd', 'rd'][(n % 100 >= 11 && n % 100 <= 13) ? 0 : Math.min(n % 10, 4) % 4] || 'th');
const LEVEL: Record<string, string> = { junior: 'Junior', school: 'School', college: 'College', phd: 'PhD' };
const RESULT = { win: { label: 'WIN', color: C.green }, loss: { label: 'LOSS', color: C.red }, solo: { label: 'SOLO', color: C.gold } } as const;

function Stat({ value, label, color }: { value: number | string; label: string; color?: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 14, paddingVertical: 10, alignItems: 'center' }}>
      <Text style={{ color: color || C.gold, fontSize: 22, fontWeight: '900' }}>{value}</Text>
      <Text style={{ color: C.muted, fontSize: 12, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

export default function HistoryScreen() {
  const { back, go, user, authedGet } = useApp();
  const [data, setData] = useState<History | null>(null);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState<Filter>('All');

  const load = useCallback(async () => {
    setErr('');
    try { setData(await authedGet<History>('/api/me/history')); }
    catch (e) { setErr(errText(e instanceof Error ? e.message : undefined)); setData({ summary: { games: 0, wins: 0, losses: 0, solo: 0, points: 0, bestScore: 0, certificates: 0, winRate: 0 }, matches: [] }); }
  }, [authedGet]);
  useEffect(() => { if (user && !user.guest) load(); }, [load, user]);

  const rows = useMemo(() => {
    const all = data?.matches ?? [];
    return filter === 'Wins' ? all.filter(m => m.result === 'win') : filter === 'Losses' ? all.filter(m => m.result === 'loss') : filter === 'Solo' ? all.filter(m => m.result === 'solo') : all;
  }, [data, filter]);

  if (!user || user.guest) {
    return (
      <Screen>
        <Header title="My matches" onBack={back} />
        <StateBox icon="person-add-outline" title="Create an account to keep your history" text="Guest games are not saved. Register with your email and your matches, wins and certificates will be kept for you." />
      </Screen>
    );
  }

  const s = data?.summary;
  return (
    <Screen>
      <Header title="My matches" onBack={back} />
      {data === null ? <SkeletonList rows={6} height={72} /> : (
        <FlatList
          data={rows}
          keyExtractor={m => m.matchId}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: 20 }}
          ListHeaderComponent={s && !err ? (
            <View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Stat value={s.games} label="Played" /><Stat value={s.wins} label="Wins" color={C.green} /><Stat value={s.losses} label="Losses" color={C.red} /><Stat value={s.points} label="Points" />
              </View>
              <Text style={{ color: C.muted, textAlign: 'center', marginTop: 8, fontSize: 13 }}>
                {s.winRate}% win rate in multiplayer  ·  best score {s.bestScore}  ·  {s.certificates} certificate{s.certificates === 1 ? '' : 's'} saved
              </Text>
              <View style={{ marginVertical: 12 }}><Chips<Filter> options={['All', 'Wins', 'Losses', 'Solo']} value={filter} onChange={setFilter} /></View>
            </View>
          ) : undefined}
          ListEmptyComponent={err
            ? <StateBox tone="error" icon="cloud-offline-outline" title="Could not load your matches" text={err} action="Retry" onAction={() => { setData(null); load(); }} />
            : <StateBox icon="time-outline" title={filter === 'All' ? 'No matches yet' : `No ${filter.toLowerCase()} yet`} text={filter === 'All' ? 'Finish a game while signed in and it will appear here, with your certificate.' : 'Try another filter.'} />}
          renderItem={({ item }: { item: HistoryMatch }) => {
            const r = RESULT[item.result];
            return (
              <Card style={{ marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 54, alignItems: 'center', paddingVertical: 6, borderRadius: 10, borderWidth: 1.5, borderColor: r.color }}>
                  <Text style={{ color: r.color, fontWeight: '900', fontSize: 14 }}>{r.label}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.text, fontWeight: '800', fontSize: 16 }} numberOfLines={1}>{item.mode === 'single' ? 'Solo run' : `${ord(item.rank)} of ${item.players} players`}</Text>
                  <Text style={{ color: C.muted, fontSize: 12.5 }} numberOfLines={1}>
                    {item.mode === 'single' ? 'Single player' : 'Multiplayer'} · {LEVEL[item.level] || item.level}{item.rounds ? ` · ${item.rounds} rounds` : ''} · {new Date(item.date).toLocaleDateString()}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ color: C.gold, fontWeight: '900', fontSize: 20 }}>{item.total}</Text>
                  {item.certificate
                    ? <Pressable onPress={() => go('certificate', { path: item.certificate })} hitSlop={8} accessibilityLabel="View certificate" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                        <Ionicons name="school" size={16} color={C.gold} /><Text style={{ color: C.gold, fontWeight: '700', fontSize: 12.5 }}>Certificate</Text>
                      </Pressable>
                    : <Text style={{ color: C.muted, fontSize: 12, marginTop: 2 }}>points</Text>}
                </View>
              </Card>
            );
          }}
        />
      )}
    </Screen>
  );
}
