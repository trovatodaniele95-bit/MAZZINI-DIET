// Prova del pacchetto S1 (Settimana → Spesa dal piano) in Chromium che emula un iPhone (390×844), tema chiaro e scuro, anche a testo grande (34 px).
// NON fa parte di `npm test`. Uso (dalla radice): node tests/spesa/browser/settimana-spesa.cjs [cartella-screenshot]
// Flusso: Settimana → programmo il martedì con 2 ospiti a cena → in Spesa scelgo il martedì → la lista ha le porzioni degli ospiti.
// Controlla anche: barra schede (Oggi, Settimana, Ricette, Spesa, Progressi), "Componi un piatto" da un pasto con ritorno alla Settimana,
// "Copia dal giorno" e "Ripeti la settimana scorsa", pasto fuori casa escluso dalla Spesa, nessun errore di console, nessuno scorrimento orizzontale.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { opzioniIphone, avviaServer, osservaPagina } = require('../../integrazione/browser/aiuti-browser.cjs');

const CARTELLA = process.argv[2] ?? null;
if (CARTELLA) fs.mkdirSync(CARTELLA, { recursive: true });
const esiti = [];
const leggi = (page, k) => page.evaluate((x) => { const v = localStorage.getItem('md1:' + x); return v === null ? null : JSON.parse(v); }, k);

