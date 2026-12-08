// Alert tone generator. The tone is made in code, so no audio file needs a
// licence: three soft beeps, about 1.5 seconds in total.
// toneSpec() describes it; the Web Audio player (audio.js) and renderTone()
// (used to make the bundled WAV fallback) both play from the same spec.

export var TONE = {
  beeps: [
    { start: 0.0, duration: 0.3, freq: 784 },   // G5
    { start: 0.45, duration: 0.3, freq: 784 },  // G5
    { start: 0.9, duration: 0.6, freq: 1047 },  // C6, a little longer
  ],
  attack: 0.015,
  harmonic: 0.18, // a touch of the octave for a rounder, softer sound
  peak: 0.6,
};

export var CLICK = {
  beeps: [{ start: 0, duration: 0.03, freq: 1600 }],
  attack: 0.002,
  harmonic: 0,
  peak: 0.35,
};

export function toneDuration(spec) {
  var s = spec || TONE;
  var end = 0;
  s.beeps.forEach(function (b) { end = Math.max(end, b.start + b.duration); });
  return end;
}

// Amplitude envelope at time t (seconds) inside a beep: quick attack, then
// an exponential-style fade to silence at the end of the beep.
export function envelope(t, duration, attack) {
  if (t < 0 || t > duration) return 0;
  if (t < attack) return t / attack;
  var x = (t - attack) / (duration - attack);
  return Math.pow(1 - x, 2.2);
}

// Render a spec to mono samples in [-1, 1].
export function renderTone(sampleRate, volume, spec) {
  var s = spec || TONE;
  var vol = volume == null ? 1 : Math.max(0, Math.min(1, volume));
  var total = Math.ceil(toneDuration(s) * sampleRate) + 1;
  var out = new Float32Array(total);
  s.beeps.forEach(function (b) {
    var from = Math.floor(b.start * sampleRate);
    var len = Math.ceil(b.duration * sampleRate);
    for (var i = 0; i < len && from + i < total; i++) {
      var t = i / sampleRate;
      var env = envelope(t, b.duration, s.attack);
      var w = Math.sin(2 * Math.PI * b.freq * t) + s.harmonic * Math.sin(4 * Math.PI * b.freq * t);
      out[from + i] += (w / (1 + s.harmonic)) * env * s.peak * vol;
    }
  });
  return out;
}

// 16-bit PCM mono WAV.
export function encodeWav(samples, sampleRate) {
  var n = samples.length;
  var buf = new ArrayBuffer(44 + n * 2);
  var v = new DataView(buf);
  function str(off, s) { for (var i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); }
  str(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, n * 2, true);
  for (var i = 0; i < n; i++) {
    var x = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return new Uint8Array(buf);
}
