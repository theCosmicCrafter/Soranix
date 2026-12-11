// End-to-end validation of main-process .milk scanning, conversion, caching and renderer IPC.
// Creates one tiny temporary preset in the real ingestion folder, scans it through the running app,
// then removes it. Run: node scripts\validate-milkdrop-ingestion-e2e.js
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const root = path.join(__dirname, '..');
const milkRoot = path.join(process.env.LOCALAPPDATA || '', 'Soranix', 'presets', 'milkdrop');
const raw = path.join(milkRoot, 'raw');
const testFile = path.join(raw, 'devin-ingestion-smoke.milk');
const electron = path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function assert(ok, message) {
  if (!ok) throw new Error(message);
}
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
async function evaluate(ws, expression) {
  const id = 1;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('CDP evaluation timed out')), 20000);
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

let child = null;
async function main() {
  if (!fs.existsSync(electron)) throw new Error('Electron is not installed; run npm install first');
  fs.mkdirSync(raw, { recursive: true });
  fs.writeFileSync(testFile, '[preset00]\nfRating=3.0\nfGammaAdj=1.0\nfDecay=0.98\n', 'ascii');
  child = spawn(electron, [root], {
    cwd: root,
    env: { ...process.env, SORANIX_DEBUG: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stderr.on('data', d => process.stderr.write(d));
  const target = await cdpTarget();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let response = null;
  for (let i = 0; i < 50; i++) {
    response = await evaluate(ws, 'window.desktop && window.desktop.milkdrop ? window.desktop.milkdrop("rescan") : Promise.reject(new Error("desktop milkdrop bridge missing"))');
    if (!response?.exceptionDetails) break;
    if (!JSON.stringify(response.exceptionDetails).includes('desktop milkdrop bridge missing')) break;
    await sleep(200);
  }
  if (response?.exceptionDetails) throw new Error('renderer exception: ' + JSON.stringify(response.exceptionDetails));
  const result = response?.result?.value;
  assert(result && Array.isArray(result.entries), 'milkdrop scan returned no entries array: ' + JSON.stringify(response));
  const entry = result.entries.find(x => x.file === 'devin-ingestion-smoke.milk');
  assert(entry, 'temporary .milk file was not indexed');
  assert(entry.sha256 && entry.sha256.length === 64, 'entry has no SHA-256 fingerprint');
  assert(entry.preset && entry.preset.baseVals, 'entry does not contain a Butterchurn preset');
  const rendererLoad = await evaluate(ws, `(async () => {
    if (!MD.vis && !(await ensureMilkdrop())) return { error: 'MilkDrop did not start' };
    await loadLocalMilkdropPresets(true);
    const name = ${JSON.stringify(entry.name)};
    return { count: MD.localCount, present: MD.local.has(name), indexed: MD.names.includes(name), shader: !!MD.shader };
  })()`);
  const loaded = rendererLoad?.result?.value;
  assert(loaded?.present && loaded.indexed && loaded.count >= 1, 'converted preset did not survive renderer sanitization/indexing: ' + JSON.stringify(loaded));
  assert(fs.existsSync(path.join(milkRoot, 'compiled', entry.sha256 + '.json')), 'compiled cache file missing');
  assert(fs.existsSync(path.join(milkRoot, 'index.json')), 'index.json missing');
  assert(fs.existsSync(path.join(milkRoot, 'quarantine.json')), 'quarantine.json missing');
  fs.rmSync(testFile, { force: true });
  await evaluate(ws, 'window.desktop.milkdrop("rescan")');
  ws.close();
  console.log('milkdrop ingestion validation passed: scan, conversion, SHA-256 cache, index, quarantine file, and renderer IPC');
}

main().then(() => {
  try { fs.rmSync(testFile, { force: true }); } catch {}
  if (child) child.kill();
  setTimeout(() => process.exit(0), 500);
}).catch(e => {
  try { fs.rmSync(testFile, { force: true }); } catch {}
  if (child) child.kill();
  console.error('milkdrop ingestion validation failed:', e?.message || e);
  setTimeout(() => process.exit(1), 500);
});
