// Resa di ogni schermata a 390×844, tema chiaro e scuro: registra ogni richiesta fallita (404 compresi, con URL)
// e ogni errore di console/pagina; controlla che il toast "Nuova versione" non copra la barra delle schede.
// NON fa parte di `npm test`. Uso (dalla radice del repository):
//   node tests/integrazione/browser/schermate.cjs [cartella-screenshot]
//   MD_BASE=https://trovatodaniele95-bit.github.io/MAZZINI-DIET/app/ node tests/integrazione/browser/schermate.cjs [cartella-screenshot]
// Esce con 1 se trova richieste fallite o errori. Gli screenshot (facoltativi) vanno in una cartella FUORI dal repository.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { opzioniIphone, avviaServer, osservaPagina } = require('./aiuti-browser.cjs');

const CARTELLA = process.argv[2] ?? null;
if (CARTELLA) fs.mkdirSync(CARTELLA, { recursive: true });

const SCHERMATE = [
  ['oggi', '#/oggi'], ['settimana', '#/settimana'], ['costruttore', '#/costruttore'], ['ricette', '#/ricette'],
  ['ricetta', '#/ricette/primi-pasta-zucchine-gamberi'], ['ricetta-nuova', '#/ricette/nuova'],
  ['spesa', '#/spesa'], ['progressi', '#/progressi'], ['impostazioni', '#/impostazioni'], ['importa', '#/importa'],
];

/** 30 giorni di misure di prova con peso in calo (V14), sempre ordinate fino a oggi. */
function misureDiProva() {
  const giorni = {};
  for (let i = 0; i < 30; i++) {
    const d = new Date(Date.now() - (29 - i) * 86400000);
    const p = (n) => String(n).padStart(2, '0');
    const g = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    giorni[g] = { peso: Math.round((84 - i * 0.12 + (i % 3) * 0.25) * 10) / 10, pesoTs: `${g}T07:00:00+01:00`, vita: 92 - i * 0.05, passi: 6000 + i * 90, sonnoMin: 420 + (i % 5) * 10, massaGrassa: 22 - i * 0.03 };
  }
  return { giorni };
}

