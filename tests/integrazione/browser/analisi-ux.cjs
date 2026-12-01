// Analisi di usabilità (non fa parte di `npm test`): percorre i flussi reali a 390×844 con iPhone emulato,
// conta tocchi/scorrimenti, misura tempi, bersagli tattili, contrasti e accessibilità. NON modifica l'app.
// Uso (dalla radice del repository; Playwright e Chromium già installati):
//   node tests/integrazione/browser/analisi-ux.cjs [cartella-screenshot] [cartella-risultati]
// Gli screenshot e il file risultati.json vanno in una cartella FUORI dal repository.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { opzioniIphone, avviaServer } = require('./aiuti-browser.cjs');

const OUT = process.argv[2] ?? '/tmp/analisi-ux';
const RIS = process.argv[3] ?? OUT;
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(RIS, { recursive: true });

const VH = 844; const ALT_HEADER = 52; const ALT_TAB = 58;
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const giorniFa = (n) => iso(new Date(Date.now() - n * 86400000));
const risultati = { flussi: {}, avvio: {}, bersagli: {}, contrasti: {}, accessibilita: {}, note: [] };

/* ---------- Dati di prova inventati: 4 settimane ---------- */
function datiDiProva() {
  const diario = {}; const misure = { giorni: {} };
  for (let i = 27; i >= 1; i--) {
    const g = giorniFa(i); const on = [1, 3, 5].includes(new Date(g).getDay()) || i % 4 === 0;
    const mangiato = { stato: 'mangiato' };
    diario[g] = { tipo: on ? 'ON' : 'OFF', pizza: i === 9, pasti: { colazione: mangiato, shakeLeggero: mangiato, pranzo: mangiato, cena: i % 6 === 0 ? { stato: 'saltato' } : mangiato } };
    if (i % 5 === 0) diario[g].extra = [{ id: 'x' + i, nome: 'Frutta', voci: [{ alimentoId: 'mela', grammi: 150 }] }];
    const m = { peso: Math.round((84.2 - (27 - i) * 0.11 + (i % 3) * 0.2) * 10) / 10, pesoTs: `${g}T07:10:00+01:00`, pesoFonte: 'Scale Up',
      vita: Math.round((92 - (27 - i) * 0.07) * 10) / 10, massaGrassa: Math.round((22.4 - (27 - i) * 0.03) * 10) / 10,
      passi: 5200 + ((i * 731) % 5200), energiaAttiva: 480 + ((i * 53) % 300), energiaRiposo: 1760, sonnoMin: 400 + ((i * 17) % 80) };
    if (new Date(g).getDay() === 1) m.forza = i % 2 ? 'su' : 'stabile';
    misure.giorni[g] = m;
  }
  const ricetteUtente = { aggiunte: [
    { id: 'utente-insalata-di-riso-del-papa', nome: 'Insalata di riso del papà', categoria: 'primi', pasti: ['pranzo'], ingredienti: [{ alimentoId: 'riso-bianco', grammi: 85, ruolo: 'A' }, { alimentoId: 'tonno-naturale', grammi: 120, ruolo: 'B' }, { alimentoId: 'zucchine', grammi: 200, ruolo: 'C' }, { alimentoId: 'olio-evo', grammi: 10, ruolo: 'D' }], procedimento: 'Cuoci il riso. Condisci con tonno e zucchine.', tag: ['riso', 'pesce-scatola'], cucina: 'italiana', tempoMin: 20, fonte: 'utente', nota: '' },
    { id: 'utente-frittata-svuotafrigo', nome: 'Frittata svuotafrigo', categoria: 'veloci', pasti: ['cena'], ingredienti: [{ alimentoId: 'uovo', grammi: 180, ruolo: 'B' }, { alimentoId: 'spinaci', grammi: 200, ruolo: 'C' }, { alimentoId: 'olio-evo', grammi: 10, ruolo: 'D' }], procedimento: 'Sbatti le uova. Cuoci con gli spinaci.', tag: ['uova', 'padella'], cucina: 'italiana', tempoMin: 15, fonte: 'utente', nota: '' },
  ], modificate: {}, nascoste: [] };
  return { diario, misure, ricetteUtente, dispensa: [{ alimentoId: 'olio-evo', grammi: 500 }, { alimentoId: 'pasta-semola', grammi: 500 }, { alimentoId: 'uovo', grammi: 300 }],
    persone: [{ id: 'daniele', nome: 'Daniele', principale: true }, { id: 'papa', nome: 'Papà', principale: false }],
    impostazioni: { dataInizioPiano: giorniFa(28) } };
}
async function semina(page, d) {
  await page.evaluate((d) => {
    localStorage.clear();
    const s = (k, v) => localStorage.setItem('md1:' + k, JSON.stringify(v));
    s('diario', d.diario); s('misure', d.misure); s('ricette-utente', d.ricetteUtente); s('dispensa', d.dispensa); s('persone', d.persone);
    s('impostazioni', { onboardingFatto: true, tema: 'auto', aggiustamentoKcal: 0, storicoAggiustamenti: [], fontiAttivita: ['fitbit', 'google'], schemaClaude: 'claude', ...d.impostazioni });
    s('profilo', { nome: 'Daniele', altezzaCm: null, annoNascita: null, note: '' });
  }, d);
}

/* ---------- Misuratore di flusso: tocchi, scorrimenti, digitazioni, tempo ---------- */
function flusso(page, nome) {
  const m = { nome, tocchi: 0, scorrimenti: 0, tasti: 0, passi: [], t0: Date.now() };
  const visibile = async (loc) => {
    const b = await loc.boundingBox();
    if (!b) return true;
    return b.y >= ALT_HEADER + 4 && b.y + b.height <= VH - ALT_TAB - 2;
  };
  const prepara = async (loc) => {
    await loc.first().waitFor({ state: 'attached', timeout: 6000 });
    if (!(await visibile(loc.first()))) {
      m.scorrimenti++;
      await loc.first().evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(80);
    }
  };
  const api = {
    m,
    async tap(loc, nota) { await prepara(loc); await loc.first().tap(); m.tocchi++; m.passi.push(`tap ${nota ?? ''}`.trim()); await page.waitForTimeout(120); },
    async scrivi(loc, testo, nota) { await prepara(loc); await loc.first().tap(); m.tocchi++; await loc.first().fill(testo); m.tasti += testo.length; m.passi.push(`scrivi "${testo.slice(0, 20)}" ${nota ?? ''}`.trim()); await page.waitForTimeout(80); },
    async vai(hash) { await page.goto(base + hash); await page.waitForTimeout(500); m.passi.push(`apri ${hash}`); },
    async scorri(n = 1) { m.scorrimenti += n; await page.evaluate((n) => window.scrollBy(0, 600 * n), n); await page.waitForTimeout(60); },
    async foto(n) { await page.screenshot({ path: path.join(OUT, `${tema}-${nome}-${n}.png`) }); },
    async foto_intera(n) { await page.screenshot({ path: path.join(OUT, `${tema}-${nome}-${n}-intera.png`), fullPage: true }); },
    chiudi() { m.ms = Date.now() - m.t0; risultati.flussi[`${tema}/${nome}`] = { tocchi: m.tocchi, scorrimenti: m.scorrimenti, tastiDigitati: m.tasti, ms: m.ms, passi: m.passi, note: m.note ?? [] }; },
  };
  return api;
}
let base; let tema = 'light';
const SOLO = process.env.MD_FLUSSI ? process.env.MD_FLUSSI.split(',') : null; // es. MD_FLUSSI=grammi,spesa per provare solo alcuni flussi
const sicuro = async (nome, fn) => { if (SOLO && !SOLO.some((x) => nome.startsWith(x))) return; try { await fn(); } catch (e) { risultati.note.push(`FLUSSO ${nome} FALLITO: ${e.message.split('\n')[0]}`); console.log('FALLITO', nome, e.message.split('\n').slice(0, 14).join(' | ')); } };

