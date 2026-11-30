// Prova nel browser dei dolci giorno per giorno (G3b/G3c): Oggi, Settimana, Spesa a 390×844, tema chiaro e scuro, anche con testo grande.
// NON fa parte di `npm test`. Uso (dalla radice del repository): node tests/spesa/browser/dolci.cjs [cartella-screenshot]
// Controlla: selettore del dolce in Oggi (Nessun dolce + 14 dolci con kcal, cambia solo il giorno corrente), due giorni con dolci diversi nella
// Settimana, giorno pizza con i soli dolci ammessi, Spesa (interruttore "Dolce" per giorno, contatore persone ≥ 44 px, quantità "di cui per ospiti"),
// "Dalla settimana" e scorciatoie che compilano anche i dolci, nessun errore di console, nessuno scorrimento orizzontale (anche con html.md-testo-grande).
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
    const testoGrande = (on) => page.evaluate((v) => {
      document.documentElement.style.fontSize = v ? '34px' : '';
      document.documentElement.classList.toggle('md-testo-grande', v);
    }, on);
    const vai = async (hash, attesa) => { await page.goto(base + hash); await page.reload(); await page.waitForSelector(attesa); await page.waitForTimeout(150); };

    await page.goto(base);
    await page.waitForSelector('#md-vista');
    // Dati di prova: profilo e impostazioni di base, nessun diario; il piano della settimana per la Spesa è preparato qui e scritto più sotto.
    const seme = await page.evaluate(async () => {
      const modulo = (rel) => import(new URL(rel, location.href).href);
      const { caricaCatalogo } = await modulo('nucleo/dati.js');
      const { oggiISO, aggiungiGiorni, giornoSettimana } = await modulo('nucleo/date.js');
      const cat = await caricaCatalogo();
      localStorage.clear();
      const s = (k, val) => localStorage.setItem('md1:' + k, JSON.stringify(val));
      s('profilo', { nome: '', altezzaCm: null, annoNascita: null, note: '' });
      s('impostazioni', { tema: 'auto', aggiustamentoKcal: 0, storicoAggiustamenti: [], onboardingFatto: true });
      const oggi = oggiISO();
      const dolci = cat.piano.dolci.map((d) => d.id);
      const pizza = cat.menu.pizza.dolciAmmessi;
      const date = Array.from({ length: 7 }, (_, i) => aggiungiGiorni(oggi, i));
      const opz = (d) => cat.menu.giorni.find((x) => x.giorno === giornoSettimana(d)) ?? {};
      // Spesa: giorno 1 dolce A, giorno 2 dolce B (diversi), giorno 3 "Nessun dolce", giorno 4 pizza (dolce ammesso).
      const piano = {};
      const aggiungi = (i, extra) => { const d = date[i]; piano[d] = { tipo: 'OFF', pranzo: opz(d).pranzo?.[0] ?? null, cena: opz(d).cena?.[0] ?? null, ...extra }; };
      aggiungi(1, { dolce: dolci[2] }); aggiungi(2, { dolce: dolci[5] }); aggiungi(3, { dolce: null }); aggiungi(4, { pizza: true, dolce: pizza[0] });
      return { oggi, date, giorni: date.map((d) => giornoSettimana(d)), dolci, pizza, piano };
    });
    assert.equal(seme.dolci.length, 14);

    await prova('Oggi: selettore con "Nessun dolce" + 14 dolci con kcal, cambia solo il giorno corrente', async () => {
      await vai('#/oggi', '.oggi-pasto');
      const sel = page.locator('select[aria-label="Dolce"]');
      await sel.waitFor({ state: 'visible' });
      const opz = await sel.locator('option').evaluateAll((os) => os.map((o) => ({ v: o.value, t: o.textContent })));
      assert.equal(opz.length, 15, `opzioni: ${opz.length}`);
      assert.equal(opz[0].t, 'Nessun dolce');
      assert.ok(opz.slice(1).every((o) => / · \d+ kcal$/.test(o.t)), 'ogni dolce mostra le kcal');
      await sel.selectOption(seme.dolci[3]);
      await page.waitForTimeout(250);
      const diario = await leggi(page, 'diario');
      assert.equal(diario[seme.oggi].scelte.dolce, seme.dolci[3]);
      assert.deepEqual(Object.keys(diario), [seme.oggi], 'nessun altro giorno toccato');
      await testoGrande(true); await senzaScorrimentoOrizzontale(); await foto('oggi-dolce'); await testoGrande(false);
    });

    await prova('Settimana: due giorni con dolci diversi, "Nessun dolce" e giorno pizza con i soli dolci ammessi', async () => {
      await vai('#/oggi/settimana', '.piano__giorno');
      const date = await page.locator('.piano__giorno').evaluateAll((els) => els.map((e) => e.dataset.data));
      assert.ok(date.length >= 7);
      const imposta = async (i, valore) => { await page.locator('.piano__giorno').nth(i).locator('select.piano__dolce').selectOption(valore); await page.waitForTimeout(250); };
      await imposta(0, seme.dolci[1]); await imposta(1, seme.dolci[6]); await imposta(2, '');
      const piano = await leggi(page, 'pianoSettimana');
      assert.equal(piano[date[0]].dolce, seme.dolci[1]);
      assert.equal(piano[date[1]].dolce, seme.dolci[6]);
      assert.equal(piano[date[2]].dolce, null);
      // Giorno pizza: solo i dolci ammessi (più "Nessun dolce").
      await page.locator('.piano__giorno').nth(3).locator('.oggi-pizza').tap();
      await page.waitForTimeout(300);
      const valori = await page.locator('.piano__giorno').nth(3).locator('select.piano__dolce option').evaluateAll((os) => os.map((o) => o.value));
      assert.deepEqual(valori.filter((v) => v !== ''), seme.pizza, `dolci nel giorno pizza: ${valori}`);
      assert.equal(valori[0], '');
      await testoGrande(true); await senzaScorrimentoOrizzontale(); await foto('settimana'); await testoGrande(false);
    });

    await prova('Spesa: "Dalla settimana" compila pasti e dolci (nessun dolce lasciato fuori, 1 persona)', async () => {
      await page.evaluate((piano) => { localStorage.setItem('md1:pianoSettimana', JSON.stringify(piano)); localStorage.removeItem('md1:spesa'); }, seme.piano);
      await vai('#/spesa', '.sp');
      await page.getByRole('button', { name: 'Dalla settimana' }).tap();
      await page.waitForTimeout(250);
      const selezione = (await leggi(page, 'spesa')).selezione;
      const per = Object.fromEntries(selezione.dolci.map((d) => [d.giorno, d]));
      assert.equal(per[seme.giorni[1]]?.dolceId, seme.dolci[2]);
      assert.equal(per[seme.giorni[2]]?.dolceId, seme.dolci[5]);
      assert.equal(per[seme.giorni[3]], undefined, 'giorno con "Nessun dolce": nessun dolce');
      assert.equal(per[seme.giorni[4]]?.dolceId, seme.pizza[0]);
      assert.ok(selezione.dolci.every((d) => d.persone === 1));
      assert.ok(selezione.dolci.every((d) => selezione.pasti.some((p) => p.giorno === d.giorno)), 'solo giorni con pasti scelti');
      assert.ok(await page.locator('.sp__dolce-chip[aria-pressed="true"]').count() >= 3);
      await foto('spesa-dalla-settimana');
    });

    await prova('Spesa: "Tutta la settimana" compila anche i dolci (predefinito dove il piano non dice nulla)', async () => {
      await page.getByRole('button', { name: 'Tutta la settimana' }).tap();
      await page.waitForTimeout(250);
      const { dolci, pasti } = (await leggi(page, 'spesa')).selezione;
      assert.equal(new Set(pasti.map((p) => p.giorno)).size, 7);
      assert.equal(dolci.length, 6, `dolci: ${dolci.length} (7 giorni meno quello senza dolce)`);
      assert.ok(dolci.every((d) => d.persone === 1));
    });

    await prova('Spesa: interruttore "Dolce" per giorno, contatore persone ≥ 44 px e quantità "di cui per ospiti"', async () => {
      await page.getByRole('button', { name: 'Azzera' }).tap();
      await page.getByRole('button', { name: 'Prossimi 3 giorni' }).tap();
      await page.waitForTimeout(250);
      const chip = page.locator('.sp__dolce-chip').first();
      const nomeChip = await chip.getAttribute('aria-label');
      if ((await chip.getAttribute('aria-pressed')) === 'false') await chip.tap();
      await page.waitForTimeout(200);
      const riga = page.locator('.sp__dolce-riga', { has: page.locator(`[aria-label="${nomeChip}"][aria-pressed="true"]`) }).first();
      await riga.locator('select.sp__dolce').waitFor({ state: 'visible' });
      assert.equal(await riga.locator('select.sp__dolce option').count(), 14);
      for (const nome of ['Una persona in meno', 'Una persona in più']) {
        const b = await riga.getByRole('button', { name: nome }).boundingBox();
        assert.ok(b.width >= 44 && b.height >= 44, `${nome}: ${b.width}×${b.height}`);
      }
      await riga.getByRole('button', { name: 'Una persona in più' }).tap();
      await riga.getByRole('button', { name: 'Una persona in più' }).tap();
      assert.match(await riga.locator('.sp__ospiti-valore').innerText(), /^3 persone$/);
      await testoGrande(true); await senzaScorrimentoOrizzontale(); await foto('spesa-dolci-testo-grande'); await testoGrande(false);
      await page.locator('.sp__barra-fissa button').tap();
      await page.waitForSelector('.sp__reparto');
      const dicui = await page.locator('.sp__di-cui').allInnerTexts();
      assert.ok(dicui.length > 0 && dicui.every((t) => /^di cui per ospiti: /.test(t)), `quantità per ospiti: ${dicui.length}`);
      await testoGrande(true); await senzaScorrimentoOrizzontale(); await foto('spesa-lista'); await testoGrande(false);
    });

    await context.close();
  }

  await browser.close();
  server.ferma();
  let ko = 0;
  for (const e of esiti) { if (!e.ok) ko += 1; console.log(`${e.ok ? 'OK  ' : 'KO  '} ${e.nome}${e.ok ? '' : ' — ' + e.dettaglio}`); }
  const tutti = problemi.flat();
  for (const p of tutti) console.log(`PROBLEMA [${p.dove}] ${p.tipo}: ${p.dettaglio}`);
  console.log(`\n${esiti.length - ko}/${esiti.length} prove superate, ${tutti.length} errori di pagina`);
  process.exit(ko || tutti.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
