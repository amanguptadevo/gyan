import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './Text';
import { C } from '../theme';

// Shown at the top of every screen while the socket is down.
export default function ConnectionBanner() {
  const i = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: C.orange, paddingTop: i.top + 4, paddingBottom: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
      <ActivityIndicator size="small" color={C.dark} />
      <Text style={{ color: C.dark, fontWeight: '800', fontSize: 14 }}>Reconnecting…</Text>
    </View>
  );
}
