import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Small settings saved on the phone: language (English / Hindi) and larger text.
export type Lang = 'en' | 'hi';
export interface Prefs { lang: Lang; largeText: boolean }
const KEY = 'gyan.prefs';
let prefs: Prefs = { lang: 'en', largeText: false };
const listeners = new Set<() => void>();

export async function initPrefs() {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(KEY)) || '{}');
    prefs = { lang: v.lang === 'hi' ? 'hi' : 'en', largeText: !!v.largeText };
  } catch { /* keep defaults */ }
  listeners.forEach(l => l());
}
export function setPrefs(p: Partial<Prefs>) {
  prefs = { ...prefs, ...p };
  AsyncStorage.setItem(KEY, JSON.stringify(prefs)).catch(() => {});
  listeners.forEach(l => l());
}
export const getPrefs = () => prefs;
export const usePrefs = () => useSyncExternalStore(cb => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => prefs);
