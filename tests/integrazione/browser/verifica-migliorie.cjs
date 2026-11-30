// Verifica della fase "migliorie" (docs/verifica-2.md): percorre i flussi della tabella di docs/analisi/ux.md a 390×844
// con iPhone emulato, tema chiaro e scuro, e controlla ogni schermata e ogni foglio: errori di console, richieste fallite,
// testo "false"/"undefined"/"NaN", bersagli < 44 px, campi < 16 px, scorrimento orizzontale, contenuto coperto dalle barre fisse.
// NON fa parte di `npm test`. Uso (dalla radice; Playwright e Chromium già installati, nessun `playwright install`):
//   MD_PORTA=8040 node tests/integrazione/browser/verifica-migliorie.cjs [cartella-screenshot] [file-risultati.json]
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { opzioniIphone, avviaServer, osservaPagina } = require('./aiuti-browser.cjs');

const OUT = process.argv[2] ?? null;
const RIS = process.argv[3] ?? null;
if (OUT) fs.mkdirSync(OUT, { recursive: true });

const VH = 844; const ALT_HEADER = 52; const ALT_TAB = 58;
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const giorniFa = (n) => iso(new Date(Date.now() - n * 86400000));
const risultati = { flussi: {}, schermate: {}, problemi: [] };

/* ---------- Dati inventati: 4 settimane (come docs/analisi/ux.md) ---------- */
function datiDiProva() {
  const diario = {}; const misure = { giorni: {} };
  for (let i = 27; i >= 1; i--) {
    const g = giorniFa(i); const on = [1, 3, 5].includes(new Date(g).getDay()) || i % 4 === 0;
    const m = { stato: 'mangiato' };
    diario[g] = { tipo: on ? 'ON' : 'OFF', pizza: i === 9, pasti: { colazione: m, shakeLeggero: m, pranzo: m, shakeClassico: m, cena: i % 6 === 0 ? { stato: 'saltato' } : m, caffe: m } };
    if (i % 5 === 0) diario[g].extra = [{ id: 'x' + i, nome: 'Frutta', voci: [{ alimentoId: 'mela', grammi: 150 }] }];
    misure.giorni[g] = { peso: Math.round((84.2 - (27 - i) * 0.11 + (i % 3) * 0.2) * 10) / 10, vita: Math.round((92 - (27 - i) * 0.07) * 10) / 10,
      massaGrassa: 22, passi: 5200 + ((i * 731) % 5200), energiaAttiva: 480, energiaRiposo: 1760, sonnoMin: 420 };
  }
  return {
    diario, misure,
    'ricette-utente': { aggiunte: [], modificate: {}, nascoste: [] },
    dispensa: [{ alimentoId: 'olio-evo', grammi: 500 }, { alimentoId: 'pasta-semola', grammi: 500 }, { alimentoId: 'uovo', grammi: 300 }],
    persone: [{ id: 'daniele', nome: 'Daniele', principale: true }, { id: 'papa', nome: 'Papà', principale: false }],
    impostazioni: { tema: 'auto', aggiustamentoKcal: 0, storicoAggiustamenti: [], fontiAttivita: ['fitbit', 'google'], schemaClaude: 'claude', dataInizioPiano: giorniFa(70), onboardingFatto: true },
    profilo: { nome: 'Prova', altezzaCm: null, annoNascita: null, note: '' },
    allenamenti: { [giorniFa(1)]: { minuti: 50, tipi: ['corsa'] } },
  };
}
async function semina(page, base, dati) {
  await page.goto(base + '#/impostazioni');
  await page.evaluate((d) => { localStorage.clear(); for (const [k, v] of Object.entries(d)) localStorage.setItem('md1:' + k, JSON.stringify(v)); localStorage.setItem('md1:_schema', '2'); }, dati);
}

