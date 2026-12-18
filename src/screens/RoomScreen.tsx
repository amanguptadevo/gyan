import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { StateBox } from '../components/States';
import { Screen } from '../components/ui';
import { useApp } from '../state';
import { C } from '../theme';
import FinalView from './FinalView';
import GameView from './GameView';
import LobbyView from './LobbyView';

// One screen for the whole life of a room; it switches on the server's phase.
export default function RoomScreen() {
  const { room, connected, socket } = useApp();
  if (!room) return (
    <Screen>
      {connected
        ? <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color={C.gold} size="large" /></View>
        : <StateBox tone="error" icon="cloud-offline-outline" title="Connection lost" text="We will put you back in your room as soon as you are online." action="Retry" onAction={() => socket?.connect()} />}
    </Screen>
  );
  if (room.phase === 'lobby') return <LobbyView />;
  if (room.phase === 'final') return <FinalView />;
  return <GameView />;
}
