import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Avatar, Btn, Card, Screen, TriBar } from '../components/ui';
import { useApp } from '../state';
import { C } from '../theme';

function Tile({ emoji, title, sub, color, onPress }: { emoji: string; title: string; sub: string; color: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
      <View style={{ backgroundColor: color, borderRadius: 22, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Text style={{ fontSize: 40 }}>{emoji}</Text>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.dark, fontSize: 22, fontWeight: '900' }}>{title}</Text>
          <Text style={{ color: C.dark, opacity: 0.75, fontWeight: '600', marginTop: 2 }}>{sub}</Text>
        </View>
        <Text style={{ color: C.dark, fontSize: 30, fontWeight: '900' }}>›</Text>
      </View>
    </Pressable>
  );
}

export default function HomeScreen() {
  const { user, go, signOut, connected } = useApp();
  const [help, setHelp] = useState(false);
  if (!user) return null;

  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={user.name} size={46} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.text, fontSize: 18, fontWeight: '800' }} numberOfLines={1}>{user.name}</Text>
          <Text style={{ color: user.guest ? C.orange : C.green, fontSize: 12, fontWeight: '700' }}>
            {user.guest ? 'GUEST' : 'PLAYER'}  ·  {connected ? 'online' : 'connecting...'}
          </Text>
        </View>
        <Pressable onPress={signOut} hitSlop={10} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: C.card }}>
          <Text style={{ color: C.muted, fontWeight: '700' }}>{user.guest ? 'Sign in' : 'Logout'}</Text>
        </Pressable>
      </View>

      <View style={{ alignItems: 'center', marginVertical: 22 }}>
        <Text style={{ color: C.gold, fontSize: 46, fontWeight: '900', letterSpacing: 2 }}>GYAN 26</Text>
        <View style={{ width: 110, marginTop: 8 }}><TriBar /></View>
      </View>

      <View style={{ gap: 14 }}>
        <Tile emoji="🎯" title="Single Player" sub="Play alone and earn a certificate" color={C.gold} onPress={() => go('single')} />
        <Tile emoji="👥" title="Multiplayer" sub="Join a live room or create your own" color={C.orange} onPress={() => go('multi')} />
        <Tile emoji="🏆" title="Leaderboard" sub="See the top players" color="#7fb6ff" onPress={() => go('leaderboard')} />
      </View>

      {user.guest && (
        <Card style={{ marginTop: 18 }}>
          <Text style={{ color: C.text, fontWeight: '700' }}>Playing as a guest</Text>
          <Text style={{ color: C.muted, marginTop: 4, fontSize: 13 }}>Create an account to appear on the leaderboard.</Text>
        </Card>
      )}

      <Btn label="How to play" variant="ghost" onPress={() => setHelp(true)} style={{ marginTop: 18 }} />

      <Modal visible={help} transparent animationType="slide" onRequestClose={() => setHelp(false)}>
        <View style={{ flex: 1, backgroundColor: '#000a', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: C.bg2, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '80%' }}>
            <Text style={{ color: C.gold, fontSize: 22, fontWeight: '900', marginBottom: 10 }}>How to play</Text>
            <ScrollView>
              {[
                '1. The wheel spins and stops on a letter. Every letter has a number from 1 to 26, and the numbers change every round.',
                '2. Make an English word that contains the spun letter. One word per round, before the timer ends.',
                '3. Your points are the sum of the numbers of every letter in your word. Repeated letters count every time.',
                '4. After all rounds the highest total wins. In multiplayer, places 1, 2 and 3 get a certificate. A single player also gets one.',
              ].map(t => <Text key={t} style={{ color: C.text, fontSize: 16, lineHeight: 23, marginBottom: 10 }}>{t}</Text>)}
            </ScrollView>
            <Btn label="GOT IT" onPress={() => setHelp(false)} />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
