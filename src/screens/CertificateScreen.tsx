import React, { useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { getBase } from '../api';
import { Btn, Header, Screen } from '../components/ui';
import { useApp } from '../state';
import { C } from '../theme';

const RATIO = 1600 / 1066;

export default function CertificateScreen() {
  const { back, route } = useApp();
  const url = getBase() + (route.params?.path as string);
  const { width, height } = useWindowDimensions();
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState(false);
  const w = width - 32;

  async function share() {
    setBusy(true);
    try {
      const target = new File(Paths.cache, 'gyan26-certificate.png');
      if (target.exists) target.delete();
      const file = await File.downloadFileAsync(url, target);
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'image/png', dialogTitle: 'Share your Gyan 26 certificate' });
      else Alert.alert('Sharing is not available on this device');
    } catch { Alert.alert('Could not download the certificate', 'Check your internet and try again.'); }
    finally { setBusy(false); }
  }

  return (
    <Screen>
      <Header title="Your Certificate" onBack={back} />
      <Pressable onPress={() => setFull(true)} style={{ alignSelf: 'center', width: w, height: w / RATIO, backgroundColor: C.bg2, borderRadius: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        <Image source={{ uri: url }} style={{ width: w, height: w / RATIO }} resizeMode="contain" onLoad={() => setLoaded(true)} onError={() => setFailed(true)} />
        {!loaded && !failed && <ActivityIndicator color={C.gold} style={{ position: 'absolute' }} />}
        {failed && <Text style={{ color: C.red, position: 'absolute' }}>Could not load the certificate</Text>}
      </Pressable>
      <Text style={{ color: C.muted, textAlign: 'center', marginTop: 10 }}>Tap the certificate to view it full screen</Text>
      <View style={{ flex: 1 }} />
      <Btn label="SHARE / SAVE" onPress={share} loading={busy} disabled={!loaded} />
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
