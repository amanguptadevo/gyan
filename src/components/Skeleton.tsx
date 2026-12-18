import React, { useEffect, useRef } from 'react';
import { Animated, View } from 'react-native';
import { C } from '../theme';

// Pulsing grey card shapes shown while a list loads (instead of a blank screen or a lone spinner).
export function SkeletonList({ rows = 5, height = 68 }: { rows?: number; height?: number }) {
  const a = useRef(new Animated.Value(0.35)).current;
  useEffect(() => {
    const l = Animated.loop(Animated.sequence([
      Animated.timing(a, { toValue: 0.8, duration: 700, useNativeDriver: true }),
      Animated.timing(a, { toValue: 0.35, duration: 700, useNativeDriver: true }),
    ]));
    l.start(); return () => l.stop();
  }, [a]);
  return (
    <View accessibilityLabel="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Animated.View key={i} style={{ opacity: a, height, borderRadius: 18, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, marginBottom: 10, padding: 14, justifyContent: 'center', gap: 8 }}>
          <View style={{ height: 14, width: `${55 + (i % 3) * 12}%`, borderRadius: 7, backgroundColor: C.cardHi }} />
          <View style={{ height: 10, width: `${35 + (i % 2) * 15}%`, borderRadius: 5, backgroundColor: C.line }} />
        </Animated.View>
      ))}
    </View>
  );
}
