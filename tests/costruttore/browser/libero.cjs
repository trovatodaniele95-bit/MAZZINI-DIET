// Costruttore libero (G2) a 390×844, chiaro/scuro, testo normale e 34 px. NON fa parte di `npm test`.
// Uso: node tests/costruttore/browser/libero.cjs [cartella-screenshot]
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
  for (const tema of ['light', 'dark']) for (const px of [17, 34]) {
    const et = `${tema} ${px}px`;
    const ctx = await browser.newContext(opzioniIphone({ colorScheme: tema, deviceScaleFactor: 2 }));
    const page = await ctx.newPage();
    const problemi = osservaPagina(page, et);
    await page.goto(srv.base + 'app/');
    await page.evaluate(() => {
      localStorage.clear();
      const s = (k, v) => localStorage.setItem('md1:' + k, JSON.stringify(v));
      s('profilo', { nome: 'Prova' }); s('impostazioni', { tema: 'auto', aggiustamentoKcal: 0, dataInizioPiano: null });
    });
    await page.goto(srv.base + 'app/#/costruttore'); await page.reload(); await page.waitForSelector('.cos-barra');
    if (px !== 17) await page.evaluate((x) => { document.documentElement.style.fontSize = `${x}px`; }, px);
    const foto = async (n) => { if (OUT) await page.screenshot({ path: path.join(OUT, `libero-${tema}-${px}-${n}.png`), fullPage: true }); };
    const senzaScorrimento = async (dove) => segna(`${et}: ${dove}: nessuno scorrimento orizzontale`, await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
    const modo = (nome) => page.locator('[aria-label="Modo del costruttore"] button', { hasText: nome });

    segna(`${et}: la modalità "Secondo il piano" è quella iniziale e il piano è visibile`, await page.locator('.cos-modo').first().isVisible() && (await page.locator('[aria-label="Modo del costruttore"] [aria-checked="true"]').innerText()) === 'Secondo il piano');
    await modo('Libero').tap();
    await page.waitForSelector('.cos-lib-comandi');
    segna(`${et}: in Libero il piano è nascosto`, !(await page.locator('.cos-modo').first().isVisible()));
    await foto('vuoto');

    const aggiungi = async (cerca, grammi) => {
      await page.locator('button', { hasText: 'Aggiungi alimento' }).tap();
      await page.locator('input[aria-label="Cerca un alimento"]').fill(cerca);
      await page.locator('.md-selettore__risultati button').first().tap();
      await page.waitForTimeout(150);
      if (grammi) {
        const campo = page.locator('.cos-lib-voce').last().locator('input');
        await campo.fill(String(grammi)); await campo.blur();
      }
    };
    await aggiungi('pasta', 300);
    await aggiungi('olio', 30);
    await page.waitForTimeout(200);
    const kcal = await page.locator('.cos-modo:not([hidden]) .cos-risultato__numero').innerText();
    segna(`${et}: valori calcolati subito (${kcal} kcal) e avvisi visibili`, Number(kcal.replace(/\./g, '')) > 650 && (await page.locator('.cos-modo:not([hidden]) .cos-risultato .md-avviso').count()) >= 2);
    segna(`${et}: gli avvisi non bloccano "Aggiungi a un pasto"`, await page.locator('.cos-barra__usa').isEnabled());
    await foto('con-avvisi');
    await senzaScorrimento('libero con avvisi');

    await page.locator('button', { hasText: 'Salva come piatto mio' }).tap();
    await page.locator('input[aria-label="Nome del piatto"]').fill('Mensa lavoro');
    await page.locator('.md-foglio button', { hasText: 'Salva' }).tap();
    await page.waitForSelector('.cos-piatto');
    segna(`${et}: piatto salvato in elenco`, (await page.locator('.cos-piatto strong').first().innerText()) === 'Mensa lavoro');
    const salvato = await page.evaluate(() => JSON.parse(localStorage.getItem('md1:piatti-miei')));
    segna(`${et}: piatto persistito nello store`, salvato.length === 1 && salvato[0].voci.length === 2);
    await foto('piatti');

    await page.locator('.cos-barra__usa').tap();
    await page.waitForSelector('select[aria-label="Giorno"]');
    const opzioni = await page.locator('select[aria-label="Giorno"] option').evaluateAll((o) => o.map((x) => x.value));
    const oggi = await page.locator('select[aria-label="Giorno"]').inputValue();
    const altro = opzioni.find((d) => d !== oggi);
    await page.locator('select[aria-label="Giorno"]').selectOption(altro);
    await page.locator('select[aria-label="Pasto"]').selectOption('cena');
    await foto('foglio');
    await senzaScorrimento('foglio');
    await page.locator('.md-foglio button', { hasText: /^Aggiungi$/ }).tap();
    await page.waitForTimeout(300);
    const diario = await page.evaluate(() => JSON.parse(localStorage.getItem('md1:diario')));
    segna(`${et}: voci reali nel diario di un altro giorno con origine costruttore-libero`, diario[altro]?.pasti?.cena?.origine === 'costruttore-libero' && diario[altro].pasti.cena.voci.length === 2 && !diario[oggi]?.pasti?.cena);

    await page.locator('.cos-piatto [aria-label^="Elimina"]').tap();
    await page.waitForTimeout(200);
    segna(`${et}: piatto eliminato`, (await page.locator('.cos-piatto').count()) === 0);
    await page.locator('.md-toast button', { hasText: 'Annulla' }).last().tap();
    await page.waitForTimeout(300);
    segna(`${et}: Annulla ripristina il piatto`, (await page.locator('.cos-piatto').count()) === 1);

    await page.evaluate(() => window.scrollTo(0, 0));
    await modo('Secondo il piano').tap();
    segna(`${et}: tornando a "Secondo il piano" il comportamento è quello di prima`, await page.locator('.cos-modo').first().isVisible() && (await page.locator('.cos-barra__usa').innerText()).startsWith('Usa a'));
    await senzaScorrimento('piano');
    segna(`${et}: nessun errore in pagina`, problemi.filter((p) => p.tipo !== 'http').length === 0, JSON.stringify(problemi.slice(0, 2)));
    await ctx.close();
  }
  await browser.close();
  srv.ferma();
  const fallite = esiti.filter((e) => !e.ok).length;
  console.log(`\n${esiti.length - fallite}/${esiti.length} controlli passati`);
  process.exit(fallite ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
