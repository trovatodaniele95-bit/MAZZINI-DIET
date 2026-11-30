// Design residui (A6.4 e barra del Costruttore a testo grande): Oggi e Costruttore a 390×844, chiaro/scuro, testo normale e 34 px.
// NON fa parte di `npm test`. Uso: node tests/costruttore/browser/design-residui.cjs [cartella-screenshot]
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const { opzioniIphone, avviaServer, osservaPagina } = require('../../integrazione/browser/aiuti-browser.cjs');

const OUT = process.argv[2] ?? null;
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const esiti = [];
const segna = (nome, ok, dett = '') => { esiti.push({ nome, ok }); console.log(`${ok ? 'PASSA   ' : 'FALLISCE'} ${nome} ${dett}`); };
const iso = (d) => d.toISOString().slice(0, 10);

(async () => {
  const srv = await avviaServer();
  const browser = await chromium.launch();
  for (const tema of ['light', 'dark']) for (const px of [17, 34]) {
    const etichetta = `${tema} ${px}px`;
    const ctx = await browser.newContext(opzioniIphone({ colorScheme: tema, deviceScaleFactor: 2 }));
    const page = await ctx.newPage();
    const problemi = osservaPagina(page, etichetta);
    await page.goto(srv.base + 'app/');
    await page.evaluate(([sei]) => {
      localStorage.clear();
      const s = (k, v) => localStorage.setItem('md1:' + k, JSON.stringify(v));
      s('profilo', { nome: 'Prova' }); s('impostazioni', { tema: 'auto', aggiustamentoKcal: 0, dataInizioPiano: null });
      s('misure', { giorni: { [sei]: { peso: 80 } } });
    }, [iso(new Date(Date.now() - 6 * 86400000))]);
    const grande = () => page.evaluate((x) => { document.documentElement.style.fontSize = `${x}px`; }, px);
    const foto = async (n) => { if (OUT) await page.screenshot({ path: path.join(OUT, `${tema}-${px}-${n}.png`) }); };

    // Oggi: "Da fare oggi" chiusa di default (solo voci non urgenti), si apre al tocco
    await page.goto(srv.base + 'app/#/oggi'); await page.reload(); await page.waitForSelector('.oggi-dafare');
    if (px !== 17) await grande();
    await page.waitForTimeout(300);
    const testa = page.locator('.oggi-dafare__testa');
    segna(`${etichetta}: Da fare oggi chiusa di default`, (await testa.getAttribute('aria-expanded')) === 'false' && (await page.locator('.oggi-dafare__lista').count()) === 0);
    segna(`${etichetta}: riepilogo "N promemoria"`, /^\d+ promemoria$/.test(await page.locator('.oggi-dafare__sintesi').innerText()));
    const box = await testa.boundingBox();
    segna(`${etichetta}: bersaglio della testata >= 44 px`, box.height >= 43.5 && box.width >= 43.5, `${Math.round(box.width)}x${Math.round(box.height)}`);
    await page.locator('.oggi-dafare').scrollIntoViewIfNeeded(); await foto('oggi-chiusa');
    await testa.tap(); await page.waitForTimeout(200);
    segna(`${etichetta}: al tocco si espande (aria-expanded=true, lista visibile)`, (await testa.getAttribute('aria-expanded')) === 'true' && (await page.locator('.oggi-dafare__lista li').count()) > 0);
    await page.locator('.oggi-dafare').scrollIntoViewIfNeeded(); await foto('oggi-aperta');
    await testa.tap(); await page.waitForTimeout(200);
    segna(`${etichetta}: richiude al secondo tocco`, (await testa.getAttribute('aria-expanded')) === 'false');

    // Costruttore: barra
    await page.goto(srv.base + 'app/#/costruttore'); await page.waitForSelector('.cos-barra .cos-barra__usa');
    if (px !== 17) await grande();
    await page.waitForTimeout(400);
    const info = await page.evaluate(() => {
      const b = document.querySelector('.cos-barra'); const r = b.getBoundingClientRect();
      return { pos: getComputedStyle(b).position, h: r.height, testo: b.innerText };
    });
    if (px === 17) segna(`${etichetta}: barra fissa e bassa (${Math.round(info.h)} px)`, info.pos === 'fixed' && info.h < 100);
    else segna(`${etichetta}: barra non fissa e informazioni complete`, info.pos === 'static' && /kcal/.test(info.testo) && /P \d/.test(info.testo) && /Usa a/.test(info.testo), `${Math.round(info.h)} px`);
    await foto('cos-alto');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(200);
    const fondo = await page.evaluate(() => {
      const t = document.querySelector('.md-tabbar')?.getBoundingClientRect().top ?? innerHeight;
      const usa = document.querySelector('.cos-barra__usa').getBoundingClientRect();
      return { usaVisibile: usa.bottom <= t + 1 && usa.top >= 0 };
    });
    segna(`${etichetta}: a fine pagina il pulsante Usa è visibile e non coperto`, fondo.usaVisibile, JSON.stringify(fondo));
    await foto('cos-fondo');
    segna(`${etichetta}: nessuno scorrimento orizzontale`, await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
    segna(`${etichetta}: nessun errore in pagina`, problemi.filter((p) => p.tipo !== 'http').length === 0, JSON.stringify(problemi.slice(0, 2)));
    await ctx.close();
  }
  await browser.close();
  srv.ferma();
  const fallite = esiti.filter((e) => !e.ok).length;
  console.log(`\n${esiti.length - fallite}/${esiti.length} controlli passati`);
  process.exit(fallite ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
