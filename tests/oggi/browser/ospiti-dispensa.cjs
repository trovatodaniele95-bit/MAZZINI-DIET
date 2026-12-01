// Ospiti dell'ultimo momento e scarico automatico della dispensa in Oggi (S2, DECISIONI punti 52, 53): prova nel browser a 390×844,
// tema chiaro e scuro, testo grande (non fa parte di `npm test`).
// Scenario: dispensa con poco pollo -> cena di oggi con 2 ospiti -> avviso "mancano" -> Lista per questo pasto -> Aggiungi alla lista;
// poi Mangiato -> "Hai cucinato per 3 persone?" -> dispensa scalata -> Annulla. Senza ospiti: toast con "Ho cucinato per più persone".
// Uso: node tests/oggi/browser/ospiti-dispensa.cjs [cartella-screenshot]     (serve Playwright/Chromium già installati)
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const { opzioniIphone, avviaServer, osservaPagina } = require('../../integrazione/browser/aiuti-browser.cjs');

const OUT = process.argv[2] ?? null;
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const esiti = [];
const segna = (nome, ok, dett = '') => { esiti.push({ nome, ok }); console.log(`${ok ? 'PASSA   ' : 'FALLISCE'} ${nome} ${dett}`); };

const CENA = 'primi-farro-pollo-verdure-grigliate'; // farro 90, pollo 140, verdure miste 300, olio 10
const PRANZO = 'primi-couscous-pollo-curry-peperoni'; // couscous 85, pollo 140, peperoni 150, zucchine 150, olio 10
const DISPENSA = [
  { alimentoId: 'petto-pollo', grammi: 150 }, { alimentoId: 'farro', grammi: 500 }, { alimentoId: 'verdure-miste', grammi: 1000 },
  { alimentoId: 'olio-evo', grammi: 500 }, { alimentoId: 'couscous', grammi: 400 }, { alimentoId: 'peperoni', grammi: 600 }, { alimentoId: 'zucchine', grammi: 600 },
];

