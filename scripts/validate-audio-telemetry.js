// Node smoke-test for the soranix.audio.v1 DSP state machine using a mock AnalyserNode.
// Run: node scripts\validate-audio-telemetry.js
const fs = require('fs');
const path = require('path');

global.window = global;
eval(fs.readFileSync(path.join(__dirname, '..', 'audio-telemetry.js'), 'utf8'));

function mockAnalyser() {
  return {
    frequencyBinCount: 1024,
    fftSize: 2048,
    context: { sampleRate: 48000 },
    frequency: new Uint8Array(1024),
    waveform: new Uint8Array(2048).fill(128),
    getByteFrequencyData(out) { out.set(this.frequency); },
    getByteTimeDomainData(out) { out.set(this.waveform); },
  };
}
function step(t, frames, fn) {
  for (let i = 0; i < frames; i++) {
    fn(i);
    t.update(performance.now() + i * 16.67);
  }
}
function assert(ok, message) {
  if (!ok) throw new Error(message);
}

const analyser = mockAnalyser();
const telemetry = new window.SoranixAudioTelemetry(analyser, { source: 'test', sampleRate: 48000 });
step(telemetry, 50, () => {
  analyser.frequency.fill(0);
  for (let i = 3; i <= 11; i++) analyser.frequency[i] = 220;
  for (let i = 0; i < analyser.waveform.length; i++) analyser.waveform[i] = Math.round(128 + 70 * Math.sin(i / 8));
});
let frame = telemetry.update();
assert(frame.bands.bass > 0.55, `bass band isolation too low: ${frame.bands.bass}`);
assert(frame.bands.treble < 0.08, `treble leaked during bass test: ${frame.bands.treble}`);
assert(frame.energy_rms > 0.2, `rms envelope too low: ${frame.energy_rms}`);

step(telemetry, 70, () => {
  analyser.frequency.fill(0);
  for (let i = 256; i <= 683; i++) analyser.frequency[i] = 210;
});
frame = telemetry.update();
assert(frame.bands.treble > 0.45, `treble band isolation too low: ${frame.bands.treble}`);
assert(frame.bands.bass < 0.15, `bass failed to release: ${frame.bands.bass}`);

step(telemetry, 50, () => analyser.frequency.fill(0));
step(telemetry, 1, () => {
  for (let i = 1; i <= 21; i++) analyser.frequency[i] = 240;
});
frame = telemetry.update();
assert(frame.beat_impulse > 0.5, `spectral-flux onset did not trigger: ${frame.beat_impulse}`);

const wire = telemetry.telemetry(true);
assert(wire.schema_version === 'soranix.audio.v1', 'wrong schema version');
assert(wire.sample_rate_hz === 48000, 'wrong sample rate');
assert(typeof wire.spectrum_bins_u8_b64 === 'string' && wire.spectrum_bins_u8_b64.length > 100, 'missing spectrum payload');
assert(typeof wire.waveform_bins_u8_b64 === 'string' && wire.waveform_bins_u8_b64.length > 100, 'missing waveform payload');
for (const key of ['sub_bass', 'bass', 'low_mid', 'mid', 'high_mid', 'treble']) assert(key in wire.bands, 'missing band ' + key);
console.log('audio telemetry validation passed: band isolation, release dynamics, beat onset, and soranix.audio.v1 wire schema');
