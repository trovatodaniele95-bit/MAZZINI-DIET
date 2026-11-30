// Pacchetto E: prova della resa nel browser (Progressi, Importa da Salute, Chiedi a Claude) a 390x844, tema chiaro e scuro.
// NON fa parte di `npm test` (nome senza .test.js): richiede Playwright con Chromium già installati.
// Uso (il server locale parte da solo su una porta libera):   node tests/progressi/browser/resa-e.cjs [cartella-screenshot]
const { chromium, devices } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');

const { avviaServer } = require('../../integrazione/browser/aiuti-browser.cjs');
let BASE;
const CARTELLA = process.argv[2] ?? null;
if (CARTELLA) fs.mkdirSync(CARTELLA, { recursive: true });
const esiti = [];
const segna = (id, ok, dettaglio = '') => { esiti.push({ id, ok }); console.log(`${ok ? 'PASSA   ' : 'FALLISCE'} ${id}${dettaglio ? ` — ${dettaglio}` : ''}`); };

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const giorniFa = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };

/** Dati di prova: 5 settimane di misure e due settimane di diario con quasi tutti i pasti mangiati. */
function dati() {
  const giorni = {};
  for (let i = 0; i < 35; i++) {
    giorni[giorniFa(i)] = { peso: Math.round((70 + i * 0.03) * 100) / 100, ...(i % 7 === 0 ? { vita: 80 + i * 0.05 } : {}), passi: 6000 + i * 10 };
  }
  const SLOT = ['colazione', 'shakeLeggero', 'pranzo', 'shakeClassico', 'cena', 'dolce', 'caffe'];
  const diario = {};
  for (let i = 1; i <= 12; i++) {
    const pasti = {};
    for (const s of SLOT) pasti[s] = { stato: i % 4 === 0 && s === 'cena' ? 'saltato' : 'mangiato' };
    diario[giorniFa(i)] = { tipo: i % 3 === 0 ? 'ON' : 'OFF', pasti };
  }
  return { misure: { giorni }, diario, impostazioni: { dataInizioPiano: giorniFa(90), aggiustamentoKcal: 0 } };
}