/* ---------- Contrasto WCAG calcolato dai colori effettivi ---------- */
const FUNZIONI_COLORE = `
  function parse(c){ c=c.trim(); let m;
    if((m=c.match(/^rgba?\\(([^)]+)\\)/))){ const p=m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return {r:p[0],g:p[1],b:p[2],a:p[3]===undefined?1:p[3]}; }
    if((m=c.match(/^color\\(srgb ([^)]+)\\)/))){ const p=m[1].split(/[ \\/]+/).filter(Boolean).map(Number); return {r:p[0]*255,g:p[1]*255,b:p[2]*255,a:p[3]===undefined?1:p[3]}; }
    return null; }
  function sopra(f,s){ const a=f.a+s.a*(1-f.a); return {r:(f.r*f.a+s.r*s.a*(1-f.a))/a,g:(f.g*f.a+s.g*s.a*(1-f.a))/a,b:(f.b*f.a+s.b*s.a*(1-f.a))/a,a}; }
  function lum(c){ const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);}; return 0.2126*f(c.r)+0.7152*f(c.g)+0.0722*f(c.b); }
  function rapporto(a,b){ const x=lum(a),y=lum(b); return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05); }
  function sfondo(el){ let strati=[]; for(let e=el;e;e=e.parentElement){ const c=parse(getComputedStyle(e).backgroundColor); if(c&&c.a>0){strati.push(c); if(c.a>=1)break;} }
    let base={r:255,g:255,b:255,a:1}; const body=parse(getComputedStyle(document.body).backgroundColor); if(body&&body.a>0) base=body;
    let out=strati.length&&strati[strati.length-1].a>=1?strati.pop():base; while(strati.length) out=sopra(strati.pop(),out); return out; }
`;

/* Contrasto di tutti i testi visibili della schermata corrente; restituisce i peggiori sotto soglia AA. */
async function contrastiPagina(page) {
  return page.evaluate(`(() => { ${FUNZIONI_COLORE}
    const out = []; const visti = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const n = walker.currentNode; const t = n.textContent.trim(); if (!t) continue;
      const el = n.parentElement; if (!el || visti.has(el)) continue; visti.add(el);
      const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
      const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      let op = 1; for (let e = el; e; e = e.parentElement) op *= parseFloat(getComputedStyle(e).opacity);
      const fg = parse(cs.color); if (!fg) continue;
      const bg = sfondo(el); const fgm = sopra({ ...fg, a: fg.a * op }, bg);
      const px = parseFloat(cs.fontSize); const bold = parseInt(cs.fontWeight, 10) >= 700;
      const grande = px >= 24 || (px >= 18.66 && bold); const soglia = grande ? 3 : 4.5;
      const rap = rapporto(fgm, bg);
      out.push({ testo: t.slice(0, 40), rap: Math.round(rap * 100) / 100, soglia, px, opacita: op, el: el.className?.toString().slice(0, 40) || el.tagName });
    }
    return out; })()`);
}

/* Bersagli tattili < 44×44 e input con font < 16px sulla schermata corrente. */
async function bersagliPagina(page) {
  return page.evaluate(() => {
    const piccoli = []; const zoom = []; const senzaNome = [];
    const sel = 'button, a[href], input, select, textarea, summary, [role=button], [role=checkbox], [role=radio], [role=switch]';
    for (const e of document.querySelectorAll(sel)) {
      const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
      const cs = getComputedStyle(e); if (cs.visibility === 'hidden') continue;
      const nome = (e.getAttribute('aria-label') || e.innerText || e.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 36);
      // L'interruttore .md-sw è 51×31 ma il bersaglio è esteso da ::before (inset -9px -4px): 59×49.
      const piu = e.classList.contains('md-sw') ? [8, 18] : [0, 0];
      if (r.width + piu[0] < 43.5 || r.height + piu[1] < 43.5) piccoli.push({ el: e.tagName.toLowerCase() + (e.className ? '.' + String(e.className).split(' ')[0] : ''), w: Math.round(r.width), h: Math.round(r.height), nome });
      if (/^(input|select|textarea)$/i.test(e.tagName) && parseFloat(cs.fontSize) < 16) zoom.push({ el: e.tagName, px: cs.fontSize, nome });
      if (/^(input|select|textarea)$/i.test(e.tagName) && e.type !== 'hidden') {
        const lab = e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || (e.id && document.querySelector(`label[for="${e.id}"]`)) || e.closest('label');
        if (!lab) senzaNome.push({ el: e.tagName, tipo: e.type, placeholder: e.placeholder ?? '' });
      } else if (!nome) senzaNome.push({ el: e.tagName, classe: String(e.className).slice(0, 30) });
    }
    return { piccoli, zoom, senzaNome };
  });
}

async function statoPagina(page) {
  return page.evaluate(() => {
    const vista = document.getElementById('md-vista');
    const h1 = document.querySelectorAll('h1').length; const h2 = document.querySelectorAll('h2').length;
    const landmark = { header: !!document.querySelector('header'), main: !!document.querySelector('main'), nav: !!document.querySelector('nav') };
    return { altezza: document.documentElement.scrollHeight, larghezzaExtra: document.documentElement.scrollWidth - document.documentElement.clientWidth, h1, h2, landmark, titolo: document.title, lang: document.documentElement.lang, focus: document.activeElement?.tagName, haScroll: vista?.scrollHeight };
  });
}

