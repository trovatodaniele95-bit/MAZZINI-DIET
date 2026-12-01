// Prova delle correzioni della verifica finale (DECISIONI 51-58), 390×844 chiaro e scuro. NON fa parte di `npm test`.
// Uso: node tests/oggi/browser/correzioni-verifica.cjs [cartella-screenshot]
// Controlla: riga di scontrino senza alimento e riga ignorata senza "null"/"false" (a, b); peso sulla riga e contatore della lista dopo lo
// scontrino (c, e); piatto composto in Settimana, Spesa e Oggi (d); "1 voce su"; niente "Prossimo pasto" nei giorni passati (f);
// dispensa vuota e ospiti del dolce che seguono la cena, un solo toast (g); testo a 34 px senza troncamenti (h).
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { opzioniIphone, avviaServer, osservaPagina } = require('../../integrazione/browser/aiuti-browser.cjs');

const OUT = process.argv[2] ?? null;
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const esiti = [];
const segna = (nome, ok, dettaglio = '') => { esiti.push({ nome, ok: !!ok }); console.log(`${ok ? 'PASSA' : 'FALLISCE'}  ${nome}${ok ? '' : ` ${dettaglio}`}`); };

(async () => {
  const srv = await avviaServer();
  const browser = await chromium.launch();
  for (const tema of ['light', 'dark']) {
    const ctxB = await browser.newContext(opzioniIphone({ colorScheme: tema, deviceScaleFactor: 2, serviceWorkers: 'block' }));
    const page = await ctxB.newPage();
    const problemi = osservaPagina(page, tema);
    let oggi = null; let ieri = null;
    const foto = async (n) => { if (OUT) await page.screenshot({ path: path.join(OUT, `${tema}-${n}.png`) }); };
    const tap = async (loc) => { await loc.first().scrollIntoViewIfNeeded(); await loc.first().tap(); await page.waitForTimeout(250); };
    const dato = (k) => page.evaluate((c) => JSON.parse(localStorage.getItem('md1:' + c) || 'null'), k);
    const semina = async ({ diario = {}, piano = {}, dispensa = [], spesa = null, memoria = null } = {}) => {
      await page.goto(srv.base + 'app/');
      if (!oggi) {
        [oggi, ieri] = await page.evaluate(() => {
          const f = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          const d = new Date(); const i = new Date(Date.now() - 86400000);
          return [f(d), f(i)];
        });
      }
      await page.evaluate(([o, di, pi, dis, sp, mem]) => {
        localStorage.clear();
        const s = (k, v) => localStorage.setItem('md1:' + k, JSON.stringify(v));
        s('profilo', { nome: '', altezzaCm: null, annoNascita: null, note: '' });
        s('impostazioni', { tema: 'auto', aggiustamentoKcal: 0, storicoAggiustamenti: [], onboardingFatto: true, dataInizioPiano: null });
        s('persone', [{ id: 'daniele', nome: 'Daniele', principale: true }]);
        s('diario', di);
        s('misure', { giorni: { [o]: { peso: 80 } } });
        s('pianoSettimana', { [o]: { tipo: 'OFF', pizza: false, ...pi } });
        s('dispensa', dis);
        if (sp) s('spesa', sp);
        if (mem) s('scontrinoMemoria', mem);
      }, [oggi, diario, piano, dispensa, spesa, memoria]);
    };
    const vai = async (hash, sel) => { await page.goto(srv.base + 'app/' + hash); await page.reload(); await page.waitForSelector(sel); await page.waitForTimeout(300); };

    /* ---------- Settimana, Spesa e Oggi: piatto composto (d) ---------- */
    const composto = { voci: [{ alimentoId: 'pasta-semola', grammi: 90, ruolo: 'extra' }, { alimentoId: 'tonno-naturale', grammi: 80, ruolo: 'extra' }, { alimentoId: 'ceci-scatola', grammi: 30, ruolo: 'extra' }], origine: 'costruttore' };
    await semina({ diario: { }, piano: {}, spesa: { selezione: { giorni: [], esclusi: [], persone: ['daniele'], includiFissi: false }, spuntati: [], vociManuali: [], ricorrenti: [], ultimoScarico: null } });
    await page.evaluate(([o, c]) => {
      const d = { [o]: { pasti: { pranzo: c } } }; localStorage.setItem('md1:diario', JSON.stringify(d));
      const sp = JSON.parse(localStorage.getItem('md1:spesa')); sp.selezione.giorni = [o]; localStorage.setItem('md1:spesa', JSON.stringify(sp));
    }, [oggi, composto]);
    await vai('#/settimana', '.piano__giorno');
    const cardOggi = page.locator(`.piano__giorno[data-data="${oggi}"]`);
    const tSett = await cardOggi.innerText();
    segna(`${tema}: Settimana mostra "Piatto composto" con gli ingredienti e "modificato"`, /Piatto composto: pasta/i.test(tSett) && /tonno/i.test(tSett) && /modificato/.test(tSett), tSett.slice(0, 200));
    await cardOggi.scrollIntoViewIfNeeded(); await foto('settimana-composto');
    await vai('#/spesa', '.sp .md-seg');
    await tap(page.getByRole('radio', { name: 'Pasti' }));
    const tSpesa = await page.locator('.sp__incl').first().innerText();
    segna(`${tema}: Spesa › Pasti mostra "Piatto composto" e "modificato"`, /Piatto composto: pasta/i.test(tSpesa) && /modificato/.test(tSpesa), tSpesa);
    await foto('spesa-pasti-composto');
    await vai('#/oggi', '.oggi .md-card');
    segna(`${tema}: Oggi mostra il nome del piatto composto`, /Pranzo · Piatto composto: pasta/i.test(await page.locator('[data-slot="pranzo"]').innerText()));

    /* ---------- Giorno passato: niente "Prossimo pasto" (f) ---------- */
    await vai(`#/oggi/${ieri}`, '.oggi .md-card');
    segna(`${tema}: nel giorno passato non compare "Prossimo pasto"`, (await page.locator('.oggi-prossimo').count()) === 0);
    await vai('#/oggi', '.oggi .md-card');
    segna(`${tema}: oggi "Prossimo pasto" c'è`, (await page.locator('.oggi-prossimo').count()) === 1);

    /* ---------- Ospiti: dispensa vuota, dolce che segue la cena, un solo toast (g) ---------- */
    await semina({ dispensa: [{ alimentoId: 'miele', grammi: 500 }] });
    await vai('#/oggi', '.oggi .md-card');
    const cena = page.locator('[data-slot="cena"]');
    const dolce = page.locator('[data-slot="dolce"]');
    await tap(cena.locator('[data-focus="ospiti-cena-piu"]'));
    await tap(cena.locator('[data-focus="ospiti-cena-piu"]'));
    const avv = await cena.locator('.oggi-mancano').innerText();
    segna(`${tema}: con niente del pasto in dispensa una riga sola, non "mancano: tutto"`, /non c'è niente di questo pasto/.test(avv) && !/mancano/i.test(avv) && (await cena.locator('[data-lista-pasto="cena"]').count()) === 1, avv);
    await cena.scrollIntoViewIfNeeded(); await foto('dispensa-vuota-ospiti');
    segna(`${tema}: il contatore del dolce segue la cena (2 ospiti)`, /2 ospiti/.test(await dolce.locator('[data-ospiti="dolce"]').innerText()));
    await tap(dolce.locator('[data-focus="ospiti-dolce-meno"]'));
    await tap(cena.locator('[data-focus="ospiti-cena-piu"]'));
    segna(`${tema}: un dolce cambiato a mano resta (1 ospite) anche se la cena cambia`, /^\s*Ospiti\s*[−-]?\s*1 ospite/.test((await dolce.locator('[data-ospiti="dolce"]').innerText()).replace(/\n/g, ' ')) || /1 ospite\b/.test(await dolce.locator('[data-ospiti="dolce"]').innerText()));
    await dolce.scrollIntoViewIfNeeded(); await foto('dolce-ospiti');
    await tap(page.locator('[data-slot="pranzo"] button[aria-pressed]:has-text("Mangiato")'));
    await tap(cena.locator('button[aria-pressed]:has-text("Mangiato")'));
    await page.waitForTimeout(200);
    segna(`${tema}: un solo toast visibile alla volta`, (await page.locator('.md-toast').count()) === 1, String(await page.locator('.md-toast').count()));
    await foto('toast-unico');

    /* ---------- Testo grande: "Colazione · 09:00" a capo (h) ---------- */
    await semina({});
    await vai('#/oggi', '.oggi .md-card');
    await tap(page.locator('[data-slot="colazione"] button[aria-pressed]:has-text("Mangiato")'));
    await page.evaluate(() => { document.documentElement.style.fontSize = '34px'; });
    await page.waitForTimeout(300);
    const nome = page.locator('[data-slot="colazione"] .oggi-compatto__nome');
    const m = await nome.evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth, t: e.innerText, h: e.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(e).lineHeight) || 0, ov: getComputedStyle(e).textOverflow }));
    segna(`${tema}: a 34 px "${m.t}" non è troncato`, m.sw <= m.cw + 1 && m.ov !== 'ellipsis', JSON.stringify(m));
    segna(`${tema}: a 34 px nessuno scorrimento orizzontale`, await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
    await page.evaluate(() => document.querySelectorAll('.md-toast').forEach((t) => t.remove()));
    await page.locator('[data-slot="colazione"]').scrollIntoViewIfNeeded(); await foto('colazione-34px');
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });

    /* ---------- Scontrino: righe senza alimento (a, b), peso sulla riga (c), contatore (e), "1 voce su" (f) ---------- */
    await semina({ spesa: { selezione: { giorni: [oggi], esclusi: [], persone: ['daniele'], includiFissi: false }, spuntati: [], vociManuali: [], ricorrenti: [], ultimoScarico: null } });
    await vai('#/spesa', '.sp .md-seg');
    await tap(page.getByRole('radio', { name: 'Lista' }));
    await page.waitForSelector('.sp__avanzamento');
    const conta = async () => { const t = await page.locator('.sp__avanzamento').innerText(); const [a, b] = t.match(/(\d+)\/(\d+)/).slice(1).map(Number); return { a, b }; };
    const prima = await conta();
    const primaVoce = page.locator('.sp__voce:not(.sp__voce--dispensa) .md-voce__titolo').first();
    const nomeVoce = (await primaVoce.innerText()).trim();
    await tap(page.locator('#sp-scontrino'));
    await page.locator('.md-foglio textarea').fill(`${nomeVoce.toUpperCase()} 0,800 KG 6,40\nBIRRA ARTIGIANALE 3,20\nTOTALE 9,60`);
    await tap(page.getByRole('button', { name: 'Leggi il testo' }));
    await page.locator('.sc__riga').first().waitFor();
    const righe = await page.locator('.sc__riga').allInnerTexts();
    segna(`${tema}: righe di scontrino senza "null" né "false" (${righe.length} righe)`, righe.length === 2 && righe.every((t) => !/\bnull|false\b/.test(t)), righe.join(' | '));
    const rigaVoce = page.locator('.sc__riga', { hasText: nomeVoce.toUpperCase() });
    segna(`${tema}: il peso letto sulla riga è la quantità (800 g), non i grammi per pezzo`, (await rigaVoce.locator('input[aria-label="Peso letto (g)"]').inputValue()) === '800');
    await tap(page.locator('.sc__riga', { hasText: 'BIRRA' }).getByRole('button', { name: 'Non è cibo: ignora' }));
    const ign = await page.locator('.sc__riga', { hasText: 'BIRRA' }).innerText();
    segna(`${tema}: riga ignorata senza "false"`, !/\bnull|false\b/.test(ign), ign);
    await foto('scontrino-revisione');
    await tap(page.locator('.md-foglio').getByRole('button', { name: 'Conferma' }));
    await page.waitForTimeout(400);
    const dopo = await conta();
    segna(`${tema}: dopo lo scontrino il contatore non scende (${prima.a}/${prima.b} → ${dopo.a}/${dopo.b})`, dopo.a === prima.a + 1 && dopo.b === prima.b);
    await foto('lista-dopo-scontrino');
    const mem = await dato('scontrinoMemoria');
    const chiaveVoce = mem.righe.find((x) => x.alimentoId && !x.ignora);
    segna(`${tema}: in memoria la riga a peso senza "0,800 kg" e senza grammi per pezzo`, chiaveVoce && !/\d/.test(chiaveVoce.chiave) && chiaveVoce.grammiPezzo === null, JSON.stringify(chiaveVoce));
    await tap(page.getByRole('button', { name: 'Chiudi spesa' }));
    const chiudi = await page.locator('.md-foglio').innerText();
    segna(`${tema}: "Chiudi spesa" dice "1 voce su N"`, /\b1 voce su \d+ acquistate/.test(chiudi), chiudi.slice(0, 200));
    await foto('chiudi-spesa');
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    await tap(page.locator('#sp-altro'));
    await tap(page.locator('.md-foglio').getByRole('button', { name: /^Scontrini: cosa ho imparato/ }));
    await tap(page.getByRole('button', { name: 'Correggi BIRRA ARTIGIANALE' }));
    const corr = await page.locator('.md-foglio').last().innerText();
    segna(`${tema}: "Correggi la riga" di una riga ignorata senza "false"`, !/\bnull|false\b/.test(corr), corr);
    await foto('correggi-riga-ignorata');

    segna(`${tema}: nessun errore di pagina`, problemi.filter((p) => p.tipo !== 'http').length === 0, JSON.stringify(problemi.slice(0, 2)));
    await ctxB.close();
  }
  await browser.close();
  srv.ferma?.();
  const ko = esiti.filter((e) => !e.ok).length;
  console.log(`\n${esiti.length - ko}/${esiti.length} controlli passati`);
  process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