/* ---------- Controlli di una schermata ---------- */
async function controlla(page, etichetta) {
  const r = await page.evaluate(() => {
    const testo = document.body.innerText;
    const parole = [...new Set((testo.match(/\b(false|undefined|NaN|null|Infinity|\[object Object\])\b/g) ?? []))];
    const piccoli = []; const zoom = [];
    const sel = 'button, a[href], input, select, textarea, summary, [role=button], [role=checkbox], [role=radio], [role=switch]';
    for (const e of document.querySelectorAll(sel)) {
      const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
      const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || e.closest('[hidden]')) continue;
      if (e.type === 'checkbox' && e.closest('label') && e.closest('label').getBoundingClientRect().height >= 43.5) continue;
      const nome = (e.getAttribute('aria-label') || e.innerText || e.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 30);
      // L'interruttore .md-sw è 51×31 ma il bersaglio è esteso da ::before (inset -9px -4px): 59×49.
      const piu = e.classList.contains('md-sw') ? [8, 18] : [0, 0];
      if (r.width + piu[0] < 43.5 || r.height + piu[1] < 43.5) piccoli.push(`${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} ${Math.round(r.width)}×${Math.round(r.height)} "${nome}"`);
      if (/^(input|select|textarea)$/i.test(e.tagName) && parseFloat(cs.fontSize) < 16) zoom.push(`${e.tagName} ${cs.fontSize} "${nome}"`);
    }
    const largo = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    return { parole, piccoli: [...new Set(piccoli)], zoom, largo, altezza: document.documentElement.scrollHeight };
  });
  risultati.schermate[etichetta] = r;
  if (r.parole.length) risultati.problemi.push(`${etichetta}: testo sospetto ${r.parole.join(', ')}`);
  if (r.largo > 0) risultati.problemi.push(`${etichetta}: scorrimento orizzontale di ${r.largo} px`);
  if (r.zoom.length) risultati.problemi.push(`${etichetta}: campi < 16 px ${r.zoom.join('; ')}`);
  if (r.piccoli.length) risultati.problemi.push(`${etichetta}: bersagli < 44 px: ${r.piccoli.join('; ')}`);
  return r;
}

/** In fondo alla pagina, il contenuto non deve finire sotto una barra fissa (Genera lista, barra del Costruttore). */
async function copertura(page, etichetta) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(150);
  const c = await page.evaluate(() => {
    const vista = document.getElementById('md-vista');
    const barre = [...document.querySelectorAll('#md-vista *')].filter((e) => { const p = getComputedStyle(e).position; return (p === 'fixed' || p === 'sticky') && e.getBoundingClientRect().top > innerHeight / 2; });
    if (!barre.length) return null;
    const alto = Math.min(...barre.map((b) => b.getBoundingClientRect().top));
    const interattivi = [...vista.querySelectorAll('button, a[href], input, select, summary')].filter((e) => !barre.some((b) => b.contains(e)) && e.getBoundingClientRect().height > 0);
    const ultimo = interattivi.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
    if (!ultimo) return null;
    const r = ultimo.getBoundingClientRect();
    return { barra: Math.round(alto), ultimoFondo: Math.round(r.bottom), ultimo: (ultimo.innerText || ultimo.getAttribute('aria-label') || ultimo.tagName).trim().slice(0, 30) };
  });
  if (c && c.ultimoFondo > c.barra + 1) risultati.problemi.push(`${etichetta}: "${c.ultimo}" (fondo y=${c.ultimoFondo}) resta sotto la barra fissa (y=${c.barra}) anche a fine pagina`);
  await page.evaluate(() => window.scrollTo(0, 0));
  return c;
}

