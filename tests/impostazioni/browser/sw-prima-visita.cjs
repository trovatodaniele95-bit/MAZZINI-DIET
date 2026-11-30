// Conta le navigazioni alla prima visita con il service worker attivo: non deve esserci nessuna ricarica automatica.
// NON fa parte di `npm test`. Uso (dalla radice del repository):
//   MD_BASE=https://.../app/ node tests/impostazioni/browser/sw-prima-visita.cjs
// Senza MD_BASE avvia un server locale e usa 127.0.0.2 (hostname non escluso dal main.js, ma contesto sicuro).
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');

const RADICE = path.resolve(__dirname, '../../..');
const PORTA = Number(process.env.MD_PORTA ?? 8127);

(async () => {
  let server = null;
  let base = process.env.MD_BASE;
  if (!base) {
    server = spawn('python3', ['-m', 'http.server', String(PORTA), '--bind', '127.0.0.2'], { cwd: RADICE, stdio: 'ignore' });
    base = `http://127.0.0.2:${PORTA}/app/`;
    await new Promise((r) => setTimeout(r, 1000));
  }
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ serviceWorkers: 'allow' });
    const page = await context.newPage();
    let navigazioni = 0;
    page.on('load', () => { navigazioni++; });
    await page.goto(base);
    await page.waitForTimeout(9000);
    const info = await page.evaluate(async () => ({
      controller: !!navigator.serviceWorker?.controller,
      registrato: !!(await navigator.serviceWorker?.getRegistration()),
    }));
    console.log(`caricamenti del documento: ${navigazioni}, sw registrato: ${info.registrato}, controller: ${info.controller}`);
    assert.equal(info.registrato, true, 'il service worker non e stato registrato: prova non significativa');
    assert.equal(navigazioni, 1, 'la pagina si e ricaricata da sola alla prima visita');
  } finally {
    await browser.close();
    server?.kill();
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
