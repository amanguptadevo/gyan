import React from 'react';
import { ActivityIndicator } from 'react-native';
import { Screen } from '../components/ui';
import { useApp } from '../state';
import { C } from '../theme';
import FinalView from './FinalView';
import GameView from './GameView';
import LobbyView from './LobbyView';

// One screen for the whole life of a room; it switches on the server's phase.
export default function RoomScreen() {
  const { room } = useApp();
  if (!room) return <Screen><ActivityIndicator color={C.gold} style={{ marginTop: 60 }} /></Screen>;
  if (room.phase === 'lobby') return <LobbyView />;
  if (room.phase === 'final') return <FinalView />;
  return <GameView />;
}
