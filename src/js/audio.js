// Sound. The alert tone is generated with the Web Audio API from the spec
// in lib/tone.js. Chrome 70 blocks audio until a user gesture, so the
// AudioContext is created (or resumed) inside the first tap.
// If Web Audio is missing, a bundled WAV (made from the same spec by
// scripts/make-wav.mjs) plays through an <audio> element.
import { TONE, CLICK, toneDuration } from './lib/tone.js';

var Ctx = window.AudioContext || window.webkitAudioContext;
var ctx = null;
var fallback = null;
var repeatTimer = null;
var stopAt = 0;
var activeNodes = [];

export function unlockAudio() {
  if (Ctx) {
    try {
      if (!ctx) ctx = new Ctx();
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    } catch (e) {
      ctx = null;
    }
  } else if (!fallback && typeof Audio !== 'undefined') {
    fallback = new Audio('assets/timer.wav');
    fallback.preload = 'auto';
  }
}

// Unlock on the first tap anywhere.
export function installUnlock() {
  var once = function () {
    unlockAudio();
    document.removeEventListener('touchend', once, true);
    document.removeEventListener('click', once, true);
  };
  document.addEventListener('touchend', once, true);
  document.addEventListener('click', once, true);
}

function playSpec(spec, volume) {
  if (!ctx) return false;
  var t0 = ctx.currentTime + 0.02;
  var master = ctx.createGain();
  master.gain.value = Math.max(0, Math.min(1, volume));
  master.connect(ctx.destination);
  spec.beeps.forEach(function (b) {
    [1, 2].forEach(function (mult) {
      var level = mult === 1 ? 1 : spec.harmonic;
      if (!level) return;
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = b.freq * mult;
      var peak = (spec.peak * level) / (1 + spec.harmonic);
      g.gain.setValueAtTime(0.0001, t0 + b.start);
      g.gain.linearRampToValueAtTime(peak, t0 + b.start + spec.attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + b.start + b.duration);
      osc.connect(g);
      g.connect(master);
      osc.start(t0 + b.start);
      osc.stop(t0 + b.start + b.duration + 0.02);
      activeNodes.push(osc);
    });
  });
  setTimeout(function () {
    try { master.disconnect(); } catch (e) { /* already gone */ }
  }, (toneDuration(spec) + 0.2) * 1000);
  return true;
}

function playOnce(volume) {
  if (ctx && ctx.state === 'running') {
    playSpec(TONE, volume);
    return;
  }
  if (ctx && ctx.resume) ctx.resume();
  if (ctx) {
    playSpec(TONE, volume);
    return;
  }
  if (!fallback && typeof Audio !== 'undefined') fallback = new Audio('assets/timer.wav');
  if (fallback) {
    try {
      fallback.volume = Math.max(0, Math.min(1, volume));
      fallback.currentTime = 0;
      var p = fallback.play();
      if (p && p.catch) p.catch(function () { /* blocked until a tap */ });
    } catch (e) { /* ignore */ }
  }
}

// Play the alert tone, repeating every 3 seconds for up to a minute,
// until stopAlert() (the "Done" button).
export function startAlert(volume) {
  stopAlert();
  stopAt = Date.now() + 60000;
  playOnce(volume);
  repeatTimer = setInterval(function () {
    if (Date.now() > stopAt) { stopAlert(); return; }
    playOnce(volume);
  }, 3000);
}

export function stopAlert() {
  if (repeatTimer) clearInterval(repeatTimer);
  repeatTimer = null;
  activeNodes.forEach(function (osc) {
    try { osc.stop(); } catch (e) { /* already stopped */ }
  });
  activeNodes = [];
  if (fallback) {
    try { fallback.pause(); } catch (e) { /* ignore */ }
  }
}

export function playClick(volume) {
  if (!ctx || ctx.state !== 'running') return;
  playSpec(CLICK, volume * 0.6);
  activeNodes = activeNodes.slice(-12);
}
