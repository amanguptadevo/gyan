import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, BackHandler, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { io, Socket } from 'socket.io-client';
import { api, errText, getAuthed, getBase, loadBase, Session } from './api';
import { report, setMonitoringUser } from './monitoring';
import { isBlocked } from './blocked';
import type { Feedback, FinalEvent, Reaction, RoomState, RoundResultEvent, SpinEvent, User } from './types';

export type RouteName = 'home' | 'single' | 'multi' | 'create' | 'room' | 'certificate' | 'leaderboard' | 'howto' | 'rules' | 'settings' | 'history';
export interface Route { name: RouteName; params?: any }

interface Ctx {
  authedGet: <T>(path: string) => Promise<T>;    // GET with the player's login; renews the login once if it has expired
  ready: boolean;
  user: User | null;
  signIn: (s: Session) => Promise<void>;
  signOut: () => Promise<void>;
  route: Route;
  go: (name: RouteName, params?: any) => void;
  back: () => void;
  socket: Socket | null;
  connected: boolean;
  offline: boolean;              // socket down for more than a moment: show the Reconnecting banner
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
  rematch: () => Promise<void>;
  confirmLeave: () => void;
  deleteAccount: (password: string) => Promise<void>;
  reactions: Reaction[];         // recent quick reactions from other players (newest last)
  react: (key: string) => Promise<void>;
}

