// Validates the generated Shader-Art-Studio manifest and normalized corpus layout.
// Includes --dry-run and structured JSON logging per the production ingestion contract.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function args() {
  const out = { manifest: path.join('shaders', 'manifest.json'), sources: path.join('shaders', 'sources'), expected: 160 };
  for (let i = 2; i < process.argv.length; i++) {
    const a = process.argv[i];
    if (a === '--dry-run') out.dryRun = true;
    else if (a.startsWith('--') && i + 1 < process.argv.length) {
      const key = a.slice(2);
      out[key] = key === 'expected' ? Number(process.argv[++i]) : process.argv[++i];
    }
  }
  return out;
}
const opt = args();
const log = (event, data = {}) => console.log(JSON.stringify({ event, ...data }));
const fail = (message, data = {}) => { log('shader_manifest_validation_failed', { message, ...data }); process.exit(1); };

try {
  const manifestPath = path.resolve(opt.manifest);
  const sourceRoot = path.resolve(opt.sources);
  if (!fs.existsSync(manifestPath)) fail('manifest missing', { manifest: manifestPath });
  if (!fs.existsSync(sourceRoot)) fail('source directory missing', { sources: sourceRoot });
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const shaders = manifest.shaders || [];
  const errors = [];
  if (manifest.schema_version !== 'soranix.shader-manifest.v1') errors.push('bad schema_version');
  if (shaders.length !== opt.expected) errors.push(`expected ${opt.expected} shaders, found ${shaders.length}`);
  const ids = new Set(), files = new Set();
  const forbidden = /\b(webcam|hand.?tracking|mediapipe|spatial.?interaction|gesture)\b/i;
  for (const [index, shader] of shaders.entries()) {
    for (const key of ['id', 'title', 'sourceFile', 'sha256', 'audioProfile', 'category']) if (!shader[key]) errors.push(`${index}:${shader.id || 'unnamed'} missing ${key}`);
    if (ids.has(shader.id)) errors.push(`${shader.id} duplicated`);
    ids.add(shader.id);
    if (forbidden.test(JSON.stringify(shader))) errors.push(`${shader.id} contains forbidden non-audio interaction language`);
    const file = path.join(sourceRoot, shader.sourceFile || '');
    if (!shader.sourceFile || !fs.existsSync(file)) { errors.push(`${shader.id} source file missing`); continue; }
    files.add(shader.sourceFile);
    const source = fs.readFileSync(file);
    const sha = crypto.createHash('sha256').update(source).digest('hex');
    if (sha !== shader.sha256) errors.push(`${shader.id} sha256 mismatch`);
    const text = source.toString('utf8');
    if (!text.startsWith('#version 300 es')) errors.push(`${shader.id} is not GLSL ES 3.00 normalized`);
    if (!text.includes('uniform sampler2D u_aiTex;') || !text.includes('uniform sampler2D u_prevFrame;')) errors.push(`${shader.id} lacks canonical texture contract`);
  }
  for (const file of fs.readdirSync(sourceRoot).filter(f => f.endsWith('.frag'))) {
    if (!files.has(file)) errors.push(`unmanifested source file ${file}`);
  }
  log('shader_manifest_validated', {
    manifest: manifestPath,
    sources: sourceRoot,
    count: shaders.length,
    uniqueIds: ids.size,
    files: files.size,
    errors,
    dryRun: !!opt.dryRun,
  });
  if (errors.length) process.exit(1);
} catch (e) {
  fail(e?.message || String(e));
}
