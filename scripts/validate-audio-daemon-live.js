#!/usr/bin/env node
/* Validates the Rust WASAPI daemon against a real Windows audio endpoint.
   Usage: node scripts/validate-audio-daemon-live.js [--duration 10] [--rate 60] [--fft-size 2048] [--expect-audio] [--binary path] [--no-build] [--dry-run] [--json]
   For the production stress gate use --duration 1800 --expect-audio while music is playing. */
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const argValue = (name, fallback = null) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const has = name => process.argv.includes(name);
const asJson = has('--json');
const config = {
  duration: Number(argValue('--duration', '10')),
  rate: Number(argValue('--rate', '60')),
  fftSize: Number(argValue('--fft-size', '2048')),
  expectAudio: has('--expect-audio'),
  binary: argValue('--binary', ''),
  build: !has('--no-build'),
  dryRun: has('--dry-run'),
};
const emit = (event, fields = {}, level = 'info') => {
  const line = { event, level, timestamp_ms: Date.now(), ...fields };
  if (asJson) console.log(JSON.stringify(line));
  else console.log(`[${level}] ${event}${fields.error ? ': ' + fields.error : ''}`);
};
const fail = (error, extra = {}) => {
  emit('validation_failed', { error, ...extra }, 'error');
  process.exit(1);
};
if (!(config.duration >= 2 && config.duration <= 3600)) fail('duration must be between 2 and 3600 seconds');
if (!(config.rate >= 30 && config.rate <= 120)) fail('rate must be between 30 and 120 Hz');
if (!(config.fftSize >= 1024 && config.fftSize <= 16384) || (config.fftSize & (config.fftSize - 1))) fail('fft-size must be a power of two between 1024 and 16384');
if (process.platform !== 'win32' && !config.dryRun) fail('live WASAPI validation requires Windows');

const exeName = process.platform === 'win32' ? 'soranix-audio-daemon.exe' : 'soranix-audio-daemon';
const releaseBinary = path.join(ROOT, 'audio-daemon', 'target', 'release', exeName);
const candidates = [
  path.join(ROOT, 'audio-daemon', exeName),
  releaseBinary,
  path.join(ROOT, 'audio-daemon', 'target', 'debug', exeName),
];
let binary = '';
if (config.binary) {
  if (!fs.existsSync(config.binary)) fail('explicit binary does not exist', { binary: config.binary });
  binary = config.binary;
} else if (config.build) {
  emit('daemon_build_started', { profile: 'release' });
  const build = spawnSync('cargo', ['build', '--release', '--manifest-path', path.join(ROOT, 'audio-daemon', 'Cargo.toml')], { encoding: 'utf8' });
  if (build.status !== 0) fail('cargo release build failed', { stderr: String(build.stderr || '').slice(-4000) });
  binary = fs.existsSync(releaseBinary) ? releaseBinary : '';
} else {
  binary = candidates.find(fs.existsSync) || '';
}
if (!binary) fail('daemon executable not found', { candidates });
if (config.dryRun) {
  emit('validation_passed', { binary, mode: '--dry-run', duration: config.duration, rate: config.rate, fftSize: config.fftSize, expectAudio: config.expectAudio });
  process.exit(0);
}

const percentile = (xs, p) => {
  if (!xs.length) return 0;
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)];
};
const schemaOk = frame => frame && frame.schema_version === 'soranix.audio.v1'
  && frame.source === 'rust_wasapi_loopback'
  && frame.bands && ['sub_bass', 'bass', 'low_mid', 'mid', 'high_mid', 'treble'].every(k => Number.isFinite(frame.bands[k]))
  && Number.isFinite(frame.energy_rms) && Number.isFinite(frame.mood_slow)
  && Number.isFinite(frame.beat_impulse) && Number.isFinite(frame.fft_compute_us)
  && Number.isFinite(frame.capture_sample_frames_total)
  && typeof frame.spectrum_bins_u8_b64 === 'string'
  && typeof frame.waveform_bins_u8_b64 === 'string'
  && Buffer.from(frame.spectrum_bins_u8_b64, 'base64').length === 1024
  && Buffer.from(frame.waveform_bins_u8_b64, 'base64').length === 1024;
const summarizeFrame = msg => ({
  timestamp_ms: msg.timestamp_ms,
  fft_compute_us: msg.fft_compute_us,
  energy_rms: msg.energy_rms,
  max_band: Math.max(...Object.values(msg.bands || {})),
  capture_underruns: msg.capture_underruns || 0,
  capture_discontinuities: msg.capture_discontinuities || 0,
  valid: schemaOk(msg),
});

