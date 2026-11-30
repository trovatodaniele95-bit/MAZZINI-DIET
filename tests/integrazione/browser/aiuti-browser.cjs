// Aiuti comuni alle prove nel browser (non fanno parte di `npm test`, nessuna dipendenza dell'app).
// Richiedono Playwright con Chromium già installati nella macchina di chi verifica: nessun `playwright install`.
const { spawn } = require('node:child_process');
const http = require('node:http');
const net = require('node:net');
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

/** Trova una porta libera sul computer locale. */
function portaLibera() {
  return new Promise((risolvi, rifiuta) => {
    const s = net.createServer();
    s.on('error', rifiuta);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => risolvi(port)); });
  });
}

/** Serve la radice del repository con `python3 -m http.server`. → {base, ferma()}
 *  Porta: argomento, altrimenti MD_PORTA, altrimenti una porta libera scelta al momento.
 *  Se la porta indicata risponde già, la riusa (senza fermarla alla fine). */
async function avviaServer(porta = process.env.MD_PORTA ? Number(process.env.MD_PORTA) : undefined) {
  if (porta === undefined) porta = await portaLibera();
  const base = `http://localhost:${porta}/`;
  if (await risponde(base)) return { base, ferma: () => {} };
  const p = spawn('python3', ['-m', 'http.server', String(porta)], { cwd: RADICE, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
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
