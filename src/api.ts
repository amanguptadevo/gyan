import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LeaderRow, PracticeCheck, PracticeRound, User } from './types';

// Set EXPO_PUBLIC_SERVER_URL when building (see README). The player can also change it on the sign-in screen.
export const DEFAULT_URL = (process.env.EXPO_PUBLIC_SERVER_URL || 'http://10.0.2.2:3000').replace(/\/+$/, '');
let base = DEFAULT_URL;
export const getBase = () => base;

export function normalizeUrl(u: string) {
  let x = u.trim().replace(/\/+$/, '');
  if (x && !/^https?:\/\//i.test(x)) x = 'http://' + x;
  return x;
}
export async function loadBase() {
  const saved = await AsyncStorage.getItem('gyan.url');
  if (saved) base = saved;
  return base;
}
export async function saveBase(u: string) {
  base = normalizeUrl(u) || DEFAULT_URL;
  await AsyncStorage.setItem('gyan.url', base);
  return base;
}

const MSG: Record<string, string> = {
  invalid_input: 'Check your details. Name: 3 to 20 letters or numbers. Valid email. Password: at least 8 characters.',
  name_taken: 'That name is already taken.',
  email_taken: 'An account with this email already exists.',
  wrong_credentials: 'Wrong name/email or password.',
  email_not_verified: 'Please verify your email. We sent you a new code.',
  otp_wrong: 'That code is not correct.',
  otp_expired: 'That code has expired. Ask for a new one.',
  otp_locked: 'Too many wrong tries. Ask for a new code.',
  otp_wait: 'Please wait a minute before asking for another code.',
  too_many_requests: 'Too many tries. Please wait a few minutes.',
  email_failed: 'We could not send the email right now. Please try again in a minute.',
  server_error: 'The server had a problem. Please try again in a moment.',
  uploads_unavailable: 'Picture upload is not available right now.',
  image_too_big: 'Image is too big (max 2 MB).',
  bad_image: 'Please choose a JPG, PNG or WebP image.',
  room_full: 'This room is full.',
  room_not_found: 'Room not found.',
  wrong_code: 'Wrong room code.',
  game_already_started: 'That game has already started.',
  already_in_game: 'You are already in a running game.',
  not_allowed: 'Not allowed right now.',
  round_not_active: 'This round is not active.',
  already_submitted: 'You already sent a word this round.',
  unauthorized: 'Please sign in again.',
  too_many_tries: 'Too many tries this round.',
  name_not_allowed: 'That name is not allowed. Please choose another.',
  banned: 'This account has been suspended.',
  network: 'Cannot reach the server. Check your internet and the server address.',
};
export const scorecardUrl = (matchId: string, playerId: string) => `${base}/api/scorecard/${encodeURIComponent(matchId)}/${encodeURIComponent(playerId)}.png`;
export const privacyUrl = () => `${base}/privacy`;
export const joinUrl = (code: string) => `${base}/join/${encodeURIComponent(code)}`;
export const errText = (code?: string) => MSG[code || ''] || 'Something went wrong. Please try again.';

async function request<T>(path: string, body?: unknown, authToken?: string): Promise<T> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 45000);   // free hosts take up to ~40 s to wake up after sleeping
  try {
    const res = await fetch(base + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', ...(authToken ? { authorization: 'Bearer ' + authToken } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctl.signal,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(json.error || 'error'), { email: json.email });
    return json as T;
  } catch (e) {
    if (e instanceof Error && e.message !== 'Aborted' && e.name !== 'AbortError' && !/Network request failed/i.test(e.message)) throw e;
    throw new Error('network');
  } finally {
    clearTimeout(timer);
  }
}

export interface Session { token: string; refreshToken?: string; user: User }
export interface Registered { needsVerification: true; email: string }
export const api = {
  register: (username: string, email: string, password: string) => request<Registered>('/api/auth/register', { username, email, password }),
  verifyEmail: (email: string, otp: string) => request<Session>('/api/auth/verify-email', { email, otp }),
  resendOtp: (email: string) => request<{ ok: true }>('/api/auth/resend-otp', { email }),
  login: (identifier: string, password: string) => request<Session>('/api/auth/login', { identifier, password }),
  refresh: (refreshToken: string) => request<Session>('/api/auth/refresh', { refreshToken }),
  logout: (refreshToken: string) => request<{ ok: true }>('/api/auth/logout', { refreshToken }).catch(() => undefined),
  forgot: (email: string) => request<{ ok: true }>('/api/auth/forgot-password', { email }),
  resetPassword: (email: string, otp: string, password: string) => request<{ ok: true }>('/api/auth/reset-password', { email, otp, password }),
  deleteAccount: (identifier: string, password: string) => request<{ ok: true }>('/api/auth/delete-account', { identifier, password }),
  guest: (name: string) => request<Session>('/api/auth/guest', { name }),
  leaderboard: () => request<LeaderRow[]>('/api/leaderboard'),
  practiceRound: () => request<PracticeRound>('/api/practice/round'),
  practiceCheck: (word: string, letter: string, values: Record<string, number>) => request<PracticeCheck>('/api/practice/check', { word, letter, values }),
};
