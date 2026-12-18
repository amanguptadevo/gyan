import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Muted ("blocked") players are saved on this phone only. Nothing is sent to the server.
// A blocked player is shown as "Blocked player" in rooms and results.
const KEY = 'gyan.blocked';
export interface BlockedPlayer { id: string; name: string }   // name is remembered so the Settings list is readable

let list: BlockedPlayer[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());

export async function initBlocked() {
  try { const raw = await AsyncStorage.getItem(KEY); const v = raw ? JSON.parse(raw) : []; list = Array.isArray(v) ? v.filter(x => x && typeof x.id === 'string') : []; }
  catch { list = []; }
  emit();
}
const save = () => AsyncStorage.setItem(KEY, JSON.stringify(list)).catch(() => {});

export function blockPlayer(id: string, name: string) {
  if (list.some(b => b.id === id)) return;
  list = [...list, { id, name }]; save(); emit();
}
export function unblockPlayer(id: string) { list = list.filter(b => b.id !== id); save(); emit(); }
export function clearBlocked() { list = []; save(); emit(); }

export const isBlocked = (id: string) => list.some(b => b.id === id);
export const useBlocked = () => useSyncExternalStore(cb => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => list);

// Name to show for a player. Your own name is never hidden.
export function useDisplayName() {
  const blocked = useBlocked();
  return (id: string, name: string, selfId?: string) => (id !== selfId && blocked.some(b => b.id === id) ? 'Blocked player' : name);
}
