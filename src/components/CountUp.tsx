import React, { useEffect, useRef, useState } from 'react';
import { StyleProp, TextStyle } from 'react-native';
import { Text } from './Text';

// A number that counts up (or down) to its new value.
export default function CountUp({ value, style, duration = 800, prefix = '' }: { value: number; style?: StyleProp<TextStyle>; duration?: number; prefix?: string }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = Date.now(), a = from.current, b = value;
    if (a === b) { setShown(b); return; }
    const id = setInterval(() => {
      const t = Math.min(1, (Date.now() - start) / duration);
      const v = Math.round(a + (b - a) * (1 - Math.pow(1 - t, 3)));
      from.current = v; setShown(v);
      if (t >= 1) clearInterval(id);
    }, 70);
    return () => clearInterval(id);
  }, [value, duration]);
  return <Text style={style}>{prefix}{shown}</Text>;
}
