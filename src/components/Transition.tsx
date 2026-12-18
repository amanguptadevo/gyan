import React, { useEffect, useRef } from 'react';
import { Animated } from 'react-native';

// Fades and slides a screen in when it first appears. Give it a `key` that changes with the screen.
export default function Transition({ children }: { children: React.ReactNode }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(a, { toValue: 1, duration: 200, useNativeDriver: true }).start(); }, [a]);
  return <Animated.View style={{ flex: 1, opacity: a, transform: [{ translateX: a.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }}>{children}</Animated.View>;
}