(async () => {
  const server = process.env.MD_BASE ? { base: process.env.MD_BASE, ferma() {} } : await avviaServer();
  const base = server.base.replace(/\/?$/, '/');
  const browser = await chromium.launch();
  const problemi = [];

  for (const schema of ['light', 'dark']) {
    const context = await browser.newContext(opzioniIphone({ colorScheme: schema }));
    const page = await context.newPage();
    problemi.push(osservaPagina(page, schema));
    const foto = async (nome) => { if (CARTELLA) await page.screenshot({ path: path.join(CARTELLA, `${schema}-${nome}.png`) }); };
    const prova = async (nome, fn) => {
      try { await fn(); esiti.push({ nome: `[${schema}] ${nome}`, ok: true }); } catch (e) { esiti.push({ nome: `[${schema}] ${nome}`, ok: false, dettaglio: String(e.message).split('\n').slice(0, 5).join(' | ') }); }
    };
    const senzaScorrimentoOrizzontale = async () => {
      const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      assert.ok(w.sw <= w.cw + 1, `scorrimento orizzontale: ${w.sw} > ${w.cw}`);
    };
    const testoGrande = (on) => page.evaluate((v) => { document.documentElement.style.fontSize = v ? '34px' : ''; document.documentElement.classList.toggle('md-testo-grande', v); }, on);
    const vai = async (hash, attesa) => { await page.goto(base + hash); await page.reload(); await page.waitForSelector(attesa); await page.waitForTimeout(150); };

    await page.goto(base);
    await page.waitForSelector('#md-vista');
    const seme = await page.evaluate(async () => {
      const modulo = (rel) => import(new URL(rel, location.href).href);
      const { oggiISO, aggiungiGiorni, giornoSettimana } = await modulo('nucleo/date.js');
      localStorage.clear();
      localStorage.setItem('md1:impostazioni', JSON.stringify({ tema: 'auto', aggiustamentoKcal: 0, storicoAggiustamenti: [], onboardingFatto: true }));
      const oggi = oggiISO();
      // Il primo martedì dei prossimi 14 giorni (può essere oggi).
      const martedi = Array.from({ length: 14 }, (_, i) => aggiungiGiorni(oggi, i)).find((d) => giornoSettimana(d) === 'mar');
      return { oggi, martedi };
    });

    await prova('barra schede: Oggi, Settimana, Ricette, Spesa, Progressi (Settimana attiva, icona piena)', async () => {
      await vai('#/settimana', '.piano__giorno');
      assert.deepEqual(await page.locator('.md-tabbar__voce span').allInnerTexts(), ['Oggi', 'Settimana', 'Ricette', 'Spesa', 'Progressi']);
      const att = await page.evaluate(() => { const v = document.querySelector('.md-tabbar__voce[aria-current="page"]'); return { id: v.dataset.schermata, piena: getComputedStyle(v.querySelector('.md-icona--piena')).display !== 'none' }; });
      assert.deepEqual(att, { id: 'settimana', piena: true });
      assert.equal(await page.locator('.piano__giorno').count(), 14);
      assert.equal(await page.locator('.piano__giorno').first().getAttribute('data-data'), seme.oggi, 'oggi in cima');
      await foto('1-settimana');
      await testoGrande(true); await senzaScorrimentoOrizzontale(); await foto('1b-settimana-testo-grande'); await testoGrande(false);
    });

    await prova('programmo il martedì con 2 ospiti a cena → in Spesa scelgo il martedì → la lista ha le porzioni degli ospiti', async () => {
      await vai('#/settimana', '.piano__giorno');
      const card = page.locator(`.piano__giorno[data-data="${seme.martedi}"]`);
      await card.scrollIntoViewIfNeeded();
      const piu = card.getByRole('button', { name: /^Aggiungi un ospite, cena/ });
      for (const x of [piu, card.getByRole('button', { name: /^Togli un ospite, cena/ })]) { const b = await x.boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, `${b.width}×${b.height}`); }
      await piu.tap(); await piu.tap();
      assert.match(await card.locator('.piano__ospiti-valore').nth(1).innerText(), /2 ospiti/);
      assert.deepEqual((await leggi(page, 'pianoSettimana'))[seme.martedi].ospiti, { cena: 2, dolce: 2 }); // il dolce segue la cena finché non lo cambi
      await foto('2-martedi-2-ospiti');
      // Spesa: scelgo solo il martedì.
      await vai('#/spesa', '.sp');
      await page.getByRole('radio', { name: 'Pasti' }).tap();
      await page.locator(`.sp__giorno[data-data="${seme.martedi}"]`).getByRole('button').first().tap();
      const sel = (await leggi(page, 'spesa')).selezione;
      assert.deepEqual(sel.giorni, [seme.martedi]);
      const riga = page.locator(`.sp__giorno[data-data="${seme.martedi}"]`);
      assert.match(await riga.innerText(), /2 ospiti \(dal piano\)/);
      assert.match(await page.locator('.sp__ospiti-riepilogo').innerText(), /2 porzioni in più/);
      await foto('3-spesa-pasti');
      await testoGrande(true); await senzaScorrimentoOrizzontale(); await foto('3b-spesa-pasti-testo-grande'); await testoGrande(false);
      await page.locator('.sp__barra-fissa button').tap();
      await page.waitForSelector('.sp__reparto');
      assert.ok((await page.getByText(/di cui per ospiti: \d+ g/).count()) > 0, 'porzioni degli ospiti in lista');
      assert.match(await page.locator('.sp__riepilogo').innerText(), /2 porzioni per ospiti/);
      await foto('4-spesa-lista');
    });

    await prova('un pasto fuori casa nella Settimana non entra nella Spesa', async () => {
      await vai('#/settimana', '.piano__giorno');
      const card = page.locator(`.piano__giorno[data-data="${seme.martedi}"]`);
      await card.scrollIntoViewIfNeeded();
      await card.getByRole('button', { name: /^Cena di .* fuori casa$/ }).tap();
      assert.deepEqual((await leggi(page, 'pianoSettimana'))[seme.martedi].fuori, ['cena']);
      await vai('#/spesa', '.sp');
      await page.getByRole('radio', { name: 'Pasti' }).tap();
      const riga = page.locator(`.sp__giorno[data-data="${seme.martedi}"]`);
      assert.match(await riga.innerText(), /Fuori casa/);
      await page.getByRole('radio', { name: 'Lista' }).tap();
      assert.equal(await page.getByText(/di cui per ospiti/).count(), 0, 'la cena fuori casa non ha ospiti in lista');
      await vai('#/settimana', '.piano__giorno');
      await page.locator(`.piano__giorno[data-data="${seme.martedi}"]`).getByRole('button', { name: /^Cena di .* fuori casa$/ }).tap();
    });

    await prova('"Componi un piatto" da un pasto: apre il Costruttore per quel giorno e, salvato, torna alla Settimana', async () => {
      await vai('#/settimana', '.piano__giorno');
      const card = page.locator(`.piano__giorno[data-data="${seme.martedi}"]`);
      await card.scrollIntoViewIfNeeded();
      await card.getByRole('link', { name: 'Componi un piatto' }).nth(1).tap();
      await page.waitForSelector('.cos-barra__usa');
      assert.ok(page.url().endsWith(`#/costruttore/${seme.martedi}/cena`), page.url());
      assert.equal(await page.locator('.md-tabbar__voce[aria-current="page"]').getAttribute('data-schermata'), 'settimana');
      assert.match(await page.locator('.cos-barra__usa').innerText(), /^Usa a cena del \d\d\/\d\d$/);
      await foto('5-costruttore-da-settimana');
      await page.locator('.cos-barra__usa').tap();
      await page.waitForSelector('.piano__giorno');
      assert.ok(page.url().endsWith('#/settimana'));
      const diario = await leggi(page, 'diario');
      assert.equal(diario[seme.martedi].pasti.cena.origine, 'costruttore');
    });

    await prova('Ricette: "Componi un piatto" apre il Costruttore (per oggi, Indietro a Ricette)', async () => {
      await vai('#/ricette', '.ric-componi');
      await page.locator('.ric-componi').tap();
      await page.waitForSelector('.cos-barra__usa');
      assert.match(await page.locator('.cos-barra__usa').innerText(), /oggi$/);
      assert.equal(await page.locator('.md-tabbar__voce[aria-current="page"]').getAttribute('data-schermata'), 'ricette');
    });

    await prova('Copia dal giorno e Ripeti la settimana scorsa (con Annulla)', async () => {
      await page.evaluate((oggi) => {
        const d = new Date(oggi + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 7);
        const ieri7 = d.toISOString().slice(0, 10);
        localStorage.setItem('md1:pianoSettimana', JSON.stringify({ [ieri7]: { tipo: 'ON', pranzo: null, cena: null, pizza: false } }));
        localStorage.removeItem('md1:diario');
      }, seme.oggi);
      await vai('#/settimana', '.piano__giorno');
      await page.getByRole('button', { name: 'Ripeti la settimana scorsa' }).tap();
      await page.locator('.md-sipario').getByRole('button', { name: 'Ripeti', exact: true }).tap();
      await page.waitForTimeout(300);
      assert.equal((await leggi(page, 'pianoSettimana'))[seme.oggi].tipo, 'ON', 'oggi prende il tipo di sette giorni fa');
      await page.locator('.md-toast button', { hasText: 'Annulla' }).tap();
      assert.equal((await leggi(page, 'pianoSettimana'))[seme.oggi], undefined);
      await page.getByRole('button', { name: /Copia dal giorno/ }).tap();
      await page.locator('.md-foglio').getByRole('button', { name: 'Copia', exact: true }).tap();
      await page.waitForTimeout(300);
      assert.equal((await leggi(page, 'pianoSettimana'))[seme.oggi].tipo, 'ON');
      await foto('6-copia');
    });

    await context.close();
  }
  await browser.close();
  server.ferma();
  let ko = 0;
  for (const e of esiti) { if (!e.ok) ko += 1; console.log(`${e.ok ? 'OK  ' : 'KO  '} ${e.nome}${e.ok ? '' : ' — ' + e.dettaglio}`); }
  const tutti = problemi.flat().filter((p) => !/favicon|404/.test(p.dettaglio));
  for (const p of tutti) console.log(`PROBLEMA [${p.dove}] ${p.tipo}: ${p.dettaglio}`);
  console.log(`\n${esiti.length - ko}/${esiti.length} prove superate, ${tutti.length} errori di pagina`);
  process.exit(ko || tutti.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
