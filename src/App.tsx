import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Baloo2_400Regular, Baloo2_500Medium, Baloo2_600SemiBold, Baloo2_700Bold, Baloo2_800ExtraBold } from '@expo-google-fonts/baloo-2';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import ConnectionBanner from './components/Banner';
import { initSound } from './sound';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './state';
import { C } from './theme';
import AuthScreen from './screens/AuthScreen';
import CertificateScreen from './screens/CertificateScreen';
import CreateRoomScreen from './screens/CreateRoomScreen';
import HomeScreen from './screens/HomeScreen';
import HowToScreen from './screens/HowToScreen';
import RulesScreen from './screens/RulesScreen';
import LeaderboardScreen from './screens/LeaderboardScreen';
import MultiScreen from './screens/MultiScreen';
import RoomScreen from './screens/RoomScreen';
import SettingsScreen from './screens/SettingsScreen';
import HistoryScreen from './screens/HistoryScreen';
import SingleScreen from './screens/SingleScreen';
import { initBlocked } from './blocked';
import { initPrefs } from './prefs';
import Transition from './components/Transition';
import { initMonitoring, wrapApp } from './monitoring';

initMonitoring();

SplashScreen.preventAutoHideAsync().catch(() => {});

function Screens() {
  const { user, route } = useApp();
  if (!user) return <AuthScreen />;
  return <Transition key={route.name}>{pick(route.name)}</Transition>;
}

function pick(name: string) {
  switch (name) {
    case 'single': return <SingleScreen />;
    case 'multi': return <MultiScreen />;
    case 'create': return <CreateRoomScreen />;
    case 'room': return <RoomScreen />;
    case 'certificate': return <CertificateScreen />;
    case 'leaderboard': return <LeaderboardScreen />;
    case 'howto': return <HowToScreen />;
    case 'rules': return <RulesScreen />;
    case 'settings': return <SettingsScreen />;
    case 'history': return <HistoryScreen />;
    default: return <HomeScreen />;
  }
}

function Root() {
  const { ready, user, offline } = useApp();
  if (!ready) return <View style={{ flex: 1, backgroundColor: C.bg, justifyContent: 'center' }}><ActivityIndicator color={C.gold} size="large" /></View>;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {user && offline && <ConnectionBanner />}
      <Screens />
    </View>
  );
}

function App() {
  const [fontsReady] = useFonts({ Baloo2_400Regular, Baloo2_500Medium, Baloo2_600SemiBold, Baloo2_700Bold, Baloo2_800ExtraBold, ...Ionicons.font });
  // Sound players are heavy to create, so they are prepared after the first screen is drawn, not before it.
  useEffect(() => { initBlocked(); initPrefs(); const h = setTimeout(initSound, 800); return () => clearTimeout(h); }, []);
  useEffect(() => { if (fontsReady) SplashScreen.hideAsync().catch(() => {}); }, [fontsReady]);
  if (!fontsReady) return null;     // the splash screen stays up until the font is loaded
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AppProvider>
        <Root />
      </AppProvider>
    </SafeAreaProvider>
  );
}

export default wrapApp(App);