// gyan26://join/CODE (app link) or https://server/join/CODE (shared link) -> room ID
export function parseJoinLink(url: string | null | undefined): string | null {
  const m = /(?:^gyan26:\/\/|^https?:\/\/[^/]+\/)join\/([A-Za-z0-9-]{3,20})/i.exec(url || '');
  return m ? m[1].toUpperCase() : null;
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
  const [offline, setOffline] = useState(false);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [spin, setSpin] = useState<SpinEvent | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [result, setResult] = useState<RoundResultEvent | null>(null);
  const [final, setFinal] = useState<FinalEvent | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [serverOffset, setServerOffset] = useState(0);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const reactId = useRef(0);
  const [pendingJoin, setPendingJoin] = useState<string | null>(null);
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
            catch (e) {
              const m = e instanceof Error ? e.message : '';
              if (m === 'unauthorized' || m === 'banned') {
                await AsyncStorage.removeItem('gyan.session'); s = null as unknown as Session;
                if (m === 'banned') Alert.alert('Account suspended', errText('banned'));
              }
            }
          }
          if (s) { sessRef.current = s; setToken(s.token); setUser(s.user); }
        }
      } catch { /* ignore a corrupt save */ }
      setReady(true);
    })();
  }, []);

  useEffect(() => { setMonitoringUser(user?.id ?? null); }, [user?.id]);

  const clearGame = useCallback(() => {
    setReactions([]); setRoom(null); setSpin(null); setCountdown(null); setResult(null); setFinal(null); setFeedback(null);
  }, []);

  // ONE refresh at a time. A refresh token works once, so two refreshes at the same moment (the socket and a screen)
  // made the second one fail and signed the player out for no reason.
  const refreshing = useRef<Promise<Session> | null>(null);
  const refreshSession = useCallback((): Promise<Session> => {
    if (!refreshing.current) {
      const rt = sessRef.current?.refreshToken;
      if (!rt) return Promise.reject(new Error('unauthorized'));
      refreshing.current = api.refresh(rt)
        .then(async n => { sessRef.current = n; await AsyncStorage.setItem('gyan.session', JSON.stringify(n)).catch(() => {}); return n; })
        .finally(() => { refreshing.current = null; });
    }
    return refreshing.current;
  }, []);

  const authedGet = useCallback(async <T,>(path: string): Promise<T> => {
    const s = sessRef.current; if (!s) throw new Error('unauthorized');
    try { return await getAuthed<T>(path, s.token); }
    catch (e) {
      if (!(e instanceof Error) || e.message !== 'unauthorized' || !s.refreshToken) throw e;
      const n = await refreshSession();          // (no setToken here: a new token would rebuild the socket and drop the room)
      return getAuthed<T>(path, n.token);
    }
  }, [refreshSession]);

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

  // Show the banner only if the socket stays down for a moment (avoids a flash at start-up).
  useEffect(() => {
    if (!token || connected) { setOffline(false); return; }
    const t = setTimeout(() => setOffline(true), 1200);
    return () => clearTimeout(t);
  }, [token, connected]);

  // ---- one socket for the whole signed-in session ----
  useEffect(() => {
    if (!token) return;
    const s = io(getBase(), { auth: cb => cb({ token: sessRef.current?.token ?? token }), transports: ['websocket'], reconnectionDelay: 1000, reconnectionDelayMax: 5000 });
    sockRef.current = s; setSocket(s);
    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));
    s.on('connect_error', async e => {
      if (e.message === 'banned') {                    // suspended account: stop reconnecting and go back to the login screen
        s.disconnect();
        await signOut();
        Alert.alert('Account suspended', errText('banned'));
        return;
      }
      if (e.message !== 'unauthorized') return;
      const rt = sessRef.current?.refreshToken;      // access token expired: swap it, then reconnect
      if (!rt) return signOut();
      try { await refreshSession(); s.connect(); }
      catch (err) {
        const m = err instanceof Error ? err.message : '';
        if (m === 'unauthorized') signOut();
        else if (m === 'banned') { s.disconnect(); await signOut(); Alert.alert('Account suspended', errText('banned')); }
      }
    });
    // the server dropped the room because of an internal error: tell the player and go home
    s.on('game:error', (d: { message?: string }) => {
      const byAdmin = d?.message === 'closed_by_admin';
      if (!byAdmin) report(new Error('game:error ' + (d?.message ?? 'unknown')), { room: roomRef.current?.code, phase: roomRef.current?.phase });
      leaving.current = true;
      clearGame(); setStack([{ name: 'home' }]);
      leaving.current = false;
      if (byAdmin) Alert.alert('Room closed', 'This room was closed by a Gyan 26 administrator.');
      else Alert.alert('The game stopped', 'Something went wrong on our side and the game was closed. Please start a new one.');
    });
    // a warning sent from the admin panel (shown only if the player is online at that moment)
    s.on('admin:warning', (d: { message?: string }) => Alert.alert('Message from the Gyan 26 team', d?.message || 'Please follow the game rules.'));
    s.on('room:update', (r: RoomState) => {
      if (leaving.current) return;
      setServerOffset(r.serverNow - Date.now());
      if (r.phase === 'lobby') { setResult(null); setFinal(null); setSpin(null); setFeedback(null); setCountdown(null); }   // new lobby (e.g. after a rematch): forget the last match
      setRoom(r);
    });
    s.on('room:reaction', (d: { playerId: string; name: string; key: string }) => {
      if (isBlocked(d.playerId)) return;                       // muted players are not shown
      const id = ++reactId.current;
      setReactions(l => [...l.slice(-3), { id, playerId: d.playerId, name: d.name, key: d.key }]);
      setTimeout(() => setReactions(l => l.filter(x => x.id !== id)), 4000);
    });
    s.on('game:countdown', (d: { n: number }) => setCountdown(d.n));
    s.on('game:go', () => setCountdown(0));
    s.on('round:spin', (d: SpinEvent) => { setCountdown(null); setResult(null); setFeedback(null); setSpin(d); });
    s.on('round:result', (d: RoundResultEvent) => setResult(d));
    s.on('game:final', (d: FinalEvent) => setFinal(d));
    return () => { s.removeAllListeners(); s.close(); sockRef.current = null; setSocket(null); setConnected(false); };
  }, [token, signOut, clearGame, refreshSession]);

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

  const react = useCallback(async (key: string) => { await send('room:react', { key }); }, [send]);

  const rematch = useCallback(async () => { await send('room:rematch'); }, [send]);

  // Delete my account: needs the password. The server removes the account, so we also forget the local login.
  const deleteAccount = useCallback(async (password: string) => {
    const u = user; if (!u || u.guest) throw new Error('not_allowed');
    await api.deleteAccount(u.email || u.name, password);
    await signOut();
  }, [user, signOut]);

  // ---- room links: gyan26://join/CODE ----
  useEffect(() => {
    const take = (url: string | null | undefined) => { const c = parseJoinLink(url); if (c) setPendingJoin(c); };
    Linking.getInitialURL().then(take).catch(() => {});
    const sub = Linking.addEventListener('url', e => take(e.url));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!pendingJoin || !user || !connected) return;      // wait until signed in and online
    const code = pendingJoin; setPendingJoin(null);
    const cur = roomRef.current;
    if (cur && cur.code === code) { openRoom(); return; }
    if (cur && cur.phase !== 'final') { Alert.alert('You are already in a game', 'Leave it first to join another room.'); return; }
    send('room:join', { code }).then(() => openRoom()).catch(e => {
      const m = e instanceof Error ? e.message : '';
      if (m === 'wrong_code') setStack([{ name: 'home' }, { name: 'multi', params: { ask: code } }]);   // locked room: ask for the room code
      else Alert.alert('Cannot join', errText(m));
    });
  }, [pendingJoin, user, connected, send, openRoom]);

  // ---- first launch: show How to play once ----
  const helpChecked = useRef(false);
  useEffect(() => {
    if (!user || helpChecked.current) return;
    helpChecked.current = true;
    AsyncStorage.getItem('gyan.seenHelp').then(v => { if (!v) setStack(s => [...s, { name: 'howto', params: { first: true } }]); }).catch(() => {});
  }, [user]);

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

  // One stable object: screens re-render only when something they use really changed (it used to be a new object on every render).
  const ctx = useMemo(() => ({ authedGet, ready, user, signIn, signOut, route, go, back, socket, connected, offline, send, room, spin, countdown, result, final, feedback, setFeedback, serverOffset, openRoom, leaveRoom, rematch, confirmLeave, deleteAccount, reactions, react }), [ authedGet, ready, user, signIn, signOut, route, go, back, socket, connected, offline, send, room, spin, countdown, result, final, feedback, setFeedback, serverOffset, openRoom, leaveRoom, rematch, confirmLeave, deleteAccount, reactions, react ]);   // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <AppCtx.Provider value={ctx}>
      {children}
    </AppCtx.Provider>
  );
}
