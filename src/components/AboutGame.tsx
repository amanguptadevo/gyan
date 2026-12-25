import React from 'react';
import { Image, Linking, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import { Card } from './ui';
import { C } from '../theme';

const PHONE = '9137800913';
const EMAIL = 'tnsharma0302@gmail.com';

// The classic Gyan 26 chart: A = 1 ... Z = 26. (In a match the server shuffles the numbers each round.)
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const valueOf = (ch: string) => ch.charCodeAt(0) - 64;
const COLS = 6;

const heading = { color: C.gold, fontSize: 17, fontWeight: '900' as const, marginBottom: 6 };
const body = { color: C.text, fontSize: 15, lineHeight: 22 };

function Chart() {
  const blanks = (COLS - (LETTERS.length % COLS)) % COLS;
  const cell = { width: `${100 / COLS}%` as const, borderRightWidth: 1, borderBottomWidth: 1, borderColor: C.line };
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: 1, borderLeftWidth: 1, borderColor: C.line, marginTop: 12 }}>
      {LETTERS.map(ch => (
        <View key={ch} accessible accessibilityLabel={`${ch} equals ${valueOf(ch)}`} style={[cell, { alignItems: 'center', paddingVertical: 6 }]}>
          <Text style={{ color: C.text, fontSize: 20, fontWeight: '800' }}>{ch}</Text>
          <Text style={{ color: C.gold, fontSize: 13, fontWeight: '700' }}>{valueOf(ch)}</Text>
        </View>
      ))}
      {Array.from({ length: blanks }, (_, i) => <View key={i} style={cell} />)}
    </View>
  );
}

function Example({ word, note }: { word: string; note?: string }) {
  const letters = word.split('');
  const total = letters.reduce((sum, ch) => sum + valueOf(ch), 0);
  return (
    <View style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 10, marginTop: 10 }}>
      <Text style={body}>
        <Text style={{ fontWeight: '900' }}>{word}</Text> = {letters.map(ch => `${ch} (${valueOf(ch)})`).join(' + ')}
      </Text>
      <Text style={{ color: C.gold, fontSize: 24, fontWeight: '900' }}>= {total}</Text>
      {note && <Text style={{ color: C.muted, fontSize: 14, lineHeight: 20 }}>{note}</Text>}
    </View>
  );
}

function Contact({ icon, label, url }: { icon: 'call-outline' | 'mail-outline'; label: string; url: string }) {
  return (
    <Pressable accessibilityRole="link" onPress={() => Linking.openURL(url).catch(() => {})}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
      <Ionicons name={icon} size={20} color={C.gold} />
      <Text style={body}>{label}</Text>
    </Pressable>
  );
}

export default function AboutGame() {
  return (
    <>
      <View style={{ alignItems: 'center', marginBottom: 16 }}>
        <Text style={{ color: C.gold, fontSize: 36, fontWeight: '900' }}>GYAN-26</Text>
        <Text style={{ color: C.text, fontSize: 19, fontWeight: '800', textAlign: 'center' }}>A to Z Sampoorna Game</Text>
        <Text style={{ color: C.muted, fontSize: 15, textAlign: 'center' }}>Word Power & Brain Game Like Chess</Text>
        <Text style={{ color: C.muted, fontSize: 14, textAlign: 'center', marginTop: 8 }}>
          Learn, play and discover. Improve your memory and vocabulary.
        </Text>
      </View>

      <Card style={{ marginBottom: 10 }}>
        <Text style={heading}>A to Z letter values</Text>
        <Text style={body}>Each letter has a number, from A = 1 to Z = 26. In a match, these numbers are shuffled every round.</Text>
        <Chart />
      </Card>

      <Card style={{ marginBottom: 10 }}>
        <Text style={heading}>Examples</Text>
        <Example word="GOD" note="26 is Sampoorna, which means complete or perfect." />
        <Example word="HAT" />
      </Card>

      <Card style={{ marginBottom: 20 }}>
        <Text style={heading}>Creator</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Image source={require('../../assets/creator.png')} accessibilityLabel="Das Tribhuwan Nath Sharma"
            style={{ width: 92, height: 92, borderRadius: 46, borderWidth: 2, borderColor: C.gold }} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.text, fontSize: 17, fontWeight: '800' }}>Das Tribhuwan Nath Sharma</Text>
            <Text style={{ color: C.text, fontSize: 15 }}>दास त्रिभुवन नाथ शर्मा</Text>
            <Text style={{ color: C.muted, fontSize: 14, lineHeight: 20 }}>Advocate & Notary, Government of India</Text>
          </View>
        </View>
        <View style={{ borderTopWidth: 1, borderColor: C.line, marginTop: 12, paddingTop: 4 }}>
          <Contact icon="call-outline" label={PHONE} url={`tel:${PHONE}`} />
          <Contact icon="mail-outline" label={EMAIL} url={`mailto:${EMAIL}`} />
        </View>
      </Card>
    </>
  );
}
