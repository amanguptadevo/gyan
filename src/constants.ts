// Mirrors the server's level rules (server/src/engine.js LEVELS and rooms.js option lists).
export type LevelKey = 'junior' | 'school' | 'college' | 'phd';

export const LEVELS: { key: LevelKey; label: string; hint: string; bonus: number }[] = [
  { key: 'junior', label: 'Junior', hint: '2 to 5 letters, +30 s', bonus: 30 },
  { key: 'school', label: 'School', hint: '3 to 8 letters', bonus: 0 },
  { key: 'college', label: 'College', hint: '4 to 14 letters, -10 s', bonus: -10 },
  { key: 'phd', label: 'PhD', hint: '5+ letters, -15 s', bonus: -15 },
];
export const LEVEL_LEN: Record<string, [number, number]> = {
  junior: [2, 5], school: [3, 8], college: [4, 14], phd: [5, 99],
};
export const levelLabel = (k: string) => LEVELS.find(l => l.key === k)?.label ?? k;

// Quick reactions (the server only accepts these keys). Texts are in i18n.ts as react_<key>.
export const REACTION_KEYS = ['good_game', 'nice_word', 'oops', 'so_close', 'well_played'] as const;

export const ROUNDS = [5, 10, 15, 20];
export const SECONDS = [30, 45, 60, 90];
export const MAX_PLAYERS = 10;

export const effectiveSeconds = (level: string, secs: number) =>
  Math.max(15, secs + (LEVELS.find(l => l.key === level)?.bonus ?? 0));

export const REASON: Record<string, string> = {
  empty: 'No word sent',
  letters_only: 'Use letters only',
  missing_letter: 'Word must contain the spun letter',
  too_short: 'Word is too short for this level',
  too_long: 'Word is too long for this level',
  duplicate: 'You already used this word',
  not_in_dictionary: 'Not a valid English word',
  no_submission: 'No word sent',
  too_many_tries: 'Too many tries this round',
};

// Live message shown under the word while typing (rejected words and dictionary checks).
export const liveMessage = (reason: string, letter: string, minLen: number, maxLen: number | null): string => {
  switch (reason) {
    case 'missing_letter': return `Word must contain ${letter}`;
    case 'too_short': return `Needs ${minLen}+ letters at this level`;
    case 'too_long': return `Max ${maxLen ?? 99} letters at this level`;
    case 'not_in_dictionary': return 'Not in the dictionary';
    case 'duplicate': return 'You already used this word';
    case 'letters_only': return 'Use letters only';
    case 'too_many_tries': return 'Too many tries this round';
    default: return REASON[reason] ?? 'Not accepted';
  }
};
