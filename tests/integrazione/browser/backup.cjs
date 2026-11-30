// Prova del backup (SPEC §4.9, §6.6) in Chromium che emula un iPhone: inserisce dati, Esporta, cancella, Importa, confronta.
// NON fa parte di `npm test`. Uso (dalla radice del repository):
//   node tests/integrazione/browser/backup.cjs            (avvia da solo `python3 -m http.server 8000` se serve)
//   MD_BASE=https://trovatodaniele95-bit.github.io/MAZZINI-DIET/app/ node tests/integrazione/browser/backup.cjs   (sito pubblicato)
// Esce con 1 se un controllo fallisce. Il foglio di condivisione di iOS non esiste fuori da iOS:
// navigator.share/canShare vengono simulati e il file condiviso viene letto da lì.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { opzioniIphone, avviaServer, osservaPagina, istantanea } = require('./aiuti-browser.cjs');

const CHIAVI = ['profilo', 'impostazioni', 'diario', 'misure', 'persone', 'spesa', 'dispensa', 'ricette-utente', 'salute-log'];
const esiti = [];
const prova = async (nome, fn) => {
  try { await fn(); esiti.push({ nome, ok: true }); } catch (e) { esiti.push({ nome, ok: false, dettaglio: String(e.message).split('\n').slice(0, 6).join(' | ') }); }
};

function datiDiProva(oggi) {
  return {
    profilo: { nome: 'Prova', altezzaCm: 175, annoNascita: 1990, note: 'nota di prova, con accenti: è ù' },
    impostazioni: {
      tema: 'scuro', dataInizioPiano: '2026-11-02', aggiustamentoKcal: -150,
      storicoAggiustamenti: [{ data: '2026-11-22', codice: 'perfetto', deltaKcal: -150 }],
      fontiAttivita: ['fitbit', 'google', 'prova'], schemaClaude: 'https',
    },
    diario: {
      [oggi]: {
        tipo: 'ON', pizza: false, scelte: { pranzo: 'menu-lun-pranzo-a', cena: 'menu-lun-cena-b', dolce: 'crema-proteica' },
        pasti: { colazione: { stato: 'mangiato' }, cena: { stato: 'saltato' } },
        extra: [{ id: 'x1', nome: 'Spuntino di prova', voci: [{ alimentoId: 'banana', grammi: 120 }] }], note: 'Giornata di prova',
      },
    },
    misure: { giorni: { [oggi]: { peso: 80.4, pesoTs: `${oggi}T07:12:00+01:00`, pesoFonte: 'manuale', vita: 90.5, passi: 5200, sonnoMin: 435, forza: 'su', nota: 'prova' } } },
    persone: [{ id: 'daniele', nome: 'Prova', principale: true }, { id: 'papa', nome: 'Altro', principale: false }],
    spesa: { selezione: { pasti: [], tipi: { lun: 'ON' }, persone: ['daniele'], includiFissi: true, includiDolce: false, dolceId: 'crema-proteica' }, spuntati: ['pasta-semola', 'm-1'], vociManuali: [{ id: 'm-1', testo: 'Cosa di prova', reparto: 'altro' }] },
    dispensa: [{ alimentoId: 'olio-evo', grammi: 500 }],
    'ricette-utente': {
      aggiunte: [{
        id: 'utente-prova-0001', nome: 'Pasta di prova', categoria: 'primi', pasti: ['pranzo', 'cena'],
        ingredienti: [{ alimentoId: 'pasta-semola', grammi: 85, ruolo: 'A' }, { alimentoId: 'zucchine', grammi: 250, ruolo: 'C' }, { alimentoId: 'olio-evo', grammi: 10, ruolo: 'D' }],
        procedimento: 'Cuoci la pasta. Condisci con le zucchine.', tag: ['pasta', 'veloce'], cucina: 'italiana', tempoMin: 15, fonte: 'utente', nota: '',
      }],
      modificate: {}, nascoste: ['primi-pasta-zucchine-gamberi'],
    },
    'salute-log': [{ il: '2026-11-29T21:00:00.000Z', giorni: 3, scartati: 0, origine: 'appunti' }],
  };
}

