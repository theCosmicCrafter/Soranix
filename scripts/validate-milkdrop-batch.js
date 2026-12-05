// Batch-compiles and render-smoke-tests local Butterchurn/MilkDrop presets in a real WebGL2 context.
// Run: node_modules\electron\dist\electron.exe scripts\validate-milkdrop-batch.js [--count 100]
const { app, BrowserWindow } = require('electron');
const path = require('path');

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
  try {
    const result = await win.webContents.executeJavaScript(`(async () => {
      const bc = window.butterchurn?.default || window.butterchurn;
      const pk = x => (x?.default || x)?.getPresets?.() || {};
      const presets = Object.assign({}, pk(window.butterchurnPresets), pk(window.butterchurnPresetsExtra));
      const names = Object.keys(presets).sort().slice(0, ${count});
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
      for (const name of names) {
        try {
          vis.loadPreset(presets[name], 0);
          vis.render();
          vis.render();
        } catch (e) {
          failures.push({ name, error: e?.message || String(e) });
        }
      }
      return { count: names.length, failures, elapsedMs: Math.round(performance.now() - started) };
    })()`);
    if (!result.count || result.failures.length) finish(1, 'milkdrop batch validation failed: ' + JSON.stringify({ count: result.count, failureCount: result.failures.length, failures: result.failures.slice(0, 20) }));
    finish(0, `milkdrop batch validation passed: ${result.count} presets loaded and rendered twice in ${result.elapsedMs} ms`);
  } catch (e) {
    finish(1, 'milkdrop batch validation failed: ' + (e?.message || e));
  }
});

setTimeout(() => finish(2, 'milkdrop batch validation timed out'), 120000);
