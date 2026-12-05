// Batch-normalizes Shadertoy / Shader-Art-Studio fragment shaders into Soranix WebGL2 GLSL ES 3.00.
// Example: node scripts\normalize-shaders.js --input shaders\raw --output shaders\sources --manifest shaders\manifest.json --dry-run
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

global.window = global;
eval(fs.readFileSync(path.join(__dirname, '..', 'shader-core.js'), 'utf8'));

function args() {
  const out = { input: '', output: '', manifest: '', dryRun: false, author: 'theCosmicCrafter' };
  for (let i = 2; i < process.argv.length; i++) {
    const a = process.argv[i];
    if (a === '--dry-run') out.dryRun = true;
    else if (a === '--input') out.input = process.argv[++i] || '';
    else if (a === '--output') out.output = process.argv[++i] || '';
    else if (a === '--manifest') out.manifest = process.argv[++i] || '';
    else if (a === '--author') out.author = process.argv[++i] || out.author;
    else throw new Error('unknown argument: ' + a);
  }
  if (!out.input || !out.output || !out.manifest) {
    throw new Error('required: --input <dir> --output <dir> --manifest <file> [--dry-run] [--author name]');
  }
  return out;
}
const log = (level, event, data = {}) => console.log(JSON.stringify({ level, event, time: new Date().toISOString(), ...data }));
const slug = s => s.toLowerCase().replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'shader';
function shaderFiles(dir, base = dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...shaderFiles(file, base));
    else if (/\.(frag|glsl|fs)$/i.test(ent.name)) out.push({ file, rel: path.relative(base, file) });
  }
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}
function titleize(name) {
  return name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function main() {
  const opt = args();
  const input = path.resolve(opt.input), output = path.resolve(opt.output), manifestFile = path.resolve(opt.manifest);
  const files = shaderFiles(input);
  if (!files.length) throw new Error('no .frag, .glsl or .fs files found in ' + input);
  const entries = [];
  let failures = 0;
  for (const item of files) {
    const relSlug = slug(item.rel);
    try {
      const original = fs.readFileSync(item.file, 'utf8');
      const normalized = window.soranixNormalizeShaderSource(original);
      const hash = crypto.createHash('sha256').update(normalized).digest('hex');
      const outName = relSlug.replaceAll('-', '_') + '.frag';
      const entryPath = path.join(output, outName);
      const id = 'sas-' + relSlug + '-' + hash.slice(0, 6);
      entries.push({
        id,
        title: titleize(item.rel),
        author: opt.author,
        entryPath: path.relative(process.cwd(), entryPath).replaceAll('\\', '/'),
        sourceFile: item.rel.replaceAll('\\', '/'),
        sha256: hash,
        tags: path.dirname(item.rel).split(/[\\/]/).filter(x => x && x !== '.').map(slug),
        defaultSpeed: 1.0,
        defaultGlow: 0.65,
        supportsAiTex: /\bu_aiTex\b|\biChannel0\b/.test(original),
        audioProfile: /\bu_bass\b|\bu_beat\b/.test(original) ? 'percussive' : 'broadband',
        compileStatus: 'normalized',
      });
      if (!opt.dryRun) {
        fs.mkdirSync(output, { recursive: true });
        fs.writeFileSync(entryPath, normalized);
      }
      log('info', 'shader_normalized', { input: item.rel, output: path.relative(process.cwd(), entryPath), dryRun: opt.dryRun });
    } catch (e) {
      failures++;
      log('error', 'shader_normalize_failed', { input: item.rel, error: e?.message || String(e) });
    }
  }
  const manifest = {
    schema_version: 'soranix.shader-manifest.v1',
    generatedAt: new Date().toISOString(),
    inputDir: path.relative(process.cwd(), input).replaceAll('\\', '/'),
    outputDir: path.relative(process.cwd(), output).replaceAll('\\', '/'),
    count: entries.length,
    failures,
    shaders: entries,
  };
  if (!opt.dryRun) {
    fs.mkdirSync(path.dirname(manifestFile), { recursive: true });
    fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
  }
  log('info', 'manifest_ready', { manifest: path.relative(process.cwd(), manifestFile), count: entries.length, failures, dryRun: opt.dryRun });
  if (failures) process.exitCode = 1;
}

try { main(); } catch (e) {
  log('error', 'fatal', { error: e?.message || String(e) });
  process.exit(1);
}