/* ---------- Misuratore di flusso ---------- */
function flusso(page, tema, nome) {
  const m = { tocchi: 0, scorrimenti: 0, tasti: 0, passi: [] };
  const visibile = async (loc) => { const b = await loc.boundingBox(); return !b || (b.y >= ALT_HEADER + 4 && b.y + b.height <= VH - ALT_TAB - 2); };
  const prepara = async (loc) => {
    await loc.first().waitFor({ state: 'visible', timeout: 6000 });
    // Fogli, toast, barre fisse, header e tab bar sono sempre in vista: nessuno scorrimento.
    const inFoglio = await loc.first().evaluate((e) => !!e.closest('.md-sipario, .md-toast-contenitore, .sp__barra-fissa, .cos-barra, .md-header, .md-tabbar'));
    if (!inFoglio && !(await visibile(loc.first()))) { m.scorrimenti++; await loc.first().evaluate((e) => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(80); }
  };
  return {
    m,
    async tap(loc, nota) { await prepara(loc); await loc.first().tap(); m.tocchi++; m.passi.push(`tap ${nota ?? ''}`.trim()); await page.waitForTimeout(250); },
    async scrivi(loc, testo, nota) { await prepara(loc); await loc.first().tap(); m.tocchi++; await loc.first().fill(testo); m.tasti += testo.length; m.passi.push(`scrivi "${testo}" ${nota ?? ''}`.trim()); await page.waitForTimeout(150); },
    fine(extra = {}) { risultati.flussi[`${tema}/${nome}`] = { tocchi: m.tocchi, scorrimenti: m.scorrimenti, cifre: m.tasti, passi: m.passi, ...extra }; },
  };
}

async function foto(page, nome, intera = false) {
  if (OUT) await page.screenshot({ path: path.join(OUT, `${nome}.png`), fullPage: intera });
}
const sicuro = async (nome, fn) => { try { await fn(); } catch (e) { risultati.problemi.push(`FLUSSO ${nome} non completato: ${e.message.split('\n')[0]}`); } };

(async () => {
  const server = await avviaServer();
  const base = `${server.base}app/`;
  const browser = await chromium.launch();
  for (const tema of ['light', 'dark']) {
    const context = await browser.newContext({ ...opzioniIphone({ deviceScaleFactor: 1 }), colorScheme: tema });
    await context.addInitScript(() => {
      navigator.share = async () => {}; // il foglio di condivisione di iOS non esiste in Chromium
      window.open = () => null;
    });
    const page = await context.newPage();
    const errori = osservaPagina(page, tema);
    // Ogni flusso parte da una pagina ricaricata e in cima (come quando si apre l'app).
    const vai = async (hash, attendi = '#md-vista .md-schermata > *') => {
      await page.goto(base + hash); await page.reload(); await page.waitForSelector(attendi, { timeout: 10000 });
      await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(400);
    };

    /* F1 primo avvio */
    await sicuro(`${tema}/F1`, async () => {
      await page.goto(base); await page.evaluate(() => localStorage.clear()); await page.goto(base + '#/oggi'); await page.reload();
      await page.waitForSelector('.benv');
      await foto(page, `${tema}-benvenuto`);
      await controlla(page, `${tema}/benvenuto`);
      const f = flusso(page, tema, 'F1 primo avvio');
      await f.tap(page.getByRole('button', { name: 'Avanti' }), 'Avanti');
      await f.tap(page.getByRole('button', { name: 'Avanti' }), 'Avanti');
      await f.tap(page.getByRole('button', { name: 'Inizia' }), 'Inizia');
      await page.waitForSelector('[data-schermata="oggi"] .oggi-riepilogo');
      f.fine({ arrivo: await page.evaluate(() => location.hash) });
    });

    await semina(page, base, datiDiProva());

    /* Schermate principali */
    const schermate = [['oggi', '#/oggi'], ['settimana', '#/oggi/settimana'], ['costruttore', '#/costruttore'], ['ricette', '#/ricette'],
      ['ricetta', '#/ricette/menu-lun-pranzo-a'], ['ricetta-nuova', '#/ricette/nuova'], ['spesa', '#/spesa'], ['progressi', '#/progressi'],
      ['impostazioni', '#/impostazioni'], ['importa', '#/importa'], ['oggi-ieri', `#/oggi/${giorniFa(1)}`]];
    for (const [nome, hash] of schermate) {
      await sicuro(`${tema}/${nome}`, async () => {
        await vai(hash);
        await foto(page, `${tema}-${nome}`, true);
        await controlla(page, `${tema}/${nome}`);
        await copertura(page, `${tema}/${nome}`);
      });
    }
    // Schede della Spesa
    for (const sch of ['Pasti', 'Lista', 'Dispensa', 'Altro']) {
      await sicuro(`${tema}/spesa-${sch}`, async () => {
        await vai('#/spesa');
        // A14: "Altro" è un foglio aperto dal pulsante "…" dell'intestazione, non voci del segmentato.
        if (sch === 'Altro') {
          await page.locator('#sp-altro').tap(); await page.waitForTimeout(200);
          await page.locator('.md-foglio button', { hasText: /^Condivisione/ }).tap();
        } else await page.locator('.md-seg__opt', { hasText: sch }).first().tap();
        await page.waitForTimeout(300);
        await foto(page, `${tema}-spesa-${sch}`, true);
        await controlla(page, `${tema}/spesa-${sch}`);
        await copertura(page, `${tema}/spesa-${sch}`);
      });
    }
    // Fogli di Oggi
    const fogli = [['grammi', () => page.locator('article[data-slot="pranzo"]').getByRole('button', { name: 'Modifica grammi' })],
      ['altra', () => page.locator('article[data-slot="pranzo"] .md-seg__opt', { hasText: 'Altra' })],
      ['extra', () => page.getByRole('button', { name: 'Aggiungi alimento extra' })],
      ['altro', () => page.locator('.oggi-strumenti').getByRole('button', { name: 'Altro' })],
      ['frequenze', () => page.locator('.oggi-settimana')],
      ['claude', () => page.getByRole('button', { name: 'Chiedi a Claude' })]];
    for (const [nome, loc] of fogli) {
      await sicuro(`${tema}/foglio-${nome}`, async () => {
        await vai('#/oggi');
        await loc().first().scrollIntoViewIfNeeded(); await loc().first().tap(); await page.waitForSelector('.md-foglio'); await page.waitForTimeout(300);
        await foto(page, `${tema}-foglio-${nome}`);
        await controlla(page, `${tema}/foglio-${nome}`);
        const fuori = await page.evaluate(() => { const f = document.querySelector('.md-foglio'); const r = f.getBoundingClientRect(); return { alto: Math.round(r.top), basso: Math.round(r.bottom), scorre: f.scrollHeight > f.clientHeight }; });
        risultati.schermate[`${tema}/foglio-${nome}`].foglio = fuori;
        await page.keyboard.press('Escape');
      });
    }

    /* F2 segnare la giornata (ON + Segna tutto) */
    await sicuro(`${tema}/F2`, async () => {
      await vai('#/oggi');
      await foto(page, `${tema}-F2-sopra-la-piega`);
      const f = flusso(page, tema, 'F2 segna giornata');
      await f.tap(page.locator('[aria-label="Tipo di giorno"] .md-seg__opt', { hasText: 'ON' }), 'ON');
      await f.tap(page.getByRole('button', { name: 'Segna tutto come mangiato' }), 'Segna tutto');
      const stato = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('md1:diario'))[Object.keys(JSON.parse(localStorage.getItem('md1:diario'))).sort().pop()].pasti ?? {}).map((p) => p.stato));
      f.fine({ stati: stato, altezzaDopo: await page.evaluate(() => document.documentElement.scrollHeight) });
      await foto(page, `${tema}-F2-dopo`, true);
      await f.tap(page.locator('.md-toast__azione', { hasText: 'Annulla' }).last(), 'Annulla');
    });

    /* F2b segnare solo la cena */
    await sicuro(`${tema}/F2b`, async () => {
      await vai('#/oggi');
      const f = flusso(page, tema, 'F2b segna la cena');
      await f.tap(page.locator('article[data-slot="cena"]').getByRole('button', { name: 'Mangiato', exact: true }), 'Mangiato (cena)');
      f.fine();
      await page.locator('.md-toast__azione', { hasText: 'Annulla' }).last().tap();
    });

    /* F3 grammi 70 → 130 e F3b annulla */
    await sicuro(`${tema}/F3`, async () => {
      await vai('#/oggi');
      const f = flusso(page, tema, 'F3 grammi 70→130');
      await f.tap(page.locator('article[data-slot="pranzo"]').getByRole('button', { name: 'Modifica grammi' }), 'Modifica grammi');
      await f.scrivi(page.locator('.md-foglio .oggi-porzione__campo'), '130', 'primo ingrediente');
      const salva = page.locator('.md-foglio').getByRole('button', { name: 'Salva' });
      const visibileSalva = await salva.evaluate((e) => { const r = e.getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; });
      await f.tap(salva, 'Salva');
      f.fine({ salvaVisibileSenzaScorrere: visibileSalva });
      const g = flusso(page, tema, 'F3b annulla');
      await g.tap(page.locator('.md-toast__azione', { hasText: 'Annulla' }).last(), 'Annulla dal toast');
      g.fine({ modificatoDopo: await page.locator('.oggi-modificato').count() });
    });

    /* F4 sostituire il pranzo con una ricetta */
    await sicuro(`${tema}/F4`, async () => {
      await vai('#/oggi');
      const f = flusso(page, tema, 'F4 pranzo con ricetta');
      await f.tap(page.locator('article[data-slot="pranzo"] .md-seg__opt', { hasText: 'Altra' }), 'Altra…');
      await f.tap(page.locator('.md-foglio .oggi-ricetta').nth(3), 'ricetta');
      f.fine({ nome: await page.locator('article[data-slot="pranzo"] h2').innerText() });
      await page.locator('.md-toast__azione', { hasText: 'Annulla' }).last().tap();
    });

    /* F5 Costruttore → salva come ricetta */
    await sicuro(`${tema}/F5`, async () => {
      await vai('#/costruttore');
      const f = flusso(page, tema, 'F5 costruttore salva ricetta');
      await f.tap(page.getByRole('button', { name: 'Salva come ricetta' }), 'Salva come ricetta');
      await page.waitForSelector('.ric-editor');
      const nome = await page.locator('.ric-editor input[aria-label="Nome della ricetta"]').inputValue();
      await f.tap(page.getByRole('button', { name: 'Salva ricetta' }), 'Salva ricetta');
      await page.waitForTimeout(500);
      f.fine({ nomeProposto: nome, arrivo: await page.evaluate(() => location.hash), errore: await page.locator('.ric-editor [role=alert], .ric-editor .md-avviso--errore').allInnerTexts().catch(() => []) });
    });

    /* F6 ricerca, F7 cosa ho in frigo */
    await sicuro(`${tema}/F6`, async () => {
      await vai('#/ricette');
      const f = flusso(page, tema, 'F6 ricerca zucchine');
      await f.scrivi(page.getByRole('searchbox', { name: 'Cerca ricette o ingredienti' }), 'zucchine');
      f.fine({ risultati: await page.locator('a.ric-voce').count() });
      await page.getByRole('searchbox', { name: 'Cerca ricette o ingredienti' }).fill('');
    });
    await sicuro(`${tema}/F7`, async () => {
      await vai('#/ricette');
      await page.getByRole('searchbox', { name: 'Cerca ricette o ingredienti' }).fill('');
      const f = flusso(page, tema, 'F7 cosa ho in frigo');
      await f.tap(page.getByRole('button', { name: 'Cosa ho in frigo' }), 'Cosa ho in frigo');
      await f.tap(page.locator('.md-foglio [role=switch]'), 'anche con 1 mancante');
      await f.tap(page.locator('.md-foglio button', { hasText: /^Mostra/ }), 'Mostra N ricette');
      f.fine({ risultati: await page.locator('a.ric-voce').count() });
      await foto(page, `${tema}-F7-frigo`);
      await controlla(page, `${tema}/ricette-frigo`);
    });

    /* F8 spesa 3 giorni, 2 persone, condivisione */
    await sicuro(`${tema}/F8`, async () => {
      await page.evaluate(() => localStorage.removeItem('md1:spesa'));
      await vai('#/spesa');
      const f = flusso(page, tema, 'F8 spesa 3 giorni');
      await f.tap(page.getByRole('button', { name: 'Prossimi 3 giorni' }), 'Prossimi 3 giorni');
      await f.tap(page.getByRole('button', { name: /^Genera lista/ }), 'Genera lista');
      await f.tap(page.getByRole('button', { name: 'Condividi su WhatsApp' }), 'Condividi');
      f.fine({ voci: await page.locator('.sp__tocco').count() });
    });
    await sicuro(`${tema}/F8b`, async () => {
      await vai('#/spesa');
      const f = flusso(page, tema, 'F8b dispensa aggiungi');
      await f.tap(page.locator('.md-seg__opt', { hasText: 'Dispensa' }), 'Dispensa');
      await f.tap(page.getByRole('button', { name: /Aggiungi/ }).first(), 'Aggiungi');
      await f.scrivi(page.locator('.md-foglio input'), 'riso', 'cerca');
      await f.tap(page.locator('.md-foglio .md-voce', { hasText: /Riso/ }).first(), 'scelta');
      f.fine();
    });

    /* F9 import da Salute */
    await sicuro(`${tema}/F9`, async () => {
      await vai('#/importa');
      const json = JSON.stringify({ formato: 'mazzini-salute', versione: 1, generatoIl: new Date().toISOString(), campioni: [{ tipo: 'peso', valore: '80,1', unita: 'kg', inizio: `${giorniFa(0)}T07:00:00+01:00`, fine: `${giorniFa(0)}T07:00:00+01:00`, fonte: 'Bilancia' }] });
      const f = flusso(page, tema, 'F9 import salute (incolla a mano)');
      await f.scrivi(page.locator('textarea'), json, '(equivale a "Incolla dagli appunti")');
      f.m.tasti = 0;
      await f.tap(page.getByRole('button', { name: 'Importa', exact: true }), 'Importa');
      f.fine({ arrivo: await page.evaluate(() => location.hash) });
    });

    /* F10 progressi */
    await sicuro(`${tema}/F10`, async () => {
      await vai('#/progressi');
      const pos = await page.evaluate(() => { const s = document.querySelector('.pr-suggerimento'); const r = s.getBoundingClientRect(); return { alto: Math.round(r.top), basso: Math.round(r.bottom) }; });
      risultati.flussi[`${tema}/F10 suggerimento`] = { tocchi: 0, scorrimenti: pos.alto > VH - ALT_TAB ? 1 : 0, ...pos };
      await foto(page, `${tema}-F10-progressi`);
    });

    /* F11 Chiedi a Claude */
    await sicuro(`${tema}/F11`, async () => {
      await vai('#/oggi');
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      const f = flusso(page, tema, 'F11 chiedi a claude');
      await f.tap(page.getByRole('button', { name: 'Chiedi a Claude' }), 'apri');
      await f.tap(page.locator('.md-foglio .md-chip').first(), 'domanda rapida');
      await f.tap(page.locator('.md-foglio').getByRole('button', { name: 'Copia testo' }), 'Copia testo');
      const etichetta = await page.locator('.md-foglio').getByRole('button', { name: /Copia/ }).first().innerText();
      f.fine({ etichettaDopo: etichetta });
      await foto(page, `${tema}-F11-claude`);
      await page.keyboard.press('Escape');
    });

    /* F12 backup */
    await sicuro(`${tema}/F12`, async () => {
      await vai('#/oggi');
      const f = flusso(page, tema, 'F12 backup esporta');
      await f.tap(page.getByRole('link', { name: 'Impostazioni' }), 'Impostazioni');
      await page.waitForSelector('[data-schermata="impostazioni"] h2');
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), f.tap(page.getByRole('button', { name: 'Esporta' }), 'Esporta')]);
      f.fine({ file: dl ? dl.suggestedFilename() : '(condivisione)' });
    });

    /* W5: "Usa oggi a pranzo" dalle Ricette con la pizza pianificata nel piano della settimana (non nel diario) */
    await sicuro(`${tema}/ricette-usa-oggi-pizza`, async () => {
      const oggi = giorniFa(0);
      await page.evaluate((o) => {
        localStorage.setItem('md1:diario', '{}');
        localStorage.setItem('md1:pianoSettimana', JSON.stringify({ [o]: { pranzo: null, cena: null, tipo: 'OFF', pizza: true } }));
      }, oggi);
      await vai('#/ricette/primi-pasta-zucchine-gamberi');
      const titolo = await page.locator('h1').first().innerText();
      await page.getByRole('button', { name: 'Usa oggi a pranzo' }).tap();
      await page.waitForSelector('[data-schermata="oggi"] article[data-slot="pranzo"]');
      await page.waitForTimeout(300);
      const pranzo = await page.locator('article[data-slot="pranzo"] h2').innerText();
      // Come con la pizza segnata nel diario: il pranzo prende le voci della ricetta ("✎ modificato") oppure il suo nome.
      const modificato = await page.locator('article[data-slot="pranzo"] .oggi-modificato').count();
      risultati.flussi[`${tema}/W5 usa oggi con pizza pianificata`] = { tocchi: 1, scorrimenti: 0, ricetta: titolo, pranzoInOggi: pranzo, modificato };
      if (!pranzo.includes(titolo) && !modificato) risultati.problemi.push(`${tema}: W5 "Usa oggi a pranzo" con la pizza nel piano della settimana: Oggi mostra ancora "${pranzo}" senza le voci di "${titolo}" (scelta persa)`);
      await page.evaluate(() => localStorage.removeItem('md1:pianoSettimana'));
    });

    risultati.problemi.push(...errori.map((e) => `${tema} ${e.tipo}: ${e.dettaglio}`));
    await context.close();
  }
  await browser.close();
  server.ferma();
  if (RIS) fs.writeFileSync(RIS, JSON.stringify(risultati, null, 1));
  for (const [k, v] of Object.entries(risultati.flussi)) console.log(`FLUSSO ${k}: ${v.tocchi} tocchi, ${v.scorrimenti} scr., ${v.cifre ?? 0} cifre ${JSON.stringify(Object.fromEntries(Object.entries(v).filter(([x]) => !['tocchi', 'scorrimenti', 'cifre', 'passi'].includes(x))))}`);
  for (const p of risultati.problemi) console.log('PROBLEMA', p);
  process.exit(risultati.problemi.some((p) => /console|errore-pagina|rete|http|non completato/.test(p)) ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