(async () => {
  const server = process.env.MD_BASE ? { base: process.env.MD_BASE, ferma() {} } : await avviaServer();
  const base = server.base;
  const browser = await chromium.launch();
  const problemi = [];
  const sovrapposizioni = [];
  const rapporto = [];

  for (const schema of ['light', 'dark']) {
    const context = await browser.newContext(opzioniIphone({ colorScheme: schema }));
    const page = await context.newPage();
    const mie = osservaPagina(page, schema);
    problemi.push(mie);
    const foto = async (nome) => { if (CARTELLA) await page.screenshot({ path: path.join(CARTELLA, `${schema}-${nome}.png`), fullPage: true }); };

    // avvio pulito, poi due ricaricamenti: dal secondo in poi il service worker (se registrato) governa la pagina
    await page.goto(base);
    await page.evaluate((m) => { localStorage.clear(); localStorage.setItem('md1:misure', JSON.stringify(m)); }, misureDiProva());
    for (const [nome, hash] of SCHERMATE) {
      await page.goto(base + hash);
      await page.reload();
      await page.waitForSelector('#md-vista > .md-schermata *', { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(500);
      const testo = await page.locator('#md-vista').innerText();
      if (/Questa schermata non si apre|Dati mancanti|Errore di avvio/.test(testo)) mie.push({ tipo: 'schermata', dettaglio: `${nome}: ${testo.slice(0, 120)}`, dove: schema });
      const largo = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (largo > 0) mie.push({ tipo: 'scorrimento-orizzontale', dettaglio: `${nome}: +${largo}px`, dove: schema });
      await foto(nome);
    }

    // foglio "Chiedi a Claude" e vetrina componenti
    await page.goto(base + '#/oggi');
    await page.click('[aria-label="Chiedi a Claude"]');
    await page.waitForTimeout(600);
    await foto('claude');
    await page.keyboard.press('Escape');
    await page.evaluate(() => { const i = JSON.parse(localStorage.getItem('md1:impostazioni') || '{}'); localStorage.setItem('md1:impostazioni', JSON.stringify({ ...i, sviluppo: true })); });
    await page.goto(base + '#/impostazioni');
    await page.reload();
    await page.locator('summary', { hasText: 'Componenti' }).click();
    await page.waitForTimeout(500);
    await foto('componenti');

    // etichetta del grafico del peso (V14): riquadro del testo e dell'ultimo punto rispetto alla linea
    await page.goto(base + '#/progressi');
    await page.reload();
    await page.waitForSelector('.pr-grafico__valore', { timeout: 8000 }).catch(() => {});
    const etichetta = await page.evaluate(() => {
      const t = document.querySelector('.pr-grafico__valore');
      if (!t) return null;
      const r = t.getBoundingClientRect();
      const svg = t.ownerSVGElement.getBoundingClientRect();
      const tratti = [...t.ownerSVGElement.querySelectorAll('path, polyline, line')].filter((e) => e !== t).map((e) => e.getBoundingClientRect());
      const stile = getComputedStyle(t);
      return { testo: t.textContent, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), dentroSvg: r.left >= svg.left - 1 && r.right <= svg.right + 1, alone: stile.paintOrder + ' ' + stile.stroke + ' ' + stile.strokeWidth, tratti: tratti.length };
    });
    rapporto.push({ schema, etichetta });
    if (etichetta && !etichetta.dentroSvg) mie.push({ tipo: 'etichetta-fuori-grafico', dettaglio: JSON.stringify(etichetta), dove: schema });
    const grafico = page.locator('.pr-grafico').first();
    if (CARTELLA && await grafico.count()) await grafico.screenshot({ path: path.join(CARTELLA, `${schema}-grafico-peso.png`) });

    // toast "Nuova versione disponibile" come lo mostra main.js, sopra la barra delle schede
    await page.goto(base + '#/oggi');
    await page.reload();
    await page.waitForSelector('#md-tabbar a');
    await page.evaluate(async () => {
      const ui = await import(new URL('nucleo/ui.js', document.baseURI).href);
      ui.toast('Nuova versione disponibile', { durata: 0, azione: { etichetta: 'Aggiorna', onClick() {} } });
    });
    await page.waitForTimeout(300);
    const geometria = await page.evaluate(() => {
      const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right) }; };
      return { toast: r('.md-toast'), tabbar: r('#md-tabbar'), altezza: innerHeight };
    });
    rapporto.push({ schema, toast: geometria });
    if (!geometria.toast || !geometria.tabbar) mie.push({ tipo: 'toast', dettaglio: 'toast o barra non trovati', dove: schema });
    else if (geometria.toast.bottom > geometria.tabbar.top + 1) sovrapposizioni.push({ schema, ...geometria });
    await foto('toast-nuova-versione');
    await context.close();
  }

  // pagina di radice (V13): nessun 404 (favicon compreso)
  {
    const context = await browser.newContext(opzioniIphone());
    const page = await context.newPage();
    const mie = osservaPagina(page, 'radice');
    problemi.push(mie);
    const radice = new URL('../', base).href;
    await page.goto(radice);
    await page.waitForTimeout(1200);
    await context.close();
  }

  await browser.close();
  server.ferma();
  const tutti = problemi.flat();
  console.log(`Base: ${base}`);
  for (const r of rapporto) console.log('  ' + JSON.stringify(r));
  if (!tutti.length && !sovrapposizioni.length) console.log('PASSA    nessuna richiesta fallita, nessun errore di console, toast sopra la barra');
  for (const p of tutti) console.log(`FALLISCE [${p.dove}] ${p.tipo}: ${p.dettaglio}`);
  for (const s of sovrapposizioni) console.log(`FALLISCE [${s.schema}] il toast copre la barra delle schede: ${JSON.stringify(s)}`);
  process.exit(tutti.length || sovrapposizioni.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