/** Prepara una pagina iPhone con (o senza) condivisione simulata. modo: 'assente' | 'canShare-falso' | 'ok' | 'rifiuta' | 'annulla' */
async function nuovaPagina(browser, base, modo) {
  const context = await browser.newContext(opzioniIphone({ acceptDownloads: true, serviceWorkers: 'block' }));
  await context.addInitScript((m) => {
    window.__condivisi = [];
    if (m === 'assente') { delete Navigator.prototype.share; delete Navigator.prototype.canShare; return; }
    navigator.canShare = (d) => m !== 'canShare-falso' && !!d?.files?.length;
    navigator.share = async (d) => {
      if (m === 'annulla') throw new DOMException('Annullato', 'AbortError');
      if (m === 'rifiuta') throw new DOMException('Non consentito', 'NotAllowedError');
      const f = d.files[0];
      window.__condivisi.push({ nome: f.name, tipo: f.type, testo: await f.text(), titolo: d.title });
    };
  }, modo);
  const page = await context.newPage();
  const problemi = osservaPagina(page, `backup:${modo}`);
  await page.goto(base);
  return { context, page, problemi };
}

const sezioneBackup = (page) => page.locator('section', { has: page.locator('h2', { hasText: 'Backup' }) });
const attendiToast = (page, testo) => page.locator('.md-toast', { hasText: testo }).first().waitFor({ timeout: 4000 });

async function cancellaTutto(page) {
  await page.click('text=Cancella tutti i dati');
  await page.click('.md-foglio >> text=Continua');
  await page.click('.md-foglio >> text=Cancella tutto');
  await attendiToast(page, 'Dati cancellati');
}

async function importaFile(page, percorso) {
  const [scelta] = await Promise.all([
    page.waitForEvent('filechooser'),
    sezioneBackup(page).locator('button', { hasText: /^Importa$/ }).click(),
  ]);
  await scelta.setFiles(percorso);
}

