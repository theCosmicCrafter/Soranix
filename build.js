// Builds release\Soranix\Soranix.exe: a stand-alone copy of the app with its own name
// and icon, then VMP-signs it with castLabs so Spotify plays in it.
// Run:  node build.js        (needs: npm install, and a castLabs EVS account for signing)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'release', 'Soranix');
const DIST = path.join(ROOT, 'node_modules', 'electron', 'dist');
const RCEDIT = path.join(ROOT, 'node_modules', 'rcedit', 'bin', 'rcedit-x64.exe');
const APP_FILES = ['main.js', 'preload.js', 'index.html', 'app.js', 'ytm.js', 'navidrome.js', 'navidrome-main.js', 'ytm-bridge.js', 'ytm-preload.js', 'eq-frame.js', 'spw-preload.js', 'skin.js', 'versions.js', 'audio-telemetry.js', 'shader-core.js', 'ai-texture-worker.js', 'style.css', 'manifest.json', 'downloads.js', 'import-dl.js', 'spf.js', 'local.js', 'local-tags.js', 'chat.js'];
const RUNTIME_PACKAGES = [
  'milkdrop-preset-converter', 'babel-runtime', 'core-js', 'regenerator-runtime', 'ws',
  'hlslparser-js', 'lodash', 'milkdrop-eel-parser', 'milkdrop-preset-utils',
];
const pkg = require('./package.json');

const step = s => console.log('\n== ' + s);

step('Copying the app engine');
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(DIST, OUT, { recursive: true });
fs.renameSync(path.join(OUT, 'electron.exe'), path.join(OUT, 'Soranix.exe'));
fs.rmSync(path.join(OUT, 'resources', 'default_app.asar'), { force: true });

step('Adding Soranix');
const appDir = path.join(OUT, 'resources', 'app');
fs.mkdirSync(path.join(appDir, 'icons'), { recursive: true });
for (const f of APP_FILES) fs.copyFileSync(path.join(ROOT, f), path.join(appDir, f));
for (const f of fs.readdirSync(path.join(ROOT, 'icons')).filter(f => /\.(png|ico)$/.test(f)))
  fs.copyFileSync(path.join(ROOT, 'icons', f), path.join(appDir, 'icons', f));
fs.mkdirSync(path.join(appDir, 'helpers'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'helpers', 'balance.exe'), path.join(appDir, 'helpers', 'balance.exe'));
fs.copyFileSync(path.join(ROOT, 'helpers', 'clip.exe'), path.join(appDir, 'helpers', 'clip.exe'));
fs.mkdirSync(path.join(appDir, 'vendor'), { recursive: true });
for (const f of fs.readdirSync(path.join(ROOT, 'vendor')))
  fs.copyFileSync(path.join(ROOT, 'vendor', f), path.join(appDir, 'vendor', f));
// the skins that come with Soranix (skins/CREDITS.txt)
fs.cpSync(path.join(ROOT, 'skins'), path.join(appDir, 'skins'), { recursive: true });
if (fs.existsSync(path.join(ROOT, 'shaders'))) fs.cpSync(path.join(ROOT, 'shaders'), path.join(appDir, 'shaders'), { recursive: true });
for (const name of RUNTIME_PACKAGES) {
  const src = path.join(ROOT, 'node_modules', name);
  if (fs.existsSync(src)) fs.cpSync(src, path.join(appDir, 'node_modules', name), { recursive: true });
}

step('Building the native audio daemon');
const daemonTarget = path.join(ROOT, 'audio-daemon', 'target', 'release', 'soranix-audio-daemon.exe');
let daemonBuildOk = false;
try {
  execFileSync('cargo', ['build', '--release', '--manifest-path', path.join(ROOT, 'audio-daemon', 'Cargo.toml')], { stdio: 'inherit' });
  daemonBuildOk = true;
} catch (e) {
  console.log('Warning: Rust audio daemon build unavailable; packaged visualizers will use Chromium loopback fallback. ' + e.message);
}
if (daemonBuildOk && fs.existsSync(daemonTarget)) {
  fs.mkdirSync(path.join(appDir, 'audio-daemon'), { recursive: true });
  fs.copyFileSync(daemonTarget, path.join(appDir, 'audio-daemon', 'soranix-audio-daemon.exe'));
} else {
  console.log('Warning: soranix-audio-daemon.exe not found; native telemetry is not included.');
}

step('Building the native MilkDrop escalation renderer');
const milkdropNativeTarget = path.join(ROOT, 'milkdrop-native', 'target', 'release', 'soranix-milkdrop-native.exe');
let milkdropNativeBuildOk = false;
try {
  execFileSync('cargo', ['build', '--release', '--manifest-path', path.join(ROOT, 'milkdrop-native', 'Cargo.toml')], { stdio: 'inherit' });
  milkdropNativeBuildOk = true;
} catch (e) {
  console.log('Warning: native MilkDrop renderer build unavailable; quarantined presets remain WebGL-only. ' + e.message);
}
if (milkdropNativeBuildOk && fs.existsSync(milkdropNativeTarget)) {
  fs.mkdirSync(path.join(appDir, 'milkdrop-native'), { recursive: true });
  fs.copyFileSync(milkdropNativeTarget, path.join(appDir, 'milkdrop-native', 'soranix-milkdrop-native.exe'));
} else {
  console.log('Warning: soranix-milkdrop-native.exe not found; native preset escalation is not included.');
}
// same "name" as the dev copy, so your login and settings carry over
fs.writeFileSync(path.join(appDir, 'package.json'), JSON.stringify({
  name: 'soranix', productName: 'Soranix', version: pkg.version, main: 'main.js', description: pkg.description,
}, null, 2));

step('Setting the icon and name on Soranix.exe');
execFileSync(RCEDIT, [path.join(OUT, 'Soranix.exe'),
  '--set-icon', path.join(ROOT, 'icons', 'soranix.ico'),
  '--set-version-string', 'ProductName', 'Soranix',
  '--set-version-string', 'FileDescription', 'Soranix',
  '--set-version-string', 'InternalName', 'Soranix',
  '--set-version-string', 'OriginalFilename', 'Soranix.exe',
  '--set-version-string', 'CompanyName', 'Soranix',
  '--set-version-string', 'LegalCopyright', '',
  '--set-file-version', pkg.version, '--set-product-version', pkg.version,
], { stdio: 'inherit' });

step('Signing for protected playback (castLabs EVS)');
// must come last: any change to the exe after this breaks the signature
execFileSync('python', ['-m', 'castlabs_evs.vmp', '-n', 'sign-pkg', OUT], { stdio: 'inherit' });

console.log('\nDone: ' + path.join(OUT, 'Soranix.exe'));
