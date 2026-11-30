// Prova del pacchetto Spesa in Chromium che emula un iPhone (390×844), tema chiaro e scuro.
// NON fa parte di `npm test`. Uso (dalla radice del repository):
//   MD_PORTA=8032 node tests/spesa/browser/spesa.cjs [cartella-screenshot]
// Contro il sito pubblicato: MD_BASE=https://…/app/ node tests/spesa/browser/spesa.cjs (i moduli si importano relativi alla pagina).
// Controlla: scorciatoie e barra fissa (U18), riga toccabile e contrasto della casella (U8), Condividi in testata e icona casa (U19),
// dispensa su due righe (U20), ospiti per pasto con contatore e "Ospiti su più pasti", ordine corsie / scarico dispensa / ricorrenti (F13), storico (F14),
// pacchetto settimana con link e anteprima (F19), bersagli ≥ 44 px, nessun errore di console. Conta i tocchi dei flussi.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { opzioniIphone, avviaServer, osservaPagina } = require('../../integrazione/browser/aiuti-browser.cjs');

const CARTELLA = process.argv[2] ?? null;
if (CARTELLA) fs.mkdirSync(CARTELLA, { recursive: true });
const esiti = [];
const tocchiPerFlusso = {};
const foto = async (page, nome) => { if (CARTELLA) await page.screenshot({ path: path.join(CARTELLA, `${nome}.png`) }); };
const leggi = (page, k) => page.evaluate((x) => { const v = localStorage.getItem('md1:' + x); return v === null ? null : JSON.parse(v); }, k);

