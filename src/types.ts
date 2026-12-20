export interface User { id: string; name: string; guest: boolean; email?: string; avatarUrl?: string; emailVerified?: boolean }
export interface Player { id: string; name: string; guest: boolean; ready: boolean; connected: boolean; total: number; submitted: boolean }
export interface RoomState {
  code: string; name: string; mode: 'single' | 'multi';
  phase: 'lobby' | 'countdown' | 'spinning' | 'playing' | 'result' | 'final';
  settings: { rounds: number; seconds: number; level: string; maxPlayers: number };
  locked: boolean; host: string; round: number; letter: string | null;
  values: Record<string, number> | null; value: number | null;
  endsAt: number | null; serverNow: number; players: Player[];
  rematch?: { by: string[]; endsAt: number | null } | null;     // final phase: who wants to play again, and until when
}
export interface Reaction { id: number; playerId: string; name: string; key: string }
export interface SpinEvent {
  round: number; totalRounds: number; letter: string; value: number;
  values: Record<string, number>; index: number; finalAngle: number; durationMs: number;
}
export interface RoundPlayerResult {
  playerId: string; name: string; ok: boolean; reason: string; word: string; points: number; total: number;
  breakdown: { ch: string; value: number }[];
  auto?: boolean;                       // the typed word was submitted for the player (time ended or phone dropped)
  letter?: string; minLen?: number; maxLen?: number | null;
}
export interface BestWord { word: string; points: number }
export interface RoundResultEvent {
  round: number; letter: string; value: number; results: RoundPlayerResult[];
  best: BestWord | null;
  ranking: { id: string; name: string; total: number; rank: number }[];
}
export interface Feedback { word: string; valid: boolean; reason: string; points: number; breakdown: { ch: string; value: number }[] }
export interface FinalEvent {
  matchId: string; mode: 'single' | 'multi';
  ranking: { id: string; name: string; total: number; rank: number; certificate: string | null; left?: boolean }[];
}
export interface LiveRoom {
  code: string; name: string; level: string; rounds: number; seconds: number;
  players: number; maxPlayers: number; locked: boolean; status: 'waiting' | 'playing'; host: string;
}
export interface LeaderRow { id: string; name: string; games: number; wins: number; points: number }
export interface WordCheck { valid: boolean; reason: string; word: string; points: number; letter: string; minLen: number; maxLen: number | null }
export interface SubmitReply extends WordCheck { locked: boolean; breakdown: { ch: string; value: number }[] }
export interface PracticeRound { letter: string; value: number; values: Record<string, number>; index: number; finalAngle: number; durationMs: number }
export interface PracticeCheck { valid: boolean; reason: string; word: string; points: number; breakdown: { ch: string; value: number }[]; letter: string; minLen: number; maxLen: number | null; best: BestWord | null }
