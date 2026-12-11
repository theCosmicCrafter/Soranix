#!/usr/bin/env node
/* Validates the headless native MilkDrop escalation renderer using the deterministic smoke preset.
   Usage: node scripts/validate-milkdrop-native.js [--binary path] [--frames 12] [--no-build] [--dry-run] [--json]
   GPU rendering is required unless --dry-run is used; wgpu can use Windows' software adapter when no GPU exists. */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const argValue = (name, fallback = null) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const has = name => process.argv.includes(name);
const asJson = has('--json');
const config = {
  binary: argValue('--binary', ''),
  frames: Math.max(1, Math.min(600, Number(argValue('--frames', '12')) || 12)),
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

const exeName = process.platform === 'win32' ? 'soranix-milkdrop-native.exe' : 'soranix-milkdrop-native';
const releaseBinary = path.join(ROOT, 'milkdrop-native', 'target', 'release', exeName);
const candidates = [
  path.join(ROOT, 'milkdrop-native', exeName),
  releaseBinary,
  path.join(ROOT, 'milkdrop-native', 'target', 'debug', exeName),
];
let binary = '';
if (config.binary) {
  if (!fs.existsSync(config.binary)) fail('explicit binary does not exist', { binary: config.binary });
  binary = config.binary;
} else if (config.build) {
  emit('native_renderer_build_started', { profile: 'release' });
  const build = spawnSync('cargo', ['build', '--release', '--manifest-path', path.join(ROOT, 'milkdrop-native', 'Cargo.toml')], { encoding: 'utf8' });
  if (build.status !== 0) fail('cargo release build failed', { stderr: String(build.stderr || '').slice(-4000) });
  binary = fs.existsSync(releaseBinary) ? releaseBinary : '';
} else {
  binary = candidates.find(fs.existsSync) || '';
}
if (!binary) fail('native renderer executable not found', { candidates });

const fixture = path.join(ROOT, 'milkdrop-native', 'fixtures', 'soranix-native-smoke.milk');
if (!fs.existsSync(fixture)) fail('smoke preset fixture missing', { fixture });
const outputDir = path.join(ROOT, 'milkdrop-native', 'target', 'validation-smoke');
fs.rmSync(outputDir, { recursive: true, force: true });
const args = [
  '--preset', fixture,
  '--frames', String(config.frames),
  '--width', '160', '--height', '90',
  '--output-dir', outputDir,
];
if (config.dryRun) args.push('--dry-run');
const run = spawnSync(binary, args, { encoding: 'utf8', timeout: 60000 });
if (run.error) fail('native renderer execution failed', { error: run.error.message });
const lines = String(run.stdout || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
const events = [];
for (const line of lines) {
  try { events.push(JSON.parse(line)); } catch { fail('native renderer emitted non-JSON stdout', { line: line.slice(0, 500) }); }
}
if (config.dryRun) {
  const dry = events.find(x => x.event === 'dry_run');
  if (!dry?.passed) fail('dry-run validation failed', { events, stderr: String(run.stderr || '').slice(-1000), status: run.status });
  emit('validation_passed', { binary, mode: '--dry-run', preset_count: dry.preset_count, gpu_opened: false });
  process.exit(0);
}
const result = events.find(x => x.event === 'preset_result');
const finished = events.find(x => x.event === 'native_escalation_finished');
if (run.status !== 0 || !result?.passed || !finished?.passed) {
  fail('native smoke render failed', { result, finished, stderr: String(run.stderr || '').slice(-2000), status: run.status });
}
if (!result.frame_file || !fs.existsSync(result.frame_file)) fail('native smoke frame was not written', { frame_file: result.frame_file });
emit('validation_passed', {
  binary,
  adapter: events.find(x => x.event === 'gpu_started')?.adapter || '',
  frame_file: result.frame_file,
  mean_rgb: result.mean_rgb,
  nonzero_percent: result.nonzero_percent,
  sampled_unique_colors: result.sampled_unique_colors,
  frame_ms_mean: result.frame_ms_mean,
});
