import React, { useState } from 'react';
import { Alert, Linking, Modal, Pressable, Switch, View } from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../components/Text';
import { Btn, Card, Field, Header, Screen } from '../components/ui';
import { errText, getBase, privacyUrl } from '../api';
import { unblockPlayer, useBlocked } from '../blocked';
import { setSoundOn, useSoundOn } from '../sound';
import { useT } from '../i18n';
import { setPrefs, usePrefs } from '../prefs';
import { useApp } from '../state';
import { C } from '../theme';

const Label = ({ children }: { children: React.ReactNode }) => (
  <Text style={{ color: C.muted, fontSize: 13, fontWeight: '700', letterSpacing: 0.8, marginTop: 20, marginBottom: 8 }}>{children}</Text>
);

export default function SettingsScreen() {
  const { back, user, deleteAccount, signOut } = useApp();
  const t = useT();
  const prefs = usePrefs();
  const soundOn = useSoundOn();
  const blocked = useBlocked();
  const [askDelete, setAskDelete] = useState(false);
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!user) return null;

  const version = Constants.expoConfig?.version ?? '1.0.0';
  const build = Constants.expoConfig?.android?.versionCode;

  function openPrivacy() {
    Linking.openURL(privacyUrl()).catch(() => Alert.alert('Could not open the page', privacyUrl()));
  }

  async function confirmDelete() {
    setBusy(true); setErr('');
    try { await deleteAccount(pw); setAskDelete(false); Alert.alert('Account deleted', 'Your account and its data have been removed.'); }
    catch (e) { setErr(errText(e instanceof Error ? e.message : undefined)); }
    finally { setBusy(false); }
  }

  return (
    <Screen scroll>
      <Header title={t('settings')} onBack={back} />

      <Label>{t('language').toUpperCase()}</Label>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {([['en', 'English'], ['hi', 'हिन्दी']] as const).map(([k, label]) => (
          <Pressable key={k} onPress={() => setPrefs({ lang: k })} accessibilityRole="button"
            style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1.5, borderColor: prefs.lang === k ? C.gold : C.line, backgroundColor: prefs.lang === k ? C.gold : C.card }}>
            <Text style={{ color: prefs.lang === k ? C.dark : C.text, fontWeight: '800', fontSize: 16 }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Card style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Ionicons name="text-outline" size={24} color={prefs.largeText ? C.gold : C.muted} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.text, fontWeight: '800', fontSize: 16 }}>{t('large_text')}</Text>
          <Text style={{ color: C.muted, fontSize: 13 }}>Also follows your phone's text size</Text>
        </View>
        <Switch value={prefs.largeText} onValueChange={v => setPrefs({ largeText: v })} trackColor={{ true: C.gold, false: C.line }} thumbColor="#ffffff" accessibilityLabel="Larger text switch" />
      </Card>

      <Label>SOUND</Label>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Ionicons name={soundOn ? 'volume-high' : 'volume-mute'} size={24} color={soundOn ? C.gold : C.muted} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.text, fontWeight: '800', fontSize: 16 }}>{t('sound')}</Text>
          <Text style={{ color: C.muted, fontSize: 13 }}>Wheel ticks, countdown, results</Text>
        </View>
        <Switch value={soundOn} onValueChange={setSoundOn} trackColor={{ true: C.gold, false: C.line }} thumbColor="#ffffff" accessibilityLabel="Sound switch" />
      </Card>

      <Label>BLOCKED PLAYERS</Label>
      {blocked.length === 0 ? (
        <Card><Text style={{ color: C.muted }}>No blocked players. Use the options button on a player row to mute them. Muting only hides their name on this phone.</Text></Card>
      ) : blocked.map(b => (
        <Card key={b.id} style={{ marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Ionicons name="volume-mute-outline" size={22} color={C.muted} />
          <Text style={{ flex: 1, color: C.text, fontWeight: '700', fontSize: 16 }} numberOfLines={1}>{b.name}</Text>
          <Pressable onPress={() => unblockPlayer(b.id)} hitSlop={8} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, borderWidth: 1.5, borderColor: C.line }}>
            <Text style={{ color: C.gold, fontWeight: '800' }}>Unblock</Text>
          </Pressable>
        </Card>
      ))}

      <Label>ABOUT</Label>
      <Pressable onPress={openPrivacy}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Ionicons name="shield-checkmark-outline" size={24} color={C.gold} />
          <Text style={{ flex: 1, color: C.text, fontWeight: '800', fontSize: 16 }}>{t('privacy')}</Text>
          <Ionicons name="open-outline" size={20} color={C.muted} />
        </Card>
      </Pressable>
      <Card style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Ionicons name="information-circle-outline" size={24} color={C.gold} />
        <Text style={{ flex: 1, color: C.text, fontWeight: '800', fontSize: 16 }}>{t('version')}</Text>
        <Text style={{ color: C.muted, fontWeight: '700' }}>{version}{build ? ` (${build})` : ''}</Text>
      </Card>
      <Text style={{ color: C.muted, fontSize: 13, marginTop: 8 }} numberOfLines={1}>Server: {getBase()}</Text>

      <Label>ACCOUNT</Label>
      <Btn icon="log-out-outline" label={user.guest ? t('sign_in') : t('logout')} variant="ghost" onPress={signOut} />
      {!user.guest && (
        <>
          <Btn icon="trash-outline" label={t('delete_account')} variant="danger" style={{ marginTop: 10 }} onPress={() => { setPw(''); setErr(''); setAskDelete(true); }} />
          <Text style={{ color: C.muted, fontSize: 13, marginTop: 8 }}>Removes your account, sign-ins, profile picture and certificates. This cannot be undone.</Text>
        </>
      )}

      <Modal visible={askDelete} transparent animationType="fade" onRequestClose={() => { if (!busy) setAskDelete(false); }}>
        <View style={{ flex: 1, backgroundColor: '#000b', justifyContent: 'center', padding: 24 }}>
          <View style={{ backgroundColor: C.bg2, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: C.red }}>
            <Text style={{ color: C.text, fontSize: 18, fontWeight: '800' }}>Delete your account?</Text>
            <Text style={{ color: C.muted, marginTop: 6, marginBottom: 12 }}>This is permanent. Enter your password to confirm.</Text>
            <Field placeholder="Password" value={pw} onChangeText={setPw} secureTextEntry autoCapitalize="none" autoCorrect={false} autoFocus />
            {!!err && <Text style={{ color: C.red, marginTop: 10, fontWeight: '700' }}>{err}</Text>}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <Btn label="Cancel" variant="ghost" onPress={() => setAskDelete(false)} disabled={busy} style={{ flex: 1 }} />
              <Btn label="Delete" variant="danger" onPress={confirmDelete} loading={busy} disabled={!pw} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
