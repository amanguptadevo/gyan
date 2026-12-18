import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import { C } from '../theme';

export const MEDAL_COLOR = ['', '#f6c445', '#c9d3e6', '#cd7f32'];

export default function Medal({ rank, size = 26 }: { rank: number; size?: number }) {
  if (rank >= 1 && rank <= 3) return <Ionicons name="medal" size={size} color={MEDAL_COLOR[rank]} />;
  return <Text style={{ color: C.muted, fontWeight: '900', fontSize: size * 0.8 }}>{rank}</Text>;
}
