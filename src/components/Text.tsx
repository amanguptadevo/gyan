import React from 'react';
import { StyleSheet, Text as RNText, TextProps, TextStyle } from 'react-native';
import { usePrefs } from '../prefs';

// One bundled font: Baloo 2 (Latin + Devanagari). On Android each weight is its own font file,
// so this Text picks the file that matches the fontWeight in the style.
export const FONT = {
  regular: 'Baloo2_400Regular',
  medium: 'Baloo2_500Medium',
  semibold: 'Baloo2_600SemiBold',
  bold: 'Baloo2_700Bold',
  extrabold: 'Baloo2_800ExtraBold',
};
export function fontFor(weight?: TextStyle['fontWeight']): string {
  const w = weight === 'bold' ? 700 : weight === 'normal' || weight === undefined ? 400 : Number(weight) || 400;
  return w >= 800 ? FONT.extrabold : w >= 700 ? FONT.bold : w >= 600 ? FONT.semibold : w >= 500 ? FONT.medium : FONT.regular;
}
export function fontStyle(style: TextProps['style'], scale = 1): TextStyle {
  const f = (StyleSheet.flatten(style) || {}) as TextStyle;
  const out: { -readonly [K in keyof TextStyle]: TextStyle[K] } = { ...f, fontFamily: f.fontFamily ?? fontFor(f.fontWeight), fontWeight: 'normal', includeFontPadding: false };
  if (scale !== 1) {                       // "Larger text" in Settings (also scales fixed line heights)
    if (typeof f.fontSize === 'number') out.fontSize = f.fontSize * scale;
    if (typeof f.lineHeight === 'number') out.lineHeight = f.lineHeight * scale;
  }
  return out;
}

// Follows the phone's text size, but never more than 1.3x, so buttons and the game screen are not cut off.
export function Text({ style, ...rest }: TextProps) {
  const { largeText } = usePrefs();
  return <RNText maxFontSizeMultiplier={1.3} {...rest} style={fontStyle(style, largeText ? 1.15 : 1)} />;
}
