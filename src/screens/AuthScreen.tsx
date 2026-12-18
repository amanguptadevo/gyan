import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../components/Text';
import { api, errText, getBase, saveBase } from '../api';
import { Btn, Card, Field, Screen, TriBar } from '../components/ui';
import { useT } from '../i18n';
import { useApp } from '../state';
import { C } from '../theme';

type Mode = 'login' | 'register' | 'verify' | 'forgot' | 'reset';

export default function AuthScreen() {
  const { signIn } = useApp();
  const t = useT();
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');        // player name (register)
  const [email, setEmail] = useState('');
  const [login, setLogin] = useState('');      // email or player name (login)
  const [pw, setPw] = useState('');
  const [code, setCode] = useState('');
  const [guestName, setGuestName] = useState('');
  const [busy, setBusy] = useState<'auth' | 'guest' | null>(null);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [server, setServer] = useState(getBase());
  const [showServer, setShowServer] = useState(false);

  const go = (m: Mode) => { setMode(m); setErr(''); setInfo(''); setCode(''); };
  const msg = (e: unknown) => errText(e instanceof Error ? e.message : undefined);

  async function run(kind: 'auth' | 'guest') {
    setErr(''); setInfo(''); setBusy(kind);
    try {
      await saveBase(server);
      if (kind === 'guest') return await signIn(await api.guest(guestName));
      const mail = email.trim().toLowerCase();
      if (mode === 'login') {
        try { await signIn(await api.login(login.trim(), pw)); }
        catch (e) {
          if (e instanceof Error && e.message === 'email_not_verified') { setEmail((e as any).email || login.trim()); go('verify'); setInfo('We sent a 6-digit code to your email.'); }
          else throw e;
        }
      } else if (mode === 'register') {
        await api.register(name.trim(), mail, pw); go('verify'); setInfo('We sent a 6-digit code to ' + mail);
      } else if (mode === 'verify') {
        await signIn(await api.verifyEmail(mail, code.trim()));
      } else if (mode === 'forgot') {
        await api.forgot(mail); go('reset'); setInfo('If this email has an account, a code is on its way.');
      } else if (mode === 'reset') {
        await api.resetPassword(mail, code.trim(), pw); setPw(''); setLogin(mail); go('login'); setInfo('Password changed. Please log in.');
      }
    } catch (e) { setErr(msg(e)); } finally { setBusy(null); }
  }
  async function resend() {
    setErr(''); setInfo('');
    try { await (mode === 'reset' ? api.forgot(email.trim()) : api.resendOtp(email.trim())); setInfo('A new code was sent.'); } catch (e) { setErr(msg(e)); }
  }

  const titles: Record<Mode, string> = { login: 'LOGIN', register: 'CREATE ACCOUNT', verify: 'VERIFY EMAIL', forgot: 'SEND CODE', reset: 'CHANGE PASSWORD' };
  const ready = { login: !!login.trim() && !!pw, register: !!name.trim() && !!email.trim() && pw.length >= 8, verify: code.trim().length === 6,
    forgot: !!email.trim(), reset: code.trim().length === 6 && pw.length >= 8 }[mode];

  return (
    <Screen scroll>
      <View style={{ alignItems: 'center', marginTop: 24, marginBottom: 22 }}>
        <Text style={{ color: C.gold, fontSize: 52, fontWeight: '900', letterSpacing: 2 }}>GYAN 26</Text>
        <Text style={{ color: C.muted, fontSize: 15, marginTop: 4 }}>Spin the wheel. Make a word. Score big.</Text>
        <View style={{ width: 120, marginTop: 12 }}><TriBar /></View>
      </View>

      <Card>
        {(mode === 'login' || mode === 'register') && (
          <View style={{ flexDirection: 'row', marginBottom: 12, backgroundColor: C.bg2, borderRadius: 12, padding: 4 }}>
            {(['login', 'register'] as const).map(m => (
              <Pressable key={m} onPress={() => go(m)} style={{ flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center', backgroundColor: mode === m ? C.gold : 'transparent' }}>
                <Text style={{ color: mode === m ? C.dark : C.text, fontWeight: '800' }}>{m === 'login' ? t('login') : t('create_account')}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {mode === 'login' && <Field placeholder="Email or player name" value={login} onChangeText={setLogin} autoCapitalize="none" autoCorrect={false} />}
        {mode === 'register' && <Field placeholder="Player name" value={name} onChangeText={setName} autoCapitalize="none" autoCorrect={false} maxLength={20} />}
        {(mode === 'register' || mode === 'forgot' || mode === 'verify' || mode === 'reset') && (
          <Field placeholder="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" editable={mode !== 'verify' && mode !== 'reset'} style={{ marginTop: mode === 'register' ? 10 : 0 }} />
        )}
        {(mode === 'verify' || mode === 'reset') && <Field placeholder="6-digit code" value={code} onChangeText={t => setCode(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={6} style={{ marginTop: 10 }} />}
        {mode !== 'verify' && mode !== 'forgot' && (
          <Field placeholder={mode === 'reset' ? 'New password' : 'Password'} value={pw} onChangeText={setPw} secureTextEntry style={{ marginTop: 10 }} />
        )}
        {mode === 'register' && <Text style={{ color: C.muted, fontSize: 13, marginTop: 8 }}>Name: 3 to 20 letters or numbers. Password: at least 8 characters. We will email you a code to verify.</Text>}
        {!!info && <Text style={{ color: C.green, fontSize: 13, marginTop: 10, fontWeight: '700' }}>{info}</Text>}
        <Btn label={titles[mode]} onPress={() => run('auth')} loading={busy === 'auth'} disabled={!ready} style={{ marginTop: 14 }} />
        {(mode === 'verify' || mode === 'reset') && (
          <Pressable onPress={resend} style={{ alignItems: 'center', marginTop: 12 }}><Text style={{ color: C.gold, fontWeight: '700' }}>Send a new code</Text></Pressable>
        )}
        {mode === 'login' && <Pressable onPress={() => go('forgot')} style={{ alignItems: 'center', marginTop: 12 }}><Text style={{ color: C.muted, fontWeight: '700' }}>Forgot password?</Text></Pressable>}
        {mode !== 'login' && mode !== 'register' && <Pressable onPress={() => go('login')} style={{ alignItems: 'center', marginTop: 12 }}><Text style={{ color: C.muted, fontWeight: '700' }}>Back to login</Text></Pressable>}
      </Card>

      <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 16 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
        <Text style={{ color: C.muted, marginHorizontal: 12, fontWeight: '700' }}>OR</Text>
        <View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
      </View>

      <Card>
        <Text style={{ color: C.text, fontWeight: '800', fontSize: 16 }}>{t('play_as_guest')}</Text>
        <Text style={{ color: C.muted, fontSize: 13, marginTop: 4, marginBottom: 10 }}>No sign-up needed. Guests can play and get certificates, but are not on the leaderboard.</Text>
        <Field placeholder="Your name (optional)" value={guestName} onChangeText={setGuestName} maxLength={20} />
        <Btn label={t('guest')} variant="green" onPress={() => run('guest')} loading={busy === 'guest'} style={{ marginTop: 12 }} />
      </Card>

      {!!err && <Text style={{ color: C.red, textAlign: 'center', marginTop: 14, fontWeight: '700' }}>{err}</Text>}

      <Pressable onPress={() => setShowServer(v => !v)} style={{ marginTop: 22, alignItems: 'center' }}>
        <Text style={{ color: C.muted, fontSize: 13 }}>Server: {server}  ·  {showServer ? 'hide' : 'change'}</Text>
      </Pressable>
      {showServer && (
        <Field value={server} onChangeText={setServer} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={{ marginTop: 8 }} placeholder="https://your-server.com" />
      )}
    </Screen>
  );
}
