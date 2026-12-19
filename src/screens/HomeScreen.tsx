import React from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../components/Text';
import { Ionicons } from '@expo/vector-icons';
import { setSoundOn, useSoundOn } from '../sound';
import { Avatar, Btn, Card, Screen, TriBar } from '../components/ui';
import { useT } from '../i18n';
import { api } from '../api';
import { useApp } from '../state';
import { C } from '../theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
function Tile({ icon, title, sub, color, onPress }: { icon: IconName; title: string; sub: string; color: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
      <View style={{ backgroundColor: color, borderRadius: 22, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: '#0b143722', alignItems: 'center', justifyContent: 'center' }}><Ionicons name={icon} size={30} color={C.dark} /></View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.dark, fontSize: 22, fontWeight: '900' }}>{title}</Text>
          <Text style={{ color: C.dark, opacity: 0.75, fontWeight: '600', marginTop: 2 }}>{sub}</Text>
        </View>
        <Ionicons name="chevron-forward" size={28} color={C.dark} />
      </View>
    </Pressable>
  );
}

export default function HomeScreen() {
  const { user, go, signOut, connected } = useApp();
  const t = useT();
  const soundOn = useSoundOn();
  const [notice, setNotice] = React.useState('');
  React.useEffect(() => { api.announcement().then(a => setNotice(a.text || '')).catch(() => setNotice('')); }, []);   // banner from the admin panel
  if (!user) return null;

  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={user.name} size={46} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.text, fontSize: 18, fontWeight: '800' }} numberOfLines={1}>{user.name}</Text>
          <Text style={{ color: user.guest ? C.orange : C.green, fontSize: 13, fontWeight: '700' }}>
            {user.guest ? 'GUEST' : 'PLAYER'}  ·  {connected ? 'online' : 'offline'}
          </Text>
        </View>
        <Pressable onPress={() => setSoundOn(!soundOn)} hitSlop={10} accessibilityLabel={soundOn ? 'Mute sound' : 'Turn sound on'} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={soundOn ? 'volume-high' : 'volume-mute'} size={20} color={soundOn ? C.gold : C.muted} />
        </Pressable>
        <Pressable onPress={() => go('settings')} hitSlop={10} accessibilityLabel="Settings" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="settings-outline" size={20} color={C.text} />
        </Pressable>
      </View>

      {!!notice && (
        <View accessibilityRole="alert" style={{ marginTop: 14, backgroundColor: '#3a2a08', borderColor: C.gold, borderWidth: 1.5, borderRadius: 14, padding: 12, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <Ionicons name="megaphone" size={22} color={C.gold} />
          <Text style={{ color: C.text, flex: 1, fontWeight: '600' }}>{notice}</Text>
        </View>
      )}

      <View style={{ alignItems: 'center', marginVertical: 22 }}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: C.gold, fontSize: 36, fontWeight: '900', letterSpacing: 1, textAlign: 'center' }}>Largest Gyan - 26</Text>
        <Text style={{ color: C.text, fontSize: 16, fontWeight: '700', marginTop: 4 }}>Educational game</Text>
        <Text style={{ color: C.text, fontSize: 14, marginTop: 2 }}>Junior KG to PhD</Text>
        <Text style={{ color: C.muted, fontSize: 13, marginTop: 2, textAlign: 'center' }}>Advocate T. N Sharma & Notary</Text>
        <View style={{ width: 110, marginTop: 10 }}><TriBar /></View>
      </View>

      <View style={{ gap: 14 }}>
        <Tile icon="person" title={t('single')} sub={t('single_sub')} color={C.gold} onPress={() => go('single')} />
        <Tile icon="people" title={t('multi')} sub={t('multi_sub')} color={C.orange} onPress={() => go('multi')} />
        {!user.guest && <Tile icon="time" title="My matches" sub="Wins, losses and your certificates" color={C.green} onPress={() => go('history')} />}
        <Tile icon="trophy" title={t('leaderboard')} sub={t('leader_sub')} color="#7fb6ff" onPress={() => go('leaderboard')} />
      </View>

      {user.guest && (
        <Card style={{ marginTop: 18 }}>
          <Text style={{ color: C.text, fontWeight: '700' }}>Playing as a guest</Text>
          <Text style={{ color: C.muted, marginTop: 4, fontSize: 13 }}>Create an account to appear on the leaderboard.</Text>
          <Btn label={t('sign_in')} variant="ghost" small onPress={signOut} style={{ marginTop: 10 }} />
        </Card>
      )}

      <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
        <Btn icon="help-circle-outline" label={t('how_to')} variant="ghost" onPress={() => go('howto')} style={{ flex: 1 }} />
        <Btn icon="document-text-outline" label={t('rules')} variant="ghost" onPress={() => go('rules')} style={{ flex: 1 }} />
      </View>
    </Screen>
  );
}
