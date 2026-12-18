export interface User { id: string; name: string; guest: boolean; email?: string; avatarUrl?: string; emailVerified?: boolean }
export interface Player { id: string; name: string; guest: boolean; ready: boolean; connected: boolean; total: number; submitted: boolean }
export interface RoomState {
  code: string; name: string; mode: 'single' | 'multi';
  phase: 'lobby' | 'countdown' | 'spinning' | 'playing' | 'result' | 'final';
  settings: { rounds: number; seconds: number; level: string; maxPlayers: number };
  locked: boolean; host: string; round: number; letter: string | null;
  values: Record<string, number> | null; value: number | null;
  endsAt: number | null; serverNow: number; players: Player[];
}
export interface SpinEvent {
  round: number; totalRounds: number; letter: string; value: number;
  values: Record<string, number>; index: number; finalAngle: number; durationMs: number;
}
export interface RoundPlayerResult {
  playerId: string; name: string; ok: boolean; reason: string; word: string; points: number; total: number;
  breakdown: { ch: string; value: number }[];
}
export interface RoundResultEvent {
  round: number; letter: string; value: number; results: RoundPlayerResult[];
  ranking: { id: string; name: string; total: number; rank: number }[];
}
export interface Feedback { word: string; valid: boolean; reason: string; points: number; breakdown: { ch: string; value: number }[] }
export interface FinalEvent {
  matchId: string; mode: 'single' | 'multi';
  ranking: { id: string; name: string; total: number; rank: number; certificate: string | null }[];
}
export interface LiveRoom {
  code: string; name: string; level: string; rounds: number; seconds: number;
  players: number; maxPlayers: number; locked: boolean; status: 'waiting' | 'playing'; host: string;
}
export interface LeaderRow { id: string; name: string; games: number; wins: number; points: number }
