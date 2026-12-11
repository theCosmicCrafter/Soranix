#!/usr/bin/env node
/* Validates the native Rust WASAPI telemetry daemon's device-independent DSP self-test.
   Usage: node scripts/validate-audio-daemon.js [--binary path] [--rate 60] [--fft-size 2048] [--no-build] [--dry-run] [--json]
   --dry-run checks configuration and the binary's own dry-run mode without requiring audio hardware. */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
function argValue(name, fallback = null) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
}
const has = name => process.argv.includes(name);
const asJson = has('--json');
const config = {
  binary: argValue('--binary', ''),
  rate: Number(argValue('--rate', '60')),
  fftSize: Number(argValue('--fft-size', '2048')),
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

if (!(config.rate >= 30 && config.rate <= 120)) fail('rate must be between 30 and 120 Hz');
if (!(config.fftSize >= 1024 && config.fftSize <= 16384) || (config.fftSize & (config.fftSize - 1))) fail('fft-size must be a power of two between 1024 and 16384');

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
if (config.dryRun) emit('dry_run', { binary, rate: config.rate, fftSize: config.fftSize, audioDeviceRequired: false });

const runMode = config.dryRun ? '--dry-run' : '--self-test';
const run = spawnSync(binary, [runMode, '--rate', String(config.rate), '--fft-size', String(config.fftSize)], { encoding: 'utf8', timeout: 30000 });
if (run.error) fail('daemon execution failed', { error: run.error.message });
const lines = String(run.stdout || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
const events = [];
for (const line of lines) {
  try { events.push(JSON.parse(line)); } catch { fail('daemon emitted non-JSON stdout', { line: line.slice(0, 500) }); }
}
const report = events.find(x => x.event === 'self_test');
if (!report) fail('self-test report missing', { stdout: lines.slice(-4), stderr: String(run.stderr || '').slice(-1000), status: run.status });
if (run.status !== 0 || !report.passed) fail('daemon self-test failed', { report, stderr: String(run.stderr || '').slice(-1000), status: run.status });
if (!(report.cases || []).every(x => x.passed && x.isolation_ratio >= 1.8)) fail('band dominance validation failed', { cases: report.cases || [] });
if (report.mean_fft_compute_us > 2000) fail('FFT compute budget exceeded', { mean_fft_compute_us: report.mean_fft_compute_us });

emit('validation_passed', {
  binary,
  mode: runMode,
  cases: report.cases.map(x => ({ case: x.case, expected_band: x.expected_band, isolation_ratio: x.isolation_ratio })),
  mean_fft_compute_us: report.mean_fft_compute_us,
  p95_fft_compute_us: report.p95_fft_compute_us,
});
