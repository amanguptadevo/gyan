import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Circle, G, Path, Polygon, Text as SText } from 'react-native-svg';
import { C } from '../theme';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const SLICE = 360 / 26;

// angle 0 = top, clockwise (matches the server's spinPlan: slice 0 starts at the top)
const pt = (c: number, r: number, deg: number): [number, number] => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [c + r * Math.cos(a), c + r * Math.sin(a)];
};
function wedge(c: number, r0: number, r1: number, d0: number, d1: number) {
  const [x0, y0] = pt(c, r1, d0), [x1, y1] = pt(c, r1, d1), [x2, y2] = pt(c, r0, d1), [x3, y3] = pt(c, r0, d0);
  return `M${x0} ${y0}A${r1} ${r1} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 0 0 ${x3} ${y3}Z`;
}

interface Props {
  size: number;
  values: Record<string, number>;
  letter: string;
  finalAngle: number;
  durationMs: number;
  runKey: number;          // change it to spin again
  still?: boolean;         // draw already stopped on the letter (no animation)
  onDone?: () => void;
}

export default function Wheel({ size, values, letter, finalAngle, durationMs, runKey, still, onDone }: Props) {
  const rot = useRef(new Animated.Value(0)).current;
  const [stopped, setStopped] = useState(!!still);
  const doneRef = useRef(onDone); doneRef.current = onDone;

  useEffect(() => {
    if (still) { rot.setValue(finalAngle); setStopped(true); return; }
    rot.setValue(0); setStopped(false);
    const anim = Animated.timing(rot, {
      toValue: finalAngle, duration: durationMs, easing: Easing.bezier(0.2, 0.7, 0.1, 1), useNativeDriver: true,
    });
    anim.start(({ finished }) => { if (finished) { setStopped(true); doneRef.current?.(); } });
    return () => anim.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);

  const c = size / 2;
  const R = c - 4, rIn = R * 0.3;
  const slices = useMemo(() => LETTERS.map((L, i) => {
    const d0 = i * SLICE, d1 = (i + 1) * SLICE, mid = d0 + SLICE / 2;
    const win = stopped && L === letter;
    const blue = i % 2 === 0;
    const fill = win ? C.gold : blue ? '#1b6fe0' : '#ff9933';
    const ink = win ? C.dark : blue ? '#ffffff' : C.dark;
    return (
      <G key={L}>
        <Path d={wedge(c, rIn, R, d0, d1)} fill={fill} stroke="#0b1437" strokeWidth={1.5} />
        <G rotation={mid} origin={`${c}, ${c}`}>
          <SText x={c} y={c - R * 0.86 + size * 0.026} fontSize={size * 0.066} fontWeight="bold" fill={ink} textAnchor="middle">{L}</SText>
          <SText x={c} y={c - R * 0.6 + size * 0.018} fontSize={size * 0.046} fontWeight="bold" fill={ink} textAnchor="middle">{values[L]}</SText>
        </G>
      </G>
    );
  }), [values, letter, stopped, size, c, R, rIn]);

  const deg = rot.interpolate({ inputRange: [0, Math.max(1, finalAngle)], outputRange: ['0deg', `${finalAngle}deg`] });
  const ptrH = 30;

  return (
    <View style={{ width: size, height: size + ptrH - 10, alignItems: 'center' }}>
      <Animated.View style={{ position: 'absolute', top: ptrH - 10, width: size, height: size, transform: [{ rotate: deg }] }}>
        <Svg width={size} height={size}>
          <Circle cx={c} cy={c} r={R + 2} fill="#0b1437" stroke={C.gold} strokeWidth={3} />
          {slices}
          <Circle cx={c} cy={c} r={rIn} fill="#0b1437" stroke={C.gold} strokeWidth={3} />
          <SText x={c} y={c - 2} fontSize={size * 0.062} fontWeight="bold" fill={C.gold} textAnchor="middle">GYAN</SText>
          <SText x={c} y={c + size * 0.06} fontSize={size * 0.062} fontWeight="bold" fill={C.gold} textAnchor="middle">26</SText>
        </Svg>
      </Animated.View>
      {/* fixed pointer; it does not rotate */}
      <Svg width={38} height={ptrH} style={{ position: 'absolute', top: 0 }}>
        <Polygon points={`1,1 37,1 19,${ptrH - 1}`} fill={C.red} stroke="#ffffff" strokeWidth={2} />
      </Svg>
    </View>
  );
}
