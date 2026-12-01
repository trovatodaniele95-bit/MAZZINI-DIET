// Pacchetto G1 — prova nel browser delle voci fuori piano, del ricalcolo dei pasti e del recupero del resto su altri giorni (390×844, chiaro e scuro).
// Uso: node tests/oggi/browser/fuori-piano.cjs [cartella-screenshot]     (serve Playwright/Chromium già installati)
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const { opzioniIphone, avviaServer, osservaPagina } = require('../../integrazione/browser/aiuti-browser.cjs');

const OUT = process.argv[2] ?? null;
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const esiti = [];
const segna = (nome, ok, dett = '') => { esiti.push({ nome, ok }); console.log(`${ok ? 'PASSA   ' : 'FALLISCE'} ${nome} ${dett}`); };

(async () => {
  const srv = await avviaServer();
  const browser = await chromium.launch();
  for (const tema of ['light', 'dark']) {
    const ctxB = await browser.newContext(opzioniIphone({ colorScheme: tema, deviceScaleFactor: 2 }));
    const page = await ctxB.newPage();
    const problemi = osservaPagina(page, tema);
    const foto = async (n, pieno = false) => { if (OUT) await page.screenshot({ path: path.join(OUT, `${tema}-${n}.png`), fullPage: pieno }); };
    const tap = async (loc) => { await loc.first().scrollIntoViewIfNeeded(); await loc.first().tap(); await page.waitForTimeout(250); };
    // Più toast possono essere visibili insieme: l'Annulla da usare è quello dell'ultima azione.
    const tapAnnulla = async () => { const l = page.locator('.md-toast__azione').last(); await l.tap(); await page.waitForTimeout(250); };
    const diario = () => page.evaluate(() => JSON.parse(localStorage.getItem('md1:diario') || '{}'));
    const kcalPasto = async (slot) => Number((await page.locator(`[data-slot="${slot}"] .oggi-pasto__kcal`).first().innerText()).replace(/[^\d]/g, ''));

    await page.goto(srv.base + 'app/');
    await page.evaluate(() => {
      localStorage.clear();
      const d = new Date(Date.now() - 6 * 86400000);
      const ieriMis = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      localStorage.setItem('md1:impostazioni', JSON.stringify({ tema: 'auto', aggiustamentoKcal: 0, dataInizioPiano: null }));
      localStorage.setItem('md1:misure', JSON.stringify({ giorni: { [ieriMis]: { peso: 80 } } }));
    });
    await page.goto(srv.base + 'app/#/oggi');
    await page.reload();
    await page.waitForSelector('.oggi .md-card');
    await page.waitForTimeout(300);
    const cena0 = await kcalPasto('cena');
    const pranzo0 = await kcalPasto('pranzo');
    segna(`${tema}: nessun avviso a giornata in regola`, (await page.locator('.oggi-eccesso').count()) === 0);

    // Voce rapida a pranzo che supera l'obiettivo
    await tap(page.locator('[data-slot="pranzo"] button:has-text("Aggiungi fuori piano")'));
    await foto('foglio-menu');
    segna(`${tema}: foglio con alimento, ricetta e voce rapida`, (await page.locator('.md-sipario .md-voce').count()) === 3);
    await tap(page.locator('.md-sipario .md-voce:has-text("Voce rapida")'));
    await page.fill('.md-sipario input[name="nome"]', 'Pizza con gli amici');
    await page.fill('.md-sipario input[name="kcal"]', '350');
    await page.fill('.md-sipario input[name="carboidrati"]', '40');
    await page.fill('.md-sipario input[name="grassi"]', '14');
    await foto('foglio-rapida');
    await tap(page.locator('.md-sipario button[type="submit"]'));
    segna(`${tema}: voce fuori piano nel pasto con etichetta`, /fuori piano/.test(await page.locator('[data-slot="pranzo"] .oggi-fuoripiano').innerText()));
    segna(`${tema}: kcal del pranzo aumentate di 350`, (await kcalPasto('pranzo')) === pranzo0 + 350, `${pranzo0} → ${await kcalPasto('pranzo')}`);
    segna(`${tema}: avviso con ricalcolo successivo (e non precedente)`, (await page.locator('[data-slot="pranzo"] [data-ricalcolo="successivo"]').count()) === 1 && (await page.locator('[data-slot="pranzo"] [data-ricalcolo="precedente"]').count()) === 0);
    segna(`${tema}: voce non duplicata tra gli extra`, (await page.locator('.oggi-extra').count()) === 0);
    await foto('avviso', true);

    // Anteprima
    await tap(page.locator('[data-slot="pranzo"] [data-ricalcolo="successivo"]'));
    await page.waitForTimeout(400);
    const testoAnteprima = await page.locator('.oggi-ricalcolo').innerText();
    segna(`${tema}: anteprima con prima → dopo e totali del giorno`, /→/.test(testoAnteprima) && /Totali del giorno/.test(testoAnteprima) && /obiettivo/.test(testoAnteprima));
    await foto('anteprima');
    await tap(page.locator('.oggi-ricalcolo button:has-text("Applica")'));
    const cena1 = await kcalPasto('cena');
    segna(`${tema}: cena ridotta dopo Applica`, cena1 < cena0, `${cena0} → ${cena1}`);
    segna(`${tema}: cena marcata come ricalcolata`, /ricalcolato/.test(await page.locator('[data-slot="cena"]').innerText()));
    segna(`${tema}: toast con Annulla`, (await page.locator('.md-toast__azione').count()) >= 1);
    await foto('applicato', true);
    segna(`${tema}: eccesso assorbito, nessun nuovo avviso`, (await page.locator('[data-slot="pranzo"] .oggi-eccesso').count()) === 0);
    await tapAnnulla();
    segna(`${tema}: Annulla ripristina la cena`, (await kcalPasto('cena')) === cena0 && (await page.locator('[data-slot="cena"] .oggi-modificato').count()) === 0);
    segna(`${tema}: Annulla lascia la voce fuori piano`, (await page.locator('[data-slot="pranzo"] .oggi-fuoripiano').count()) === 1);


    // ---- Recupero del resto (G1b): sgarro grande a pranzo (350 + 550 = 900 kcal fuori piano) ----
    await tap(page.locator('[data-slot="pranzo"] button:has-text("Aggiungi fuori piano")'));
    await tap(page.locator('.md-sipario .md-voce:has-text("Voce rapida")'));
    await page.fill('.md-sipario input[name="nome"]', 'Sgarro grande');
    await page.fill('.md-sipario input[name="kcal"]', '550');
    await page.fill('.md-sipario input[name="carboidrati"]', '50');
    await page.fill('.md-sipario input[name="grassi"]', '25');
    await tap(page.locator('.md-sipario button[type="submit"]'));
    const iso = (n) => page.evaluate((x) => { const d = new Date(Date.now() + x * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, n);
    const [oggiIso, domaniIso, dopoIso] = [await iso(0), await iso(1), await iso(2)];
    const daFuturi = async () => { const d = await diario(); return [domaniIso, dopoIso].filter((k) => d[k]?.pasti && Object.values(d[k].pasti).some((p) => p.origine === 'ricalcolo')); };
    await tap(page.locator('[data-slot="pranzo"] [data-ricalcolo="successivo"]'));
    await page.waitForTimeout(400);
    const base = await page.locator('.oggi-ricalcolo').innerText();
    segna(`${tema}: residuo grande, anteprima con "Recupera il resto" e 2 opzioni (non "altri pasti di oggi")`,
      /Recupera il resto/.test(base) && (await page.locator('.oggi-ricalcolo [data-recupero]').count()) === 3 && (await page.locator('[data-recupero="oggi"]').count()) === 0 && (await page.locator('[data-residuo]').count()) === 1,
      `${await page.locator('.oggi-ricalcolo [data-recupero]').count()} scelte`);
    await foto('recupero-base');
    const residuoBase = Number(await page.locator('[data-residuo]').getAttribute('data-residuo'));
    await tap(page.locator('[data-recupero="domani"]'));
    const dom = await page.locator('.oggi-ricalcolo').innerText();
    const residuoDomani = Number(await page.locator('[data-residuo]').getAttribute('data-residuo'));
    segna(`${tema}: "Domani" mostra oggi e domani con prima → dopo e totali`, /Oggi ·/.test(dom) && (await page.locator('.oggi-ricalcolo__giorno').count()) === 2 && (dom.match(/Totali del giorno/g) ?? []).length === 2 && /85%/.test(dom), dom.slice(0, 80));
    segna(`${tema}: il residuo scende con "Domani"`, residuoDomani < residuoBase, `${residuoBase} → ${residuoDomani}`);
    await foto('recupero-domani');
    await tap(page.locator('[data-recupero="giorni2"]'));
    const residuoDue = Number((await page.locator('[data-residuo]').count()) ? await page.locator('[data-residuo]').getAttribute('data-residuo') : 0);
    segna(`${tema}: "Nei prossimi 2 giorni" mostra tre giorni e recupera di più`, (await page.locator('.oggi-ricalcolo__giorno').count()) === 3 && residuoDue < residuoDomani, `${residuoDomani} → ${residuoDue}`);
    await foto('recupero-2-giorni');
    await tap(page.locator('.oggi-ricalcolo button:has-text("Applica")'));
    const dd = await diario();
    segna(`${tema}: Applica scrive oggi, domani e dopodomani insieme`, !!dd[oggiIso].pasti?.cena?.voci && !!dd[domaniIso]?.pasti && (await daFuturi()).length === 2);
    segna(`${tema}: giorni futuri con motivo e senza scelte scritte`, Object.values(dd[domaniIso].pasti).every((p) => !p.voci || /^recupero di /.test(p.motivo)) && dd[domaniIso].scelte === undefined);
    await foto('recupero-applicato', true);
    await tapAnnulla();
    segna(`${tema}: un solo Annulla annulla tutto`, (await daFuturi()).length === 0 && (await kcalPasto('cena')) === cena0);
    // Di nuovo, solo domani: si guarda il giorno futuro e si ripristina un pasto singolarmente
    await tap(page.locator('[data-slot="pranzo"] [data-ricalcolo="successivo"]'));
    await tap(page.locator('[data-recupero="domani"]'));
    await tap(page.locator('.oggi-ricalcolo button:has-text("Applica")'));
    await page.goto(srv.base + `app/#/oggi/${domaniIso}`);
    await page.waitForSelector('.oggi .md-card');
    await page.waitForTimeout(300);
    const etichette = await page.locator('.oggi-modificato').allInnerTexts();
    segna(`${tema}: domani mostra "↻ ricalcolato" con il motivo`, etichette.length >= 1 && etichette.every((t) => /↻ ricalcolato · recupero di /.test(t)), JSON.stringify(etichette));
    await foto('giorno-futuro', true);
    const nRip = await page.locator('[data-ripristina]').count();
    await tap(page.locator('[data-ripristina]'));
    segna(`${tema}: Ripristina riporta al piano un solo pasto`, (await page.locator('.oggi-modificato').count()) === etichette.length - 1 && nRip === etichette.length, `${etichette.length} → ${await page.locator('.oggi-modificato').count()}`);
    await tapAnnulla();
    // Un solo toast alla volta: l'Annulla dell'Applica non c'è più, i giorni futuri si tolgono direttamente dal diario.
    await page.evaluate(([a, b]) => { const d = JSON.parse(localStorage.getItem('md1:diario') || '{}'); delete d[a]; delete d[b]; localStorage.setItem('md1:diario', JSON.stringify(d)); }, [domaniIso, dopoIso]);
    await page.goto(srv.base + 'app/#/oggi');
    await page.waitForSelector('.oggi .md-card');
    await page.waitForTimeout(300);
    segna(`${tema}: Annulla ripristina i giorni futuri`, (await daFuturi()).length === 0);
    // si toglie lo sgarro grande per proseguire con il resto della prova
    await tap(page.locator('[data-slot="pranzo"] .oggi-fuoripiano li:has-text("Sgarro grande") button[aria-label^="Elimina"]'));
    segna(`${tema}: sgarro grande eliminato`, (await page.locator('[data-slot="pranzo"] .oggi-fuoripiano li').count()) === 1);

    // ---- Sgarro a cena con pranzo già mangiato: nessun pasto di oggi da ridurre, si recupera domani (G1c) ----
    const kcalAvviso = async () => Number(((await page.locator('[data-slot="cena"] .oggi-eccesso__testo').innerText()).match(/circa ([\d.\s]+) kcal/) ?? [])[1]?.replace(/[^\d]/g, '') ?? 0);
    await tap(page.locator('[data-slot="pranzo"] button[aria-pressed]:has-text("Mangiato")'));
    await tap(page.locator('[data-slot="cena"] button:has-text("Aggiungi fuori piano")'));
    await tap(page.locator('.md-sipario .md-voce:has-text("Voce rapida")'));
    await page.fill('.md-sipario input[name="nome"]', 'Sgarro cena');
    await page.fill('.md-sipario input[name="kcal"]', '700');
    await page.fill('.md-sipario input[name="carboidrati"]', '70');
    await page.fill('.md-sipario input[name="grassi"]', '30');
    await tap(page.locator('.md-sipario button[type="submit"]'));
    segna(`${tema}: sgarro a cena, pranzo mangiato: avviso con Recupera domani e 2 giorni, senza ricalcolo del pasto`,
      (await page.locator('[data-slot="cena"] [data-recupero-diretto="domani"]').count()) === 1 && (await page.locator('[data-slot="cena"] [data-recupero-diretto="giorni2"]').count()) === 1
      && (await page.locator('[data-slot="cena"] [data-ricalcolo]').count()) === 0);
    const eccessoPrima = await kcalAvviso();
    await foto('solo-recupero-avviso', true);
    await tap(page.locator('[data-slot="cena"] [data-recupero-diretto="domani"]'));
    await page.waitForTimeout(400);
    const antSolo = await page.locator('.oggi-ricalcolo').innerText();
    segna(`${tema}: anteprima solo domani (nessun "Oggi"), con totali del giorno e un Applica`,
      !/Oggi ·/.test(antSolo) && (await page.locator('.oggi-ricalcolo__giorno').count()) === 1 && /Totali del giorno/.test(antSolo) && (await page.locator('.oggi-ricalcolo button:has-text("Applica")').count()) === 1 && (await page.locator('.oggi-ricalcolo button:has-text("Annulla")').count()) === 1 && (await page.locator('.oggi-ricalcolo [data-recupero="solo"]').count()) === 0);
    await foto('solo-recupero-anteprima');
    await tap(page.locator('.oggi-ricalcolo button:has-text("Applica")'));
    const dr = await diario();
    segna(`${tema}: Applica registra le kcal recuperate nel diario di oggi e ricalcola domani`,
      (dr[oggiIso].recuperi ?? []).length >= 1 && dr[oggiIso].recuperi.every((r) => r.data === domaniIso && r.kcal > 0) && Object.values(dr[domaniIso]?.pasti ?? {}).some((p) => p.origine === 'ricalcolo'));
    const eccessoDopo = (await page.locator('[data-slot="cena"] .oggi-eccesso').count()) ? await kcalAvviso() : 0;
    segna(`${tema}: l'eccesso di oggi scende (avviso sparito o solo residuo)`, eccessoDopo < eccessoPrima, `${eccessoPrima} → ${eccessoDopo}`);
    await foto('solo-recupero-applicato', true);
    // Ripristina un pasto di domani: la quota torna non recuperata
    await page.goto(srv.base + `app/#/oggi/${domaniIso}`);
    await page.waitForSelector('.oggi .md-card');
    await page.waitForTimeout(300);
    while (await page.locator('[data-ripristina]').count()) await tap(page.locator('[data-ripristina]'));
    await page.goto(srv.base + 'app/#/oggi');
    await page.waitForSelector('.oggi .md-card');
    await page.waitForTimeout(300);
    segna(`${tema}: dopo Ripristina l'avviso di oggi torna com'era`, (await kcalAvviso()) === eccessoPrima, `${await kcalAvviso()} vs ${eccessoPrima}`);
    // Ripulisce: toglie lo sgarro e rimette il pranzo tra i previsti
    await tap(page.locator('[data-slot="cena"] .oggi-fuoripiano li:has-text("Sgarro cena") button[aria-label^="Elimina"]'));
    await tap(page.locator('[data-slot="pranzo"] .oggi-compatto'));
    await tap(page.locator('[data-slot="pranzo"] button[aria-pressed]:has-text("Mangiato")'));
    segna(`${tema}: scenario ripulito`, (await page.locator('[data-slot="cena"] .oggi-fuoripiano').count()) === 0);

    // Cena in eccesso, pranzo non mangiato → "precedente" ricalcola il pranzo
    await tap(page.locator('[data-slot="cena"] button:has-text("Aggiungi fuori piano")'));
    await tap(page.locator('.md-sipario .md-voce:has-text("Alimento")'));
    await page.fill('.md-sipario input[type="search"]', 'pane');
    await tap(page.locator('.md-sipario .md-selettore__risultati .md-voce').first());
    const campoG = page.locator('.md-sipario .oggi-porzione__campo');
    await campoG.fill('200'); await campoG.press('Enter');
    await tap(page.locator('.md-sipario button:has-text("Aggiungi")'));
    segna(`${tema}: alimento con grammi aggiunto alla cena`, (await page.locator('[data-slot="cena"] .oggi-fuoripiano .oggi-voce').count()) === 1);
    segna(`${tema}: dalla cena si offre il pasto precedente`, (await page.locator('[data-slot="cena"] [data-ricalcolo="precedente"]').count()) === 1);

    // Modifica ed eliminazione con Annulla
    await tap(page.locator('[data-slot="cena"] .oggi-fuoripiano button[aria-label^="Modifica"]'));
    const campoMod = page.locator('.md-sipario .oggi-porzione__campo').first();
    await campoMod.fill('50'); await campoMod.press('Enter');
    await tap(page.locator('.md-sipario button:has-text("Salva")'));
    const d1 = await diario();
    const oggiChiave = Object.keys(d1).find((k) => d1[k].extra?.length);
    segna(`${tema}: modifica salva i nuovi grammi`, d1[oggiChiave].extra.find((e) => e.slot === 'cena').voci[0].grammi === 50);
    await tap(page.locator('[data-slot="cena"] .oggi-fuoripiano button[aria-label^="Elimina"]'));
    segna(`${tema}: elimina rimuove la voce`, (await page.locator('[data-slot="cena"] .oggi-fuoripiano').count()) === 0);
    await tapAnnulla();
    segna(`${tema}: Annulla rimette la voce eliminata`, (await page.locator('[data-slot="cena"] .oggi-fuoripiano .oggi-voce').count()) === 1);

    // Ricetta dell'app
    await tap(page.locator('[data-slot="cena"] button:has-text("Aggiungi fuori piano")'));
    await tap(page.locator('.md-sipario .md-voce:has-text("Ricetta")'));
    await tap(page.locator('.md-sipario ul.md-lista .md-voce'));
    await tap(page.locator('.md-sipario .md-chip:has-text("½ porzione")'));
    await foto('foglio-ricetta');
    await tap(page.locator('.md-sipario button:has-text("Aggiungi")'));
    segna(`${tema}: ricetta aggiunta come fuori piano`, (await page.locator('[data-slot="cena"] .oggi-fuoripiano .oggi-voce').count()) === 2);

    // Compatibilità: dati vecchi senza campo slot
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('md1:diario')); for (const g of Object.values(d)) for (const e of g.extra ?? []) delete e.slot; localStorage.setItem('md1:diario', JSON.stringify(d)); });
    await page.reload(); await page.waitForSelector('.oggi .md-card');
    segna(`${tema}: extra senza slot restano tra gli extra mangiati`, (await page.locator('.oggi-extra .oggi-voce').count()) >= 3);

    const piccoli = await page.evaluate(() => [...document.querySelectorAll('.oggi button, .oggi a.md-btn')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 43.5 || r.width < 43.5); }).map((e) => `${e.textContent.trim().slice(0, 20)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
    segna(`${tema}: bersagli tattili >= 44`, piccoli.length === 0, JSON.stringify(piccoli.slice(0, 5)));
    const largo = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    segna(`${tema}: nessuno scorrimento orizzontale`, !largo);
    segna(`${tema}: nessun errore in pagina`, problemi.filter((p) => p.tipo !== 'http').length === 0, JSON.stringify(problemi.slice(0, 2)));
    await ctxB.close();
  }
  await browser.close();
  srv.ferma();
  const fallite = esiti.filter((e) => !e.ok).length;
  console.log(`\n${esiti.length - fallite}/${esiti.length} controlli passati`);
  process.exit(fallite ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
