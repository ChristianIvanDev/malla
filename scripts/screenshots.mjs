// Genera las capturas del README (modo claro y oscuro) con Chrome sin interfaz.
// Habla con Chrome por el protocolo DevTools usando el WebSocket nativo de Node: no instala nada.
// El modelo de ejemplo se genera dentro de la página, así que no hace falta tener ninguno.
//
// Uso:
//   npm run dev                      # en otra terminal
//   npm run screenshots              # o: node scripts/screenshots.mjs http://localhost:5173/
//   CHROME="/ruta/a/chrome" npm run screenshots

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.argv[2] ?? 'http://localhost:5173/';
const OUT = fileURLToPath(new URL('../docs/', import.meta.url));
const PORT = 9336;
mkdirSync(OUT, { recursive: true });

const chromePath = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
]
  .filter(Boolean)
  .find((p) => existsSync(p));
if (!chromePath) throw new Error('No encontré Chrome. Indica la ruta con la variable CHROME.');

// Funciones que se ejecutan dentro de la página para preparar cada captura.
const HELPERS = `
  window.__wait = (ms) => new Promise((r) => setTimeout(r, ms));
  window.__tab = (name) => [...document.querySelectorAll('.tabs button')].find((b) => b.innerText.startsWith(name)).click();
  window.__demo = async () => {
    [...document.querySelectorAll('button')].find((b) => b.innerText.includes('ejemplo')).click();
    for (let i = 0; i < 60 && !document.querySelector('.score-card'); i++) await __wait(250);
    await __wait(800);
  };
`;

const SHOTS = [
  { name: 'informe', prepare: `(async () => { await __demo(); })()` },
  {
    name: 'uv',
    prepare: `(async () => {
      await __demo();
      __tab('Escena');
      await __wait(300);
      [...document.querySelectorAll('.node')].find((n) => n.querySelector('.node-name')?.innerText === 'Torre').click();
      [...document.querySelectorAll('.modes .tool-btn')].find((b) => b.innerText === 'UV').click();
      await __wait(500);
      document.querySelector('.selection-card').scrollIntoView();
      await __wait(400);
    })()`,
  },
  {
    name: 'exportar',
    prepare: `(async () => {
      await __demo();
      __tab('Exportar');
      await __wait(300);
      document.querySelector('.export-go').click();
      for (let i = 0; i < 120 && !document.querySelector('.export-result'); i++) await __wait(250);
      document.querySelector('.export-result').scrollIntoView();
      await __wait(500);
    })()`,
  },
];

const profile = mkdtempSync(join(tmpdir(), 'malla-shots-'));
const chrome = spawn(chromePath, [
  '--headless=new',
  '--disable-gpu',
  '--hide-scrollbars',
  '--no-first-run',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profile}`,
  'about:blank',
]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      /* Chrome todavía está arrancando */
    }
    await sleep(200);
  }
  throw new Error('Chrome no respondió en el puerto de depuración.');
}

const ws = new WebSocket(await connect());
if (ws.readyState !== WebSocket.OPEN) await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let nextId = 0;
const pending = new Map();
ws.addEventListener('message', (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
  }
});
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
};

try {
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  for (const scheme of ['claro', 'oscuro']) {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme === 'oscuro' ? 'dark' : 'light' }] });
    for (const shot of SHOTS) {
      await send('Page.navigate', { url: 'about:blank' });
      await send('Page.navigate', { url: BASE });
      await sleep(1500);
      await evaluate('document.fonts.ready');
      await evaluate(HELPERS);
      await evaluate(shot.prepare);
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(OUT, `${shot.name}-${scheme}.png`), Buffer.from(data, 'base64'));
      console.log(`✓ docs/${shot.name}-${scheme}.png`);
    }
  }
} finally {
  await send('Browser.close').catch(() => {});
  ws.close();
  chrome.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
}
