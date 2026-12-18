import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, View } from 'react-native';
import { Text } from '../components/Text';
import { api, errText } from '../api';
import Medal from '../components/Medal';
import { StateBox } from '../components/States';
import { Card, Header, Screen } from '../components/ui';
import { SkeletonList } from '../components/Skeleton';
import { useT } from '../i18n';
import { useApp } from '../state';
import { C } from '../theme';
import type { LeaderRow } from '../types';

export default function LeaderboardScreen() {
  const { back, user } = useApp();
  const t = useT();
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
      <Header title={t('leaderboard')} onBack={back} />
      {rows === null ? <SkeletonList rows={7} height={64} /> : (
        <FlatList
          data={rows}
          keyExtractor={r => r.id}
          contentContainerStyle={{ flexGrow: 1 }}
          ListEmptyComponent={err
            ? <StateBox tone="error" icon="cloud-offline-outline" title="Could not load the leaderboard" text={err} action="Retry" onAction={() => { setRows(null); load(); }} />
            : <StateBox icon="trophy-outline" title="No ranked games yet" text="Play a game with your account to appear here." action="Refresh" onAction={() => { setRows(null); load(); }} />}
          renderItem={({ item, index }) => (
            <Card style={{ marginBottom: 8, flexDirection: 'row', alignItems: 'center', borderColor: item.id === user?.id ? C.gold : C.line }}>
              <View style={{ width: 40 }}><Medal rank={index + 1} /></View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.text, fontWeight: '800', fontSize: 16 }} numberOfLines={1}>{item.name}</Text>
                <Text style={{ color: C.muted, fontSize: 13 }}>{item.games} games · {item.wins} wins</Text>
              </View>
              <Text style={{ color: C.gold, fontWeight: '900', fontSize: 20 }}>{item.points}</Text>
            </Card>
          )}
        />
      )}
    </Screen>
  );
}
