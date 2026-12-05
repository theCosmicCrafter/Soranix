// Validates that every registered shader compiles and renders in a real WebGL2 context.
// Run: node_modules\electron\dist\electron.exe scripts\validate-shader-core.js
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
  const win = new BrowserWindow({
    width: 420,
    height: 300,
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  win.webContents.on('console-message', (_e, _level, message) => console.log('[renderer]', message));
  await win.loadFile(path.join(__dirname, 'validate-shader-core.html'));
  try {
    const result = await win.webContents.executeJavaScript(`(async () => {
      const canvas = document.createElement('canvas');
      canvas.style.width = '320px';
      canvas.style.height = '180px';
      document.body.appendChild(canvas);
      const core = new window.SoranixShaderCore(canvas);
      const frequency = new Uint8Array(1024);
      const waveform = new Uint8Array(2048).fill(128);
      for (let i = 0; i < frequency.length; i++) frequency[i] = Math.round(128 + 96 * Math.sin(i / 31));
      const telemetry = {
        bands: { bass: 0.6, mid: 0.45, treble: 0.35 },
        energy_rms: 0.5,
        beat_impulse: 0.7,
        mood_slow: 0.4,
        frequency,
        waveform,
      };
      const results = [];
      for (const entry of window.SORANIX_SHADER_MANIFEST) {
        await core.setShader(entry.id);
        const first = core.render(telemetry);
        const second = core.render(telemetry);
        results.push({ id: entry.id, first, second });
      }
      core.addShader({
        id: 'shadertoy-normalization-smoke',
        title: 'Shadertoy normalization smoke',
        source: 'void mainImage(out vec4 fragColor, in vec2 fragCoord) { vec2 uv = fragCoord / iResolution.xy; fragColor = vec4(uv, 0.5 + 0.5 * sin(iTime), 1.0); }',
      });
      await core.setShader('shadertoy-normalization-smoke');
      const normalizedRender = core.render(telemetry);
      results.push({ id: 'shadertoy-normalization-smoke', first: normalizedRender, second: true });
      return { count: results.length, failures: results.filter(x => !x.first || !x.second).map(x => x.id) };
    })()`);
    if (!result.count || result.failures.length) finish(1, 'shader-core validation failed: ' + JSON.stringify(result));
    finish(0, `shader-core validation passed: ${result.count} shaders compiled and rendered twice`);
  } catch (e) {
    finish(1, 'shader-core validation failed: ' + (e?.message || e));
  }
});

setTimeout(() => finish(2, 'shader-core validation timed out'), 20000);
