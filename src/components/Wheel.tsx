import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Circle, G, Path, Polygon, Text as SText } from 'react-native-svg';
import { C } from '../theme';
import { FONT } from './Text';
import { buzz, play } from '../sound';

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

// Ease-out quartic: fast start, long slow crawl at the end (like a real wheel losing speed).
const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);
// Time (0..1) at which the wheel has turned `frac` of its total angle: the inverse of easeOut.
const timeAt = (frac: number) => 1 - Math.pow(1 - frac, 0.25);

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

function WheelView({ size, values, letter, finalAngle, durationMs, runKey, still, onDone }: Props) {
  const rot = useRef(new Animated.Value(0)).current;
  const ptr = useRef(new Animated.Value(0)).current;      // pointer flick, in degrees
  const [stopped, setStopped] = useState(!!still);
  const doneRef = useRef(onDone); doneRef.current = onDone;

  useEffect(() => {
    if (still) { rot.setValue(finalAngle); setStopped(true); return; }
    rot.setValue(0); ptr.setValue(0); setStopped(false);
    const anim = Animated.timing(rot, { toValue: finalAngle, duration: durationMs, easing: easeOut, useNativeDriver: true });
    anim.start(({ finished }) => { if (finished) { setStopped(true); doneRef.current?.(); } });

    // One tick every time a slice edge passes the pointer. Times come from the easing curve, so they slow down with the wheel.
    const total = Math.floor(finalAngle / SLICE);
    const timers: ReturnType<typeof setTimeout>[] = [];
    let lastAt = 0, lastSound = -1e9;
    for (let k = 1; k <= total; k++) {
      const at = timeAt((k * SLICE) / finalAngle) * durationMs;
      const gap = at - lastAt; lastAt = at;
      timers.push(setTimeout(() => {
        const now = Date.now();
        // Light on purpose: this runs ~130 times in 4.5 s. The pointer only flicks when the wheel is slow enough to see it,
        // and the tick sound is capped, so the phone's JS thread is never flooded.
        if (gap >= 40) {
          ptr.stopAnimation();
          ptr.setValue(-(6 + Math.min(1, gap / 180) * 24));
          Animated.spring(ptr, { toValue: 0, friction: 4, tension: 220, useNativeDriver: true }).start();
        }
        if (now - lastSound >= 90) { lastSound = now; play('tick'); if (total - k < 8) buzz.tick(); }
      }, at));
    }
    return () => { anim.stop(); timers.forEach(clearTimeout); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);

  const c = size / 2;
  const R = c - 4, rIn = R * 0.3;
  // The 26 wedges and 52 labels are built ONCE per spin. (They used to be rebuilt when the wheel stopped, which froze weak phones.)
  const slice = (L: string, i: number, win: boolean) => {
    const d0 = i * SLICE, d1 = (i + 1) * SLICE, mid = d0 + SLICE / 2;
    const blue = i % 2 === 0;
    const fill = win ? C.gold : blue ? '#1b6fe0' : '#ff9933';
    const ink = win ? C.dark : blue ? '#ffffff' : C.dark;
    return (
      <G key={L + (win ? '*' : '')}>
        <Path d={wedge(c, rIn, R, d0, d1)} fill={fill} stroke="#0b1437" strokeWidth={1.5} />
        <G rotation={mid} origin={`${c}, ${c}`}>
          <SText x={c} y={c - R * 0.86 + size * 0.026} fontSize={size * 0.066} fontFamily={FONT.extrabold} fill={ink} textAnchor="middle">{L}</SText>
          <SText x={c} y={c - R * 0.6 + size * 0.018} fontSize={size * 0.046} fontFamily={FONT.bold} fill={ink} textAnchor="middle">{values[L]}</SText>
        </G>
      </G>
    );
  };
  const slices = useMemo(() => LETTERS.map((L, i) => slice(L, i, false)), [values, size]);   // eslint-disable-line react-hooks/exhaustive-deps
  const winnerIdx = LETTERS.indexOf(letter);

  const deg = rot.interpolate({ inputRange: [0, Math.max(1, finalAngle)], outputRange: ['0deg', `${finalAngle}deg`] });
  const ptrH = 30;

  return (
    <View style={{ width: size, height: size + ptrH - 10, alignItems: 'center' }}>
      <Animated.View style={{ position: 'absolute', top: ptrH - 10, width: size, height: size, transform: [{ rotate: deg }] }}>
        <Svg width={size} height={size}>
          <Circle cx={c} cy={c} r={R + 2} fill="#0b1437" stroke={C.gold} strokeWidth={3} />
          {slices}
          {stopped && winnerIdx >= 0 && slice(letter, winnerIdx, true)}   {/* only the winning wedge is drawn again, in gold */}
          <Circle cx={c} cy={c} r={rIn} fill="#0b1437" stroke={C.gold} strokeWidth={3} />
          <SText x={c} y={c - 2} fontSize={size * 0.062} fontFamily={FONT.extrabold} fill={C.gold} textAnchor="middle">GYAN</SText>
          <SText x={c} y={c + size * 0.06} fontSize={size * 0.062} fontFamily={FONT.extrabold} fill={C.gold} textAnchor="middle">26</SText>
        </Svg>
      </Animated.View>
      {/* fixed pointer; it does not rotate */}
      <Animated.View style={{ position: 'absolute', top: 0, width: 38, height: ptrH, transformOrigin: 'center top', transform: [{ rotate: ptr.interpolate({ inputRange: [-40, 40], outputRange: ['-40deg', '40deg'] }) }] }}>
        <Svg width={38} height={ptrH}>
          <Polygon points={`1,1 37,1 19,${ptrH - 1}`} fill={C.red} stroke="#ffffff" strokeWidth={2} />
        </Svg>
      </Animated.View>
    </View>
  );
}

// The parent screen re-renders often (timers, scores). The wheel only needs to redraw when its own numbers change.
export default React.memo(WheelView, (a, b) => a.size === b.size && a.values === b.values && a.letter === b.letter && a.finalAngle === b.finalAngle
  && a.durationMs === b.durationMs && a.runKey === b.runKey && a.still === b.still);