(async () => {
  const srv = await avviaServer();
  const browser = await chromium.launch();
  for (const tema of ['light', 'dark']) {
    const ctxB = await browser.newContext(opzioniIphone({ colorScheme: tema, deviceScaleFactor: 2 }));
    const page = await ctxB.newPage();
    const problemi = osservaPagina(page, tema);
    await page.addInitScript(() => { window.__condiviso = null; navigator.share = async (d) => { window.__condiviso = d.text; }; });
    let oggi = null;
    const semina = async ({ piano = {}, dispensa = DISPENSA, spesa = null } = {}) => {
      await page.goto(srv.base + 'app/');
      if (!oggi) oggi = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
      await page.evaluate(([o, pianoOggi, disp, sp]) => {
        localStorage.clear();
        const s = (k, v) => localStorage.setItem('md1:' + k, JSON.stringify(v));
        s('impostazioni', { tema: 'auto', aggiustamentoKcal: 0, dataInizioPiano: null });
        s('diario', {});
        s('misure', { giorni: { [o]: { peso: 80 } } });
        s('pianoSettimana', { [o]: { tipo: 'OFF', pizza: false, ...pianoOggi } });
        s('dispensa', disp);
        if (sp) s('spesa', sp);
      }, [oggi, piano, dispensa, spesa]);
      await page.goto(srv.base + 'app/#/oggi');
      await page.reload();
      await page.waitForSelector('.oggi .md-card');
      await page.waitForTimeout(300);
    };
    const foto = async (n, pieno = false) => { if (OUT) await page.screenshot({ path: path.join(OUT, `${tema}-${n}.png`), fullPage: pieno }); };
    const tap = async (loc) => { await loc.first().scrollIntoViewIfNeeded(); await loc.first().tap(); await page.waitForTimeout(250); };
    const dato = (k) => page.evaluate((c) => JSON.parse(localStorage.getItem('md1:' + c) || 'null'), k);
    const disp = async (id) => ((await dato('dispensa')) ?? []).find((x) => x.alimentoId === id)?.grammi;
    const cena = page.locator('[data-slot="cena"]');
    const pranzo = page.locator('[data-slot="pranzo"]');
    const senzaOrizz = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

    /* ---------- Oggi del giorno ---------- */
    await semina({ piano: { pranzo: PRANZO, cena: CENA } });
    segna(`${tema}: Oggi si apre senza errori`, problemi.filter((p) => p.tipo !== 'http').length === 0, JSON.stringify(problemi.slice(0, 2)));
    const testoOggi = await page.locator('.oggi').innerText();
    segna(`${tema}: niente "Altro", "Copia da…" né "Frequenze della settimana" in Oggi`, !/Copia da|Frequenze della settimana/.test(testoOggi) && (await page.locator('.oggi-strumenti button:has-text("Altro")').count()) === 0);
    const link = page.locator('.oggi-strumenti a:has-text("Programma i prossimi giorni")');
    segna(`${tema}: link discreto "Programma i prossimi giorni" verso #/settimana`, (await link.count()) === 1 && (await link.getAttribute('href')) === '#/settimana');
    segna(`${tema}: "Fuori casa" per oggi resta`, (await page.locator('.oggi-strumenti button:has-text("Fuori casa")').count()) === 1);
    const ordine = await page.evaluate(() => [...document.querySelectorAll('.oggi [data-slot]')].map((e) => e.dataset.slot));
    segna(`${tema}: caffè in cima ai pasti`, ordine[0] === 'caffe' && ordine[1] === 'colazione', JSON.stringify(ordine.slice(0, 3)));
    await foto('oggi', true);

    /* ---------- Ospiti: cena con 2 ospiti, dispensa con poco pollo ---------- */
    segna(`${tema}: contatore Ospiti su pranzo e cena, a "nessuno"`, (await page.locator('[data-ospiti="pranzo"]').innerText()).includes('nessuno') && (await page.locator('[data-ospiti="cena"]').innerText()).includes('nessuno'));
    segna(`${tema}: nessun avviso "mancano" senza ospiti`, (await page.locator('.oggi-mancano').count()) === 0);
    await tap(cena.locator('[data-focus="ospiti-cena-piu"]'));
    await tap(cena.locator('[data-focus="ospiti-cena-piu"]'));
    const piano = await dato('pianoSettimana');
    segna(`${tema}: 2 ospiti scritti nel piano della data`, piano[oggi]?.ospiti?.cena === 2 && piano[oggi].cena === CENA, JSON.stringify(piano[oggi]));
    segna(`${tema}: il contatore dice "2 ospiti"`, (await cena.locator('[data-ospiti="cena"]').innerText()).includes('2 ospiti'));
    const avviso = cena.locator('.oggi-mancano');
    const avvisoTesto = await avviso.innerText().catch(() => '');
    segna(`${tema}: avviso "Per 3 persone mancano: …" con il pollo`, /Per 3 persone mancano:/.test(avvisoTesto) && /pollo/i.test(avvisoTesto), avvisoTesto.replace(/\n/g, ' '));
    segna(`${tema}: l'avviso non cita ciò che basta (farro, verdure)`, !/farro|verdure/i.test(avvisoTesto));
    await foto('ospiti-avviso');
    await tap(avviso.locator('[data-lista-pasto]'));
    const lista = page.locator('[data-lista-pasto="cena"].md-pila, .md-foglio [data-lista-pasto]');
    const listaTesto = await page.locator('.md-foglio').innerText();
    segna(`${tema}: foglio "Lista per questo pasto" con solo il pollo che manca (270 g)`, /Lista per questo pasto/.test(listaTesto) && /270 g/.test(listaTesto) && !/Farro/i.test(listaTesto), listaTesto.replace(/\n/g, ' | ').slice(0, 160));
    segna(`${tema}: il foglio ha Condividi e Aggiungi alla lista della spesa`, (await page.locator('[data-lista="condividi"]').count()) === 1 && (await page.locator('[data-lista="aggiungi"]').count()) === 1);
    await foto('ospiti-lista');
    await tap(page.locator('[data-lista="condividi"]'));
    const condiviso = await page.evaluate(() => window.__condiviso);
    segna(`${tema}: Condividi manda il testo come quello della Spesa`, /\*Spesa Diet\*/.test(condiviso ?? '') && /Pollo/i.test(condiviso ?? '') && /270 g/.test(condiviso ?? ''), String(condiviso).replace(/\n/g, ' | ').slice(0, 140));
    await tap(page.locator('[data-lista="aggiungi"]'));
    const spesa = await dato('spesa');
    const voce = (spesa?.vociManuali ?? []).find((m) => m.alimentoId === 'petto-pollo');
    segna(`${tema}: "Aggiungi" scrive un prodotto dal database nella spesa (alimentoId, grammi, reparto)`, !!voce && voce.grammi === 270 && typeof voce.reparto === 'string' && voce.testo, JSON.stringify(voce));
    segna(`${tema}: toast di conferma con Annulla`, /aggiunta alla lista della spesa/.test(await page.locator('.md-toast').last().innerText()));
    await tap(page.locator('.md-toast__azione').last());
    segna(`${tema}: Annulla toglie la voce dalla spesa`, !((await dato('spesa'))?.vociManuali ?? []).some((m) => m.alimentoId === 'petto-pollo'));
    // la Spesa legge la voce senza errori
    await tap(avviso.locator('[data-lista-pasto]'));
    await tap(page.locator('[data-lista="aggiungi"]'));
    await page.goto(srv.base + 'app/#/spesa');
    await page.waitForSelector('.sp');
    await page.locator('.md-seg__opt', { hasText: 'Lista' }).first().tap();
    await page.waitForTimeout(400);
    segna(`${tema}: la Spesa mostra la voce aggiunta (270 g di pollo, reparto Macelleria)`, /pollo/i.test(await page.locator('.sp').innerText()) && /270 g/.test(await page.locator('.sp').innerText()) && problemi.filter((p) => p.tipo === 'errore-pagina' || p.tipo === 'console').length === 0, JSON.stringify(problemi.filter((p) => p.tipo !== 'http').slice(0, 2)));

    /* ---------- Scarico automatico con ospiti: Mangiato -> "Hai cucinato per 3 persone?" ---------- */
    await semina({ piano: { pranzo: PRANZO, cena: CENA, ospiti: { cena: 2 } } });
    await tap(cena.locator('button:has-text("Mangiato")'));
    const domanda = await page.locator('[data-persone-domanda]').innerText().catch(() => '');
    segna(`${tema}: "Hai cucinato per 3 persone? (tu + 2 ospiti)" con il contatore già impostato`, domanda === 'Hai cucinato per 3 persone? (tu + 2 ospiti)' && (await page.locator('[data-persone-valore]').innerText()) === '3', domanda);
    segna(`${tema}: prima della conferma la cena non è segnata e la dispensa è intatta`, (await disp('petto-pollo')) === 150 && !(await dato('diario'))?.[oggi]?.pasti?.cena);
    await foto('persone');
    await tap(page.locator('.md-foglio button:has-text("Conferma")'));
    segna(`${tema}: dispensa scalata per 3 persone (pollo a 0, farro 230, verdure 100, olio 470)`,
      (await disp('petto-pollo')) === 0 && (await disp('farro')) === 230 && (await disp('verdure-miste')) === 100 && (await disp('olio-evo')) === 470,
      JSON.stringify(await dato('dispensa')));
    const reg = (await dato('diario'))[oggi].scaricati?.cena;
    segna(`${tema}: registro dello scarico nel diario (3 persone, tolti)`, reg?.persone === 3 && reg.tolti.length === 4, JSON.stringify(reg));
    const toast = await page.locator('.md-toast').last().innerText();
    segna(`${tema}: toast "Segnato come mangiato: Cena" con la dispensa scalata`, /Segnato come mangiato: Cena/.test(toast) && /dispensa/.test(toast), toast.replace(/\n/g, ' '));
    segna(`${tema}: con ospiti già noti il toast non offre "Ho cucinato per più persone"`, (await page.locator('[data-toast-azione="piu-persone"]').count()) === 0);
    await foto('scalato');
    await tap(page.locator('.md-toast__azione').last());
    const dopo = await dato('dispensa');
    segna(`${tema}: un solo Annulla rimette tutto in dispensa e la cena torna da mangiare`,
      JSON.stringify(dopo) === JSON.stringify(DISPENSA) && !(await dato('diario'))[oggi]?.pasti?.cena?.stato && !(await dato('diario'))[oggi]?.scaricati, JSON.stringify(dopo));

    /* ---------- Senza ospiti previsti: toast con "Ho cucinato per più persone" ---------- */
    await semina({ piano: { pranzo: PRANZO, cena: CENA } });
    await tap(pranzo.locator('button:has-text("Mangiato")'));
    segna(`${tema}: senza ospiti nessun foglio, scarico per 1 persona (couscous 315)`, (await page.locator('[data-persone-domanda]').count()) === 0 && (await disp('couscous')) === 315 && (await disp('petto-pollo')) === 10);
    const piu = page.locator('[data-toast-azione="piu-persone"]');
    segna(`${tema}: il toast "Segnato come mangiato" offre "Ho cucinato per più persone" accanto ad Annulla`, (await piu.count()) === 1 && (await page.locator('.md-toast').last().locator('.md-toast__azione').count()) === 2);
    await foto('toast-piu-persone');
    await tap(piu);
    segna(`${tema}: il foglio si riapre con il contatore a 2`, (await page.locator('[data-persone-valore]').innerText()) === '2');
    await tap(page.locator('[data-persone="piu"]'));
    await tap(page.locator('.md-foglio button:has-text("Conferma")'));
    segna(`${tema}: per 3 persone la dispensa scala la differenza, senza doppio scarico (couscous 400-255=145, pollo 0)`, (await disp('couscous')) === 145 && (await disp('petto-pollo')) === 0, JSON.stringify(await dato('dispensa')));
    await tap(page.locator('.md-toast__azione').last());
    segna(`${tema}: Annulla torna allo scarico per 1 persona`, (await disp('couscous')) === 315 && (await dato('diario'))[oggi].scaricati.pranzo.persone === 1);
    // pasto rimesso tra i previsti = tutto in dispensa
    await tap(pranzo.locator('.oggi-compatto'));
    await tap(pranzo.locator('button[aria-pressed="true"]:has-text("Mangiato")'));
    segna(`${tema}: rimettere il pasto tra i previsti rimette in dispensa`, JSON.stringify(await dato('dispensa')) === JSON.stringify(DISPENSA));

    /* ---------- Scarico manuale: niente doppio scarico ---------- */
    await semina({ piano: { pranzo: PRANZO, cena: CENA } });
    await tap(pranzo.locator('button:has-text("Mangiato")'));
    segna(`${tema}: il registro dice che il pranzo è già scaricato`, !!(await dato('diario'))[oggi].scaricati.pranzo);

    /* ---------- Fuori casa dalla Settimana ---------- */
    await semina({ piano: { pranzo: PRANZO, cena: CENA, fuori: ['pranzo'] } });
    const fuori = page.locator('[data-slot="pranzo"][data-fuori="si"]');
    const fuoriTesto = await fuori.innerText().catch(() => '');
    segna(`${tema}: il pranzo fuori casa appare come "Fuori casa", non come ricetta`, /Fuori casa/.test(fuoriTesto) && !/couscous/i.test(fuoriTesto) && (await fuori.locator('button[aria-pressed]').count()) === 0, fuoriTesto.replace(/\n/g, ' | '));
    await foto('fuori-casa');
    await tap(fuori.locator('[data-fuori-aggiungi]'));
    await tap(page.locator('.md-sipario .md-voce:has-text("Stima libera")'));
    await page.locator('.md-sipario input[name="kcal"]').fill('750');
    await page.locator('.md-sipario button[type="submit"]').tap();
    await page.waitForTimeout(300);
    segna(`${tema}: le kcal aggiunte entrano nel pranzo fuori casa`, /750/.test(await fuori.locator('.oggi-pasto__kcal').innerText()), await fuori.locator('.oggi-pasto__kcal').innerText());
    // da Oggi: pasto "Fuori casa" + "Mangio a casa"
    await semina({ piano: { pranzo: PRANZO, cena: CENA } });
    await tap(pranzo.locator('[data-segna-fuori]'));
    segna(`${tema}: "Fuori casa" sul pasto lo segna nel piano e la scheda cambia`, (await dato('pianoSettimana'))[oggi].fuori?.[0] === 'pranzo' && (await page.locator('[data-slot="pranzo"][data-fuori="si"]').count()) === 1);
    await tap(page.locator('[data-slot="pranzo"][data-fuori="si"] button:has-text("Mangio a casa")'));
    segna(`${tema}: "Mangio a casa" lo rimette come ricetta`, (await page.locator('[data-slot="pranzo"][data-fuori="si"]').count()) === 0);

    /* ---------- Testo grande ---------- */
    await semina({ piano: { pranzo: PRANZO, cena: CENA, ospiti: { cena: 2 } } });
    await page.evaluate(() => { document.documentElement.style.fontSize = '34px'; });
    await page.waitForTimeout(300);
    await cena.scrollIntoViewIfNeeded();
    await foto('testo-grande-ospiti');
    const bottoni = await cena.locator('.oggi-ospiti button, .oggi-mancano button').evaluateAll((bs) => bs.map((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.right <= innerWidth + 1 && r.height >= 43.5 && r.width >= 43.5; }));
    segna(`${tema}: testo grande: contatore e avviso senza scorrimento orizzontale, bersagli >= 44 px`, (await senzaOrizz()) && bottoni.length >= 3 && bottoni.every(Boolean), JSON.stringify(bottoni));
    await cena.locator('button:has-text("Mangiato")').first().evaluate((b) => { b.scrollIntoView({ block: 'center' }); b.click(); });
    await page.waitForTimeout(300);
    await foto('testo-grande-persone');
    segna(`${tema}: testo grande: foglio persone senza scorrimento orizzontale`, await senzaOrizz());
    await ctxB.close();
  }
  await browser.close();
  srv.ferma();
  const fallite = esiti.filter((e) => !e.ok).length;
  console.log(`\n${esiti.length - fallite}/${esiti.length} controlli passati`);
  process.exit(fallite ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
