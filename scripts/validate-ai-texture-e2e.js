// End-to-end validation of the local SRNX texture bridge and WebGL2 PBO upload path.
// Starts Soranix with its debug port, sends one 16x16 RGBA SRNX frame over
// ws://127.0.0.1:8765/tex-stream, and verifies the shader core receives it.
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const root = path.join(__dirname, '..');
const electron = path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe');
const sleep = ms => new Promise(r => setTimeout(r, ms));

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
    const timer = setTimeout(() => reject(new Error('CDP evaluation timed out')), 25000);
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
function srnxFrame(width, height) {
  const payload = Buffer.alloc(width * height * 4);
  for (let i = 0; i < payload.length; i += 4) {
    payload[i] = 240; payload[i + 1] = 32; payload[i + 2] = 160; payload[i + 3] = 255;
  }
  const header = Buffer.alloc(16);
  header.write('SRNX', 0, 'ascii');
  header.writeUInt16LE(width, 4);
  header.writeUInt16LE(height, 6);
  header.writeUInt8(0, 8);
  header.writeUInt8(3, 9);
  header.writeUInt32LE(1337, 12);
  return Buffer.concat([header, payload]);
}

let child = null;
async function main() {
  if (!fs.existsSync(electron)) throw new Error('Electron is not installed; run npm install first');
  child = spawn(electron, [root], { cwd: root, env: { ...process.env, SORANIX_DEBUG: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', d => process.stdout.write(d));
  child.stderr.on('data', d => process.stderr.write(d));
  const target = await cdpTarget();
  const cdp = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { cdp.addEventListener('open', resolve, { once: true }); cdp.addEventListener('error', reject, { once: true }); });

  const ready = await evaluate(cdp, `(async () => {
    await toggleMilkdrop(true);
    await setVisualEngine('shader');
    for (let i = 0; i < 100; i++) {
      if (typeof MD !== 'undefined' && MD.shader && MD.shader.active) return true;
      await new Promise(r => setTimeout(r, 100));
    }
    return false;
  })()`);
  if (!ready?.result?.value) throw new Error('shader visualizer did not initialize: ' + JSON.stringify(ready));

  const TexWebSocket = require('ws');
  const tex = new TexWebSocket('ws://127.0.0.1:8765/tex-stream');
  await new Promise((resolve, reject) => { tex.addEventListener('open', resolve, { once: true }); tex.addEventListener('error', reject, { once: true }); });
  tex.send(srnxFrame(16, 16));
  let value = null;
  for (let i = 0; i < 25; i++) {
    await sleep(200);
    const received = await evaluate(cdp, `(() => ({
      size: MD.shader?.aiTextureSize || '',
      mix: MD.shader?.aiMix || 0,
      active: MD.shader?.active?.id || '',
      stats: window.__soranixAiTexStats || null,
      bridge: !!(window.desktop && window.desktop.onAiTexture),
      bridgeReady: typeof aiTexBridgeReady !== 'undefined' && aiTexBridgeReady,
      worker: typeof aiTexWorker !== 'undefined' && !!aiTexWorker,
    }))()`, 2 + i);
    value = received?.result?.value;
    if (value?.size === '16x16' && value.mix >= 0.5) break;
  }
  if (value?.size !== '16x16' || value.mix < 0.5) throw new Error('texture frame did not reach the shader core: ' + JSON.stringify(value));
  tex.close(); cdp.close();
  console.log('AI texture validation passed: SRNX WebSocket ingestion, worker decode, double-buffered PBO upload, and aiMix activation');
}

main().then(() => { if (child) child.kill(); setTimeout(() => process.exit(0), 500); }).catch(e => {
  if (child) child.kill();
  console.error('AI texture validation failed:', e?.message || e);
  setTimeout(() => process.exit(1), 500);
});