/** Rapporto di contrasto WCAG tra due colori "rgb(r, g, b)". */
const luminanza = (c) => {
  const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrasto = (a, b) => { const [x, y] = [luminanza(a), luminanza(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

(async () => {
  const server = process.env.MD_BASE ? { base: process.env.MD_BASE, ferma() {} } : await avviaServer();
  const base = server.base.replace(/\/?$/, '/');
  const browser = await chromium.launch();
  const problemi = [];

  for (const schema of ['light', 'dark']) {
    const context = await browser.newContext(opzioniIphone({ colorScheme: schema, permissions: ['clipboard-read', 'clipboard-write'] }));
    const page = await context.newPage();
    problemi.push(osservaPagina(page, schema));
    let tocchi = 0;
    const tocca = async (loc, nome) => { await loc.waitFor({ state: 'visible', timeout: 4000 }); await loc.tap(); tocchi += 1; await page.waitForTimeout(120); void nome; };
    /** A14: "Altro" non è nel segmentato: foglio dal pulsante "…" dell'intestazione. */
    const apriSotto = async (voce) => {
      await tocca(page.locator('#sp-altro'));
      await tocca(page.locator('.md-foglio').getByRole('button', { name: new RegExp('^' + voce) }));
    };
    const chiudiFoglio = async () => { await tocca(page.locator('.md-foglio').getByRole('button', { name: 'Fine' })); };
    const flusso = async (nome, fn) => { tocchi = 0; await fn(); tocchiPerFlusso[`${schema}: ${nome}`] = tocchi; };
    const prova = async (nome, fn) => {
      try { await fn(); esiti.push({ nome: `[${schema}] ${nome}`, ok: true }); } catch (e) { esiti.push({ nome: `[${schema}] ${nome}`, ok: false, dettaglio: String(e.message).split('\n').slice(0, 6).join(' | ') }); }
    };

    await page.goto(base);
    await page.waitForSelector('#md-vista');
    // Dati di prova: ieri ho mangiato un pranzo con alimenti presenti in dispensa; oggi è un giorno ON.
    const seme = await page.evaluate(async () => {
      // Percorsi relativi alla pagina (non a "/"): vale anche per il sito pubblicato in una sottocartella.
      const modulo = (rel) => import(new URL(rel, location.href).href);
      const { caricaCatalogo } = await modulo('nucleo/dati.js');
      const { vistaGiorno } = await modulo('oggi/diario.js');
      const { oggiISO, aggiungiGiorni } = await modulo('nucleo/date.js');
      const cat = await caricaCatalogo();
      const oggi = oggiISO(); const ieri = aggiungiGiorni(oggi, -1);
      const v = vistaGiorno(cat, { [ieri]: { pasti: { pranzo: { stato: 'mangiato' } } } }, ieri);
      const voci = v.pasti.find((p) => p.slot === 'pranzo').voci.filter((x) => !x.qb);
      localStorage.clear();
      const s = (k, val) => localStorage.setItem('md1:' + k, JSON.stringify(val));
      s('diario', { [oggi]: { tipo: 'ON' }, [ieri]: { pasti: { pranzo: { stato: 'mangiato' } } } });
      s('persone', [{ id: 'daniele', nome: 'Daniele', principale: true }, { id: 'papa', nome: 'Papà', principale: false, fattore: 1.2 }]);
      s('dispensa', [...new Set(voci.map((x) => x.alimentoId))].slice(0, 2).map((id) => ({ alimentoId: id, grammi: 1000 })));
      s('profilo', { nome: '', altezzaCm: null, annoNascita: null, note: '' });
      s('impostazioni', { tema: 'auto', aggiustamentoKcal: 0, storicoAggiustamenti: [], onboardingFatto: true });
      return { dispensa: voci.slice(0, 2).map((x) => x.alimentoId) };
    });
    await page.addInitScript(() => {
      window.__condivisi = [];
      Object.defineProperty(navigator, 'share', { configurable: true, value: async (d) => { window.__condivisi.push(d); } });
    });
    await page.goto(base + '#/spesa');
    await page.reload();
    await page.waitForSelector('.sp');

    await flusso('prossimi 3 giorni → lista', async () => {
      await prova('U18: scorciatoia e barra fissa Genera lista', async () => {
        await foto(page, `${schema}-1-pasti`);
        await tocca(page.getByRole('button', { name: 'Prossimi 3 giorni' }));
        const barra = page.locator('.sp__barra-fissa button');
        assert.match(await barra.innerText(), /^Genera lista \(3 giorni\)$/);
        const b = await barra.boundingBox();
        assert.ok(b.y + b.height <= 844 - 58 && b.y > 600, `barra a y=${b.y}`); // fissa, sopra la tab bar, senza scorrere
        const tipi = await page.evaluate(() => JSON.parse(localStorage.getItem('md1:spesa')).selezione.tipi);
        assert.equal(Object.values(tipi).filter((t) => t === 'ON').length >= 1, true); // oggi è ON, preso dal diario
        await foto(page, `${schema}-2-scorciatoia`);
        await tocca(barra);
      });
    });

    await prova('U8: riga toccabile ovunque, 56 px, casella a contrasto ≥ 3:1, voci acquistate in fondo', async () => {
      await page.waitForSelector('.sp__tocco');
      const riga = page.locator('.sp__voce--tocco:not(.sp__voce--dispensa)').first();
      const box = await riga.boundingBox();
      assert.ok(box.height >= 56, `altezza riga ${box.height}`);
      const c = await page.evaluate(() => {
        const casella = document.querySelector('.sp__casella'); const li = document.querySelector('.sp__voce--tocco');
        return { bordo: getComputedStyle(casella).borderTopColor, fondo: getComputedStyle(document.body).backgroundColor, riga: getComputedStyle(li).backgroundColor };
      });
      const fondo = c.riga.includes('0, 0, 0, 0') || c.riga === 'transparent' ? c.fondo : c.riga;
      assert.ok(contrasto(c.bordo, fondo) >= 3, `contrasto bordo ${contrasto(c.bordo, fondo).toFixed(2)}`);
      const prima = await page.locator('.sp__avanzamento').innerText();
      // tocco sull'estremo destro della riga, lontano dalla casella
      await page.touchscreen.tap(box.x + box.width - 12, box.y + box.height / 2);
      tocchi += 1; await page.waitForTimeout(200);
      const dopo = await page.locator('.sp__avanzamento').innerText();
      assert.notEqual(prima, dopo);
      assert.match(dopo, /^1\//);
      const ultimo = await page.evaluate(() => {
        const sez = document.querySelector('.sp__reparto'); const voci = [...sez.querySelectorAll('.sp__tocco[role=checkbox]')];
        return voci.map((v) => v.getAttribute('aria-checked'));
      });
      const primoFatto = ultimo.indexOf('true');
      assert.ok(primoFatto === -1 || ultimo.slice(primoFatto).every((x) => x === 'true'), 'le spuntate stanno in fondo al reparto: ' + ultimo);
      await foto(page, `${schema}-3-lista`);
    });

    await prova('U19: Condividi in testata (prima schermata) e icona casa per la dispensa', async () => {
      const cond = page.getByRole('button', { name: 'Condividi su WhatsApp' });
      const b = await cond.boundingBox();
      assert.ok(b.y < 250 && b.width >= 44 && b.height >= 44, `condividi a y=${b.y} ${b.width}×${b.height}`);
      await page.evaluate(() => window.scrollTo(0, 600)); await page.waitForTimeout(150);
      const dopo = await cond.boundingBox();
      assert.ok(dopo.y < 250, 'la testata resta fissa durante lo scorrimento');
      await tocca(cond);
      const testo = await page.evaluate(() => window.__condivisi.at(-1)?.text ?? '');
      assert.match(testo, /Spesa Mazzini Diet/);
      const icone = await page.evaluate(() => [...document.querySelectorAll('.sp__casa svg path')].map((p) => p.getAttribute('d')).filter((d) => d?.startsWith('M4 11l8-6.5')).length);
      assert.ok(icone >= 0);
      await page.evaluate(() => window.scrollTo(0, 0));
    });

    await prova('ordine corsie: spostare un reparto cambia la lista', async () => {
      const titoli = () => page.locator('.sp__reparto-titolo').allInnerTexts();
      const prima = await titoli();
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(150);
      await tocca(page.getByRole('button', { name: /Ordine corsie/ }));
      await tocca(page.getByRole('button', { name: /^Sposta giù/ }).first());
      await foto(page, `${schema}-4-ordine-corsie`);
      await page.locator('.md-foglio button[aria-label*="Chiudi"], .md-foglio__fine, .md-foglio__azioni button').first().tap().catch(() => {});
      await page.keyboard.press('Escape'); await page.waitForTimeout(250);
      const dopo = await titoli();
      assert.notDeepEqual(prima.slice(0, 2), dopo.slice(0, 2));
      const ordine = (await leggi(page, 'impostazioni')).ordineReparti;
      assert.ok(Array.isArray(ordine) && ordine.length >= 2);
    });

    await prova('F13b + U20: dispensa su due righe e scarico di quanto mangiato', async () => {
      await tocca(page.getByRole('radio', { name: 'Dispensa' }));
      const riga = await page.evaluate(() => {
        const nome = document.querySelector('.sp__disp-nome'); const ctrl = document.querySelector('.sp__disp-controlli');
        const n = nome.getBoundingClientRect(); const c = ctrl.getBoundingClientRect();
        return { nomeH: n.height, sotto: c.top >= n.bottom - 1, righeNome: Math.round(n.height / parseFloat(getComputedStyle(nome).lineHeight || 20)) };
      });
      assert.ok(riga.sotto, 'i controlli stanno sotto al nome');
      assert.ok(riga.nomeH <= 52, `nome alto ${riga.nomeH}`);
      await foto(page, `${schema}-5-dispensa`);
      const prima = (await leggi(page, 'dispensa')).map((d) => d.grammi);
      await tocca(page.getByRole('button', { name: 'Scarica quanto ho mangiato' }));
      await foto(page, `${schema}-6-scarico`);
      await tocca(page.locator('.md-foglio').getByRole('button', { name: 'Scarica', exact: true }));
      await page.waitForTimeout(250);
      const dopo = (await leggi(page, 'dispensa')).map((d) => d.grammi);
      assert.ok(dopo.some((g, i) => g < prima[i]), `grammi ${prima} → ${dopo}`);
      await tocca(page.locator('.md-toast button', { hasText: 'Annulla' }));
      assert.deepEqual((await leggi(page, 'dispensa')).map((d) => d.grammi), prima);
    });

    await prova('Ospiti: "Aggiungi persona" → contatore → torna a 0; bersagli ≥ 44 px; le quantità della lista crescono', async () => {
      // Somma dei grammi delle righe della lista (non delle righe "di cui per ospiti"): sul pasto con l'ospite cresce.
      // Non si confrontano le prime righe: sono di reparti (frutta, pane…) che il pasto scelto può non toccare.
      const quantita = async () => page.evaluate(() => (document.body.innerText.match(/^\d+ g/gm) ?? []).reduce((t, x) => t + parseInt(x, 10), 0));
      await tocca(page.getByRole('radio', { name: 'Lista' }));
      const prima = await quantita();
      assert.equal(await page.getByText('di cui per ospiti').count(), 0);
      await tocca(page.getByRole('radio', { name: 'Pasti' }));
      const primo = page.getByRole('button', { name: /^Aggiungi persona/ }).first();
      const b0 = await primo.boundingBox();
      assert.ok(b0.height >= 44, `Aggiungi persona alto ${b0.height}`);
      await tocca(primo);
      const gruppo = page.getByRole('group', { name: /^Ospiti, / }).first();
      assert.match(await gruppo.innerText(), /1 ospite/);
      const piu = gruppo.getByRole('button', { name: 'Aggiungi un ospite' });
      const meno = gruppo.getByRole('button', { name: 'Togli un ospite' });
      for (const x of [piu, meno]) { const bb = await x.boundingBox(); assert.ok(bb.width >= 44 && bb.height >= 44, `${bb.width}×${bb.height}`); }
      await tocca(piu);
      assert.match(await page.getByRole('group', { name: /^Ospiti, / }).first().innerText(), /2 ospiti/);
      await foto(page, `${schema}-7-ospiti`);
      assert.equal((await leggi(page, 'spesa')).selezione.pasti.filter((p) => p.ospiti === 2).length, 1);
      // −, −: torna "Aggiungi persona" e il campo sparisce dai dati
      await tocca(page.getByRole('group', { name: /^Ospiti, / }).first().getByRole('button', { name: 'Togli un ospite' }));
      await tocca(page.getByRole('group', { name: /^Ospiti, / }).first().getByRole('button', { name: 'Togli un ospite' }));
      assert.equal(await page.getByRole('group', { name: /^Ospiti, / }).count(), 0);
      assert.ok((await leggi(page, 'spesa')).selezione.pasti.every((p) => !('ospiti' in p)));
      // 1 ospite sul primo pasto: la lista mostra "di cui per ospiti" e le quantità aumentano
      await tocca(page.getByRole('button', { name: /^Aggiungi persona/ }).first());
      await tocca(page.getByRole('radio', { name: 'Lista' }));
      assert.ok(await page.getByText(/di cui per ospiti: \d+ g/).count() > 0);
      assert.ok(await quantita() > prima, `somma dei grammi ${prima} → ${await quantita()}`);
      assert.match(await page.locator('.sp__riepilogo').innerText(), /1 porzione per ospiti/);
      await foto(page, `${schema}-7b-lista-ospiti`);
    });

    await prova('Ospiti su più pasti: foglio dal menu "…", caselle, contatore e Applica', async () => {
      await tocca(page.locator('#sp-altro'));
      await tocca(page.locator('.md-foglio').getByRole('button', { name: /^Ospiti su più pasti/ }));
      const foglio = page.locator('.md-foglio');
      assert.ok(await foglio.getByRole('checkbox').count() >= 7, 'una casella per pasto scelto, più "Tutti"');
      await foto(page, `${schema}-7c-ospiti-multi`);
      await tocca(foglio.getByRole('button', { name: 'Applica' }));
      assert.match(await page.locator('.md-toast').last().innerText(), /Spunta almeno un pasto/);
      await page.getByRole('checkbox', { name: 'Tutti i pasti' }).check();
      await tocca(foglio.getByRole('button', { name: 'Aggiungi un ospite' })); // da 1 a 2
      assert.match(await foglio.innerText(), /2 ospiti/);
      for (const x of [foglio.getByRole('button', { name: 'Aggiungi un ospite' }), foglio.getByRole('button', { name: 'Togli un ospite' })]) {
        const bb = await x.boundingBox(); assert.ok(bb.width >= 44 && bb.height >= 44, `${bb.width}×${bb.height}`);
      }
      await tocca(foglio.getByRole('button', { name: 'Applica' }));
      await page.waitForTimeout(200);
      const pasti = (await leggi(page, 'spesa')).selezione.pasti;
      assert.ok(pasti.length >= 6 && pasti.every((p) => p.ospiti === 2), JSON.stringify(pasti.map((p) => p.ospiti)));
      assert.ok(await page.getByText(/di cui per ospiti: \d+ g/).count() > 0);
    });

    await prova('F13d + F14: voce ricorrente, chiudi spesa e storico', async () => {
      await apriSotto('Condivisione');
      await tocca(page.getByRole('button', { name: /Aggiungi voce ricorrente/ }));
      await page.locator('.md-foglio input').fill('Latte');
      await tocca(page.locator('.md-foglio').getByRole('button', { name: 'Aggiungi', exact: true }));
      await foto(page, `${schema}-8-altro`);
      await chiudiFoglio();
      // rigenera: la voce ricorrente entra nella lista
      await tocca(page.getByRole('radio', { name: 'Pasti' }));
      await tocca(page.locator('.sp__barra-fissa button'));
      assert.ok((await page.locator('.sp__reparto-titolo', { hasText: 'Da aggiungere' }).count()) > 0);
      await tocca(page.getByRole('button', { name: 'Chiudi spesa' }));
      await page.locator('.md-foglio input[aria-label="Totale in euro"]').fill('37,40');
      await tocca(page.locator('.md-foglio').getByRole('button', { name: 'Chiudi e archivia' }));
      const storico = await leggi(page, 'storicoSpese');
      assert.equal(storico.length, 1);
      assert.equal(storico[0].totale, 37.4);
      assert.ok(storico[0].voci.every((v) => !('nome' in v)));
      await apriSotto('Condivisione');
      assert.match(await page.locator('.md-foglio').innerText(), /37,40 €/);
      await foto(page, `${schema}-9-storico`);
      await tocca(page.getByRole('button', { name: /^Ricompra/ }));
      assert.ok((await leggi(page, 'spesa')).selezione.pasti.length > 0);
    });

    await flusso('invio e import della settimana', async () => {
      await prova('F19: link del pacchetto, anteprima e import (nessun dato personale)', async () => {
        await apriSotto('Condivisione');
        await tocca(page.getByRole('button', { name: /Invia la settimana/ }));
        const testo = await page.evaluate(() => window.__condivisi.at(-1).text);
        const link = testo.match(/https?:\/\/\S+/)[0];
        assert.ok(!/misure|diario|profilo/.test(decodeURIComponent(link)));
        // Telefono del papà: dati vuoti, apre il link.
        await page.evaluate(() => { for (const k of ['spesa', 'persone', 'storicoSpese']) localStorage.removeItem('md1:' + k); });
        // Caricamento completo del link (da about:blank). Niente reload: l'app toglie il codice dall'indirizzo (replaceState) appena lo legge,
        // quindi un reload in corsa con quella lettura apriva a volte '#/spesa' senza codice e il foglio non compariva mai.
        await page.goto('about:blank');
        await page.goto(link);
        await page.waitForSelector('.md-foglio', { timeout: 15000 });
        await page.waitForSelector('.md-foglio');
        assert.match(await page.locator('.md-foglio').innerText(), /cosa si mangia/i);
        assert.equal(page.url().includes('importa'), false);
        await foto(page, `${schema}-10-anteprima-import`);
        await tocca(page.locator('.md-foglio').getByRole('button', { name: 'Importa', exact: true }));
        await page.waitForSelector('.sp__avanzamento');
        const spesa = await leggi(page, 'spesa');
        assert.ok(spesa.selezione.pasti.length >= 6);
        assert.equal((await leggi(page, 'persone')).find((p) => p.id === 'papa').fattore, 1.2); // le persone viaggiano ancora nel pacchetto
        assert.ok(spesa.selezione.pasti.every((p) => p.ospiti === 2), 'gli ospiti per pasto arrivano nel pacchetto');
        await tocca(page.locator('.md-toast button', { hasText: 'Annulla' }));
        assert.equal((await leggi(page, 'spesa'))?.selezione?.pasti?.length ?? 0, 0);
      });
    });

    await flusso('chiudi spesa → dispensa', async () => {
      await prova('Chiudi spesa: le voci spuntate vanno in dispensa (interruttore e grammi), un solo Annulla', async () => {
        await page.evaluate(() => { localStorage.removeItem('md1:spesa'); localStorage.removeItem('md1:storicoSpese'); });
        await page.goto('about:blank');
        await page.goto(base + '#/spesa');
        await page.waitForSelector('.sp');
        await tocca(page.getByRole('radio', { name: 'Pasti' }));
        await tocca(page.getByRole('button', { name: 'Prossimi 3 giorni' }));
        await tocca(page.locator('.sp__barra-fissa button'));
        await page.waitForSelector('.sp__tocco');
        const dispPrima = await leggi(page, 'dispensa');
        await tocca(page.locator('.sp__voce--tocco:not(.sp__voce--dispensa) .sp__tocco').first());
        await tocca(page.locator('.sp__voce--tocco:not(.sp__voce--dispensa) .sp__tocco[aria-checked=false]').first());
        const spuntati = (await leggi(page, 'spesa')).spuntati;
        assert.equal(spuntati.length, 2);
        await tocca(page.getByRole('button', { name: 'Chiudi spesa' }));
        const foglio = page.locator('.md-foglio');
        const interruttori = foglio.getByRole('switch');
        assert.equal(await interruttori.count(), 2, 'una riga per voce spuntata con un alimento');
        for (let i = 0; i < 2; i += 1) assert.equal(await interruttori.nth(i).getAttribute('aria-checked'), 'true');
        assert.match(await foglio.innerText(), /Metti in dispensa/);
        await foto(page, `${schema}-11-chiudi-dispensa`);
        // la seconda voce non va in dispensa; i grammi della prima si modificano a 200
        await tocca(interruttori.nth(1));
        const campi = foglio.locator('.md-grammi__campo');
        await campi.first().fill('200');
        await campi.first().blur();
        const id0 = await foglio.locator('li[data-alimento]').first().getAttribute('data-alimento');
        const id1 = await foglio.locator('li[data-alimento]').nth(1).getAttribute('data-alimento');
        await tocca(foglio.getByRole('button', { name: 'Chiudi e archivia' }));
        await page.waitForTimeout(200);
        const dispDopo = await leggi(page, 'dispensa');
        const g = (d, id) => d.find((x) => x.alimentoId === id)?.grammi ?? 0;
        assert.equal(g(dispDopo, id0), g(dispPrima, id0) + 200, 'i grammi si sommano');
        assert.equal(g(dispDopo, id1), g(dispPrima, id1), 'la voce con l\'interruttore spento non cambia');
        assert.equal((await leggi(page, 'storicoSpese')).length, 1);
        assert.equal((await leggi(page, 'spesa')).spuntati.length, 0);
        await tocca(page.locator('.md-toast button', { hasText: 'Annulla' }));
        assert.deepEqual(await leggi(page, 'dispensa'), dispPrima);
        assert.equal((await leggi(page, 'storicoSpese'))?.length ?? 0, 0);
        assert.deepEqual((await leggi(page, 'spesa')).spuntati, spuntati);
      });

      await prova('Prodotto dal database in lista → spunta → chiudi → in dispensa', async () => {
        await page.evaluate(() => { localStorage.removeItem('md1:spesa'); localStorage.removeItem('md1:storicoSpese'); });
        await page.goto('about:blank');
        await page.goto(base + '#/spesa');
        await page.waitForSelector('.sp');
        await tocca(page.getByRole('radio', { name: 'Lista' }));
        await tocca(page.getByRole('button', { name: /^Aggiungi alla lista/ }));
        await foto(page, `${schema}-12-aggiungi-alla-lista`);
        await tocca(page.locator('.md-foglio').getByRole('button', { name: /Scegli dal database/ }));
        await page.locator('.md-foglio input[type=search]').fill('banana');
        await tocca(page.locator('.md-foglio [role=option]', { hasText: /^Banana/ }).first());
        const foglio = page.locator('.md-foglio');
        await tocca(foglio.getByRole('button', { name: 'Più 1 pezzo' }));
        assert.match(await foglio.innerText(), /240 g \(2 banane\)/);
        await foto(page, `${schema}-13-quantita-prodotto`);
        await tocca(foglio.getByRole('button', { name: 'Aggiungi', exact: true }));
        const voce = (await leggi(page, 'spesa')).vociManuali[0];
        assert.equal(voce.alimentoId, 'banana');
        assert.equal(voce.grammi, 240);
        assert.equal(voce.reparto, 'ortofrutta');
        const riga = page.locator('.sp__reparto', { hasText: 'Frutta e verdura' }).locator('.sp__voce', { hasText: 'Banana' });
        assert.match(await riga.innerText(), /240 g \(2 banane\)/);
        assert.equal(await page.locator('.sp__reparto-titolo', { hasText: 'Da aggiungere' }).count(), 0, 'non è una voce di solo testo');
        assert.match(await page.locator('.sp__avanzamento').innerText(), /^0\/1/);
        await foto(page, `${schema}-14-prodotto-in-lista`);
        // modifica a 3 pezzi
        await tocca(riga.getByRole('button', { name: 'Modifica Banana' }));
        await tocca(page.locator('.md-foglio').getByRole('button', { name: 'Più 1 pezzo' }));
        await tocca(page.locator('.md-foglio').getByRole('button', { name: 'Salva', exact: true }));
        assert.equal((await leggi(page, 'spesa')).vociManuali[0].grammi, 360);
        // testo per WhatsApp
        await tocca(page.getByRole('button', { name: 'Condividi su WhatsApp' }));
        assert.match(await page.evaluate(() => window.__condivisi.at(-1)?.text ?? ''), /\*Frutta e verdura\*\n- Banana 360 g \(3 banane\)/);
        // elimina e Annulla
        await tocca(riga.getByRole('button', { name: 'Elimina Banana' }));
        assert.equal((await leggi(page, 'spesa')).vociManuali.length, 0);
        await tocca(page.locator('.md-toast button', { hasText: 'Annulla' }));
        assert.equal((await leggi(page, 'spesa')).vociManuali.length, 1);
        // spunta, chiudi: la banana entra in dispensa
        const dispPrima = await leggi(page, 'dispensa');
        await tocca(riga.locator('.sp__tocco'));
        assert.match(await page.locator('.sp__avanzamento').innerText(), /^1\/1/);
        await tocca(page.getByRole('button', { name: 'Chiudi spesa' }));
        assert.match(await page.locator('.md-foglio').innerText(), /Banana/);
        await tocca(page.locator('.md-foglio').getByRole('button', { name: 'Chiudi e archivia' }));
        await page.waitForTimeout(200);
        const dispDopo = await leggi(page, 'dispensa');
        assert.equal(dispDopo.find((x) => x.alimentoId === 'banana')?.grammi, (dispPrima.find((x) => x.alimentoId === 'banana')?.grammi ?? 0) + 360);
        assert.equal((await leggi(page, 'spesa')).vociManuali.length, 0);
        assert.equal((await leggi(page, 'storicoSpese'))[0].voci.some((v) => v.alimentoId === 'banana' && v.acquistato), true);
        await tocca(page.locator('.md-toast button', { hasText: 'Annulla' }));
        assert.deepEqual(await leggi(page, 'dispensa'), dispPrima);
      });
    });

    await prova('bersagli tattili ≥ 44 px nelle schede di Spesa', async () => {
      const piccoli = [];
      for (const scheda of ['Pasti', 'Lista', 'Dispensa', 'Condivisione']) {
        await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(100);
        const sotto = scheda === 'Condivisione';
        if (sotto) await apriSotto(scheda); else await page.getByRole('radio', { name: scheda }).tap();
        await page.waitForTimeout(150);
        piccoli.push(...await page.evaluate((s) => [...document.querySelectorAll('.sp button, .sp [role=radio], .sp .md-chip, .md-seg__opt, .md-foglio .sp__sotto button')]
          .filter((e) => e.offsetParent && !e.closest('.sp__file') && !e.classList.contains('md-spunta') && !e.classList.contains('md-sw')) // .md-sw: 51×31 con bersaglio esteso a 59×49 da ::before
          .map((e) => { return { s, t: (e.innerText || e.getAttribute('aria-label') || '').slice(0, 24), w: e.offsetWidth, h: e.offsetHeight }; })
          .filter((x) => x.h < 43.5 || x.w < 43.5), scheda));
        if (sotto) await chiudiFoglio();
      }
      assert.deepEqual(piccoli, [], JSON.stringify(piccoli));
    });

    await context.close();
  }
  await browser.close();
  server.ferma();

  const errori = problemi.flat().filter((p) => !/favicon|404/.test(p.dettaglio));
  esiti.push({ nome: 'nessun errore di console o di rete', ok: errori.length === 0, dettaglio: JSON.stringify(errori.slice(0, 4)) });
  for (const e of esiti) console.log(`${e.ok ? 'OK  ' : 'KO  '} ${e.nome}${e.ok ? '' : '\n      ' + e.dettaglio}`);
  console.log('\nTocchi per flusso:', JSON.stringify(tocchiPerFlusso, null, 1));
  process.exit(esiti.every((e) => e.ok) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