(async () => {
  const server = process.env.MD_BASE ? { base: process.env.MD_BASE, ferma() {} } : await avviaServer();
  BASE = process.env.MD_BASE ?? `${server.base}app/`;
  const browser = await chromium.launch();
  for (const tema of ['light', 'dark']) {
    const context = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, colorScheme: tema, serviceWorkers: 'block' });
    const page = await context.newPage();
    const errori = [];
    page.on('pageerror', (e) => errori.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errori.push(m.text()); });
    const foto = async (nome) => { if (CARTELLA) await page.screenshot({ path: path.join(CARTELLA, `${tema}-${nome}.png`), fullPage: true }); };
    const imposta = (chiave, valore) => page.evaluate(([k, v]) => localStorage.setItem('md1:' + k, JSON.stringify(v)), [chiave, valore]);
    const apri = async (hash) => { await page.goto(BASE + hash); await page.reload(); await page.waitForTimeout(800); };
    const senzaScorrimento = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

    await page.goto(BASE);
    await page.evaluate(() => localStorage.clear());
    const d = dati();
    for (const [k, v] of Object.entries(d)) await imposta(k, v);

    // --- Progressi ---
    await apri('#/progressi');
    await page.locator('#md-vista').getByText(/aderenza al piano/).first().waitFor({ timeout: 15000 }).catch(() => {});
    await page.locator('#md-vista').getByText(/Peso medio/).first().waitFor({ timeout: 15000 }).catch(() => {});
    const t = await page.locator('#md-vista').innerText();
    const sintesiY = await page.locator('.pr-sintesi').evaluate((e) => e.getBoundingClientRect().top).catch(() => null);
    const suggY = await page.locator('.pr-suggerimento').evaluate((e) => e.getBoundingClientRect().top);
    const graficoY = await page.locator('.pr-grafico').first().evaluate((e) => e.getBoundingClientRect().top);
    segna(`${tema} U3 sintesi e suggerimento sopra la piega (dopo il grafico a 7 giorni) e prima dei grafici di peso e misure`, sintesiY !== null && sintesiY < 844 && suggY < 844 && suggY < graficoY, `sintesi y=${Math.round(sintesiY)} sugg y=${Math.round(suggY)} grafico y=${Math.round(graficoY)}`);
    segna(`${tema} U3 testo sintesi`, /Peso medio [\d,]+ kg · [−+][\d,]+ kg nell'ultima settimana/.test(t), t.match(/Peso medio[^\n]*/)?.[0]);
    segna(`${tema} U3 tabelle in <details> chiuso`, (await page.locator('details.pr-dettagli').count()) === 1 && !(await page.locator('details.pr-dettagli').evaluate((e) => e.open)));
    segna(`${tema} F16 aderenza visibile`, /aderenza al piano/.test(t) && /\d+%/.test(t));
    segna(`${tema} F20 promemoria mantenimento (piano iniziato da 90 giorni)`, (await page.locator('.pr-mant--promemoria').count()) === 1);
    const forzaH = await page.locator('.pr-forza .md-seg__opt').first().evaluate((e) => e.getBoundingClientRect().height);
    segna(`${tema} U25 pulsanti forza >= 44 px`, forzaH >= 44, `${forzaH}px`);
    segna(`${tema} nessun scorrimento orizzontale`, await senzaScorrimento());
    segna(`${tema} nessun "false" in Progressi`, !/(^|\n)false(\n|$)/.test(t));
    await foto('progressi');
    await page.locator('details.pr-dettagli summary').click();
    await foto('progressi-tabelle');

    // mantenimento: avvia 1 settimana
    await page.getByRole('button', { name: '1 settimana' }).click();
    await page.waitForTimeout(300);
    const mant = await page.evaluate(() => JSON.parse(localStorage.getItem('md1:mantenimento')));
    segna(`${tema} F20 mantenimento salvato`, !!mant?.inizio && !!mant?.fino && mant.kcal === 300, JSON.stringify(mant));
    segna(`${tema} F20 obiettivo effettivo mostrato`, /Obiettivo effettivo: OFF 2\.550–2\.650/.test(await page.locator('.pr-mant').innerText()));
    await foto('progressi-mantenimento');

    // U25: conferma con l'effetto (mantenimento terminato, forza "giù" => aumenta)
    await page.evaluate(() => localStorage.removeItem('md1:mantenimento'));
    const misureForza = structuredClone(d.misure);
    misureForza.giorni[giorniFa(0)].forza = 'giu';
    await imposta('misure', misureForza);
    await apri('#/progressi');
    const applica = page.getByRole('button', { name: /^Applica \+150 kcal$/ });
    if (await applica.count()) {
      await applica.click();
      await page.waitForTimeout(300);
      const msg = await page.locator('.md-foglio, .md-dialogo, [role="dialog"]').last().innerText().catch(() => '');
      segna(`${tema} U25 la conferma mostra obiettivo da/a`, /da 2\.250–2\.350 a 2\.400–2\.500/.test(msg), msg.replace(/\n/g, ' ').slice(0, 160));
      segna(`${tema} W13 la conferma mostra le porzioni (g) e le kcal della giornata da/a`, /[+−]\d+ g/.test(msg) && /giornata da [\d.]+ a [\d.]+ kcal/.test(msg), msg.replace(/\n/g, ' ').slice(0, 400));
      await foto('progressi-conferma');
      await page.getByRole('button', { name: /^Applica \+150 kcal$/ }).last().click();
      await page.waitForTimeout(400);
      const toast = await page.locator('.md-toast').innerText().catch(() => '');
      segna(`${tema} U25 toast con "Vedi Oggi"`, /Vedi Oggi/.test(toast) && /2\.400–2\.500/.test(toast), toast.replace(/\n/g, ' '));
      await page.locator('.md-toast__azione').click();
      await page.waitForTimeout(500);
      segna(`${tema} U25 "Vedi Oggi" porta a Oggi`, /#\/oggi/.test(page.url()), page.url());
    } else {
      segna(`${tema} U25 pulsante Applica presente`, false, 'suggerimento diverso da "aumenta"');
    }

    // --- Importa da Salute ---
    await apri('#/importa');
    const ti = await page.locator('#md-vista').innerText();
    segna(`${tema} U1 Importa senza "false"`, !/(^|\n)false(\n|$)/.test(ti), JSON.stringify(ti.slice(0, 60)));
    const fs16 = await page.locator('#sa-testo').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    segna(`${tema} U12 area di testo a 16 px`, fs16 >= 16, `${fs16}px`);
    const dopo = giorniFa(1);
    await page.fill('#sa-testo', JSON.stringify({ formato: 'mazzini-salute', versione: 1, campioni: [
      { tipo: 'peso', valore: 70.1, unita: 'kg', inizio: `${dopo}T07:00:00+01:00`, fonte: 'Fitdays' },
      { tipo: 'allenamento', valore: 'HKWorkoutActivityTypeRunning', inizio: `${dopo}T18:00:00+01:00`, fine: `${dopo}T18:52:00+01:00`, fonte: 'Fitbit' },
    ] }));
    await page.waitForTimeout(300);
    const anteprima = await page.locator('.sa__anteprima').innerText();
    segna(`${tema} F7 anteprima con allenamento`, /52 min · corsa/.test(anteprima), anteprima.replace(/\n/g, ' ').slice(0, 120));
    await foto('importa');
    await page.getByRole('button', { name: 'Importa' }).click();
    await page.waitForTimeout(500);
    const allen = await page.evaluate(() => JSON.parse(localStorage.getItem('md1:allenamenti')));
    segna(`${tema} F7 chiave allenamenti scritta`, allen?.[dopo]?.minuti === 52 && allen[dopo].tipi[0] === 'corsa', JSON.stringify(allen));

    // --- Chiedi a Claude ---
    await apri('#/oggi');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await page.getByRole('button', { name: 'Chiedi a Claude' }).click();
    await page.waitForSelector('.claude-rapide');
    segna(`${tema} U26 quattro domande rapide`, (await page.locator('.claude-rapide .md-chip').count()) === 4);
    await foto('claude');
    await page.getByRole('button', { name: 'Com\'è andata la settimana?' }).click();
    const dom = await page.inputValue('#claude-domanda');
    segna(`${tema} U26 la chip precompila la domanda`, /Com'è andata la settimana/.test(dom), dom);
    await page.locator('.claude-dettagli summary').click();
    const anteprimaTesto = await page.locator('.claude-anteprima').innerText();
    segna(`${tema} U26 anteprima con sezione SETTIMANE`, /== SETTIMANE ==/.test(anteprimaTesto) && /aderenza/.test(anteprimaTesto));
    segna(`${tema} U26 riga "Include:"`, /Include: obiettivi di oggi/.test(await page.locator('.claude-inclusioni').innerText()));
    const alt = await page.locator('.claude-rapide .md-chip').first().evaluate((e) => e.getBoundingClientRect().height);
    segna(`${tema} U26 chip >= 44 px`, alt >= 44, `${alt}px`);
    await page.getByRole('button', { name: 'Nuova ricetta' }).click();
    await page.fill('#claude-ingredienti', 'zucchine, tonno');
    const testoRicetta = await page.locator('.claude-anteprima').innerText();
    segna(`${tema} F17 prompt ricetta con ingredienti e formato`, /Ingredienti che ho: zucchine, tonno/.test(testoRicetta) && /```json/.test(testoRicetta) && /pasta-semola/.test(testoRicetta));
    await foto('claude-ricetta');
    await page.getByRole('button', { name: 'Copia testo' }).click();
    await page.waitForTimeout(200);
    segna(`${tema} U13 pulsante diventa "Copiato ✓"`, (await page.getByRole('button', { name: 'Copiato ✓' }).count()) === 1);
    const ric = { nome: 'Pasta tonno e zucchine', categoria: 'primi', pasti: ['pranzo', 'cena'], cucina: 'italiana', tag: ['pasta', 'pesce-scatola', 'veloce'], tempoMin: 20,
      procedimento: 'Cuoci la pasta. Salta le zucchine con l\'olio. Unisci il tonno e servi.',
      ingredienti: [{ alimentoId: 'pasta-semola', grammi: 85, ruolo: 'A' }, { alimentoId: 'tonno-naturale', grammi: 160, ruolo: 'B' }, { alimentoId: 'zucchine', grammi: 250, ruolo: 'C' }, { alimentoId: 'olio-evo', grammi: 10, ruolo: 'D' }] };
    await page.getByRole('button', { name: 'Importa ricetta da Claude' }).click();
    await page.fill('#claude-incolla', 'Ecco:\n```json\n' + JSON.stringify(ric) + '\n```');
    await page.waitForTimeout(200);
    const esitoTesto = await page.locator('.claude-esito').innerText();
    segna(`${tema} F17 anteprima ricetta importata con macro`, /Pasta tonno e zucchine/.test(esitoTesto) && /kcal · P/.test(esitoTesto), esitoTesto.replace(/\n/g, ' ').slice(0, 140));
    await foto('claude-importa');
    await page.getByRole('button', { name: 'Salva tra le mie ricette' }).click();
    await page.waitForTimeout(300);
    const ru = await page.evaluate(() => JSON.parse(localStorage.getItem('md1:ricette-utente')));
    segna(`${tema} F17 ricetta salvata in ricette-utente`, ru?.aggiunte?.length === 1 && ru.aggiunte[0].fonte === 'utente', ru?.aggiunte?.[0]?.id);
    await page.fill('#claude-incolla', 'x').catch(() => {});

    segna(`${tema} nessun errore di pagina`, errori.length === 0, errori.slice(0, 2).join(' | '));
    await context.close();
  }
  await browser.close();
  server.ferma();
  const ko = esiti.filter((e) => !e.ok);
  console.log(`\n${esiti.length - ko.length}/${esiti.length} controlli superati`);
  process.exit(ko.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
