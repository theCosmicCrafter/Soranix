// Mode C stress gate: GLSL rendering plus continuous SRNX AI texture injection.
// Default is the production-plan 10-minute run. Use --seconds 20 --size 512 for a shorter gate.
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const root = path.join(__dirname, '..');
const electron = path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
};
const seconds = arg('--seconds', 600);
const size = arg('--size', 512);
const rateHz = arg('--rate', 8);

async function cdpTarget() {
  for (let i = 0; i < 100; i++) {
    try {
      const targets = await fetch('http://127.0.0.1:9229/json/list').then(r => r.json());
      const page = targets.find(t => t.type === 'page' && t.url.startsWith('http://127.0.0.1:8888/'));
      if (page) return page;
    } catch {}
    await sleep(200);
  }
  throw new Error('Soranix renderer did not appear on the debugging port');
}
async function evaluate(ws, expression, id = 1) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('CDP evaluation timed out')), 30000);
    ws.addEventListener('message', function onMessage(event) {
      const msg = JSON.parse(event.data);
      if (msg.id !== id) return;
      clearTimeout(timer);
      ws.removeEventListener('message', onMessage);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    });
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  });
}
function makeFrame(width, height, seed) {
  const payload = Buffer.alloc(width * height * 4);
  for (let p = 0, i = 0; i < payload.length; i += 4, p++) {
    const x = p % width, y = Math.floor(p / width);
    payload[i] = (x + seed * 17) & 255;
    payload[i + 1] = (y + seed * 29) & 255;
    payload[i + 2] = (x ^ y ^ seed) & 255;
    payload[i + 3] = 255;
  }
  const header = Buffer.alloc(16);
  header.write('SRNX', 0, 'ascii');
  header.writeUInt16LE(width, 4); header.writeUInt16LE(height, 6);
  header.writeUInt8(0, 8); header.writeUInt8(1, 9); header.writeUInt32LE(seed, 12);
  return Buffer.concat([header, payload]);
}

let child = null, tex = null;
async function main() {
  if (!fs.existsSync(electron)) throw new Error('Electron is not installed; run npm install first');
  child = spawn(electron, [root], { cwd: root, env: { ...process.env, SORANIX_DEBUG: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stderr.on('data', d => process.stderr.write(d));
  const target = await cdpTarget();
  const cdp = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { cdp.addEventListener('open', resolve, { once: true }); cdp.addEventListener('error', reject, { once: true }); });
  // Soranix may reload once at startup after restoring the selected music service.
  // Let that navigation finish before driving visualizer state.
  await sleep(5000);
  const ready = await evaluate(cdp, `(async () => {
    await toggleMilkdrop(true);
    await setVisualEngine('shader');
    for (let i = 0; i < 100; i++) {
      if (typeof MD !== 'undefined' && MD.shader && MD.shader.active) return true;
      await new Promise(r => setTimeout(r, 100));
    }
    return false;
  })()`);
  if (!ready?.result?.value) throw new Error('shader visualizer did not initialize');
  const baselineStats = (await evaluate(cdp, 'window.soranixVisualizerPerformance()', 2))?.result?.value;

  const TexWebSocket = require('ws');
  tex = new TexWebSocket('ws://127.0.0.1:8765/tex-stream');
  await new Promise((resolve, reject) => { tex.addEventListener('open', resolve, { once: true }); tex.addEventListener('error', reject, { once: true }); });
  const frames = [makeFrame(size, size, 1), makeFrame(size, size, 97)];
  let sent = 0;
  const interval = setInterval(() => {
    if (tex.readyState === TexWebSocket.OPEN && tex.bufferedAmount < size * size * 4) tex.send(frames[sent++ % 2]);
  }, Math.max(30, Math.round(1000 / rateHz)));

  await sleep(seconds * 1000);
  clearInterval(interval);
  const result = await evaluate(cdp, 'window.soranixVisualizerPerformance()', 4);
  const stats = result?.result?.value;
  if (!stats?.shader?.samples) {
    const debug = await evaluate(cdp, `({
      hasShader: typeof MD !== 'undefined' && !!MD.shader,
      statsType: typeof MD !== 'undefined' ? typeof MD.shader?.performanceStats : 'no-md',
      proto: typeof MD !== 'undefined' && MD.shader ? Object.getOwnPropertyNames(Object.getPrototypeOf(MD.shader)) : [],
      shaderActive: typeof MD !== 'undefined' ? MD.shader?.active?.id || '' : '',
      raf: typeof MD !== 'undefined' ? MD.raf : -1,
      shown: typeof isShown === 'function' ? isShown('md') : 'unknown',
      perfType: typeof window.soranixVisualizerPerformance,
    })`, 3);
    throw new Error('no shader performance samples collected: ' + JSON.stringify({ stats, debug }));
  }
  const failures = [];
  if (stats.shader.p99Ms > 16.6) failures.push(`p99 frame time ${stats.shader.p99Ms} ms exceeds 16.6 ms`);
  const gpuDeltaMiB = stats.gpu?.usedMiB != null && baselineStats?.gpu?.usedMiB != null ? stats.gpu.usedMiB - baselineStats.gpu.usedMiB : null;
  if (gpuDeltaMiB > 14336) failures.push(`GPU memory delta ${gpuDeltaMiB} MiB exceeds 14336 MiB`);
  if (!stats.aiTexture?.decoded) failures.push('no AI texture frames were decoded');
  const summary = {
    seconds,
    shader: stats.shader,
    gpu: stats.gpu || 'nvidia-smi unavailable',
    gpuBaseline: baselineStats?.gpu || 'nvidia-smi unavailable',
    gpuDeltaMiB,
    aiTexture: { size: stats.aiTextureSize, ...stats.aiTexture },
    framesSent: sent,
  };
  if (failures.length) throw new Error('performance gate failed: ' + failures.join('; ') + '\n' + JSON.stringify(summary, null, 2));
  console.log('Mode C performance validation passed: ' + JSON.stringify(summary));
  tex.close(); cdp.close();
}

main().then(() => { if (child) child.kill(); setTimeout(() => process.exit(0), 500); }).catch(e => {
  try { tex?.close(); } catch {}
  if (child) child.kill();
  console.error('Mode C performance validation failed:', e?.message || e);
  setTimeout(() => process.exit(1), 500);
});
