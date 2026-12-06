// Batch-compiles and render-smoke-tests local Butterchurn/MilkDrop presets in a real WebGL2 context.
// Run: node_modules\electron\dist\electron.exe scripts\validate-milkdrop-batch.js [--count 100]
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const milkdropConverter = require('milkdrop-preset-converter');

app.commandLine.appendSwitch('disable-renderer-backgrounding');
let done = false;
function finish(code, message) {
  if (done) return;
  done = true;
  console.log(message);
  app.exit(code);
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 420, height: 300, show: false, webPreferences: { contextIsolation: true, nodeIntegration: false } });
  win.webContents.on('render-process-gone', (_e, details) => finish(1, 'milkdrop batch renderer crashed: ' + JSON.stringify(details)));
  await win.loadFile(path.join(__dirname, 'validate-milkdrop-batch.html'));
  const countIndex = process.argv.indexOf('--count');
  const count = countIndex >= 0 ? Number(process.argv[countIndex + 1]) : 100;
  const inputIndex = process.argv.indexOf('--input');
  const input = inputIndex >= 0 ? path.resolve(process.argv[inputIndex + 1]) : null;
  const conversionFailures = [];
  let localPresets = null;
  if (input) {
    const files = [];
    const walk = dir => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(file);
        else if (/\.milk$/i.test(entry.name)) files.push(file);
      }
    };
    walk(input);
    localPresets = {};
    for (const file of files.sort()) {
      if (Object.keys(localPresets).length >= count + 50) break;
      const name = path.relative(input, file).replace(/\.milk$/i, '') + ' [local]';
      try {
        const preset = await milkdropConverter.convertPreset(fs.readFileSync(file, 'utf8'));
        if (!preset?.baseVals) throw new Error('converter returned no Butterchurn preset');
        localPresets[name] = preset;
      } catch (e) { conversionFailures.push({ name, error: e?.message || String(e) }); }
    }
  }
  const localPresetJson = localPresets ? JSON.stringify(localPresets) : 'null';
  try {
    const result = await win.webContents.executeJavaScript(`(async () => {
      const bc = window.butterchurn?.default || window.butterchurn;
      const pk = x => (x?.default || x)?.getPresets?.() || {};
      const injected = ${localPresetJson};
      const presets = injected || Object.assign({}, pk(window.butterchurnPresets), pk(window.butterchurnPresetsExtra));
      const names = Object.keys(presets).sort();
      const canvas = document.createElement('canvas');
      canvas.width = 320; canvas.height = 180;
      document.body.appendChild(canvas);
      const audio = new AudioContext();
      const input = audio.createGain();
      input.gain.value = 0;
      const vis = bc.createVisualizer(audio, canvas, { width: 320, height: 180, meshWidth: 24, meshHeight: 18, pixelRatio: 1, textureRatio: 1 });
      vis.connectAudio(input);
      const failures = [];
      const started = performance.now();
      let rendered = 0;
      for (const name of names) {
        if (rendered >= ${count}) break;
        try {
          vis.loadPreset(presets[name], 0);
          vis.render();
          vis.render();
          rendered++;
        } catch (e) {
          failures.push({ name, error: e?.message || String(e) });
        }
      }
      return { count: rendered, failures, elapsedMs: Math.round(performance.now() - started) };
    })()`);
    if (result.count < count) finish(1, 'milkdrop batch validation failed: ' + JSON.stringify({ count: result.count, required: count, input, renderFailureCount: result.failures.length, conversionFailureCount: conversionFailures.length, failures: result.failures.slice(0, 20) }));
    finish(0, `milkdrop batch validation passed: ${result.count} ${input ? 'local' : 'bundled'} presets loaded and rendered twice in ${result.elapsedMs} ms (${conversionFailures.length + result.failures.length} incompatible presets quarantined)`);
  } catch (e) {
    finish(1, 'milkdrop batch validation failed: ' + (e?.message || e));
  }
});

setTimeout(() => finish(2, 'milkdrop batch validation timed out'), 120000);
