import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { api, errText } from '../api';
import { Btn, Card, Header, Screen } from '../components/ui';
import { useApp } from '../state';
import { C } from '../theme';
import type { LeaderRow } from '../types';

export default function LeaderboardScreen() {
  const { back, user } = useApp();
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setErr('');
    try { setRows(await api.leaderboard()); }
    catch (e) { setErr(errText(e instanceof Error ? e.message : undefined)); setRows([]); }
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <Screen>
      <Header title="Leaderboard" onBack={back} />
      {rows === null ? <ActivityIndicator color={C.gold} style={{ marginTop: 40 }} /> : (
        <FlatList
          data={rows}
          keyExtractor={r => r.id}
          contentContainerStyle={{ flexGrow: 1 }}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 30 }}>
              <Text style={{ color: err ? C.red : C.muted, textAlign: 'center' }}>{err || 'No ranked games yet. Play a game with your account to appear here.'}</Text>
              <Btn label="Retry" variant="ghost" small onPress={load} style={{ marginTop: 14, paddingHorizontal: 30 }} />
            </View>
          }
          renderItem={({ item, index }) => (
            <Card style={{ marginBottom: 8, flexDirection: 'row', alignItems: 'center', borderColor: item.id === user?.id ? C.gold : C.line }}>
              <Text style={{ width: 40, color: index < 3 ? C.gold : C.muted, fontSize: 20, fontWeight: '900' }}>{index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : index + 1}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.text, fontWeight: '800', fontSize: 16 }} numberOfLines={1}>{item.name}</Text>
                <Text style={{ color: C.muted, fontSize: 12 }}>{item.games} games · {item.wins} wins</Text>
              </View>
              <Text style={{ color: C.gold, fontWeight: '900', fontSize: 20 }}>{item.points}</Text>
            </Card>
          )}
        />
      )}
    </Screen>
  );
}
