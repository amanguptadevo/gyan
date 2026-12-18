import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Text } from './Text';
import { C } from '../theme';

// Countdown ring. It shrinks with the time left, turns orange under 10 s, and red + pulses in the last 5 s.
export default function TimerRing({ secs, total, size = 96 }: { secs: number; total: number; size?: number }) {
  const stroke = 9, r = (size - stroke) / 2, circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, total > 0 ? secs / total : 0));
  const urgent = secs <= 5;
  const color = urgent ? C.red : secs <= 10 ? C.orange : C.green;
  const sc = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!urgent || secs <= 0) { sc.setValue(1); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(sc, { toValue: 1.12, duration: 250, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(sc, { toValue: 1, duration: 250, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [urgent, secs <= 0, sc]);   // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Animated.View style={{ width: size, height: size, transform: [{ scale: sc }] }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={urgent ? '#5a2030' : C.bg2} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={`${circ} ${circ}`} strokeDashoffset={circ * (1 - pct)} />
      </Svg>
      <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: urgent ? C.red : C.text, fontSize: size * 0.38, fontWeight: '900', lineHeight: size * 0.42 }}>{secs}</Text>
        <Text style={{ color: C.muted, fontSize: 11, fontWeight: '700', marginTop: -2 }}>sec</Text>
      </View>
    </Animated.View>
  );
}
