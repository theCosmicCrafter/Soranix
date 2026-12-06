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
  win.webContents.on('render-process-gone', (_e, details) => finish(1, 'shader-core validation renderer crashed: ' + JSON.stringify(details)));
  win.webContents.on('unresponsive', () => finish(1, 'shader-core validation renderer became unresponsive'));
  await win.loadFile(path.join(__dirname, 'validate-shader-core.html'));
  const argValue = name => {
    const i = process.argv.indexOf(name);
    return i >= 0 ? Number(process.argv[i + 1]) : 0;
  };
  const start = argValue('--start');
  const end = argValue('--end');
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
      const shaderEntries = window.SORANIX_SHADER_MANIFEST.slice(${start}, ${end} || undefined);
      for (const entry of shaderEntries) {
        try {
          await core.setShader(entry.id);
          const first = core.render(telemetry);
          const second = core.render(telemetry);
          results.push({ id: entry.id, first, second });
          if (core.activeKey && core.programs.has(core.activeKey)) {
            core.gl.deleteProgram(core.programs.get(core.activeKey));
            core.programs.delete(core.activeKey);
          }
          if (results.length % 20 === 0) console.log('validated ' + results.length + ' shaders');
        } catch (e) {
          results.push({ id: entry.id, first: false, second: false, error: e?.message || String(e) });
        }
      }
      core.addShader({
        id: 'shadertoy-normalization-smoke',
        title: 'Shadertoy normalization smoke',
        source: 'void mainImage(out vec4 fragColor, in vec2 fragCoord) { vec2 uv = fragCoord / iResolution.xy; fragColor = vec4(uv, 0.5 + 0.5 * sin(iTime), 1.0); }',
      });
      await core.setShader('shadertoy-normalization-smoke');
      const normalizedRender = core.render(telemetry);
      results.push({ id: 'shadertoy-normalization-smoke', first: normalizedRender, second: true });
      const aiPixels = new Uint8Array(16 * 16 * 4);
      for (let i = 0; i < aiPixels.length; i += 4) { aiPixels[i] = 220; aiPixels[i + 1] = 40; aiPixels[i + 2] = 160; aiPixels[i + 3] = 255; }
      const aiPbo = core.updateAiTexture(aiPixels, 16, 16);
      const externalCanvas = document.createElement('canvas');
      externalCanvas.width = 16; externalCanvas.height = 16;
      const ctx = externalCanvas.getContext('2d');
      ctx.fillStyle = '#2288ff'; ctx.fillRect(0, 0, 16, 16);
      const externalUpload = core.updateExternalTexture(externalCanvas);
      const compositeRender = core.render(telemetry, { externalMix: 0.5, externalSource: externalCanvas, aiMix: 0.5 });
      const pureExternalRender = core.render(telemetry, { externalMix: 1, externalSource: externalCanvas });
      const px = new Uint8Array(4);
      core.gl.readPixels(Math.floor(core.canvas.width / 2), Math.floor(core.canvas.height / 2), 1, 1, core.gl.RGBA, core.gl.UNSIGNED_BYTE, px);
      const pureExternalVisible = px[0] + px[1] + px[2] > 24;
      results.push({ id: 'ai-pbo-upload', first: aiPbo, second: true });
      results.push({ id: 'external-texture-upload', first: externalUpload, second: true });
      results.push({ id: 'hybrid-compositor-render', first: compositeRender, second: true });
      results.push({ id: 'pure-external-compositor-render', first: pureExternalRender, second: pureExternalVisible, error: pureExternalVisible ? undefined : 'center pixel is black: ' + Array.from(px).join(',') });
      return { count: results.length, total: window.SORANIX_SHADER_MANIFEST.length + 5, failures: results.filter(x => !x.first || !x.second).map(x => ({ id: x.id, error: x.error || 'render returned false' })) };
    })()`);
    if (!result.count || result.failures.length) finish(1, 'shader-core validation failed: ' + JSON.stringify({ count: result.count, failureCount: result.failures.length, failures: result.failures.slice(0, 20) }));
    finish(0, `shader-core validation passed: ${result.count} shaders compiled and rendered twice`);
  } catch (e) {
    finish(1, 'shader-core validation failed: ' + (e?.message || e));
  }
});

setTimeout(() => finish(2, 'shader-core validation timed out'), 180000);
