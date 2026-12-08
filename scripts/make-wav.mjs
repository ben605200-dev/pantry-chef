// Renders the timer alert tone to src/assets/timer.wav. The app plays this
// file through an <audio> element only when the Web Audio API is missing.
import { writeFileSync, mkdirSync } from 'node:fs';
import { renderTone, encodeWav } from '../src/js/lib/tone.js';

const RATE = 22050;
const out = new URL('../src/assets/timer.wav', import.meta.url);
mkdirSync(new URL('../src/assets/', import.meta.url), { recursive: true });
const wav = encodeWav(renderTone(RATE, 1), RATE);
writeFileSync(out, wav);
console.log('Wrote src/assets/timer.wav (' + wav.length + ' bytes)');
