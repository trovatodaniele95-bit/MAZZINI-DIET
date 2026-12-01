// Caffè uno alla volta in Oggi (DECISIONI punto 54): prova nel browser a 390×844, chiaro/scuro e testo grande (non fa parte di `npm test`).
// Uso: node tests/oggi/browser/caffe.cjs [cartella-screenshot]     (serve Playwright/Chromium già installati)
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const { opzioniIphone, avviaServer, osservaPagina } = require('../../integrazione/browser/aiuti-browser.cjs');

const OUT = process.argv[2] ?? null;
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const esiti = [];
const segna = (nome, ok, dett = '') => { esiti.push({ nome, ok }); console.log(`${ok ? 'PASSA   ' : 'FALLISCE'} ${nome} ${dett}`); };

(async () => {
  const srv = await avviaServer();
  const browser = await chromium.launch();
  for (const tema of ['light', 'dark']) {
    const ctxB = await browser.newContext(opzioniIphone({ colorScheme: tema, deviceScaleFactor: 2 }));
    const page = await ctxB.newPage();
    const problemi = osservaPagina(page, tema);
    let oggi = null;
    const semina = async (diario = {}) => {
      if (!oggi) { await page.goto(srv.base + 'app/'); oggi = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }); }
      await page.goto(srv.base + 'app/');
      await page.evaluate(([d, mis]) => {
        localStorage.clear();
        const s = (k, v) => localStorage.setItem('md1:' + k, JSON.stringify(v));
        s('impostazioni', { tema: 'auto', aggiustamentoKcal: 0, dataInizioPiano: null });
        s('diario', d);
        s('misure', { giorni: { [mis]: { peso: 80 } } });
      }, [diario, iso(new Date(Date.now() - 6 * 86400000))]);
      await page.goto(srv.base + 'app/#/oggi');
      await page.reload();
      await page.waitForSelector('.oggi .md-card');
      await page.waitForTimeout(300);
    };
    const foto = async (n, pieno = false) => { if (OUT) await page.screenshot({ path: path.join(OUT, `${tema}-${n}.png`), fullPage: pieno }); };
    const tap = async (loc) => { await loc.first().scrollIntoViewIfNeeded(); await loc.first().tap(); await page.waitForTimeout(250); };
    const conta = async () => (await page.locator('[data-slot="caffe"] [data-caffe-conta]').innerText()).trim();
    const diarioOggi = () => page.evaluate((o) => (JSON.parse(localStorage.getItem('md1:diario') || '{}')[o] ?? {}), oggi);
    const piu = () => tap(page.locator('[data-slot="caffe"] [data-caffe="piu"]'));
    const meno = () => tap(page.locator('[data-slot="caffe"] [data-caffe="meno"]'));

    await semina();
    segna(`${tema}: Oggi si apre senza errori`, problemi.filter((p) => p.tipo !== 'http').length === 0, JSON.stringify(problemi.slice(0, 2)));
    const slotPasti = await page.evaluate(() => [...document.querySelectorAll('.oggi [data-slot]')].map((e) => e.dataset.slot));
    segna(`${tema}: la card dei caffè è la prima dei pasti, sopra la colazione`, slotPasti[0] === 'caffe' && slotPasti[1] === 'colazione', JSON.stringify(slotPasti.slice(0, 3)));
    segna(`${tema}: "0 di 3 bevuti", meno disattivato`, (await conta()) === '0 di 3 bevuti' && await page.locator('[data-slot="caffe"] [data-caffe="meno"]').isDisabled());
    await foto('caffe-0');

    // 1 di 3
    await piu();
    const d1 = await diarioOggi();
    segna(`${tema}: +1 caffè = "1 di 3 bevuti", con l'ora`, (await conta()) === '1 di 3 bevuti' && d1.caffe?.length === 1 && /^\d\d:\d\d$/.test(d1.caffe[0].ora ?? ''), JSON.stringify(d1.caffe));
    segna(`${tema}: gli altri restano da bere (stato non mangiato)`, !d1.pasti?.caffe?.stato && /2 ancora da bere/.test(await page.locator('[data-slot="caffe"]').innerText()));
    await foto('caffe-1-di-3');
    await tap(page.locator('.md-toast__azione'));
    segna(`${tema}: Annulla dal toast torna a 0`, (await conta()) === '0 di 3 bevuti');
    await piu();
    await piu();
    await meno();
    segna(`${tema}: il "−" toglie l'ultimo`, (await conta()) === '1 di 3 bevuti');

    // tutti e tre -> mangiato da solo
    await piu(); await piu();
    const d3 = await diarioOggi();
    segna(`${tema}: 3 di 3 = pasto mangiato in automatico`, (await conta()) === '3 di 3 bevuti' && d3.pasti?.caffe?.stato === 'mangiato' && (await page.locator('[data-slot="caffe"].oggi-pasto--mangiato').count()) === 1);
    segna(`${tema}: nessun avviso di eccesso a 3 di 3`, (await page.locator('[data-slot="caffe"] .oggi-eccesso').count()) === 0);
    await foto('caffe-3-di-3');

    // oltre il piano: eccesso e ricalcolo
    await piu(); await piu(); await piu();
    segna(`${tema}: oltre il piano "6 di 3 bevuti", 3 oltre il piano`, (await conta()) === '6 di 3 bevuti' && /3 oltre il piano/.test(await page.locator('[data-slot="caffe"]').innerText()));
    const avviso = page.locator('[data-slot="caffe"] .oggi-eccesso');
    segna(`${tema}: l'eccesso mostra l'avviso con il ricalcolo`, (await avviso.count()) === 1 && (await avviso.locator('[data-ricalcolo]').count()) >= 1);
    await foto('caffe-eccesso');
    const cenaPrima = Number((await page.locator('[data-slot="cena"] .oggi-pasto__kcal').first().innerText()).replace(/[^\d]/g, ''));
    await tap(avviso.locator('[data-ricalcolo]'));
    await foto('ricalcolo-caffe');
    await tap(page.locator('.md-sipario button:has-text("Applica")'));
    const cenaDopo = Number((await page.locator('[data-slot="cena"] .oggi-pasto__kcal').first().innerText()).replace(/[^\d]/g, ''));
    segna(`${tema}: il ricalcolo riduce la cena (${cenaPrima} -> ${cenaDopo} kcal)`, cenaDopo < cenaPrima);
    segna(`${tema}: i caffè bevuti restano 6 dopo il ricalcolo`, (await conta()) === '6 di 3 bevuti' && (await diarioOggi()).caffe.length === 6);

    // dati vecchi: caffè "mangiato" = tutti bevuti
    await semina({ [oggi]: { pasti: { caffe: { stato: 'mangiato' } } } });
    segna(`${tema}: dati vecchi con caffè mangiato = "3 di 3 bevuti"`, (await conta()) === '3 di 3 bevuti');
    await meno();
    segna(`${tema}: dal vecchio "mangiato", il "−" lascia 2 di 3`, (await conta()) === '2 di 3 bevuti' && (await diarioOggi()).caffe.length === 2);

    // testo grande
    await semina();
    await piu();
    await page.evaluate(() => { document.documentElement.style.fontSize = '34px'; });
    await page.waitForTimeout(300);
    const orizz = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    const scheda = page.locator('[data-slot="caffe"]');
    await scheda.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.querySelectorAll('.md-toast, .md-toast-contenitore, .md-avviso--persistente').forEach((e) => { e.style.display = 'none'; }));
    await foto('testo-grande');
    const bottoni = await scheda.locator('button').evaluateAll((bs) => bs.map((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.right <= innerWidth + 1 && r.height >= 43.5 && r.width >= 43.5; }));
    segna(`${tema}: testo grande, senza scorrimento orizzontale e con bersagli >= 44 px`, !orizz && bottoni.every(Boolean), JSON.stringify(bottoni));
    await ctxB.close();
  }
  await browser.close();
  srv.ferma();
  const fallite = esiti.filter((e) => !e.ok).length;
  console.log(`\n${esiti.length - fallite}/${esiti.length} controlli passati`);
  process.exit(fallite ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
