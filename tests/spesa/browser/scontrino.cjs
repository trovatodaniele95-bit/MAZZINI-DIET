// Prova dello scontrino → dispensa in Chromium che emula un iPhone (390×844), tema chiaro e scuro (pacchetto SC).
// NON fa parte di `npm test`. Uso (dalla radice del repository):
//   MD_PORTA=8033 node tests/spesa/browser/scontrino.cjs [cartella-screenshot]
// Percorso provato: "Incolla il testo" con uno scontrino realistico (righe in lista, righe fuori lista, una riga a peso, una che non è cibo),
// righe da completare evidenziate e Conferma bloccata, conferma con un solo Annulla, seconda volta lo stesso testo senza domande,
// memoria (correggi, dimentica), Chiudi spesa con il totale già pronto e senza somme doppie in dispensa.
// Controlla anche che Tesseract.js NON venga scaricato finché non si sceglie la foto, e che senza rete la foto proponga "Incolla il testo".
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { opzioniIphone, avviaServer, osservaPagina } = require('../../integrazione/browser/aiuti-browser.cjs');

const CARTELLA = process.argv[2] ?? null;
if (CARTELLA) fs.mkdirSync(CARTELLA, { recursive: true });
const esiti = [];
const foto = async (page, nome) => { if (CARTELLA) await page.screenshot({ path: path.join(CARTELLA, `${nome}.png`) }); };
const leggi = (page, k) => page.evaluate((x) => { const v = localStorage.getItem('md1:' + x); return v === null ? null : JSON.parse(v); }, k);

const SCONTRINO = `CONAD
VIA ROMA 12 - MILANO
P.IVA 01234567890
DOCUMENTO COMMERCIALE
LATTE SCREMATO 1L          1,29 A
BANANE
0,532 kg x 2,99 EUR/kg     1,59
SCONTO 10%                -0,16
YOGURT GRECO 0% 2 x 1,19   2,38 A
SALMONE AFFUMICATO 100G    3,99 A
FESA TACCHINO              4,50 B
MARMELLATA ALBICOCCA 350G  2,10 A
DETERSIVO PIATTI           1,50 B
SUBTOTALE                 17,35
TOTALE COMPLESSIVO        17,35
IVA 4%                     0,60
PAGAMENTO ELETTRONICO     17,35
ARRIVEDERCI E GRAZIE`;
const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