(async () => {
  const server = process.env.MD_BASE ? { base: process.env.MD_BASE, ferma() {} } : await avviaServer();
  const base = server.base;
  const browser = await chromium.launch();
  const cartella = fs.mkdtempSync(path.join(os.tmpdir(), 'mazzini-backup-'));
  const tutteLeCose = [];

  // Data "di oggi" nel fuso del telefono emulato (Europe/Rome), come la calcola l'app.
  const probe = await nuovaPagina(browser, base, 'assente');
  const oggi = await probe.page.evaluate(() => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; });
  await probe.context.close();
  const DATI = datiDiProva(oggi);

  // Ciclo completo per ciascun modo di esportazione.
  for (const modo of ['assente', 'canShare-falso', 'ok', 'rifiuta']) {
    await prova(`ciclo completo (esporta → cancella → importa), condivisione: ${modo}`, async () => {
      const { context, page, problemi } = await nuovaPagina(browser, base, modo);
      tutteLeCose.push(...problemi);
      await page.evaluate((d) => { for (const [k, v] of Object.entries(d)) localStorage.setItem('md1:' + k, JSON.stringify(v)); }, DATI);
      await page.goto(base + '#/impostazioni');
      await page.reload();
      await page.waitForSelector('h2:has-text("Backup")');
      // una modifica fatta davvero dall'interfaccia: il nome nel profilo e il tema Chiaro → di nuovo Scuro
      await page.getByLabel('Nome', { exact: true }).fill('Prova modificata');
      await page.getByLabel('Nome', { exact: true }).blur();
      await page.click('[role=radio]:has-text("Chiaro")');
      await page.click('[role=radio]:has-text("Scuro")');
      DATI.profilo.nome = 'Prova modificata';
      const prima = await istantanea(page);
      assert.deepEqual(Object.keys(prima).sort(), [...CHIAVI].sort(), 'tutte le chiavi sono presenti prima dell\'esportazione');
      assert.equal(prima.profilo.nome, 'Prova modificata');

      // Esporta
      let file;
      if (modo === 'ok') {
        await sezioneBackup(page).locator('button', { hasText: 'Esporta' }).click();
        await attendiToast(page, 'Backup pronto');
        const c = await page.evaluate(() => window.__condivisi);
        assert.equal(c.length, 1, 'un solo file condiviso');
        assert.equal(c[0].tipo, 'application/json');
        file = { nome: c[0].nome, testo: c[0].testo };
      } else {
        const [download] = await Promise.all([
          page.waitForEvent('download'),
          sezioneBackup(page).locator('button', { hasText: 'Esporta' }).click(),
        ]);
        await attendiToast(page, 'Backup scaricato');
        const p = path.join(cartella, `${modo}-${download.suggestedFilename()}`);
        await download.saveAs(p);
        file = { nome: download.suggestedFilename(), testo: fs.readFileSync(p, 'utf8') };
        assert.equal((await page.evaluate(() => window.__condivisi)).length, 0);
      }
      assert.equal(file.nome, `mazzini-diet-backup-${oggi}.json`);
      const backup = JSON.parse(file.testo);
      assert.equal(backup.formato, 'mazzini-diet-backup');
      assert.equal(backup.versione, 1);
      assert.ok(!Number.isNaN(Date.parse(backup.esportatoIl)));
      assert.deepEqual(backup.dati, prima, 'il file contiene esattamente i dati presenti');
      const percorso = path.join(cartella, `backup-${modo}.json`);
      fs.writeFileSync(percorso, file.testo);

      // Cancella tutto (doppia conferma)
      await cancellaTutto(page);
      const vuoto = await istantanea(page);
      assert.deepEqual(Object.keys(vuoto).filter((k) => CHIAVI.includes(k)), [], 'dopo la cancellazione non resta nulla');

      // Importa: l'avviso di sostituzione elenca le sezioni, poi tutto torna identico
      await importaFile(page, percorso);
      await page.waitForSelector('.md-foglio', { timeout: 3000 });
      const avviso = await page.locator('.md-foglio').innerText();
      assert.match(avviso, /Sostituirà i dati attuali di:/);
      for (const k of CHIAVI) assert.ok(avviso.includes(k), `l'avviso nomina "${k}"`);
      await page.locator('.md-foglio').getByRole('button', { name: 'Importa', exact: true }).click();
      await attendiToast(page, 'Backup importato (9 sezioni)');
      const dopo = await istantanea(page);
      assert.deepEqual(dopo, prima, 'dati identici dopo l\'importazione');

      // L'app riparte con i dati importati: tema scuro applicato, profilo e ricetta dell'utente visibili
      await page.reload();
      await page.waitForSelector('h2:has-text("Backup")');
      assert.equal(await page.evaluate(() => document.documentElement.dataset.tema), 'scuro');
      assert.equal(await page.getByLabel('Nome', { exact: true }).inputValue(), 'Prova modificata');
      await page.goto(base + '#/ricette/utente-prova-0001');
      await page.reload();
      await page.waitForSelector('text=Pasta di prova', { timeout: 4000 });
      DATI.profilo.nome = 'Prova';
      await context.close();
    });
  }

  await prova('condivisione annullata (AbortError): nessun download e nessun errore', async () => {
    const { context, page, problemi } = await nuovaPagina(browser, base, 'annulla');
    tutteLeCose.push(...problemi);
    await page.goto(base + '#/impostazioni');
    await page.waitForSelector('h2:has-text("Backup")');
    let scaricato = false;
    page.on('download', () => { scaricato = true; });
    await sezioneBackup(page).locator('button', { hasText: 'Esporta' }).click();
    await page.waitForTimeout(800);
    assert.equal(scaricato, false);
    assert.equal(await page.locator('.md-toast--errore').count(), 0);
    await context.close();
  });

  await prova('file non validi: errore chiaro e nessuna modifica ai dati', async () => {
    const { context, page, problemi } = await nuovaPagina(browser, base, 'assente');
    tutteLeCose.push(...problemi);
    await page.evaluate((d) => { for (const [k, v] of Object.entries(d)) localStorage.setItem('md1:' + k, JSON.stringify(v)); }, DATI);
    await page.goto(base + '#/impostazioni');
    await page.reload();
    await page.waitForSelector('h2:has-text("Backup")');
    const prima = await istantanea(page);
    const casi = [
      ['non-json.json', 'non è un json', /JSON valido/],
      ['altro-formato.json', JSON.stringify({ formato: 'altro', versione: 1, dati: {} }), /non è un backup di Mazzini Diet/],
      ['versione.json', JSON.stringify({ formato: 'mazzini-diet-backup', versione: 2, dati: {} }), /non è un backup|Versione/],
      ['null.json', JSON.stringify({ formato: 'mazzini-diet-backup', versione: 1, dati: { diario: null, misure: 5 } }), /non validi|non valido/],
      ['vuoto.json', JSON.stringify({ formato: 'mazzini-diet-backup', versione: 1, dati: {} }), /nessuna sezione|non contiene/i],
    ];
    for (const [nome, contenuto, atteso] of casi) {
      await page.waitForFunction(() => !document.querySelector('.md-toast'), null, { timeout: 5000 }); // toast precedente scomparso
      const p = path.join(cartella, nome);
      fs.writeFileSync(p, contenuto);
      await importaFile(page, p);
      await page.waitForSelector('.md-toast, .md-foglio', { timeout: 3000 });
      const t = await page.locator('.md-toast--errore').first().innerText({ timeout: 3000 }).catch(async () => {
        // un avviso di conferma significa che il file è stato accettato per errore: annulla e segnala
        if (await page.locator('.md-foglio').count()) { await page.click('.md-foglio >> text=Annulla'); return '(accettato per errore)'; }
        return '(nessun messaggio)';
      });
      assert.match(t, atteso, `${nome}: ${t}`);
      await page.waitForTimeout(250);
    }
    assert.deepEqual(await istantanea(page), prima, 'nessuna modifica dopo file non validi');
    // Annulla nell'avviso di sostituzione: nessuna modifica
    const buono = path.join(cartella, 'buono.json');
    fs.writeFileSync(buono, JSON.stringify({ formato: 'mazzini-diet-backup', versione: 1, esportatoIl: new Date().toISOString(), dati: { dispensa: [] } }));
    await importaFile(page, buono);
    await page.waitForSelector('.md-foglio', { timeout: 3000 });
    await page.click('.md-foglio >> text=Annulla');
    await page.waitForTimeout(300);
    assert.deepEqual(await istantanea(page), prima, 'annullando non cambia nulla');
    // Stesso file due volte di seguito: il selettore deve riaprirsi (value azzerato)
    await importaFile(page, buono);
    await page.waitForSelector('.md-foglio', { timeout: 3000 });
    await page.click('.md-foglio >> text=Annulla');
    await context.close();
  });

  await browser.close();
  server.ferma();
  fs.rmSync(cartella, { recursive: true, force: true });

  for (const e of esiti) console.log(`${e.ok ? 'PASSA    ' : 'FALLISCE '} ${e.nome}${e.ok ? '' : '\n          ' + e.dettaglio}`);
  const gravi = tutteLeCose.filter((p) => p.tipo !== 'console' || !/favicon/.test(p.dettaglio));
  if (gravi.length) { console.log('Richieste fallite o errori di console:'); for (const p of gravi) console.log(`  [${p.dove}] ${p.tipo}: ${p.dettaglio}`); }
  process.exit(esiti.every((e) => e.ok) && gravi.length === 0 ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
