import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Haptics from 'expo-haptics';

// All sounds are generated tones (scripts/make-sounds.js): no copyrighted audio.
const FILES = {
  tick: require('../assets/sounds/tick.wav'),
  beep: require('../assets/sounds/beep.wav'),
  go: require('../assets/sounds/go.wav'),
  correct: require('../assets/sounds/correct.wav'),
  wrong: require('../assets/sounds/wrong.wav'),
  win: require('../assets/sounds/win.wav'),
  timer: require('../assets/sounds/timer.wav'),
};
export type SoundName = keyof typeof FILES;

const KEY = 'gyan.sound';
let on = true;
const listeners = new Set<() => void>();
const players: Partial<Record<SoundName, AudioPlayer>> = {};

function getPlayer(n: SoundName): AudioPlayer | null {
  try { return (players[n] ??= createAudioPlayer(FILES[n])); } catch { return null; }
}

// Call once when the app starts: loads the saved switch and prepares the players.
export async function initSound() {
  try { on = (await AsyncStorage.getItem(KEY)) !== 'off'; } catch { /* keep default */ }
  listeners.forEach(l => l());
  try { await setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false }); } catch { /* ignore */ }
  (Object.keys(FILES) as SoundName[]).forEach(getPlayer);
}

export const isSoundOn = () => on;
export function setSoundOn(v: boolean) {
  on = v; AsyncStorage.setItem(KEY, v ? 'on' : 'off').catch(() => {});
  listeners.forEach(l => l());
}
export const useSoundOn = () => useSyncExternalStore(cb => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => on);

export function play(n: SoundName) {
  if (!on) return;
  const p = getPlayer(n); if (!p) return;
  try { p.seekTo(0).catch(() => {}); p.play(); } catch { /* sound is never worth a crash */ }
}

// Vibration follows the same switch as sound.
export const buzz = {
  tick: () => { if (on) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); },
  key: () => { if (on) Haptics.selectionAsync().catch(() => {}); },
  success: () => { if (on) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); },
  error: () => { if (on) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {}); },
  heavy: () => { if (on) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {}); },
};
