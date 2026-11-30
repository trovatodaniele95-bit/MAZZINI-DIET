// Tappa 8 — controlli nel browser dei problemi d'interfaccia di docs/verifica.md (V1, V2, V5, V6, V9, V10, V11).
// NON fa parte di `npm test` (il nome non finisce in .test.js) e non è una dipendenza dell'app:
// richiede Playwright con Chromium già installati nella macchina di chi verifica.
// Uso (dalla radice del repository):
//   (il server locale parte da solo su una porta libera)
//   node tests/integrazione/browser/resa.cjs [cartella-screenshot]
// Esce con 1 se almeno un controllo fallisce. Stampa una riga "PASSA"/"FALLISCE" per ciascun problema.
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');

const { avviaServer } = require('./aiuti-browser.cjs');
let BASE;
const CARTELLA = process.argv[2] ?? null;
if (CARTELLA) fs.mkdirSync(CARTELLA, { recursive: true });

const esiti = [];
const segna = (id, ok, dettaglio = '') => esiti.push({ id, ok, dettaglio });

(async () => {
  const server = process.env.MD_BASE ? { base: process.env.MD_BASE, ferma() {} } : await avviaServer();
  BASE = process.env.MD_BASE ?? `${server.base}app/`;
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const errori = [];
  page.on('pageerror', (e) => errori.push(e.message));
  const foto = async (nome) => { if (CARTELLA) await page.screenshot({ path: path.join(CARTELLA, `${nome}.png`), fullPage: true }); };
  const oggi = await (async () => { await page.goto(BASE); return page.evaluate(() => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }); })();
  const imposta = (chiave, valore) => page.evaluate(([k, v]) => { if (v === null) localStorage.removeItem('md1:' + k); else localStorage.setItem('md1:' + k, JSON.stringify(v)); }, [chiave, valore]);
  const leggi = (chiave) => page.evaluate((k) => JSON.parse(localStorage.getItem('md1:' + k) || 'null'), chiave);
  const apri = async (hash) => { await page.goto(BASE + hash); await page.reload(); await page.waitForTimeout(700); };
  const pulisci = () => page.evaluate(() => localStorage.clear());

  // V1 — ricetta scelta che non esiste più
  await pulisci();
  await imposta('diario', { [oggi]: { scelte: { cena: 'utente-sparita-0001' } } });
  await apri('#/oggi');
  // attesa su condizione: la vista si compone dopo il caricamento (testo vuoto se letta troppo presto)
  await page.waitForFunction(() => { const v = document.querySelector('#md-vista'); return !!v && (!!v.querySelector('[data-slot="cena"]') || v.innerText.includes('Non riesco a comporre la giornata')); }, null, { timeout: 15000 });
  const testoOggi = await page.locator('#md-vista').innerText();
  segna('V1', !testoOggi.includes('Non riesco a comporre la giornata') && (await page.locator('[data-slot="cena"]').count()) === 1, testoOggi.slice(0, 80));
  await foto('V1-oggi');

  // V2 — una ricetta del menù non si può nascondere
  await pulisci();
  await apri('#/ricette/menu-lun-pranzo-a');
  const nascondi = await page.locator('button', { hasText: 'Nascondi' }).count();
  segna('V2', nascondi === 0, `pulsanti "Nascondi": ${nascondi}`);

  // V5 — "Usa oggi a pranzo/cena" con la pizza attiva
  await pulisci();
  await imposta('diario', { [oggi]: { pizza: true } });
  await apri('#/ricette/primi-pasta-zucchine-gamberi');
  await page.click('text=Usa oggi a pranzo');
  await page.waitForTimeout(500);
  const dopoPranzo = (await leggi('diario'))?.[oggi] ?? {};
  await apri('#/ricette/primi-pasta-zucchine-gamberi');
  await page.click('text=Usa oggi a cena');
  await page.waitForTimeout(400);
  const confermaVista = await page.locator('.md-foglio', { hasText: 'pizza' }).count();
  if (confermaVista) await page.click('.md-foglio >> text=Annulla');
  await page.waitForTimeout(300);
  const dopoCena = (await leggi('diario'))?.[oggi] ?? {};
  segna('V5', dopoPranzo.pizza === true && dopoPranzo.pasti?.pranzo?.origine === 'ricetta' && confermaVista > 0 && dopoCena.pizza === true,
    `pranzo: ${JSON.stringify(dopoPranzo)} · conferma cena: ${confermaVista} · dopo Annulla: pizza=${dopoCena.pizza}`);

  // V6 — dolce non ammesso nel giorno pizza
  await pulisci();
  await imposta('diario', { [oggi]: { scelte: { dolce: 'tiramisu-veloce' } } });
  await apri('#/oggi');
  await page.click('.oggi-pizza');
  await page.waitForTimeout(400);
  const dolceDopo = (await leggi('diario'))?.[oggi]?.scelte?.dolce ?? null;
  await imposta('diario', { [oggi]: { pizza: true, scelte: { dolce: 'tiramisu-veloce' } } });
  await apri('#/oggi');
  const valoreSelect = await page.locator('[data-slot="dolce"] select').inputValue();
  segna('V6', (dolceDopo === 'crema-proteica' || dolceDopo === null) && valoreSelect === 'tiramisu-veloce',
    `dolce dopo aver attivato la pizza: ${dolceDopo} · select con dato incoerente: "${valoreSelect}"`);
  await foto('V6-dolce');

  // V9 — "Cosa ho in frigo" mostra tutti gli alimenti (non base) anche senza ricerca
  await pulisci();
  await apri('#/ricette');
  await page.click('.ric-azioni__frigo');
  await page.waitForTimeout(300);
  const voci = await page.locator('.ric-frigo-lista li').count();
  const zucchine = await page.locator('.ric-frigo-lista li', { hasText: 'Zucchine' }).count();
  segna('V9', zucchine === 1, `voci visibili: ${voci}, Zucchine: ${zucchine}`);
  await page.keyboard.press('Escape');

  // V10 — tabelle di Progressi e Importa entro 390 px (nessuno scorrimento orizzontale)
  await pulisci();
  const giorni = {};
  for (let i = 0; i < 30; i++) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    giorni[d] = { peso: 104.35 + (i % 3) * 0.7, vita: 101.4, passi: 12345 + i * 100, sonnoMin: 455, energiaAttiva: 1234, energiaRiposo: 1890 };
  }
  await imposta('misure', { giorni });
  await apri('#/progressi');
  const tabP = await page.evaluate(() => { const c = document.querySelector('.pr-tabella-scroll'); return c ? { s: c.scrollWidth, c: c.clientWidth, r: Math.round(document.querySelector('.pr-tabella').getBoundingClientRect().right) } : null; });
  await page.locator('.pr-tabella').scrollIntoViewIfNeeded();
  await foto('V10-progressi');
  const campioni = Object.keys(giorni).slice(0, 5).flatMap((d) => [
    { tipo: 'peso', valore: '104,35', unita: 'kg', inizio: `${d}T07:00:00+01:00`, fine: `${d}T07:00:00+01:00`, fonte: 'Prova' },
    { tipo: 'massaGrassa', valore: '0,315', unita: '%', inizio: `${d}T07:00:00+01:00`, fine: `${d}T07:00:00+01:00`, fonte: 'Prova' },
    { tipo: 'passi', valore: '12345', unita: 'conteggio', inizio: `${d}T10:00:00+01:00`, fine: `${d}T11:00:00+01:00`, fonte: 'Fitbit' },
    { tipo: 'energiaAttiva', valore: '1234', unita: 'kcal', inizio: `${d}T10:00:00+01:00`, fine: `${d}T11:00:00+01:00`, fonte: 'Fitbit' },
    { tipo: 'energiaRiposo', valore: '1890', unita: 'kcal', inizio: `${d}T10:00:00+01:00`, fine: `${d}T11:00:00+01:00`, fonte: 'Fitbit' },
    { tipo: 'sonno', valore: 'Core', inizio: `${d}T00:00:00+01:00`, fine: `${d}T07:35:00+01:00`, fonte: 'Fitbit' },
  ]);
  await apri('#/importa');
  await page.fill('#sa-testo', JSON.stringify({ formato: 'mazzini-salute', versione: 1, campioni }));
  await page.dispatchEvent('#sa-testo', 'input');
  await page.waitForTimeout(300);
  const tabI = await page.evaluate(() => { const c = document.querySelector('.sa__tabella-scroll'); return c ? { s: c.scrollWidth, c: c.clientWidth } : null; });
  await foto('V10-importa');
  segna('V10', !!tabP && !!tabI && tabP.s <= tabP.c && tabI.s <= tabI.c, `Progressi ${JSON.stringify(tabP)} · Importa ${JSON.stringify(tabI)}`);

  // V11 — Costruttore con proteina "senza D"
  await pulisci();
  await apri('#/costruttore');
  await page.selectOption('select[aria-label="Proteina"]', 'salmone');
  await page.waitForTimeout(200);
  const valoreD = await page.locator('select[aria-label="Grasso"]').inputValue();
  const gialli = await page.locator('.cos-risultato .md-avviso--attenzione', { hasText: 'niente porzione D' }).count();
  const info = await page.locator('.cos-risultato .md-avviso--info', { hasText: 'niente porzione D' }).count();
  await page.selectOption('select[aria-label="Proteina"]', 'petto-pollo');
  await page.waitForTimeout(200);
  const valoreDdopo = await page.locator('select[aria-label="Grasso"]').inputValue();
  segna('V11', valoreD === '' && gialli === 0 && info === 1 && valoreDdopo === 'olio-evo',
    `D con salmone: "${valoreD}", avvisi gialli: ${gialli}, info: ${info}, D tornando al pollo: "${valoreDdopo}"`);
  await foto('V11-costruttore');

  await browser.close();
  server.ferma();
  for (const e of esiti) console.log(`${e.ok ? 'PASSA    ' : 'FALLISCE '} ${e.id}  ${e.dettaglio}`);
  if (errori.length) console.log('Errori di pagina:\n  ' + errori.join('\n  '));
  process.exit(esiti.every((e) => e.ok) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
