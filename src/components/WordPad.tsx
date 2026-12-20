import React from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { Text } from './Text';
import { Ionicons } from '@expo/vector-icons';
import { C } from '../theme';

const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

// The game's own keyboard: every key shows its number for this round. No system keyboard, so the
// timer, letter and submit button always stay on one screen.
function KeyboardView({ values, letter, onKey, onBackspace, onClear, disabled }: {
  values: Record<string, number>; letter: string; disabled?: boolean;
  onKey: (ch: string) => void; onBackspace: () => void; onClear: () => void;
}) {
  const { height } = useWindowDimensions();
  const kh = height < 680 ? 44 : 52;
  const key = (ch: string) => {
    const hot = ch === letter;
    return (
      <Pressable key={ch} disabled={disabled} onPress={() => onKey(ch)}
        style={({ pressed }) => ({ flex: 1, height: kh, marginHorizontal: 2.5, borderRadius: 9, alignItems: 'center', justifyContent: 'center',
          backgroundColor: hot ? C.gold : pressed ? C.cardHi : C.card, borderWidth: 1, borderColor: hot ? C.gold : C.line, opacity: disabled ? 0.5 : 1 })}>
        <Text style={{ color: hot ? C.dark : C.text, fontWeight: '900', fontSize: 17, lineHeight: 19 }}>{ch}</Text>
        <Text style={{ color: hot ? C.dark : C.gold, fontWeight: '800', fontSize: 12, lineHeight: 13 }}>{values[ch]}</Text>
      </Pressable>
    );
  };
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row' }}>{ROWS[0].split('').map(key)}</View>
      <View style={{ flexDirection: 'row', paddingHorizontal: '5%' }}>{ROWS[1].split('').map(key)}</View>
      <View style={{ flexDirection: 'row' }}>
        {ROWS[2].split('').map(key)}
        <Pressable disabled={disabled} onPress={onBackspace} onLongPress={onClear} delayLongPress={350}
          style={({ pressed }) => ({ flex: 1.5, height: kh, marginHorizontal: 2.5, borderRadius: 9, alignItems: 'center', justifyContent: 'center',
            backgroundColor: pressed ? C.red : C.bg2, borderWidth: 1, borderColor: C.line, opacity: disabled ? 0.5 : 1 })}>
          <Ionicons name="backspace-outline" size={26} color={C.text} />
        </Pressable>
      </View>
    </View>
  );
}

export const Keyboard = React.memo(KeyboardView);

// The typed word as tiles, each with its number.
export function WordTiles({ word, values, letter, shown }: { word: string; values: Record<string, number>; letter: string; shown?: number }) {
  const long = word.length > 10;
  const w = long ? 26 : 34;
  return (
    <View style={{ minHeight: 56, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 4 }}>
      {word.length === 0 && <Text style={{ color: C.muted, fontSize: 16 }}>Tap the letters to build a word</Text>}
      {[...word].map((ch, i) => {
        const hot = ch === letter;
        const reveal = shown === undefined || i < shown;
        return (
          <View key={i} style={{ width: w, paddingVertical: 3, borderRadius: 8, alignItems: 'center', backgroundColor: hot ? C.gold : C.cardHi }}>
            <Text style={{ color: hot ? C.dark : C.text, fontWeight: '900', fontSize: long ? 16 : 19 }}>{ch}</Text>
            <Text style={{ color: hot ? C.dark : C.gold, fontSize: 12, fontWeight: '800', opacity: reveal ? 1 : 0.15 }}>{reveal ? values[ch] : '?'}</Text>
          </View>
        );
      })}
    </View>
  );
}
