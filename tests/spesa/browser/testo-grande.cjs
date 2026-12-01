// Prova di Design P4 (C1 parte 3, A2 parte 2, A14): Spesa e Ricetta a 390×844 con testo ingrandito (html { font-size: 34px }, 200 %),
// tema chiaro e scuro. Niente sovrapposizioni nel segmentato, niente scorrimento orizzontale, un solo Indietro e un solo titolo nella ricetta.
// NON fa parte di `npm test`. Uso: node tests/spesa/browser/testo-grande.cjs [cartella-screenshot]
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { opzioniIphone, avviaServer, osservaPagina } = require('../../integrazione/browser/aiuti-browser.cjs');

const CARTELLA = process.argv[2] ?? null;
if (CARTELLA) fs.mkdirSync(CARTELLA, { recursive: true });
const esiti = [];

(async () => {
  const server = process.env.MD_BASE ? { base: process.env.MD_BASE, ferma() {} } : await avviaServer();
  const browser = await chromium.launch();
  const problemi = [];
  for (const schema of ['light', 'dark']) {
    const context = await browser.newContext(opzioniIphone({ colorScheme: schema }));
    const page = await context.newPage();
    problemi.push(osservaPagina(page, schema));
    const foto = async (nome) => { if (CARTELLA) await page.screenshot({ path: path.join(CARTELLA, `${schema}-${nome}.png`) }); };
    const prova = async (nome, fn) => {
      try { await fn(); esiti.push({ nome: `[${schema}] ${nome}`, ok: true }); } catch (e) { esiti.push({ nome: `[${schema}] ${nome}`, ok: false, dettaglio: String(e.message).split('\n').slice(0, 4).join(' | ') }); }
    };
    const grande = () => page.evaluate(() => { document.documentElement.style.fontSize = '34px'; });
    const senzaScorrimentoOrizzontale = async () => {
      const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      assert.ok(w.sw <= w.cw + 1, `scorrimento orizzontale: ${w.sw} > ${w.cw}`);
    };

    await page.goto(server.base);
    await page.waitForSelector('#md-vista');
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('md1:profilo', JSON.stringify({ nome: 'Prova' })); });

    await prova('Spesa a 34 px: segmentato a 3 voci senza sovrapposizioni, nessuno scorrimento orizzontale', async () => {
      await page.goto(server.base + '#/spesa');
      await page.waitForSelector('.sp .md-seg');
      await grande(); await page.waitForTimeout(200);
      const voci = await page.locator('.sp__corpo').locator('xpath=preceding-sibling::*[1]').locator('.md-seg__opt').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { t: e.innerText, x: r.left, y: r.top, r: r.right, b: r.bottom, sw: e.scrollWidth, cw: e.clientWidth }; }));
      assert.equal(voci.length, 3);
      for (let i = 0; i < voci.length; i += 1) {
        assert.ok(voci[i].sw <= voci[i].cw + 1, `"${voci[i].t}" tagliata`);
        for (let j = i + 1; j < voci.length; j += 1) {
          const a = voci[i]; const b = voci[j];
          const sovrapposte = a.x < b.r - 1 && b.x < a.r - 1 && a.y < b.b - 1 && b.y < a.b - 1;
          assert.ok(!sovrapposte, `"${a.t}" si sovrappone a "${b.t}"`);
        }
      }
      await senzaScorrimentoOrizzontale();
      await foto('spesa-34px');
    });

    await prova('Spesa a 34 px: foglio "Altro" con Condivisione e storico, sfumatura sopra "Genera lista"', async () => {
      await page.locator('#sp-altro').tap();
      await page.waitForSelector('.md-foglio .sp__menu-voce');
      assert.equal(await page.locator('.md-foglio .sp__menu-voce').count(), 2); // Condivisione e storico + Scontrini: cosa ho imparato (SC)
      await foto('spesa-34px-altro');
      await page.locator('.md-foglio button', { hasText: 'Chiudi' }).tap();
      // La barra fissa è una capsula di vetro (D4): sfocatura dichiarata nel CSS della Spesa.
      const barra = await page.evaluate(() => { const e = document.querySelector('.sp__barra-fissa'); const c = getComputedStyle(e); return { bf: c.backdropFilter || c.webkitBackdropFilter, pos: c.position }; });
      assert.equal(barra.pos, 'sticky');
      assert.match(barra.bf, /blur/);
    });

    await prova('Ricetta e editor: un solo Indietro e un solo titolo (A2), nessuno scorrimento orizzontale a 34 px', async () => {
      await page.goto(server.base + '#/ricette');
      await page.waitForSelector('a[href^="#/ricette/"]');
      const href = await page.locator('a.md-voce[href^="#/ricette/"], a[href^="#/ricette/"]:not([href*="nuova"])').first().getAttribute('href');
      await page.goto(server.base + href);
      await page.waitForSelector('.ric-dettaglio');
      const contaIndietro = () => page.evaluate(() => ({
        header: document.querySelectorAll('.md-header__indietro').length,
        contenuto: [...document.querySelectorAll('#md-vista a, #md-vista button')].filter((e) => e.querySelector('.md-icona') && /indietro|torna/i.test(e.getAttribute('aria-label') ?? '')).length,
        h1: document.querySelectorAll('#md-vista h1').length,
        titolo: document.getElementById('md-titolo').textContent,
        nome: document.querySelector('#md-vista h1')?.textContent,
      }));
      let c = await contaIndietro();
      assert.deepEqual([c.header, c.contenuto, c.h1], [1, 0, 1], JSON.stringify(c));
      assert.notEqual(c.titolo, c.nome);
      await grande(); await page.waitForTimeout(200);
      await senzaScorrimentoOrizzontale();
      await foto('ricetta-34px');
      await page.goto(server.base + href + '/modifica');
      await page.waitForSelector('.ric-editor');
      c = await contaIndietro();
      assert.deepEqual([c.header, c.contenuto, c.h1], [1, 0, 1], JSON.stringify(c));
      await grande(); await page.waitForTimeout(200);
      await senzaScorrimentoOrizzontale();
      await foto('editor-34px');
    });
    await context.close();
  }
  await browser.close();
  server.ferma();
  const errori = problemi.flat().filter((p) => !/favicon|404/.test(p.dettaglio));
  esiti.push({ nome: 'nessun errore di console o di rete', ok: errori.length === 0, dettaglio: JSON.stringify(errori.slice(0, 4)) });
  for (const e of esiti) console.log(`${e.ok ? 'OK  ' : 'KO  '} ${e.nome}${e.ok ? '' : '\n      ' + e.dettaglio}`);
  process.exit(esiti.every((e) => e.ok) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
