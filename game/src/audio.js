// audio.js — all sound is synthesised with WebAudio: prop engine, wind rush,
// ring chimes, cargo whistle, stall warning and a gentle four-chord pad loop.

export function createAudioEngine() {
  return {
    ctx: null, master: null, engineOsc: null, engineGain: null,
    windGain: null, windFilter: null, musicTimer: 0, chordIndex: 0, muted: false,
  };
}

export function ensureAudioStarted(audio) {
  if (audio.ctx) { if (audio.ctx.state === 'suspended') audio.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const ctx = new AC();
  audio.ctx = ctx;
  audio.master = ctx.createGain();
  audio.master.gain.value = audio.muted ? 0 : 0.55;
  audio.master.connect(ctx.destination);

  // Engine: two detuned saws through a low-pass, pitch follows throttle.
  audio.engineOsc = ctx.createOscillator();
  audio.engineOsc.type = 'sawtooth';
  audio.engineOsc.frequency.value = 82;
  const engineSub = ctx.createOscillator();
  engineSub.type = 'triangle';
  engineSub.frequency.value = 41;
  const engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass'; engineFilter.frequency.value = 620;
  audio.engineGain = ctx.createGain(); audio.engineGain.gain.value = 0.0;
  audio.engineOsc.connect(engineFilter); engineSub.connect(engineFilter);
  engineFilter.connect(audio.engineGain); audio.engineGain.connect(audio.master);
  audio.engineOsc.start(); engineSub.start();
  audio.engineSub = engineSub;

  // Wind: looped noise buffer, loudness follows airspeed.
  const noiseLength = ctx.sampleRate * 2;
  const noiseBuffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseLength; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer; noise.loop = true;
  audio.windFilter = ctx.createBiquadFilter();
  audio.windFilter.type = 'bandpass'; audio.windFilter.frequency.value = 700; audio.windFilter.Q.value = 0.6;
  audio.windGain = ctx.createGain(); audio.windGain.gain.value = 0.0;
  noise.connect(audio.windFilter); audio.windFilter.connect(audio.windGain);
  audio.windGain.connect(audio.master);
  noise.start();
}

export function updateEngineAndWind(audio, plane, flying) {
  if (!audio.ctx) return;
  const t = audio.ctx.currentTime;
  const rpm = 58 + plane.throttle * 96 + (plane.boost ? 34 : 0);
  audio.engineOsc.frequency.setTargetAtTime(rpm, t, 0.09);
  audio.engineSub.frequency.setTargetAtTime(rpm / 2, t, 0.09);
  audio.engineGain.gain.setTargetAtTime(flying ? 0.045 + plane.throttle * 0.05 : 0.012, t, 0.15);
  const windLevel = flying ? Math.max(0, (plane.speedKt - 80) / 220) * 0.11 : 0;
  audio.windGain.gain.setTargetAtTime(windLevel, t, 0.2);
  audio.windFilter.frequency.setTargetAtTime(420 + plane.speedKt * 3.4, t, 0.2);
}

function tone(audio, freq, startOffset, duration, type = 'sine', volume = 0.16) {
  if (!audio.ctx) return;
  const ctx = audio.ctx, t0 = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type; osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(volume, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain); gain.connect(audio.master);
  osc.start(t0); osc.stop(t0 + duration + 0.05);
}

export function playRingChime(audio, centred) {
  const notes = centred ? [880, 1174.7, 1568, 2093] : [784, 1046.5, 1318.5];
  notes.forEach((f, i) => tone(audio, f, i * 0.07, 0.55, 'sine', 0.15));
}
export function playCargoWhistle(audio) {
  if (!audio.ctx) return;
  const ctx = audio.ctx, t0 = ctx.currentTime;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(1450, t0);
  osc.frequency.exponentialRampToValueAtTime(520, t0 + 0.85);
  gain.gain.setValueAtTime(0.07, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.9);
  osc.connect(gain); gain.connect(audio.master);
  osc.start(t0); osc.stop(t0 + 0.95);
}
export function playSuccessFanfare(audio) { [523.3, 659.3, 784, 1046.5].forEach((f, i) => tone(audio, f, i * 0.11, 0.8, 'triangle', 0.17)); }
export function playStallWarning(audio) { tone(audio, 1180, 0, 0.16, 'square', 0.045); tone(audio, 1180, 0.2, 0.16, 'square', 0.045); }
export function playThud(audio) { tone(audio, 68, 0, 0.5, 'sine', 0.4); tone(audio, 120, 0.02, 0.3, 'triangle', 0.2); }
export function playClick(audio) { tone(audio, 660, 0, 0.08, 'triangle', 0.08); }

const PAD_CHORDS = [
  [261.6, 329.6, 392.0], [220.0, 261.6, 329.6],
  [174.6, 220.0, 261.6], [196.0, 246.9, 392.0],
];
export function updateMusicPad(audio, dt, flying) {
  if (!audio.ctx || !flying) return;
  audio.musicTimer -= dt;
  if (audio.musicTimer > 0) return;
  audio.musicTimer = 3.6;
  const chord = PAD_CHORDS[audio.chordIndex % PAD_CHORDS.length];
  audio.chordIndex++;
  for (const freq of chord) tone(audio, freq, 0, 3.9, 'triangle', 0.028);
  tone(audio, chord[0] * 2, 1.8, 1.6, 'sine', 0.02);
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.master) audio.master.gain.value = muted ? 0 : 0.55;
}
