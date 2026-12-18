import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { Text } from './Text';
import { REACTION_KEYS } from '../constants';
import { useDisplayName } from '../blocked';
import { useT, TKey } from '../i18n';
import { buzz } from '../sound';
import { useApp } from '../state';
import { C } from '../theme';

// Row of quick phrases ("Good game!"). Only multiplayer rooms. One tap, then a short wait so nobody can spam.
export function ReactionBar() {
  const { react, room, connected } = useApp();
  const t = useT();
  const [cool, setCool] = useState(false);
  if (!room || room.mode !== 'multi' || room.players.length < 2) return null;
  const tap = (k: string) => {
    if (cool || !connected) return;
    setCool(true); buzz.key();
    react(k).catch(() => {});
    setTimeout(() => setCool(false), 1200);
  };
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 10 }}>
      {REACTION_KEYS.map(k => (
        <Pressable key={k} onPress={() => tap(k)} accessibilityLabel={t(('react_' + k) as TKey)}
          style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 22, borderWidth: 1.5, borderColor: C.line,
            backgroundColor: pressed ? C.cardHi : C.card, opacity: cool || !connected ? 0.5 : 1 })}>
          <Text style={{ color: C.text, fontWeight: '700', fontSize: 14 }}>{t(('react_' + k) as TKey)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Bubble({ name, text }: { name: string; text: string }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(a, { toValue: 1, duration: 180, useNativeDriver: true }).start(); }, [a]);
  return (
    <Animated.View style={{ opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
      alignSelf: 'center', backgroundColor: C.cardHi, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 6, borderWidth: 1, borderColor: C.line, marginTop: 6 }}>
      <Text style={{ color: C.text, fontWeight: '700', fontSize: 14 }}><Text style={{ color: C.gold, fontWeight: '800', fontSize: 14 }}>{name}: </Text>{text}</Text>
    </Animated.View>
  );
}

// Phrases from other players, shown for a few seconds.
export function ReactionFeed() {
  const { reactions, user } = useApp();
  const t = useT();
  const dn = useDisplayName();
  if (!reactions.length) return null;
  return <View>{reactions.map(r => <Bubble key={r.id} name={dn(r.playerId, r.name, user?.id)} text={t(('react_' + r.key) as TKey)} />)}</View>;
}
