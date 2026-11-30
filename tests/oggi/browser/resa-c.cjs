// Pacchetto C — prova della resa e dei tocchi di Oggi e del piano della settimana (non fa parte di `npm test`).
// Uso: node tests/oggi/browser/resa-c.cjs [cartella-screenshot]     (serve Playwright/Chromium già installati)
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const { opzioniIphone, avviaServer, osservaPagina } = require('../../integrazione/browser/aiuti-browser.cjs');

const OUT = process.argv[2] ?? null;
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const giorniFa = (n) => iso(new Date(Date.now() - n * 86400000));
const esiti = [];
const segna = (nome, ok, dett = '') => { esiti.push({ nome, ok }); console.log(`${ok ? 'PASSA   ' : 'FALLISCE'} ${nome} ${dett}`); };

(async () => {
  const srv = await avviaServer();
  const browser = await chromium.launch();
  for (const tema of ['light', 'dark']) {
    const ctxB = await browser.newContext(opzioniIphone({ colorScheme: tema, deviceScaleFactor: 2 }));
    const page = await ctxB.newPage();
    const problemi = osservaPagina(page, tema);
    const semina = async (extra = {}) => {
      await page.goto(srv.base + 'app/');
      await page.evaluate(([e, ieri, ieriMis]) => {
        localStorage.clear();
        const s = (k, v) => localStorage.setItem('md1:' + k, JSON.stringify(v));
        s('impostazioni', { tema: 'auto', aggiustamentoKcal: 0, dataInizioPiano: null });
        s('diario', { [ieri]: { pasti: { colazione: { stato: 'mangiato' }, shakeLeggero: { stato: 'mangiato' } } } });
        s('misure', { giorni: { [ieriMis]: { peso: 80 } } });
        for (const [k, v] of Object.entries(e)) s(k, v);
      }, [extra, giorniFa(1), giorniFa(6)]);
      await page.goto(srv.base + 'app/#/oggi');
      await page.reload();
      await page.waitForSelector('.oggi .md-card');
    };
    const foto = async (n, pieno = false) => { if (OUT) await page.screenshot({ path: path.join(OUT, `${tema}-${n}.png`), fullPage: pieno }); };
    let tocchi = 0;
    const tap = async (loc) => { await loc.first().scrollIntoViewIfNeeded(); await loc.first().tap(); tocchi++; await page.waitForTimeout(150); };

    await semina();
    await foto('oggi');
    await foto('oggi-intera', true);
    segna(`${tema}: Oggi si apre senza errori`, problemi.filter((p) => p.tipo !== 'http').length === 0, JSON.stringify(problemi.slice(0, 2)));
    segna(`${tema}: striscia Prossimo pasto e Da fare oggi presenti`, (await page.locator('.oggi-prossimo').count()) === 1 && (await page.locator('.oggi-dafare').count()) === 1);

    // U2: segnare tutta la giornata
    tocchi = 0;
    await tap(page.locator('button:has-text("Segna tutto come mangiato")'));
    segna(`${tema}: U2 "Segna tutto" = ${tocchi} tocco, pasti compatti`, tocchi === 1 && (await page.locator('.oggi-pasto--compatto').count()) >= 6 && (await page.locator('.md-toast__azione').count()) === 1);
    await foto('segna-tutto');
    await tap(page.locator('.md-toast__azione'));
    segna(`${tema}: U7 annulla ripristina`, (await page.locator('.oggi-pasto--compatto').count()) <= 2);

    // U5: 70 -> 130 g
    await semina();
    tocchi = 0;
    await tap(page.locator('[data-slot="pranzo"] button:has-text("Modifica grammi")'));
    await foto('foglio-grammi');
    const campo = page.locator('.oggi-porzione__campo').first();
    await campo.fill('130'); await campo.press('Enter'); tocchi++;
    // aspetta la fine dell'animazione di ingresso del foglio: la posizione di Salva resta uguale per due letture consecutive
    await page.waitForFunction(() => {
      const r = [...document.querySelectorAll('.oggi-barra button')].find((b) => b.textContent.includes('Salva'))?.getBoundingClientRect();
      if (!r) return false;
      const k = `${Math.round(r.top * 10)}`;
      const stabile = window.__posSalva === k;
      window.__posSalva = k;
      return stabile;
    }, null, { polling: 100 });
    const salva = await page.locator('.oggi-barra button:has-text("Salva")').boundingBox();
    segna(`${tema}: U5 Salva visibile senza scorrere`, salva && salva.y + salva.height <= 844);
    await tap(page.locator('.oggi-barra button:has-text("Salva")'));
    segna(`${tema}: U5 grammi salvati in ${tocchi} tocchi`, (await page.locator('.oggi-modificato').count()) === 1);
    // U6: cambio ON con grammi modificati -> conferma
    await tap(page.locator('.md-seg__opt:has-text("ON")').first());
    segna(`${tema}: U6 conferma prima di perdere i grammi`, (await page.locator('.md-sipario').count()) === 1);
    await foto('conferma-on');
    await tap(page.locator('.md-sipario button:has-text("Continua")'));
    segna(`${tema}: U6 dopo conferma ON senza modifiche`, (await page.locator('.oggi-modificato').count()) === 0);

    // U14: sostituire il pranzo
    tocchi = 0;
    await tap(page.locator('[data-slot="pranzo"] .md-seg__opt:has-text("Altra")'));
    await foto('foglio-ricetta');
    segna(`${tema}: U14 righe con kcal e proteine`, /kcal/.test(await page.locator('.oggi-ricetta').first().innerText()));
    await tap(page.locator('.oggi-ricetta'));
    segna(`${tema}: U14 pranzo sostituito in ${tocchi} tocchi`, (await page.locator('.md-toast').count()) >= 1);

    // F10: spritz
    await tap(page.locator('.oggi-strumenti button:has-text("Altro")'));
    await tap(page.locator('.md-voce:has-text("Fuori casa")'));
    await tap(page.locator('.md-voce:has-text("Spritz")'));
    segna(`${tema}: F10 spritz aggiunto agli extra`, /Spritz/.test(await page.locator('.oggi-extra').innerText()));

    // F15: acqua
    await tap(page.locator('.oggi-acqua button:has-text("+500")'));
    segna(`${tema}: F15 acqua`, /500 ml/.test(await page.locator('.oggi-acqua').innerText()));

    // F1: foglio frequenze; F5: piano
    await tap(page.locator('.oggi-settimana'));
    await foto('frequenze');
    await tap(page.locator('.md-sipario a:has-text("Pianifica la settimana")'));
    await page.waitForSelector('.piano__giorno');
    await foto('piano', true);
    segna(`${tema}: F5 piano della settimana: 7 giorni`, (await page.locator('.piano__giorno').count()) === 7);
    const dom = page.locator('.piano__giorno').nth(6);
    await tap(dom.locator('.md-seg__opt:has-text("ON")').first());
    const pianoSalvato = await page.evaluate(() => JSON.parse(localStorage.getItem('md1:pianoSettimana') || '{}'));
    segna(`${tema}: F5 piano salvato`, Object.values(pianoSalvato).some((x) => x.tipo === 'ON'));

    // Barre fisse e bersagli tattili sulla schermata Oggi
    await page.goto(srv.base + 'app/#/oggi'); await page.waitForSelector('.oggi .md-card');
    const piccoli = await page.evaluate(() => [...document.querySelectorAll('.oggi button, .oggi a.md-btn')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 43.5 || r.width < 43.5); }).map((e) => `${e.textContent.trim().slice(0, 20)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
    segna(`${tema}: bersagli tattili in Oggi >= 44`, piccoli.length === 0, JSON.stringify(piccoli.slice(0, 5)));
    await ctxB.close();
  }
  await browser.close();
  srv.ferma();
  const fallite = esiti.filter((e) => !e.ok).length;
  console.log(`\n${esiti.length - fallite}/${esiti.length} controlli passati`);
  process.exit(fallite ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
