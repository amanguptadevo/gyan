import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import { Btn } from './ui';
import { C } from '../theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

// Empty / error / offline state with an optional button. Used on every screen that can be empty or fail.
export function StateBox({ icon, title, text, action, onAction, tone = 'muted' }: {
  icon: IconName; title: string; text?: string; action?: string; onAction?: () => void; tone?: 'muted' | 'error';
}) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 30 }}>
      <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: tone === 'error' ? C.red : C.line }}>
        <Ionicons name={icon} size={40} color={tone === 'error' ? C.red : C.muted} />
      </View>
      <Text style={{ color: C.text, fontSize: 20, fontWeight: '800', marginTop: 16, textAlign: 'center' }}>{title}</Text>
      {!!text && <Text style={{ color: C.muted, fontSize: 15, lineHeight: 21, marginTop: 6, textAlign: 'center' }}>{text}</Text>}
      {!!action && !!onAction && <Btn label={action} onPress={onAction} variant="ghost" small style={{ marginTop: 18, paddingHorizontal: 34 }} />}
    </View>
  );
}
