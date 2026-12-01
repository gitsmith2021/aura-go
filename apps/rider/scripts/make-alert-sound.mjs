// Generates the rider assignment alert: assets/sounds/assignment_alert.wav
//   node apps/rider/scripts/make-alert-sound.mjs
// Synthesised here (no third-party recording), so there is no outside licence — see assets/sounds/LICENSE.txt.
// Design: two-tone "ding-dong" bursts around 2–3 kHz, where small phone speakers are loudest, with a
// little 2nd/3rd harmonic so it stays audible at low volume. Exactly 2.0 s with a silent tail → loops cleanly.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 44100;
const SECONDS = 2.0;
const PEAK = 0.89;                       // just under full scale
const HIGH = 2794;                       // F7
const LOW = 2093;                        // C7
// [start s, length s, frequency] — three quick pairs, then ~0.35 s of silence before the loop restarts
const BURSTS = [
  [0.00, 0.20, HIGH], [0.24, 0.20, LOW],
  [0.55, 0.20, HIGH], [0.79, 0.20, LOW],
  [1.10, 0.20, HIGH], [1.34, 0.30, LOW],
];

const n = Math.round(RATE * SECONDS);
const samples = new Float64Array(n);
for (const [start, len, freq] of BURSTS) {
  const from = Math.round(start * RATE), count = Math.round(len * RATE);
  for (let i = 0; i < count && from + i < n; i++) {
    const t = i / RATE;
    const attack = Math.min(1, t / 0.006);                    // 6 ms fade-in: no click
    const release = Math.min(1, (len - t) / 0.03);            // 30 ms fade-out
    const body = Math.sin(2 * Math.PI * freq * t) + 0.35 * Math.sin(2 * Math.PI * 2 * freq * t) + 0.15 * Math.sin(2 * Math.PI * 3 * freq * t);
    samples[from + i] += body * attack * release;
  }
}
let max = 0;
for (const s of samples) max = Math.max(max, Math.abs(s));

const data = Buffer.alloc(n * 2);
for (let i = 0; i < n; i++) data.writeInt16LE(Math.round((samples[i] / max) * PEAK * 32767), i * 2);

const header = Buffer.alloc(44);
header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8);
header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);      // PCM
header.writeUInt16LE(1, 22); header.writeUInt32LE(RATE, 24);                               // mono
header.writeUInt32LE(RATE * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
header.write('data', 36); header.writeUInt32LE(data.length, 40);

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'sounds', 'assignment_alert.wav');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.concat([header, data]));
console.log(`wrote ${out} (${((44 + data.length) / 1024).toFixed(0)} KB, ${SECONDS}s)`);
