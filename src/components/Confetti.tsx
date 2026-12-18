import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, useWindowDimensions, View } from 'react-native';

const COLORS = ['#f6c445', '#ff9933', '#1fb768', '#3b9cff', '#ff5c6c', '#ffffff', '#a06bff'];

// One burst of falling confetti (ranks 1 to 3). Runs once, then the pieces are gone. Touches pass through.
export default function Confetti({ count = 44 }: { count?: number }) {
  const { width, height } = useWindowDimensions();
  const pieces = useMemo(() => Array.from({ length: count }, (_, i) => ({
    x: Math.random() * width, w: 6 + Math.random() * 6, h: 10 + Math.random() * 8, color: COLORS[i % COLORS.length],
    delay: Math.random() * 900, dur: 2600 + Math.random() * 1800, sway: 20 + Math.random() * 40, spin: 2 + Math.random() * 4, p: new Animated.Value(0),
  })), [count, width]);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; started.current = true;
    const anims = pieces.map(c => Animated.timing(c.p, { toValue: 1, duration: c.dur, delay: c.delay, easing: Easing.in(Easing.quad), useNativeDriver: true }));
    Animated.parallel(anims).start();
    return () => anims.forEach(a => a.stop());
  }, [pieces]);

  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
      {pieces.map((c, i) => (
        <Animated.View key={i} style={{
          position: 'absolute', left: c.x, top: -30, width: c.w, height: c.h, borderRadius: 2, backgroundColor: c.color,
          opacity: c.p.interpolate({ inputRange: [0, 0.05, 0.9, 1], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateY: c.p.interpolate({ inputRange: [0, 1], outputRange: [0, height + 60] }) },
            { translateX: c.p.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, c.sway, 0, -c.sway, 0] }) },
            { rotate: c.p.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${360 * c.spin}deg`] }) },
          ],
        }} />
      ))}
    </View>
  );
}
