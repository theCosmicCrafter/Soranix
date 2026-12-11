/* Soranix audio telemetry (soranix.audio.v1)
   Turns Web Audio analyser frames into the canonical band, envelope, beat and mood signals
   consumed by the mini visualizer, MilkDrop, and the WebGL2 shader core. */
(() => {
'use strict';

const BANDS = [
  ['sub_bass', 1, 3, 0.70, 0.20],
  ['bass', 3, 11, 0.65, 0.18],
  ['low_mid', 11, 21, 0.45, 0.15],
  ['mid', 21, 85, 0.40, 0.14],
  ['high_mid', 85, 256, 0.55, 0.22],
  ['treble', 256, 683, 0.60, 0.25],
];
const clamp01 = v => Math.max(0, Math.min(1, v));
const median = xs => {
  if (!xs.length) return 0;
  const a = xs.slice().sort((x, y) => x - y), m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};
const alphaAtRate = (alpha, dt) => 1 - Math.pow(1 - alpha, Math.max(0.1, dt * 60));

function bytesToBase64(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 512) {
    const chunk = bytes.subarray(i, Math.min(bytes.length, i + 512));
    out += String.fromCharCode.apply(null, Array.from(chunk));
  }
  if (typeof btoa === 'function') return btoa(out);
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  return '';
}

class SoranixAudioTelemetry {
  constructor(analyser, options = {}) {
    if (!analyser) throw new Error('SoranixAudioTelemetry needs an AnalyserNode');
    this.analyser = analyser;
    this.source = options.source || 'system_loopback';
    this.sampleRate = options.sampleRate || analyser.context?.sampleRate || 48000;
    this.freq = new Uint8Array(analyser.frequencyBinCount);
    this.time = new Uint8Array(analyser.fftSize);
    this.norm = new Float32Array(analyser.frequencyBinCount);
    this.prevNorm = new Float32Array(analyser.frequencyBinCount);
    this.bands = Object.fromEntries(BANDS.map(([name]) => [name, 0]));
    this.energy = 0;
    this.mood = 0;
    this.beat = 0;
    this.bpm = 0;
    this.fluxHistory = [];
    this.onsetIntervals = [];
    this.lastBeatAt = -Infinity;
    this.lastUpdateAt = 0;
    this.lastFrameAt = 0;
    this.frame = null;
  }

  update(nowMs = performance.now()) {
    const dt = Math.max(0.004, Math.min(0.1, this.lastFrameAt ? (nowMs - this.lastFrameAt) / 1000 : 1 / 60));
    this.lastFrameAt = nowMs;
    this.analyser.getByteFrequencyData(this.freq);
    this.analyser.getByteTimeDomainData(this.time);

    let rmsAcc = 0;
    for (let i = 0; i < this.time.length; i++) {
      const v = (this.time[i] - 128) / 128;
      rmsAcc += v * v;
    }
    const rms = clamp01(Math.sqrt(rmsAcc / this.time.length) * 2.4);
    const energyAlpha = alphaAtRate(rms > this.energy ? 0.68 : 0.20, dt);
    this.energy += (rms - this.energy) * energyAlpha;

    for (let i = 0; i < this.norm.length; i++) this.norm[i] = this.freq[i] / 255;
    for (const [name, first, last, attack, release] of BANDS) {
      let sum = 0, count = 0;
      for (let i = first; i <= Math.min(last, this.norm.length - 1); i++) { sum += this.norm[i]; count++; }
      const target = clamp01((count ? sum / count : 0) * 1.28);
      const current = this.bands[name];
      const alpha = alphaAtRate(target > current ? attack : release, dt);
      this.bands[name] = clamp01(current + (target - current) * alpha);
    }

    let flux = 0;
    for (let i = 1; i <= Math.min(21, this.norm.length - 1); i++) flux += Math.max(0, this.norm[i] - this.prevNorm[i]);
    const mean = this.fluxHistory.length ? this.fluxHistory.reduce((a, b) => a + b, 0) / this.fluxHistory.length : 0;
    const variance = this.fluxHistory.length ? this.fluxHistory.reduce((a, b) => a + (b - mean) * (b - mean), 0) / this.fluxHistory.length : 0;
    const threshold = mean + 1.45 * Math.sqrt(variance);
    const refractoryOpen = nowMs - this.lastBeatAt >= 140;
    const onset = refractoryOpen && this.fluxHistory.length >= 8 && flux > threshold && flux > 0.018;
    this.fluxHistory.push(flux);
    if (this.fluxHistory.length > 43) this.fluxHistory.shift();
    this.prevNorm.set(this.norm);

    this.beat *= Math.exp(-12 * dt);
    if (onset) {
      if (Number.isFinite(this.lastBeatAt) && this.lastBeatAt > 0) {
        const interval = (nowMs - this.lastBeatAt) / 1000;
        let bpm = 60 / Math.max(0.2, interval);
        while (bpm < 60) bpm *= 2;
        while (bpm > 180) bpm /= 2;
        if (bpm >= 60 && bpm <= 180) {
          this.onsetIntervals.push(bpm);
          if (this.onsetIntervals.length > 8) this.onsetIntervals.shift();
          this.bpm = median(this.onsetIntervals);
        }
      }
      this.lastBeatAt = nowMs;
      this.beat = 1;
    }

    const moodTarget = clamp01((this.bands.bass * 0.36) + (this.bands.mid * 0.26) + (this.energy * 0.38));
    this.mood += (moodTarget - this.mood) * (1 - Math.exp(-dt / 3.5));
    this.lastUpdateAt = nowMs;

    this.frame = {
      bands: { ...this.bands },
      energy_rms: clamp01(this.energy),
      mood_slow: clamp01(this.mood),
      beat_impulse: clamp01(this.beat),
      bpm_estimate: this.bpm || null,
      frequency: this.freq,
      waveform: this.time,
      normalized_frequency: this.norm,
      dt,
    };
    return this.frame;
  }

  spectrum1024() {
    const out = new Uint8Array(1024);
    const n = Math.min(1024, this.freq.length);
    out.set(this.freq.subarray(0, n));
    return out;
  }

  waveform1024() {
    const out = new Uint8Array(1024);
    if (!this.time.length) return out;
    for (let i = 0; i < 1024; i++) out[i] = this.time[Math.floor(i / 1024 * this.time.length)];
    return out;
  }

  telemetry(includeSpectrum = true) {
    const frame = this.frame || this.update();
    const message = {
      schema_version: 'soranix.audio.v1',
      timestamp_ms: Date.now(),
      source: this.source,
      sample_rate_hz: Math.round(this.sampleRate),
      bands: { ...frame.bands },
      energy_rms: frame.energy_rms,
      mood_slow: frame.mood_slow,
      beat_impulse: frame.beat_impulse,
      bpm_estimate: frame.bpm_estimate,
    };
    if (includeSpectrum) {
      message.spectrum_bins_u8_b64 = bytesToBase64(this.spectrum1024());
      message.waveform_bins_u8_b64 = bytesToBase64(this.waveform1024());
    }
    return message;
  }
}

window.SoranixAudioTelemetry = SoranixAudioTelemetry;
window.SORANIX_AUDIO_BANDS = BANDS.map(([name, first, last, attack, release]) => ({ name, first, last, attack, release }));
})();
