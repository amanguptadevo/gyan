import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Alert, BackHandler } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { io, Socket } from 'socket.io-client';
import { api, getBase, loadBase, Session } from './api';
import type { Feedback, FinalEvent, RoomState, RoundResultEvent, SpinEvent, User } from './types';

export type RouteName = 'home' | 'single' | 'multi' | 'create' | 'room' | 'certificate' | 'leaderboard';
export interface Route { name: RouteName; params?: any }

interface Ctx {
  ready: boolean;
  user: User | null;
  signIn: (s: Session) => Promise<void>;
  signOut: () => Promise<void>;
  route: Route;
  go: (name: RouteName, params?: any) => void;
  back: () => void;
  socket: Socket | null;
  connected: boolean;
  send: <T = any>(event: string, data?: unknown) => Promise<T>;
  room: RoomState | null;
  spin: SpinEvent | null;
  countdown: number | null;      // 3, 2, 1, then 0 = GO
  result: RoundResultEvent | null;
  final: FinalEvent | null;
  feedback: Feedback | null;
  setFeedback: (f: Feedback | null) => void;
  serverOffset: number;          // serverTime - deviceTime, so timers match on every phone
  openRoom: () => void;
  leaveRoom: () => Promise<void>;
  confirmLeave: () => void;
}

const AppCtx = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(AppCtx);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [stack, setStack] = useState<Route[]>([{ name: 'home' }]);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [spin, setSpin] = useState<SpinEvent | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [result, setResult] = useState<RoundResultEvent | null>(null);
  const [final, setFinal] = useState<FinalEvent | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [serverOffset, setServerOffset] = useState(0);
  const leaving = useRef(false);
  const stackRef = useRef(stack); stackRef.current = stack;
  const roomRef = useRef(room); roomRef.current = room;
  const sockRef = useRef<Socket | null>(null);
  const sessRef = useRef<Session | null>(null);

  // ---- restore the saved session ----
  useEffect(() => {
    (async () => {
      await loadBase();
      try {
        const raw = await AsyncStorage.getItem('gyan.session');
        if (raw) {
          let s: Session = JSON.parse(raw);
          if (s.refreshToken) {                       // short-lived access token: get a fresh pair on every launch
            try { s = await api.refresh(s.refreshToken); await AsyncStorage.setItem('gyan.session', JSON.stringify(s)); }
            catch (e) { if (e instanceof Error && e.message === 'unauthorized') { await AsyncStorage.removeItem('gyan.session'); s = null as unknown as Session; } }
          }
          if (s) { sessRef.current = s; setToken(s.token); setUser(s.user); }
        }
      } catch { /* ignore a corrupt save */ }
      setReady(true);
    })();
  }, []);

  const clearGame = useCallback(() => {
    setRoom(null); setSpin(null); setCountdown(null); setResult(null); setFinal(null); setFeedback(null);
  }, []);

  const signIn = useCallback(async (s: Session) => {
    await AsyncStorage.setItem('gyan.session', JSON.stringify(s)); sessRef.current = s;
    clearGame(); setStack([{ name: 'home' }]); setToken(s.token); setUser(s.user);
  }, [clearGame]);

  const signOut = useCallback(async () => {
    const rt = sessRef.current?.refreshToken; sessRef.current = null;
    if (rt) api.logout(rt);
    await AsyncStorage.removeItem('gyan.session');
    clearGame(); setToken(null); setUser(null); setStack([{ name: 'home' }]);
  }, [clearGame]);

  // ---- one socket for the whole signed-in session ----
  useEffect(() => {
    if (!token) return;
    const s = io(getBase(), { auth: cb => cb({ token: sessRef.current?.token ?? token }), transports: ['websocket'], reconnectionDelay: 1000, reconnectionDelayMax: 5000 });
    sockRef.current = s; setSocket(s);
    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));
    s.on('connect_error', async e => {
      if (e.message !== 'unauthorized') return;
      const rt = sessRef.current?.refreshToken;      // access token expired: swap it, then reconnect
      if (!rt) return signOut();
      try { const n = await api.refresh(rt); sessRef.current = n; await AsyncStorage.setItem('gyan.session', JSON.stringify(n)); s.connect(); }
      catch (err) { if (err instanceof Error && err.message === 'unauthorized') signOut(); }
    });
    s.on('room:update', (r: RoomState) => {
      if (leaving.current) return;
      setServerOffset(r.serverNow - Date.now());
      setRoom(r);
    });
    s.on('game:countdown', (d: { n: number }) => setCountdown(d.n));
    s.on('game:go', () => setCountdown(0));
    s.on('round:spin', (d: SpinEvent) => { setCountdown(null); setResult(null); setFeedback(null); setSpin(d); });
    s.on('round:result', (d: RoundResultEvent) => setResult(d));
    s.on('game:final', (d: FinalEvent) => setFinal(d));
    return () => { s.removeAllListeners(); s.close(); sockRef.current = null; setSocket(null); setConnected(false); };
  }, [token, signOut]);

  const send = useCallback(<T,>(event: string, data?: unknown) => new Promise<T>((resolve, reject) => {
    const s = sockRef.current;
    if (!s || !s.connected) return reject(new Error('network'));
    s.timeout(8000).emit(event, data ?? {}, (err: unknown, res: any) => {
      if (err) return reject(new Error('network'));
      if (res && res.ok === false) return reject(new Error(res.error));
      resolve(res as T);
    });
  }), []);

  // ---- tiny navigation stack ----
  const go = useCallback((name: RouteName, params?: any) => setStack(s => [...s, { name, params }]), []);
  const back = useCallback(() => setStack(s => (s.length > 1 ? s.slice(0, -1) : s)), []);
  const route = stack[stack.length - 1];

  // Entering a game screen: the room screen replaces whatever is on top.
  const openRoom = useCallback(() => {
    leaving.current = false;
    setStack(s => (s[s.length - 1].name === 'room' ? s : [{ name: 'home' }, { name: 'room' }]));
  }, []);

  // After a reconnect the server puts us back in our live room: show it.
  useEffect(() => {
    if (room && room.phase !== 'final' && route.name !== 'room' && !leaving.current) openRoom();
  }, [room, route.name, openRoom]);

  const leaveRoom = useCallback(async () => {
    leaving.current = true;
    try { await send('room:leave'); } catch { /* server also drops us on disconnect */ }
    clearGame(); setStack([{ name: 'home' }]);
    leaving.current = false;
  }, [send, clearGame]);

  const confirmLeave = useCallback(() => {
    const r = roomRef.current;
    if (!r || r.phase === 'final' || r.phase === 'lobby') { leaveRoom(); return; }
    Alert.alert('Leave the game?', 'You will lose your place in this match.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => { leaveRoom(); } },
    ]);
  }, [leaveRoom]);

  // Android back button
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const st = stackRef.current; const top = st[st.length - 1];
      if (top.name === 'room') { confirmLeave(); return true; }
      if (st.length > 1) { back(); return true; }
      return false;   // on Home: let Android close the app
    });
    return () => sub.remove();
  }, [back, confirmLeave]);

  return (
    <AppCtx.Provider value={{ ready, user, signIn, signOut, route, go, back, socket, connected, send, room, spin, countdown, result, final, feedback, setFeedback, serverOffset, openRoom, leaveRoom, confirmLeave }}>
      {children}
    </AppCtx.Provider>
  );
}
