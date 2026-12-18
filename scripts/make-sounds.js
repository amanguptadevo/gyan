// Generates the game sounds as small WAV files (pure synthesized tones, no copyrighted audio).
// Run: node scripts/make-sounds.js
const fs = require('fs'), path = require('path');
const RATE = 22050, OUT = path.join(__dirname, '..', 'assets', 'sounds');

// notes: [{ f: Hz or [from,to], d: seconds, at: start seconds, v: volume, wave: 'sine'|'square'|'tri' }]
function render(notes, tail = 0.05) {
  const total = Math.max(...notes.map(n => n.at + n.d)) + tail;
  const buf = new Float32Array(Math.ceil(total * RATE));
  for (const n of notes) {
    const start = Math.floor(n.at * RATE), len = Math.floor(n.d * RATE);
    const [f0, f1] = Array.isArray(n.f) ? n.f : [n.f, n.f];
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len, f = f0 + (f1 - f0) * t;
      phase += (2 * Math.PI * f) / RATE;
      const s = n.wave === 'square' ? Math.sign(Math.sin(phase)) * 0.6 : n.wave === 'tri' ? (2 / Math.PI) * Math.asin(Math.sin(phase)) : Math.sin(phase);
      const env = Math.min(1, i / (RATE * 0.004)) * Math.pow(1 - t, n.decay ?? 1.5);   // soft attack, smooth decay
      buf[start + i] += s * env * (n.v ?? 0.5);
    }
  }
  return buf;
}
function wav(buf) {
  const pcm = Buffer.alloc(buf.length * 2);
  buf.forEach((x, i) => pcm.writeInt16LE(Math.max(-1, Math.min(1, x)) * 32000, i * 2));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28);
  h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
const C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5, E6 = 1318.5;
const sounds = {
  tick: [{ f: [2400, 1500], d: 0.03, at: 0, v: 0.55, wave: 'square', decay: 3 }],
  beep: [{ f: 880, d: 0.14, at: 0, v: 0.55 }],
  go: [{ f: 660, d: 0.14, at: 0, v: 0.5 }, { f: 990, d: 0.14, at: 0.12, v: 0.5 }, { f: 1320, d: 0.32, at: 0.24, v: 0.55 }],
  correct: [{ f: C5, d: 0.12, at: 0, v: 0.5, wave: 'tri' }, { f: E5, d: 0.12, at: 0.09, v: 0.5, wave: 'tri' }, { f: G5, d: 0.26, at: 0.18, v: 0.55, wave: 'tri' }],
  wrong: [{ f: [220, 150], d: 0.34, at: 0, v: 0.5, wave: 'square', decay: 1 }],
  win: [C5, E5, G5, C6, G5, C6, E6].map((f, i) => ({ f, d: i === 6 ? 0.5 : 0.13, at: i * 0.11, v: 0.5, wave: 'tri' })),
  timer: [{ f: 1200, d: 0.07, at: 0, v: 0.6, wave: 'square', decay: 2 }],
};
fs.mkdirSync(OUT, { recursive: true });
for (const [name, notes] of Object.entries(sounds)) fs.writeFileSync(path.join(OUT, name + '.wav'), wav(render(notes)));
console.log('wrote', Object.keys(sounds).join(', '));
