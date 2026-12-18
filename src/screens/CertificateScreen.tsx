import React, { useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, useWindowDimensions, View } from 'react-native';
import { Text } from '../components/Text';
import { shareImage } from '../share';
import { getBase } from '../api';
import { StateBox } from '../components/States';
import { Btn, Header, Screen } from '../components/ui';
import { useApp } from '../state';
import { C } from '../theme';

const RATIO = 1600 / 1066;

export default function CertificateScreen() {
  const { back, route } = useApp();
  const [attempt, setAttempt] = useState(0);
  const url = getBase() + (route.params?.path as string) + (attempt ? `?retry=${attempt}` : '');
  const { width, height } = useWindowDimensions();
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState(false);
  const w = width - 32;

  async function share() {
    setBusy(true);
    await shareImage(url, 'gyan26-certificate.png', 'Share your Gyan 26 certificate');
    setBusy(false);
  }

  return (
    <Screen>
      <Header title="Your Certificate" onBack={back} />
      {failed ? (
        <StateBox tone="error" icon="image-outline" title="Certificate could not load" text="Check your internet connection and try again."
          action="Retry" onAction={() => { setFailed(false); setLoaded(false); setAttempt(n => n + 1); }} />
      ) : (
        <>
          <Pressable onPress={() => setFull(true)} style={{ alignSelf: 'center', width: w, height: w / RATIO, backgroundColor: C.bg2, borderRadius: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
            <Image source={{ uri: url }} style={{ width: w, height: w / RATIO }} resizeMode="contain" onLoad={() => setLoaded(true)} onError={() => setFailed(true)} />
            {!loaded && <ActivityIndicator color={C.gold} style={{ position: 'absolute' }} />}
          </Pressable>
          <Text style={{ color: C.muted, textAlign: 'center', marginTop: 10 }}>Tap the certificate to view it full screen</Text>
        </>
      )}
      <View style={{ flex: 1 }} />
      <Btn icon="share-social-outline" label="SHARE / SAVE" onPress={share} loading={busy} disabled={!loaded || failed} />
      <Btn label="Back" variant="ghost" onPress={back} style={{ marginTop: 10 }} />

      <Modal visible={full} animationType="fade" onRequestClose={() => setFull(false)} statusBarTranslucent>
        <Pressable onPress={() => setFull(false)} style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}>
          {/* turned sideways so it fills a portrait screen */}
          <View style={{ width: height, height: width, transform: [{ rotate: '90deg' }] }}>
            <Image source={{ uri: url }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
          </View>
          <Text style={{ color: '#fff9', position: 'absolute', bottom: 20 }}>Tap to close</Text>
        </Pressable>
      </Modal>
    </Screen>
  );
}
