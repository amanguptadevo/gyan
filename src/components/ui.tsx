import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleProp, StyleSheet, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { Text } from './Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../state';
import { C, LEVEL_COLOR } from '../theme';
import { FONT } from './Text';
import { levelLabel } from '../constants';

export function Screen({ children, scroll = false, style }: { children: React.ReactNode; scroll?: boolean; style?: StyleProp<ViewStyle> }) {
  const i = useSafeAreaInsets();
  const { offline } = useApp();      // the Reconnecting banner already covers the status bar area
  const pad = { paddingTop: (offline ? 0 : i.top) + 8, paddingBottom: i.bottom + 12 };
  if (scroll) {
    return (
      <ScrollView style={s.fill} contentContainerStyle={[s.body, pad, style]} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    );
  }
  return <View style={[s.fill, s.body, pad, style]}>{children}</View>;
}

export function TriBar() {
  return (
    <View style={{ flexDirection: 'row', height: 5, borderRadius: 3, overflow: 'hidden' }}>
      <View style={{ flex: 1, backgroundColor: '#FF9933' }} />
      <View style={{ flex: 1, backgroundColor: '#ffffff' }} />
      <View style={{ flex: 1, backgroundColor: '#138808' }} />
    </View>
  );
}

export function Header({ title, onBack, right }: { title: string; onBack?: () => void; right?: React.ReactNode }) {
  return (
    <View style={s.header}>
      {onBack ? (
        <Pressable onPress={onBack} hitSlop={12} style={s.backBtn}><Ionicons name="chevron-back" size={24} color={C.text} /></Pressable>
      ) : <View style={{ width: 44 }} />}
      <Text style={s.headerTitle} numberOfLines={1}>{title}</Text>
      <View style={{ minWidth: 44, alignItems: 'flex-end' }}>{right}</View>
    </View>
  );
}

type IconName = React.ComponentProps<typeof Ionicons>['name'];
type BtnProps = { icon?: IconName; label: string; onPress: () => void; variant?: 'primary' | 'ghost' | 'danger' | 'green'; disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle>; small?: boolean };
export function Btn({ icon, label, onPress, variant = 'primary', disabled, loading, style, small }: BtnProps) {
  const bg = variant === 'primary' ? C.gold : variant === 'green' ? C.green : variant === 'danger' ? C.red : 'transparent';
  const fg = variant === 'primary' ? C.dark : C.text;
  const off = disabled || loading;
  return (
    <Pressable
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [s.btn, small && { paddingVertical: 10 }, { backgroundColor: bg, opacity: off ? 0.45 : pressed ? 0.85 : 1 },
        variant === 'ghost' && { borderWidth: 1.5, borderColor: C.line }, style]}>
      {loading ? <ActivityIndicator color={fg} /> : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {icon && <Ionicons name={icon} size={small ? 18 : 22} color={fg} />}
          <Text style={[s.btnTxt, { color: fg }, small && { fontSize: 15 }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Chips<T extends string | number>({ options, value, onChange, render }: { options: T[]; value: T; onChange: (v: T) => void; render?: (v: T) => string }) {
  return (
    <View style={s.chipRow}>
      {options.map(o => (
        <Pressable key={String(o)} onPress={() => onChange(o)} style={[s.chip, o === value && s.chipOn]}>
          <Text style={[s.chipTxt, o === value && { color: C.dark }]}>{render ? render(o) : String(o)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export const Label = ({ children }: { children: React.ReactNode }) => <Text style={s.label}>{children}</Text>;

export function Field(props: TextInputProps) {
  return <TextInput placeholderTextColor="#9aa8dc" {...props} style={[s.input, props.style]} />;
}

export function LevelBadge({ level }: { level: string }) {
  const c = LEVEL_COLOR[level] || C.blue;
  return (
    <View style={[s.badge, { borderColor: c }]}>
      <Text style={[s.badgeTxt, { color: c }]}>{levelLabel(level)}</Text>
    </View>
  );
}

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.cardHi, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: C.gold, fontWeight: '800', fontSize: size * 0.42 }}>{(name || '?').trim().charAt(0).toUpperCase()}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: C.bg },
  body: { paddingHorizontal: 16, flexGrow: 1 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 14, minHeight: 44 },
  headerTitle: { flex: 1, textAlign: 'center', color: C.text, fontSize: 20, fontWeight: '800' },
  backBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
    btn: { borderRadius: 14, paddingVertical: 15, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  btnTxt: { fontSize: 17, fontWeight: '800', letterSpacing: 0.3 },
  card: { backgroundColor: C.card, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: C.line },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 9, paddingHorizontal: 16, borderRadius: 20, backgroundColor: C.bg2, borderWidth: 1.5, borderColor: C.line },
  chipOn: { backgroundColor: C.gold, borderColor: C.gold },
  chipTxt: { color: C.text, fontWeight: '700', fontSize: 15 },
  label: { color: C.muted, fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 16, marginBottom: 8 },
  input: { backgroundColor: C.bg2, borderRadius: 12, borderWidth: 1.5, borderColor: C.line, color: C.text, fontSize: 17, paddingHorizontal: 14, paddingVertical: 12, fontFamily: FONT.medium },
  badge: { borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  badgeTxt: { fontSize: 13, fontWeight: '800' },
});