(async () => {
  const server = process.env.MD_BASE ? { base: process.env.MD_BASE, ferma() {} } : await avviaServer();
  base = server.base.endsWith('/') ? server.base : server.base + '/';
  if (!/app\/?$/.test(base)) base += 'app/';
  const browser = await chromium.launch();
  const dati = datiDiProva();

  for (const schema of (process.env.MD_TEMI ? process.env.MD_TEMI.split(',') : ['light', 'dark'])) {
    tema = schema;
    const ctx = await browser.newContext(opzioniIphone({ colorScheme: schema, deviceScaleFactor: 1 }));
    const page = await ctx.newPage();
    // i toast (anche l'avviso "dati cancellati" dopo ogni azzeramento della prova) non devono intercettare i tocchi dello script
    await page.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '.md-toast-contenitore, .md-toast-contenitore *{pointer-events:none!important}'; document.head.appendChild(st); }); });
    await page.addInitScript(() => { window.__condivisi = []; window.__aperti = []; navigator.share = async (d) => { window.__condivisi.push(d); }; window.open = (u) => { window.__aperti.push(u); return null; };
      try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copiato = t; }, readText: async () => window.__appunti ?? '' }, configurable: true }); } catch (e) { /* */ } });

    /* ===== 0. Primo avvio (nessun dato) e prestazioni di caricamento ===== */
    await sicuro('avvio', async () => {
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Network.enable');
      const profili = { 'locale': null, '3G veloce (1,6 Mbit/s, 150 ms)': { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 }, '4G (9 Mbit/s, 70 ms)': { offline: false, latency: 70, downloadThroughput: 9e6 / 8, uploadThroughput: 9e6 / 8 } };
      for (const [nomeP, prof] of Object.entries(profili)) {
        await page.goto(base); await page.evaluate(() => localStorage.clear());
        await cdp.send('Network.clearBrowserCache');
        if (prof) await cdp.send('Network.emulateNetworkConditions', prof); else await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
        if (nomeP === 'locale') await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        let byte = 0; let nrich = 0; const onResp = (r) => { nrich++; };
        page.on('response', onResp);
        cdp.on('Network.loadingFinished', (e) => { byte += e.encodedDataLength; });
        const t0 = Date.now();
        await page.goto(base, { waitUntil: 'commit' });
        await page.waitForSelector('[data-schermata="benvenuto"] h1, .oggi .md-card', { timeout: 60000 });
        const tMostra = Date.now() - t0;
        await page.waitForLoadState('networkidle');
        const tIdle = Date.now() - t0;
        page.off('response', onResp);
        if (nomeP === 'locale') await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        risultati.avvio[`${schema}/${nomeP}${nomeP === 'locale' ? ' + CPU 4x' : ''}`] = { primaSchermataMs: tMostra, reteQuietaMs: tIdle, richieste: nrich, kbTrasferiti: Math.round(byte / 1024) };
        if (nomeP === '4G (9 Mbit/s, 70 ms)') await page.screenshot({ path: path.join(OUT, `${schema}-avvio-primo-avvio.png`) });
      }
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
      // Avvio ripetuto con dati ma senza service worker (localhost): tempo fino a Oggi
      await semina(page, dati);
      const t1 = Date.now(); await page.goto(base); await page.waitForSelector('.oggi .md-card'); risultati.avvio[`${schema}/ricarico con dati`] = { primaSchermataMs: Date.now() - t1 };
      // primo avvio: cosa si vede, c'è un'introduzione?
      await page.evaluate(() => localStorage.clear()); await page.goto(base); await page.waitForSelector('[data-schermata="benvenuto"] h1, .oggi .md-card');
      const testo = await page.locator('#md-vista').innerText();
      risultati.avvio[`${schema}/primo-avvio-testo`] = { onboarding: /benvenut|inizia|primo/i.test(testo), righe: testo.split('\n').slice(0, 8) };
      await page.screenshot({ path: path.join(OUT, `${schema}-primo-avvio-oggi.png`) });
      await semina(page, dati);
    });

    /* ===== Audit schermate (contrasti, bersagli, a11y) ===== */
    const SCHERMATE = [['oggi', '#/oggi'], ['costruttore', '#/costruttore'], ['ricette', '#/ricette'], ['ricetta', '#/ricette/primi-pasta-zucchine-gamberi'], ['ricetta-nuova', '#/ricette/nuova'],
      ['spesa-seleziona', '#/spesa'], ['progressi', '#/progressi'], ['impostazioni', '#/impostazioni'], ['importa', '#/importa']];
    await page.goto(base); await semina(page, dati);
    for (const [nome, hash] of SCHERMATE) {
      await sicuro('audit ' + nome, async () => {
        await page.goto(base + hash); await page.reload(); await page.waitForTimeout(700);
        await page.screenshot({ path: path.join(OUT, `${schema}-schermata-${nome}.png`) });
        await page.screenshot({ path: path.join(OUT, `${schema}-schermata-${nome}-intera.png`), fullPage: true });
        const c = await contrastiPagina(page);
        risultati.contrasti[`${schema}/${nome}`] = { totale: c.length, sotto: c.filter((x) => x.rap < x.soglia).sort((a, b) => a.rap - b.rap).slice(0, 12), minimo: Math.min(...c.map((x) => x.rap)) };
        risultati.bersagli[`${schema}/${nome}`] = await bersagliPagina(page);
        risultati.accessibilita[`${schema}/${nome}`] = await statoPagina(page);
      });
    }

    /* ===== 1. Giornata ON, segnare tutto come mangiato ===== */
    await sicuro('giornata-mangiata', async () => {
      await page.goto(base); await semina(page, dati); await page.goto(base + '#/oggi'); await page.waitForSelector('.oggi .md-card');
      const f = flusso(page, 'segna-tutta-la-giornata');
      await f.foto('0-sopra-la-piega');
      const visibiliSopra = await page.evaluate(() => [...document.querySelectorAll('.oggi-pasto')].filter((e) => { const r = e.getBoundingClientRect(); return r.bottom <= 844 - 58 && r.top >= 52; }).length);
      f.m.note = [`pasti interamente visibili sopra la piega: ${visibiliSopra}`, `altezza pagina: ${(await statoPagina(page)).altezza}px`];
      await f.tap(page.locator('.md-seg__opt', { hasText: 'ON' }).first(), 'giorno ON');
      const bottoni = page.locator('.oggi-pasto .oggi-azioni button:has-text("Mangiato")');
      const n = await bottoni.count();
      for (let i = 0; i < n; i++) await f.tap(page.locator('.oggi-pasto:not(.oggi-caffe)').nth(i).locator('button:has-text("Mangiato")'), `Mangiato pasto ${i + 1}`);
      await f.foto('1-fine');
      const toastVisibile = await page.locator('.md-toast').count();
      f.m.note.push(`pasti segnati: ${n}; toast di conferma/annulla dopo il tocco: ${toastVisibile}`);
      f.m.note.push('scorrimenti stimati per percorrere la pagina: ' + Math.ceil(((await statoPagina(page)).altezza - VH) / 600));
      f.chiudi();
      // Seconda prova: segnare solo il pasto appena consumato (caso tipico) = 1 tocco, ma con scorrimento fino al pasto
      const g = flusso(page, 'segna-un-pasto-pomeriggio');
      await page.goto(base); await semina(page, dati); await page.goto(base + '#/oggi'); await page.waitForSelector('.oggi .md-card');
      await g.tap(page.locator('.oggi-pasto:not(.oggi-caffe)', { hasText: 'Cena' }).locator('button:has-text("Mangiato")'), 'Mangiato cena');
      g.chiudi();
    });

    /* ===== 2. Cambiare i grammi di un ingrediente ===== */
    await sicuro('grammi', async () => {
      await page.goto(base); await semina(page, dati); await page.goto(base + '#/oggi'); await page.waitForSelector('.oggi .md-card');
      const f = flusso(page, 'cambia-grammi');
      await f.tap(page.locator('.oggi-pasto:not(.oggi-caffe)').nth(2).locator('button:has-text("Modifica grammi")'), 'Modifica grammi pranzo');
      await page.waitForSelector('.md-foglio'); await f.foto('1-foglio');
      const campo = page.locator('.md-foglio .oggi-porzione__campo').first();
      const prima = await campo.inputValue();
      await f.scrivi(campo, '130', 'grammi 130 col tastierino');
      f.m.note = [`valore iniziale ${prima} g; con i pulsanti ±5 servirebbero ${Math.abs(130 - parseFloat(prima)) / 5} tocchi`];
      const inputmode = await campo.getAttribute('inputmode'); const tipo = await campo.getAttribute('type');
      f.m.note.push(`campo grammi: type=${tipo} inputmode=${inputmode} (tastiera decimale iOS: nessun tasto Fine/“Invio” oltre a quello del tastierino)`);
      await f.tap(page.locator('.md-foglio button:has-text("Salva")'), 'Salva');
      await page.waitForTimeout(300); await f.foto('2-dopo');
      f.m.note.push(`toast dopo il salvataggio: ${await page.locator('.md-toast').count()}; pasto marcato modificato: ${await page.locator('.oggi-modificato').count()}`);
      f.chiudi();
      // Annullare: ripristino
      const a = flusso(page, 'annulla-modifica-grammi');
      await a.tap(page.locator('.oggi-pasto:not(.oggi-caffe)').nth(2).locator('button:has-text("Modifica grammi")'), 'Modifica grammi');
      await a.tap(page.locator('.md-foglio button:has-text("Ripristina piano")'), 'Ripristina piano');
      a.chiudi();
    });

    /* ===== 3. Sostituire il pranzo con una ricetta ===== */
    await sicuro('sostituisci-pranzo', async () => {
      await page.goto(base); await semina(page, dati); await page.goto(base + '#/oggi'); await page.waitForSelector('.oggi .md-card');
      const f = flusso(page, 'pranzo-con-ricetta');
      await f.tap(page.locator('.oggi-pasto:not(.oggi-caffe)').nth(2).locator('button:has-text("Altra")'), 'Altra… (pranzo)');
      await page.waitForSelector('.md-foglio'); await f.foto('1-foglio');
      await f.scrivi(page.locator('.md-foglio input[type=search]'), 'frittata', 'cerca');
      await page.waitForTimeout(200);
      await f.tap(page.locator('.md-foglio .md-voce').first(), 'prima ricetta');
      await page.waitForTimeout(300); await f.foto('2-dopo');
      f.m.note = [`toast dopo la scelta: ${await page.locator('.md-toast').count()}`];
      f.chiudi();
    });

    /* ===== 4. Costruttore → salva come ricetta ===== */
    await sicuro('costruttore', async () => {
      await page.goto(base); await semina(page, dati); await page.goto(base + '#/costruttore'); await page.waitForSelector('select');
      const f = flusso(page, 'costruttore-salva-ricetta');
      await f.foto('0-sopra-la-piega'); await f.foto_intera('0');
      const sel = page.locator('select');
      const nsel = await sel.count();
      await sel.nth(0).selectOption({ index: 2 }); f.m.tocchi += 2; f.m.passi.push('scegli A (select nativo: 2 tocchi: apri + scegli)');
      await sel.nth(1).selectOption({ index: 3 }); f.m.tocchi += 2; f.m.passi.push('scegli B');
      await f.tap(page.locator('button[aria-label="Più 10"]').first(), 'verdura +10');
      await f.tap(page.locator('button:has-text("Usa a pranzo oggi")'), 'Usa a pranzo oggi');
      await page.waitForTimeout(400);
      f.m.note = [`select presenti: ${nsel}`, `dopo "Usa a pranzo oggi" URL: ${new URL(page.url()).hash}; toast: ${await page.locator('.md-toast').count()}`];
      await page.goto(base + '#/costruttore'); await page.waitForSelector('select');
      await f.tap(page.locator('button:has-text("Salva come ricetta")'), 'Salva come ricetta');
      await page.waitForTimeout(500); await f.foto('1-editor');
      f.m.note.push(`editor: URL ${new URL(page.url()).hash}; nome precompilato: "${await page.locator('input[aria-label="Nome della ricetta"]').inputValue().catch(() => '?')}"`);
      await f.scrivi(page.locator('input[aria-label="Nome della ricetta"]'), 'Pollo e riso della domenica', 'nome');
      await f.tap(page.locator('button:has-text("Salva ricetta")'), 'Salva ricetta');
      await page.waitForTimeout(500); await f.foto('2-dopo');
      f.m.note.push(`dopo il salvataggio: ${new URL(page.url()).hash}; toast: ${await page.locator('.md-toast').count()}`);
      f.chiudi();
    });

    /* ===== 5. Ricerca + Cosa ho in frigo ===== */
    await sicuro('ricerca-frigo', async () => {
      await page.goto(base); await semina(page, dati); await page.goto(base + '#/ricette'); await page.waitForSelector('.md-voce, a[href^="#/ricette/"]');
      const f = flusso(page, 'ricerca-ricetta');
      await f.scrivi(page.locator('input[aria-label="Cerca ricette o ingredienti"]'), 'zucchine', 'cerca');
      await page.waitForTimeout(250); await f.foto('1-ricerca');
      f.m.note = [`risultati dopo la ricerca: ${await page.locator('a[href^="#/ricette/"]').count()}`];
      await f.tap(page.locator('a[href^="#/ricette/"]').first(), 'apri ricetta');
      await page.waitForTimeout(300); await f.foto('2-dettaglio'); await f.foto_intera('2-dettaglio');
      f.chiudi();
      const g = flusso(page, 'cosa-ho-in-frigo');
      await page.goto(base + '#/ricette'); await page.waitForTimeout(400);
      await g.tap(page.locator('button:has-text("Cosa ho in frigo")'), 'Cosa ho in frigo');
      await page.waitForSelector('.md-foglio'); await g.foto('1-foglio');
      for (const nome of ['zucchine', 'uova', 'tonno']) {
        await g.scrivi(page.locator('.md-foglio input').first(), nome, `cerca ${nome}`);
        await page.waitForTimeout(250);
        const primo = page.locator('.md-foglio .md-voce').first();
        if (await primo.count()) await g.tap(primo, `aggiungi ${nome}`);
      }
      await g.foto('2-selezione');
      const bottoni = await page.locator('.md-foglio button').allInnerTexts();
      g.m.note = ['pulsanti nel foglio: ' + bottoni.map((s) => s.trim()).filter(Boolean).slice(0, 12).join(' | ')];
      const trova = page.locator('.md-foglio button:has-text("Mostra"), .md-foglio button:has-text("Trova"), .md-foglio button:has-text("Applica"), .md-foglio button:has-text("Cerca")');
      if (await trova.count()) await g.tap(trova.first(), 'applica');
      await page.waitForTimeout(400); await g.foto('3-risultati');
      g.m.note.push(`risultati in elenco: ${await page.locator('a[href^="#/ricette/"]').count()}`);
      g.chiudi();
    });

    /* ===== 6. Spesa 3 giorni, 2 persone, dispensa, condivisione ===== */
    await sicuro('spesa', async () => {
      await page.goto(base); await semina(page, dati); await page.goto(base + '#/spesa'); await page.waitForSelector('.md-seg');
      const f = flusso(page, 'spesa-3-giorni-2-persone');
      await f.foto('0-seleziona'); await f.foto_intera('0-seleziona');
      for (const g of ['Lunedì', 'Martedì', 'Mercoledì']) await f.tap(page.locator('button', { hasText: 'Giorno intero' }).nth(['Lunedì', 'Martedì', 'Mercoledì'].indexOf(g)), `Giorno intero ${g}`);
      await f.foto('1-selezionati');
      const testoSel = await page.locator('#md-vista').innerText();
      f.m.note = [`persone preselezionate: ${(testoSel.match(/Papà/g) ?? []).length ? 'Papà compare' : 'no'}`];
      // persone: controllo spunte
      const pers = page.locator('[role=checkbox]:has-text("Papà"), button:has-text("Papà"), label:has-text("Papà")');
      f.m.note.push(`controlli "Papà": ${await pers.count()}`);
      const stato = await page.evaluate(() => [...document.querySelectorAll('[aria-checked]')].map((e) => `${(e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 30)}=${e.getAttribute('aria-checked')}`));
      f.m.note.push('controlli con aria-checked: ' + stato.slice(0, 14).join('; '));
      await f.tap(page.locator('button:has-text("Genera lista")'), 'Genera lista');
      await page.waitForTimeout(600); await f.foto('2-lista'); await f.foto_intera('2-lista');
      const altezza = (await statoPagina(page)).altezza;
      const nVoci = await page.locator('.sp__voce').count();
      f.m.note.push(`lista: ${nVoci} voci, pagina alta ${altezza}px (${Math.ceil(altezza / VH)} schermate)`);
      // spuntare 3 voci mentre si fa la spesa
      for (let i = 0; i < 3; i++) await f.tap(page.locator('.sp__voce .sp__tocco').nth(i), `spunta voce ${i + 1}`);
      await f.foto('3-spuntate');
      await f.tap(page.locator('button[aria-label="Condividi su WhatsApp"]'), 'Condividi su WhatsApp');
      await page.waitForTimeout(300);
      const cond = await page.evaluate(() => window.__condivisi?.[0]?.text ?? null);
      f.m.note.push('testo condiviso (prime righe): ' + (cond ? cond.split('\n').slice(0, 6).join(' / ') : 'nessuno'));
      f.chiudi();
      const d = flusso(page, 'spesa-dispensa-aggiungi');
      await d.tap(page.locator('button', { hasText: 'Dispensa' }).first(), 'scheda Dispensa'); await page.waitForTimeout(300); await d.foto('1-dispensa');
      await d.tap(page.locator('button:has-text("Aggiungi alimento")'), 'Aggiungi alimento'); await page.waitForTimeout(300);
      await d.scrivi(page.locator('.md-foglio input').first(), 'riso', 'cerca riso'); await page.waitForTimeout(250);
      await d.tap(page.locator('.md-foglio .md-voce').first(), 'scegli');
      await page.waitForTimeout(300); await d.foto('2-dopo');
      d.chiudi();
    });

    /* ===== 7. Import da Salute ===== */
    await sicuro('importa', async () => {
      await page.goto(base); await semina(page, dati); await page.goto(base + '#/importa'); await page.waitForSelector('textarea');
      const f = flusso(page, 'importa-da-salute');
      const campioni = [];
      for (let i = 0; i < 3; i++) { const g = giorniFa(i); campioni.push({ tipo: 'peso', valore: 80.2 - i * 0.1, unita: 'kg', inizio: `${g}T07:05:00+01:00`, fonte: 'Scale Up' }, { tipo: 'passi', valore: 7800 + i * 400, inizio: `${g}T00:00:00+01:00`, fine: `${g}T23:59:00+01:00` }, { tipo: 'sonno', valore: 430 + i * 5, inizio: `${g}T23:00:00+01:00` }); }
      const json = JSON.stringify({ versione: 1, campioni });
      await page.evaluate((j) => { window.__appunti = j; }, json);
      const avviso = await page.locator('.md-avviso').allInnerTexts();
      f.m.note = ['avvisi iniziali: ' + avviso.map((s) => s.replace(/\s+/g, ' ').slice(0, 120)).join(' | ')];
      await f.foto('0-iniziale');
      await f.tap(page.locator('button:has-text("Incolla dagli appunti")'), 'Incolla dagli appunti');
      await page.waitForTimeout(500); await f.foto('1-anteprima'); await f.foto_intera('1-anteprima');
      let testo = await page.locator('#md-vista').innerText();
      f.m.note.push('dopo incolla (prime righe): ' + testo.split('\n').filter(Boolean).slice(0, 8).join(' / '));
      if (/anteprima|scartat/i.test(testo) === false) { // ripiego: incolla a mano nell'area di testo
        await f.scrivi(page.locator('textarea'), json, 'incolla a mano'); await page.waitForTimeout(400);
        testo = await page.locator('#md-vista').innerText(); f.m.note.push('anteprima dopo area di testo: ' + testo.split('\n').filter(Boolean).slice(0, 8).join(' / '));
      }
      const importa = page.locator('button:has-text("Importa")').last();
      if (await importa.count()) { await f.tap(importa, 'Importa'); await page.waitForTimeout(600); f.m.note.push(`dopo Importa: ${new URL(page.url()).hash}; toast: ${await page.locator('.md-toast').count()}`); }
      await f.foto('2-dopo');
      f.chiudi();
      // errore: JSON non valido
      const e = flusso(page, 'importa-errore-json');
      await page.goto(base + '#/importa'); await page.waitForSelector('textarea');
      await e.scrivi(page.locator('textarea'), '{ non è json', 'testo non valido'); await page.waitForTimeout(500); await e.foto('1-errore');
      e.m.note = ['messaggio: ' + (await page.locator('.md-avviso, .md-campo-errore').allInnerTexts()).join(' | ').replace(/\s+/g, ' ').slice(0, 220)];
      e.chiudi();
    });

    /* ===== 8. Progressi: lettura e suggerimento ===== */
    await sicuro('progressi', async () => {
      await page.goto(base); await semina(page, dati); await page.goto(base + '#/progressi'); await page.waitForSelector('svg');
      const f = flusso(page, 'leggi-progressi');
      await f.foto('0-sopra-la-piega'); await f.foto_intera('0');
      const info = await page.evaluate(() => ({ svg: document.querySelectorAll('svg').length, altezza: document.documentElement.scrollHeight, sugg: !!document.querySelector('[aria-label*="Suggerimento" i], .pr-suggerimento'), tabelle: document.querySelectorAll('table').length, aria: [...document.querySelectorAll('svg')].map((s) => s.getAttribute('aria-label') || s.getAttribute('role') || '(nessuna)').slice(0, 8) }));
      const y = await page.evaluate(() => { const e = [...document.querySelectorAll('h2,h3')].find((x) => /suggeriment/i.test(x.innerText)); return e ? Math.round(e.getBoundingClientRect().top + scrollY) : -1; });
      f.m.note = [`grafici/svg: ${info.svg}; pagina alta ${info.altezza}px; il Suggerimento inizia a y=${y}px (${y > 0 ? Math.ceil(y / 600) : '?'} scorrimenti); tabelle: ${info.tabelle}; etichette SVG: ${info.aria.join(' | ')}`];
      if (y > 0) { await f.scorri(Math.ceil((y - 100) / 600)); await f.foto('1-suggerimento'); }
      const appl = page.locator('button:has-text("Applica")');
      f.m.note.push(`pulsante Applica: ${await appl.count()}`);
      f.chiudi();
      const m = flusso(page, 'inserisci-misura');
      await page.goto(base + '#/progressi'); await page.waitForSelector('svg');
      await m.tap(page.locator('button:has-text("Inserisci misura")'), 'Inserisci misura'); await page.waitForTimeout(300); await m.foto('1-foglio');
      const campi = await page.locator('.md-foglio input, .md-foglio select, .md-foglio textarea').evaluateAll((els) => els.map((e) => `${e.tagName.toLowerCase()}[type=${e.type}][inputmode=${e.inputMode}] ${e.getAttribute('aria-label') ?? ''} ${Math.round(e.getBoundingClientRect().height)}px`));
      m.m.note = ['campi nel foglio: ' + campi.join(' | ')];
      m.chiudi();
    });

    /* ===== 9. Chiedi a Claude ===== */
    await sicuro('claude', async () => {
      await page.goto(base); await semina(page, dati); await page.goto(base + '#/oggi'); await page.waitForSelector('.oggi .md-card');
      const f = flusso(page, 'chiedi-a-claude');
      await f.tap(page.locator('[aria-label="Chiedi a Claude"]'), 'pulsante ✦'); await page.waitForSelector('.md-foglio'); await page.waitForTimeout(300);
      await f.foto('1-foglio');
      await f.scrivi(page.locator('.md-foglio textarea'), 'Cosa posso mangiare stasera dopo la palestra?', 'domanda');
      const pulsanti = await page.locator('.md-foglio button').allInnerTexts();
      f.m.note = ['pulsanti: ' + pulsanti.map((s) => s.trim()).filter(Boolean).join(' | ')];
      await f.tap(page.locator('.md-foglio button:has-text("Copia")').first(), 'Copia testo'); await page.waitForTimeout(300);
      f.m.note.push(`toast dopo Copia: ${await page.locator('.md-toast').allInnerTexts()}`);
      const copiato = await page.evaluate(() => window.__copiato ?? ''); f.m.note.push(`testo copiato: ${copiato.length} caratteri`);
      await f.foto('2-copiato');
      f.chiudi();
    });

    /* ===== 10. Backup ===== */
    await sicuro('backup', async () => {
      await page.goto(base); await semina(page, dati); await page.goto(base + '#/impostazioni'); await page.waitForSelector('button:has-text("Esporta")');
      const f = flusso(page, 'backup-esporta');
      await f.foto_intera('0');
      await f.tap(page.locator('button:has-text("Esporta")'), 'Esporta'); await page.waitForTimeout(500);
      f.m.note = [`navigator.share chiamato: ${await page.evaluate(() => window.__condivisi.length)}; toast: ${await page.locator('.md-toast').allInnerTexts()}`];
      await f.foto('1-dopo');
      f.chiudi();
      const c = flusso(page, 'cancella-tutti-i-dati');
      await c.tap(page.locator('button:has-text("Cancella tutti i dati")'), 'Cancella tutti i dati'); await page.waitForTimeout(300); await c.foto('1-conferma');
      c.m.note = ['conferma: ' + (await page.locator('.md-sipario').allInnerTexts()).join(' ').replace(/\s+/g, ' ').slice(0, 260)];
      const annulla = page.locator('.md-sipario button:has-text("Annulla")'); if (await annulla.count()) await c.tap(annulla, 'Annulla');
      c.chiudi();
    });

    /* ===== Controlli trasversali ===== */
    await sicuro('trasversali', async () => {
      await page.goto(base); await semina(page, dati); await page.goto(base + '#/oggi'); await page.waitForSelector('.oggi .md-card');
      // gesto indietro: Oggi → Ricette → ricetta → indietro
      await page.goto(base + '#/ricette'); await page.waitForTimeout(300);
      await page.locator('a[href^="#/ricette/"]').nth(2).tap(); await page.waitForTimeout(300);
      const scrollPrima = await page.evaluate(() => scrollY);
      await page.goBack(); await page.waitForTimeout(400);
      const dopo = await page.evaluate(() => ({ hash: location.hash, scrollY, ricerca: document.querySelector('input[aria-label^="Cerca"]')?.value }));
      risultati.accessibilita[`${schema}/indietro`] = dopo;
      // tab bar: ritorno allo scroll
      await page.goto(base + '#/ricette'); await page.waitForTimeout(300); await page.evaluate(() => window.scrollTo(0, 1500)); await page.waitForTimeout(100);
      await page.locator('.md-tabbar__voce[data-schermata="spesa"]').tap(); await page.waitForTimeout(300);
      await page.locator('.md-tabbar__voce[data-schermata="ricette"]').tap(); await page.waitForTimeout(500);
      risultati.accessibilita[`${schema}/ritorno-lista`] = { scrollY: await page.evaluate(() => scrollY), note: 'scroll dopo aver lasciato e ripreso Ricette (dopo scroll 1500)' };
      // dimensione elenco ricette: nodi DOM
      risultati.accessibilita[`${schema}/ricette-nodi`] = { link: await page.locator('a[href^="#/ricette/"]').count() };
      // focus order e riduzione movimento
      await page.goto(base + '#/oggi'); await page.waitForSelector('.oggi .md-card');
      const ordine = []; for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); ordine.push(await page.evaluate(() => (document.activeElement?.getAttribute('aria-label') || document.activeElement?.innerText || document.activeElement?.tagName || '').trim().slice(0, 28))); }
      risultati.accessibilita[`${schema}/ordine-tab`] = ordine;
      const sfogli = await page.evaluate(() => ({ lang: document.documentElement.lang, meta: [...document.querySelectorAll('meta')].map((m) => m.name + '=' + m.content).filter((x) => /viewport|apple|theme/.test(x)), standalone: window.navigator.standalone }));
      risultati.accessibilita[`${schema}/meta`] = sfogli;
      // sipario/foglio: ruolo dialog e focus
      await page.locator('[aria-label="Chiedi a Claude"]').tap(); await page.waitForSelector('.md-foglio');
      risultati.accessibilita[`${schema}/foglio`] = await page.evaluate(() => { const s = document.querySelector('.md-sipario'); const f = document.querySelector('.md-foglio'); return { role: (s?.getAttribute('role') || f?.getAttribute('role')), modale: (s?.getAttribute('aria-modal') || f?.getAttribute('aria-modal')), etichetta: (s?.getAttribute('aria-label') || f?.getAttribute('aria-label') || f?.getAttribute('aria-labelledby')), focus: document.activeElement?.tagName + ':' + (document.activeElement?.getAttribute('aria-label') || document.activeElement?.className), chiudeConEsc: null, manigliaTrascinabile: !!document.querySelector('.md-foglio__maniglia') }; });
      await page.keyboard.press('Escape'); await page.waitForTimeout(250);
      risultati.accessibilita[`${schema}/foglio`].chiudeConEsc = (await page.locator('.md-foglio').count()) === 0;
      // pulsante chiudi esplicito nel foglio?
      await page.locator('[aria-label="Chiedi a Claude"]').tap(); await page.waitForSelector('.md-foglio');
      risultati.accessibilita[`${schema}/foglio`].pulsanteChiudi = await page.locator('.md-foglio__riga button[aria-label]').evaluateAll((e) => e.map((x) => x.getAttribute('aria-label')));
      await page.keyboard.press('Escape');
    });

    /* ===== Verifiche mirate (solo tema chiaro) ===== */
    if (schema === 'light') await sicuro('extra', async () => {
      const ex = {};
      await page.goto(base); await semina(page, dati); await page.goto(base + '#/oggi'); await page.waitForSelector('.oggi .md-card');
      // a) foglio aperto da 700 ms: è opaco? (lo screenshot a 120 ms cattura la dissolvenza di 180 ms)
      await page.locator('.oggi-pasto:not(.oggi-caffe)').nth(2).locator('button:has-text("Modifica grammi")').scrollIntoViewIfNeeded();
      await page.locator('.oggi-pasto:not(.oggi-caffe)').nth(2).locator('button:has-text("Modifica grammi")').tap(); await page.waitForTimeout(800);
      await page.screenshot({ path: path.join(OUT, 'light-extra-foglio-grammi-a-regime.png') });
      ex.rigaGrammi = await page.locator('.oggi-modifica__riga').first().evaluate((e) => { const k = [...e.children].map((c) => { const r = c.getBoundingClientRect(); return `${c.tagName.toLowerCase()}:${Math.round(r.x)},${Math.round(r.y - e.getBoundingClientRect().y)} ${Math.round(r.width)}x${Math.round(r.height)}`; }); return k; });
      // b) il tocco sullo sfondo chiude il foglio? la X è in alto a destra?
      const chiudi = await page.locator('.md-foglio [aria-label="Chiudi"]').boundingBox();
      ex.chiudiPos = chiudi ? { x: Math.round(chiudi.x), y: Math.round(chiudi.y), w: Math.round(chiudi.width), h: Math.round(chiudi.height) } : null;
      await page.mouse.click(200, 30); await page.waitForTimeout(300);
      ex.sfondoChiude = (await page.locator('.md-foglio').count()) === 0;
      if (!ex.sfondoChiude) { await page.locator('.md-foglio [aria-label="Chiudi"]').tap(); await page.locator('.md-foglio').waitFor({ state: 'detached' }); } // misura, poi prosegue
      // c) cambiare ON/OFF dopo aver modificato i grammi: le modifiche si perdono in silenzio?
      await page.locator('.oggi-pasto:not(.oggi-caffe)').nth(2).locator('button:has-text("Modifica grammi")').tap(); await page.waitForTimeout(400);
      await page.locator('.md-foglio .oggi-porzione__campo').first().fill('130'); await page.locator('.md-foglio button:has-text("Salva")').tap(); await page.waitForTimeout(300);
      ex.modificatoPrima = await page.locator('.oggi-modificato').count();
      await page.evaluate(() => window.scrollTo(0, 0)); await page.locator('.md-seg__opt', { hasText: 'ON' }).first().tap(); await page.waitForTimeout(300);
      ex.modificatoDopoCambioON = await page.locator('.oggi-modificato').count(); ex.toastDopoCambioON = await page.locator('.md-toast').count(); ex.confermaDopoCambioON = await page.locator('.md-sipario').count();
      if (ex.confermaDopoCambioON) { // c'è una richiesta di conferma: la chiude con "Annulla" (o Escape) e aspetta che sparisca
        const annulla = page.locator('.md-sipario button', { hasText: /Annulla|No|Chiudi/ }).first();
        if (await annulla.count()) await annulla.tap(); else await page.keyboard.press('Escape');
        await page.locator('.md-sipario').first().waitFor({ state: 'detached', timeout: 5000 });
      }
      // d) a fine giornata: quanto serve scorrere per vedere il riepilogo mentre si segnano i pasti?
      await page.evaluate(() => window.scrollTo(0, 1500)); await page.waitForTimeout(100);
      ex.riepilogoVisibileInFondo = await page.evaluate(() => { const r = document.querySelector('.oggi-riepilogo').getBoundingClientRect(); return r.bottom > 52 && r.top < 786; });
      // e) ricerca: tornare indietro dal dettaglio conserva testo e posizione?
      await page.goto(base + '#/ricette'); await page.waitForSelector('a[href^="#/ricette/"]');
      await page.fill('input[aria-label="Cerca ricette o ingredienti"]', 'pollo'); await page.waitForTimeout(250);
      await page.evaluate(() => window.scrollTo(0, 600)); await page.waitForTimeout(100);
      const n1 = await page.locator('a[href^="#/ricette/"]').count();
      await page.locator('a[href^="#/ricette/"]').nth(4).evaluate((e) => e.click()); await page.waitForTimeout(400);
      await page.goBack(); await page.waitForTimeout(600);
      ex.indietroDaDettaglio = await page.evaluate(() => ({ ricerca: document.querySelector('input[aria-label^="Cerca"]')?.value, scrollY: Math.round(scrollY), risultati: document.querySelectorAll('a[href^="#/ricette/"]').length }));
      ex.risultatiPrimaDiAprire = n1;
      // f) Spesa: schede Persone e fondo della selezione; posizione del pulsante "Genera lista"
      await page.goto(base + '#/spesa'); await page.waitForSelector('.md-seg');
      ex.generaListaY = await page.locator('button:has-text("Genera lista")').evaluate((e) => Math.round(e.getBoundingClientRect().top + scrollY));
      await page.locator('button:has-text("Genera lista")').evaluate((e) => e.scrollIntoView({ block: 'end' })); await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(OUT, 'light-extra-spesa-fondo-selezione.png') });
      await page.locator('#sp-altro').tap(); await page.waitForTimeout(200); await page.locator('.md-foglio button', { hasText: /^Condivisione/ }).tap(); await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(OUT, 'light-extra-spesa-condivisione.png') });
      await page.locator('.md-foglio button', { hasText: 'Fine' }).tap(); await page.waitForTimeout(200);
      // g) Spesa: lista, dove si trova la condivisione rispetto alla lunghezza
      await page.locator('.md-seg__opt', { hasText: 'Pasti' }).tap();
      await page.locator('button', { hasText: 'Giorno intero' }).first().tap(); await page.locator('button:has-text("Genera lista")').tap(); await page.waitForTimeout(500);
      ex.condividiY = await page.locator('button[aria-label="Condividi su WhatsApp"]').evaluate((e) => Math.round(e.getBoundingClientRect().top + scrollY));
      ex.spuntaHitArea = await page.locator('.sp__voce .sp__tocco').first().evaluate((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; });
      ex.rigaSpuntaTappabile = await page.evaluate(() => { const li = document.querySelector('.sp__voce'); const r = li.getBoundingClientRect(); const el = document.elementFromPoint(r.x + r.width - 60, r.y + r.height / 2); return el?.closest('button') ? 'si' : 'no (solo la casella da 28 px)'; });
      // h) Importa: dimensione del carattere dell'area di testo e avviso "false"
      await page.goto(base + '#/importa'); await page.waitForSelector('textarea');
      ex.importaTesto = (await page.locator('#md-vista').innerText()).split('\n').slice(0, 2);
      ex.importaTextareaPx = await page.locator('textarea').evaluate((e) => getComputedStyle(e).fontSize);
      await page.goto(base + '#/ricette'); await page.waitForSelector('a[href^="#/ricette/"]');
      await page.locator('button:has-text("Cosa ho in frigo")').tap(); await page.waitForSelector('.md-foglio'); const mostra = page.locator('.md-foglio button', { hasText: /Mostra \d*\s*ricett/ }); if (await mostra.count() && await mostra.first().isEnabled()) await mostra.first().tap(); else await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      ex.ricetteFrigoUltimoTesto = (await page.locator('#md-vista').innerText()).trim().split('\n').slice(-2);
      // i) Costruttore: dove si vede il totale quando si cambia la verdura?
      await page.goto(base + '#/costruttore'); await page.waitForSelector('select');
      ex.costruttoreTotaleY = await page.evaluate(() => { const e = [...document.querySelectorAll('.md-card')].find((x) => /kcal/.test(x.innerText) && /Usa|Pranzo|\bP\b/.test(x.innerText) && x.querySelector('.md-num, [class*=totale], [class*=cs-]')); const r = (e ?? document.querySelector('.md-card:last-of-type')).getBoundingClientRect(); return Math.round(r.top + scrollY); });
      // l) Chiedi a Claude: cosa si vede sopra la piega e quanto è lungo il testo di default
      await page.goto(base + '#/oggi'); await page.waitForSelector('.oggi .md-card');
      await page.locator('[aria-label="Chiedi a Claude"]').tap(); await page.waitForTimeout(700);
      await page.screenshot({ path: path.join(OUT, 'light-extra-claude-foglio.png') });
      ex.claudeFoglioAltezza = await page.locator('.md-foglio').evaluate((e) => Math.round(e.getBoundingClientRect().height));
      ex.claudeCopiaY = await page.locator('.md-foglio button:has-text("Copia")').evaluate((e) => Math.round(e.getBoundingClientRect().top));
      // k) dopo "Mangiato" la schermata viene ricostruita: focus e dettagli aperti si perdono?
      await page.keyboard.press('Escape');
      await page.goto(base + '#/oggi'); await page.waitForSelector('.oggi .md-card');
      await page.locator('.oggi-pasto:not(.oggi-caffe)').first().locator('summary').tap(); await page.waitForTimeout(150);
      const aperti0 = await page.locator('details[open]').count();
      const bott = page.locator('.oggi-pasto:not(.oggi-caffe)').first().locator('button:has-text("Mangiato")'); await bott.focus(); await bott.tap(); await page.waitForTimeout(250);
      ex.dopoMangiato = { dettagliApertiPrima: aperti0, dettagliApertiDopo: await page.locator('details[open]').count(), focusDopo: await page.evaluate(() => document.activeElement?.tagName), toast: await page.locator('.md-toast').count() };
      // m) tema scuro/chiaro: transizione di avvio (flash) e meta theme-color
      ex.themeColor = await page.evaluate(() => document.querySelector('meta[name=theme-color]').content);
      risultati.extra = ex;
    });

    await ctx.close();
  }

  fs.writeFileSync(path.join(RIS, 'risultati.json'), JSON.stringify(risultati, null, 1));
  console.log(`Risultati in ${path.join(RIS, 'risultati.json')}; screenshot in ${OUT}`);
  for (const n of risultati.note) console.log(n);
  await browser.close();
  server.ferma();
  if (risultati.note.some((n) => n.startsWith('FLUSSO '))) process.exit(1); // almeno un flusso è fallito
})().catch((e) => { console.error(e); process.exit(1); });