(async () => {
  const server = process.env.MD_BASE ? { base: process.env.MD_BASE, ferma() {} } : await avviaServer();
  const base = server.base.replace(/\/?$/, '/');
  const browser = await chromium.launch();
  const problemi = [];

  for (const schema of ['light', 'dark']) {
    const context = await browser.newContext(opzioniIphone({ colorScheme: schema, serviceWorkers: 'block' }));
    const page = await context.newPage();
    const p = osservaPagina(page, schema);
    problemi.push(p);
    const richiesteCdn = [];
    page.on('request', (r) => { if (/jsdelivr/.test(r.url())) richiesteCdn.push(r.url()); });
    const tocca = async (loc) => { await loc.waitFor({ state: 'visible', timeout: 4000 }); await loc.tap(); await page.waitForTimeout(120); };
    const prova = async (nome, fn) => {
      try { await fn(); esiti.push({ nome: `[${schema}] ${nome}`, ok: true }); } catch (e) { esiti.push({ nome: `[${schema}] ${nome}`, ok: false, dettaglio: String(e.message).split('\n').slice(0, 8).join(' | ') }); }
    };
    const annulla = async () => { await tocca(page.locator('.md-toast button', { hasText: 'Annulla' }).last()); };
    const apriRevisione = async (testo) => {
      await tocca(page.locator('#sp-scontrino'));
      await page.locator('.md-foglio textarea').fill(testo);
      await tocca(page.getByRole('button', { name: 'Leggi il testo' }));
      await page.locator('.sc__riga').first().waitFor();
    };

    await page.goto(base);
    await page.waitForSelector('#md-vista');
    await page.evaluate(() => {
      localStorage.clear();
      const s = (k, v) => localStorage.setItem('md1:' + k, JSON.stringify(v));
      s('profilo', { nome: '', altezzaCm: null, annoNascita: null, note: '' });
      s('impostazioni', { tema: 'auto', aggiustamentoKcal: 0, storicoAggiustamenti: [], onboardingFatto: true });
      s('persone', [{ id: 'daniele', nome: 'Daniele', principale: true }]);
      // Due prodotti in lista (voci a mano con alimento): il latte e le banane.
      s('spesa', { selezione: { giorni: [], esclusi: [], persone: ['daniele'], includiFissi: true }, spuntati: [], ricorrenti: [], ultimoScarico: null, vociManuali: [
        { id: 'm-latte', testo: 'Latte scremato', reparto: 'banco-frigo', alimentoId: 'latte-scremato', grammi: 2000 },
        { id: 'm-banana', testo: 'Banana', reparto: 'frutta', alimentoId: 'banana', grammi: 600 },
      ] });
    });
    await page.goto(base + '#/spesa');
    await page.reload();
    await page.waitForSelector('.sp');
    await tocca(page.getByRole('radio', { name: 'Lista' }));

    await prova('ingresso: foto con fotocamera e testo incollato; Tesseract non viene scaricato', async () => {
      assert.ok(await page.locator('#sp-scontrino').isVisible(), 'pulsante Aggiungi scontrino nella Lista');
      await tocca(page.locator('#sp-scontrino'));
      const f = page.locator('.md-foglio');
      assert.equal(await f.locator('input[type=file][capture=environment][accept="image/*"]').count(), 1);
      assert.match(await f.innerText(), /Fotografa lo scontrino/);
      assert.match(await f.innerText(), /Testo attivo/);
      assert.ok(await f.locator('textarea').isVisible());
      await foto(page, `${schema}-1-ingresso`);
      assert.deepEqual(richiesteCdn, [], 'nessuna richiesta a jsDelivr prima di scegliere una foto');
      assert.equal(await page.evaluate(() => typeof window.Tesseract), 'undefined');
      await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    });

    await prova('revisione: righe, riconosciute/proposte, righe da completare evidenziate, Conferma bloccata', async () => {
      await apriRevisione(SCONTRINO);
      assert.equal(await page.locator('.sc__riga').count(), 7);
      assert.equal(await page.locator('input[aria-label*="Totale dello scontrino"]').inputValue(), '17,35');
      // proposte dall'app (nessuna memoria): latte, banane, yogurt, salmone, fesa sono già abbinate
      const alimenti = await page.locator('.sc__riga .sc__alimento').allInnerTexts();
      assert.ok(alimenti.some((t) => /Latte scremato/.test(t)) && alimenti.some((t) => /Banana/.test(t)) && alimenti.some((t) => /Yogurt greco/.test(t)), alimenti.join('|'));
      // da completare: fesa (manca la quantità), marmellata e detersivo (nessun alimento)
      const manca = await page.locator('.sc__riga--manca').count();
      assert.equal(manca, 3, `righe evidenziate: ${manca}`);
      assert.match(await page.locator('.sc__riepilogo').innerText(), /3 da completare/);
      const bordo = await page.locator('.sc__riga--manca').first().evaluate((e) => getComputedStyle(e).borderTopWidth);
      assert.equal(bordo, '2px');
      await foto(page, `${schema}-2-revisione`);
      await tocca(page.locator('.md-foglio').getByRole('button', { name: 'Conferma' }));
      assert.ok(await page.locator('.md-toast', { hasText: 'Completa o ignora' }).count() > 0);
      assert.equal(await page.locator('.sc__riga').count(), 7, 'il foglio resta aperto');
      assert.equal(await leggi(page, 'scontrinoMemoria'), null, 'niente salvato');
    });

    await prova('completare: quantità, alimento scelto, riga ignorata; conferma con un solo Annulla', async () => {
      const riga = (t) => page.locator('.sc__riga', { hasText: t });
      await riga('FESA TACCHINO').locator('input[aria-label="g per pezzo"]').fill('200');
      await riga('MARMELLATA').locator('.sc__alimento').tap(); await page.waitForTimeout(150);
      await page.locator('.md-selettore input[type=search]').fill('miele');
      await tocca(page.locator('.md-selettore').getByRole('option', { name: /Miele/ }));
      assert.match(await riga('MARMELLATA').locator('.sc__alimento').innerText(), /Miele/);
      assert.equal(await riga('MARMELLATA').locator('input[aria-label="g per pezzo"]').inputValue(), '350', 'il formato letto è la confezione');
      await tocca(riga('DETERSIVO').getByRole('button', { name: 'Non è cibo: ignora' }));
      assert.equal(await page.locator('.sc__riga--manca').count(), 0);
      assert.match(await page.locator('.sc__riepilogo').innerText(), /6 in dispensa/);
      await foto(page, `${schema}-3-completato`);
      await tocca(page.locator('.md-foglio').getByRole('button', { name: 'Conferma' }));
      await page.waitForTimeout(250);
      const disp = Object.fromEntries((await leggi(page, 'dispensa')).map((d) => [d.alimentoId, d.grammi]));
      assert.deepEqual(disp, { 'latte-scremato': 1000, banana: 532, 'yogurt-greco-0': 1000, 'salmone-affumicato': 100, 'fesa-tacchino': 200, miele: 350 });
      const spesa = await leggi(page, 'spesa');
      assert.deepEqual(new Set(spesa.spuntati), new Set(['m-latte', 'm-banana']), 'le voci in lista sono prese, anche per una quantità parziale');
      assert.equal(spesa.totaleScontrini, 17.35);
      const mem = await leggi(page, 'scontrinoMemoria');
      assert.equal(mem.righe.length, 7);
      assert.equal(mem.righe.find((x) => x.chiave === 'detersivo piatti').ignora, true);
      assert.equal(mem.righe.find((x) => x.chiave === 'fesa tacchino').grammiPezzo, 200);
      assert.match(await page.locator('.md-toast').last().innerText(), /Scontrino aggiunto: 6 alimenti in dispensa, 4 fuori lista, 2 voci prese dalla lista/);
      await foto(page, `${schema}-4-lista-dopo`);
    });

    await prova('seconda volta lo stesso scontrino: tutto riconosciuto, nessuna domanda; un solo Annulla per tutto', async () => {
      const prima = { disp: await leggi(page, 'dispensa'), spesa: await leggi(page, 'spesa'), mem: await leggi(page, 'scontrinoMemoria') };
      await apriRevisione(SCONTRINO);
      assert.equal(await page.locator('.sc__riga--manca').count(), 0, 'nessuna riga da completare');
      assert.equal(await page.locator('.sc__badge', { hasText: 'Riconosciuta' }).count(), 6);
      assert.equal(await page.locator('.sc__badge', { hasText: 'Ignorata' }).count(), 1);
      assert.equal(await page.locator('.sc__badge', { hasText: 'Da confermare' }).count(), 0);
      await foto(page, `${schema}-5-seconda-volta`);
      await tocca(page.locator('.md-foglio').getByRole('button', { name: 'Conferma' }));
      await page.waitForTimeout(250);
      const disp = Object.fromEntries((await leggi(page, 'dispensa')).map((d) => [d.alimentoId, d.grammi]));
      assert.equal(disp['latte-scremato'], 2000);
      assert.equal(disp.miele, 700);
      assert.equal((await leggi(page, 'scontrinoMemoria')).righe.find((x) => x.chiave === 'banane').volte, 2);
      await annulla();
      assert.deepEqual(await leggi(page, 'dispensa'), prima.disp);
      assert.deepEqual(await leggi(page, 'spesa'), prima.spesa);
      assert.deepEqual(await leggi(page, 'scontrinoMemoria'), prima.mem);
    });

    await prova('Scontrini: cosa ho imparato — vedere, correggere, dimenticare (con Annulla)', async () => {
      await tocca(page.locator('#sp-altro'));
      await tocca(page.locator('.md-foglio').getByRole('button', { name: /^Scontrini: cosa ho imparato/ }));
      assert.equal(await page.locator('.sc__memoria').count(), 7);
      assert.match(await page.locator('.sc__memoria', { hasText: 'FESA TACCHINO' }).innerText(), /Fesa di tacchino · 200 g a pezzo/);
      assert.match(await page.locator('.sc__memoria', { hasText: 'DETERSIVO' }).innerText(), /Non è cibo/);
      await foto(page, `${schema}-6-memoria`);
      await tocca(page.getByRole('button', { name: 'Dimentica DETERSIVO PIATTI' }));
      assert.equal((await leggi(page, 'scontrinoMemoria')).righe.length, 6);
      assert.equal(await page.locator('.sc__memoria').count(), 6);
      await annulla();
      assert.equal((await leggi(page, 'scontrinoMemoria')).righe.length, 7);
      assert.equal(await page.locator('.sc__memoria').count(), 7, 'anche l\'Annulla ridisegna l\'elenco');
      await tocca(page.getByRole('button', { name: 'Correggi FESA TACCHINO' }));
      await page.locator('.md-foglio input[aria-label^="g per pezzo"]').last().fill('300');
      await tocca(page.locator('.md-foglio').getByRole('button', { name: 'Salva' }));
      assert.equal((await leggi(page, 'scontrinoMemoria')).righe.find((x) => x.chiave === 'fesa tacchino').grammiPezzo, 300);
      await page.keyboard.press('Escape'); await page.waitForTimeout(250);
      await page.keyboard.press('Escape'); await page.waitForTimeout(250);
      assert.equal(await page.locator('.md-sipario').count(), 0);
    });

    await prova('Chiudi spesa: totale dello scontrino già pronto, niente somme doppie in dispensa, scontrino anche da lì', async () => {
      const dispPrima = await leggi(page, 'dispensa');
      await tocca(page.getByRole('button', { name: 'Chiudi spesa' }));
      const f = page.locator('.md-foglio');
      assert.match(await f.innerText(), /già in dispensa dallo scontrino/);
      assert.equal(await f.locator('li[data-alimento]').count(), 0, 'banana e latte non si sommano una seconda volta');
      assert.equal(await f.locator('input[aria-label="Totale in euro"]').inputValue(), '17,35');
      assert.ok(await f.getByRole('button', { name: /Aggiungi scontrino/ }).isVisible(), 'Aggiungi scontrino anche in Chiudi spesa');
      await foto(page, `${schema}-7-chiudi-spesa`);
      await tocca(f.getByRole('button', { name: 'Chiudi e archivia' }));
      await page.waitForTimeout(250);
      assert.deepEqual(await leggi(page, 'dispensa'), dispPrima);
      const storico = await leggi(page, 'storicoSpese');
      assert.equal(storico[0].totale, 17.35);
      const spesa = await leggi(page, 'spesa');
      assert.deepEqual([spesa.spuntati, spesa.daScontrino, spesa.totaleScontrini], [[], [], 0]);
    });

    await prova('la memoria sta nello store come chiave di dati (quindi nel backup)', async () => {
      const chiavi = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('md1:')));
      assert.ok(chiavi.includes('md1:scontrinoMemoria'));
    });

    await prova('foto senza rete: il lettore non si scarica, compare il messaggio con "Incolla il testo"', async () => {
      await page.route('https://cdn.jsdelivr.net/**', (r) => r.abort('internetdisconnected'));
      await tocca(page.locator('#sp-scontrino'));
      await page.locator('.md-foglio input[capture=environment]').setInputFiles({ name: 'scontrino.png', mimeType: 'image/png', buffer: PNG_1X1 });
      await page.waitForFunction(() => /incolla il testo/i.test(document.querySelector('.sc__avviso')?.textContent ?? ''), null, { timeout: 8000 });
      assert.ok(richiesteCdn.length >= 1, 'solo scegliendo la foto parte il download');
      assert.equal(await page.evaluate(() => typeof window.Tesseract), 'undefined');
      assert.ok(await page.locator('.md-foglio textarea').isVisible());
      await foto(page, `${schema}-8-foto-senza-rete`);
      await page.unroute('https://cdn.jsdelivr.net/**');
    });

    await context.close();
  }
  await browser.close();
  server.ferma();

  const errori = problemi.flat().filter((p) => !/favicon|404/.test(p.dettaglio) && !/jsdelivr/.test(p.dettaglio) && !/Failed to load resource/.test(p.dettaglio));
  esiti.push({ nome: 'nessun errore di console o di rete (a parte il download del lettore, interrotto apposta)', ok: errori.length === 0, dettaglio: JSON.stringify(errori.slice(0, 4)) });
  for (const e of esiti) console.log(`${e.ok ? 'OK  ' : 'KO  '} ${e.nome}${e.ok ? '' : '\n      ' + e.dettaglio}`);
  process.exit(esiti.every((e) => e.ok) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
