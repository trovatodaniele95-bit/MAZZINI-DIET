// Aiuti comuni alle prove nel browser (non fanno parte di `npm test`, nessuna dipendenza dell'app).
// Richiedono Playwright con Chromium già installati nella macchina di chi verifica: nessun `playwright install`.
const { spawn } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');

const RADICE = path.resolve(__dirname, '..', '..', '..');
const USER_AGENT_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

/** Opzioni di contesto che emulano un iPhone in Safari (390×844). */
function opzioniIphone(extra = {}) {
  return {
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    userAgent: USER_AGENT_IPHONE, locale: 'it-IT', timezoneId: 'Europe/Rome', ...extra,
  };
}

function risponde(url) {
  return new Promise((risolvi) => {
    const r = http.get(url, (res) => { res.resume(); risolvi(res.statusCode < 500); });
    r.on('error', () => risolvi(false));
    r.setTimeout(1500, () => { r.destroy(); risolvi(false); });
  });
}

/** Serve la radice del repository con `python3 -m http.server` se la porta non risponde già. → {base, ferma()} */
async function avviaServer(porta = Number(process.env.MD_PORTA ?? 8000)) {
  const base = `http://localhost:${porta}/`;
  if (await risponde(base)) return { base, ferma: () => {} };
  const p = spawn('python3', ['-m', 'http.server', String(porta)], { cwd: RADICE, stdio: 'ignore' });
  for (let i = 0; i < 40; i++) {
    if (await risponde(base)) return { base, ferma: () => p.kill() };
    await new Promise((r) => setTimeout(r, 150));
  }
  p.kill();
  throw new Error(`Il server sulla porta ${porta} non parte`);
}

/** Registra richieste fallite (rete o risposta ≥ 400) ed errori di console/pagina. */
function osservaPagina(page, etichetta = '') {
  const problemi = [];
  const segna = (tipo, dettaglio) => problemi.push({ tipo, dettaglio, dove: etichetta });
  page.on('requestfailed', (r) => segna('rete', `${r.method()} ${r.url()} — ${r.failure()?.errorText}`));
  page.on('response', (r) => { if (r.status() >= 400) segna('http', `${r.status()} ${r.url()}`); });
  page.on('console', (m) => { if (m.type() === 'error') segna('console', `${m.text()} (${m.location().url ?? ''})`); });
  page.on('pageerror', (e) => segna('errore-pagina', e.message));
  return problemi;
}

/** Ripulisce lo storage dell'origine e ricarica. */
async function pulisciDati(page) {
  await page.evaluate(() => localStorage.clear());
}

/** Istantanea dei dati dell'app (chiavi `md1:*`), come oggetto ordinato. */
async function istantanea(page) {
  return page.evaluate(() => {
    const out = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith('md1:') && !k.startsWith('md1:_') && k !== 'md1:ultimoBackup') out[k.slice(4)] = JSON.parse(localStorage.getItem(k));
    }
    return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
  });
}

module.exports = { RADICE, USER_AGENT_IPHONE, opzioniIphone, avviaServer, osservaPagina, pulisciDati, istantanea };
