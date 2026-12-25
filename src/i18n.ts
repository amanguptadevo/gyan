import { getPrefs, usePrefs } from './prefs';

// English and Hindi labels for the main buttons and titles. Anything without a Hindi text shows the English one.
const HI = {
  single: 'अकेले खेलें', multi: 'मल्टीप्लेयर', leaderboard: 'लीडरबोर्ड', how_to: 'कैसे खेलें', rules: 'नियम', settings: 'सेटिंग्स',
  back: 'वापस', cancel: 'रद्द करें', send: 'भेजें', retry: 'फिर कोशिश करें', home: 'होम पर जाएं',
  create_room: 'रूम बनाएं', quick_join: 'तुरंत जुड़ें', join: 'जुड़ें', start: 'शुरू करें', ready_cancel: 'तैयार (रद्द करने के लिए दबाएं)', leave_room: 'रूम छोड़ें', share_room: 'रूम लिंक भेजें',
  submit: 'शब्द भेजें', rematch: 'फिर से खेलें', share_result: 'नतीजा शेयर करें', view_cert: 'प्रमाणपत्र देखें', game_over: 'खेल खत्म',
  login: 'लॉगिन', create_account: 'खाता बनाएं', guest: 'गेस्ट के रूप में जारी रखें', play_as_guest: 'गेस्ट के रूप में खेलें',
  logout: 'लॉग आउट', sign_in: 'साइन इन', delete_account: 'मेरा खाता हटाएं',
  language: 'भाषा', large_text: 'बड़े अक्षर', sound: 'आवाज़ और वाइब्रेशन', privacy: 'प्राइवेसी पॉलिसी', version: 'ऐप वर्ज़न',
  your_score: 'आपका स्कोर', round: 'राउंड', players: 'खिलाड़ी', live_rooms: 'लाइव रूम', room_id: 'रूम आईडी',
  single_sub: 'अकेले खेलें और प्रमाणपत्र पाएं', multi_sub: 'लाइव रूम में जुड़ें या अपना बनाएं', leader_sub: 'टॉप खिलाड़ी देखें',
  react_good_game: 'अच्छा खेल!', react_nice_word: 'बढ़िया शब्द!', react_oops: 'अरे!', react_so_close: 'बस थोड़ा सा चूके!', react_well_played: 'शानदार खेल!',
  submitted_count: '{n} में से {m} ने भेजा', play_again_prompt: 'इन्हीं खिलाड़ियों के साथ फिर खेलें?',
} as const;
type Key = keyof typeof HI;

const EN: Record<Key, string> = {
  single: 'Single Player', multi: 'Multiplayer', leaderboard: 'Leaderboard', how_to: 'How to play', rules: 'Rules', settings: 'Settings',
  back: 'Back', cancel: 'Cancel', send: 'Send', retry: 'Retry', home: 'Back to Home',
  create_room: 'CREATE ROOM', quick_join: 'QUICK JOIN', join: 'JOIN', start: 'START', ready_cancel: 'READY  (tap to cancel)', leave_room: 'Leave room', share_room: 'Share room link',
  submit: 'SUBMIT WORD', rematch: 'REMATCH', share_result: 'SHARE RESULT CARD', view_cert: 'VIEW CERTIFICATE', game_over: 'Game Over',
  login: 'Login', create_account: 'Create account', guest: 'CONTINUE AS GUEST', play_as_guest: 'Play as guest',
  logout: 'Log out', sign_in: 'Sign in', delete_account: 'Delete my account',
  language: 'Language', large_text: 'Larger text', sound: 'Sound and vibration', privacy: 'Privacy policy', version: 'App version',
  your_score: 'YOUR SCORE', round: 'Round', players: 'PLAYERS', live_rooms: 'LIVE ROOMS', room_id: 'ROOM ID',
  single_sub: 'Play alone and earn a certificate', multi_sub: 'Join a live room or create your own', leader_sub: 'See the top players',
  react_good_game: 'Good game!', react_nice_word: 'Nice word!', react_oops: 'Oops!', react_so_close: 'So close!', react_well_played: 'Well played!',
  submitted_count: '{m} of {n} submitted', play_again_prompt: 'Play again with the same players?',
};

export type TKey = Key;
const fill = (s: string, v?: Record<string, string | number>) => (v ? s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? '')) : s);
const make = (lang: 'en' | 'hi') => (k: Key, v?: Record<string, string | number>) => fill(lang === 'hi' ? HI[k] : EN[k], v);

// In components: const t = useT();  t('start')
export const useT = () => make(usePrefs().lang);
export const tNow = (k: Key, v?: Record<string, string | number>) => make(getPrefs().lang)(k, v);
