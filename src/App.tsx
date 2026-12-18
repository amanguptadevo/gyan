import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './state';
import { C } from './theme';
import AuthScreen from './screens/AuthScreen';
import CertificateScreen from './screens/CertificateScreen';
import CreateRoomScreen from './screens/CreateRoomScreen';
import HomeScreen from './screens/HomeScreen';
import LeaderboardScreen from './screens/LeaderboardScreen';
import MultiScreen from './screens/MultiScreen';
import RoomScreen from './screens/RoomScreen';
import SingleScreen from './screens/SingleScreen';

function Root() {
  const { ready, user, route } = useApp();
  if (!ready) return <View style={{ flex: 1, backgroundColor: C.bg, justifyContent: 'center' }}><ActivityIndicator color={C.gold} size="large" /></View>;
  if (!user) return <AuthScreen />;
  switch (route.name) {
    case 'single': return <SingleScreen />;
    case 'multi': return <MultiScreen />;
    case 'create': return <CreateRoomScreen />;
    case 'room': return <RoomScreen />;
    case 'certificate': return <CertificateScreen />;
    case 'leaderboard': return <LeaderboardScreen />;
    default: return <HomeScreen />;
  }
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AppProvider>
        <Root />
      </AppProvider>
    </SafeAreaProvider>
  );
}