emit('live_validation_started', { binary, duration: config.duration, rate: config.rate, expectAudio: config.expectAudio });
const child = spawn(binary, ['--duration', String(config.duration), '--rate', String(config.rate), '--fft-size', String(config.fftSize)], {
  stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
});
let stdoutBuf = '', stderrBuf = '';
const frames = [];
const malformed = [];
const stderrLines = [];
let finished = null;
let captureStarted = null;
child.stdout.setEncoding('utf8');
child.stdout.on('data', chunk => {
  stdoutBuf += chunk;
  const lines = stdoutBuf.split(/\r?\n/);
  stdoutBuf = lines.pop();
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const msg = JSON.parse(line);
      if (msg.schema_version === 'soranix.audio.v1') frames.push(summarizeFrame(msg));
      if (msg.event === 'capture_started') captureStarted = msg;
      if (msg.event === 'daemon_stopping') finished = msg;
    } catch { malformed.push(line.slice(0, 300)); }
  }
});
child.stderr.setEncoding('utf8');
child.stderr.on('data', chunk => {
  stderrBuf += chunk;
  const lines = stderrBuf.split(/\r?\n/);
  stderrBuf = lines.pop();
  stderrLines.push(...lines.filter(Boolean).map(x => x.slice(0, 500)));
});
const timeout = setTimeout(() => {
  child.kill();
  fail('live daemon validation timed out', { duration: config.duration, frames: frames.length });
}, Math.ceil(config.duration * 1000 + 15000));
child.on('error', err => {
  clearTimeout(timeout);
  fail('could not start daemon', { error: err.message });
});
child.on('exit', (code, signal) => {
  clearTimeout(timeout);
  if (stdoutBuf.trim()) {
    try {
      const msg = JSON.parse(stdoutBuf.trim());
      if (msg.schema_version === 'soranix.audio.v1') frames.push(summarizeFrame(msg));
      if (msg.event === 'daemon_stopping') finished = msg;
    } catch { malformed.push(stdoutBuf.trim().slice(0, 300)); }
  }
  const expected = Math.floor(config.duration * config.rate);
  const intervals = [];
  for (let i = 1; i < frames.length; i++) intervals.push(frames[i].timestamp_ms - frames[i - 1].timestamp_ms);
  const nonzeroFrames = frames.filter(x => x.energy_rms > 0.005 || x.max_band > 0.005).length;
  const invalidFrames = frames.filter(x => !x.valid).length;
  const meanInterval = intervals.length ? intervals.reduce((a, b) => a + b, 0) / intervals.length : 0;
  const p95Interval = percentile(intervals, 0.95);
  const maxOf = selector => frames.reduce((max, frame) => Math.max(max, selector(frame)), 0);
  const maxFftUs = maxOf(x => x.fft_compute_us);
  const maxEnergy = maxOf(x => x.energy_rms);
  const discontinuities = Math.max(maxOf(x => x.capture_discontinuities), finished?.capture_discontinuities || 0);
  const underruns = Math.max(maxOf(x => x.capture_underruns), finished?.capture_underruns || 0);
  const result = {
    exitCode: code,
    signal,
    frames: frames.length,
    expectedFrames: expected,
    malformedCount: malformed.length,
    invalidFrames,
    captureStarted: !!captureStarted,
    meanIntervalMs: meanInterval,
    p95IntervalMs: p95Interval,
    maxFftComputeUs: maxFftUs,
    nonzeroFrames,
    maxEnergyRms: maxEnergy,
    captureUnderruns: underruns,
    captureDiscontinuities: discontinuities,
    stoppingReported: !!finished,
  };
  const periodMs = 1000 / config.rate;
  const problems = [];
  if (code !== 0) problems.push(`daemon exited with ${code || signal}`);
  if (!captureStarted) problems.push('capture_started event missing');
  if (!finished) problems.push('daemon_stopping event missing');
  if (malformed.length) problems.push('malformed stdout lines');
  if (invalidFrames) problems.push(`${invalidFrames} invalid telemetry frames`);
  if (frames.length < expected - 2 || frames.length > expected + 2) problems.push(`emitted ${frames.length}, expected about ${expected}`);
  if (p95Interval > periodMs * 1.5 + 2) problems.push(`p95 telemetry interval ${p95Interval.toFixed(2)} ms exceeds jitter budget`);
  if (maxFftUs > 2000) problems.push(`FFT compute ${maxFftUs} us exceeds 2 ms budget`);
  if (config.expectAudio && nonzeroFrames === 0) problems.push('no non-silent audio frames observed');
  if (config.expectAudio && (underruns || discontinuities)) problems.push(`capture underruns=${underruns} discontinuities=${discontinuities}`);
  if (problems.length) fail('live WASAPI validation failed', { problems, result, malformed: malformed.slice(0, 4), stderr: stderrLines.slice(-8) });
  emit('validation_passed', { binary, ...result });
});
