// Prova del pacchetto Fondamenta in Chromium che emula un iPhone (390×844), tema chiaro e scuro.
// NON fa parte di `npm test`. Uso (dalla radice del repository):
//   MD_PORTA=8123 node tests/impostazioni/browser/fondamenta.cjs [cartella-screenshot]
// Controlla: benvenuto, backup con "ultimo backup", alimenti utente con ricerca EAN (rete simulata), toast con "Annulla",
// bersagli tattili ≥ 44 px, toast sopra i fogli, valore corrotto, cancellazione dei dati rilevata, nessun errore di console.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { opzioniIphone, avviaServer, osservaPagina } = require('../../integrazione/browser/aiuti-browser.cjs');

const CARTELLA = process.argv[2] ?? null;
if (CARTELLA) fs.mkdirSync(CARTELLA, { recursive: true });
const esiti = [];
const prova = async (nome, fn) => {
  try { await fn(); esiti.push({ nome, ok: true }); } catch (e) { esiti.push({ nome, ok: false, dettaglio: String(e.message).split('\n').slice(0, 6).join(' | ') }); }
};
const foto = async (page, nome) => { if (CARTELLA) await page.screenshot({ path: path.join(CARTELLA, `${nome}.png`) }); };
const leggiChiave = (page, k) => page.evaluate((x) => { const v = localStorage.getItem('md1:' + x); return v === null ? null : JSON.parse(v); }, k);
const toastVisibile = (page, testo) => page.locator('.md-toast', { hasText: testo }).first().waitFor({ timeout: 4000 });
// Riquadro di un elemento appena mostrato, solo quando è fermo: nessuna animazione finita in corso
// (le animazioni infinite sono ignorate) e due letture consecutive di getBoundingClientRect uguali.
const boxFerma = async (locator, limite = 6000) => {
  const handle = await locator.first().elementHandle({ timeout: limite });
  await handle.evaluate(async (el, limite) => {
    const t0 = performance.now();
    const riquadro = () => { const r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((v) => v.toFixed(1)).join(); };
    const finite = () => document.getAnimations().filter((a) => a.effect && a.effect.getComputedTiming().endTime !== Infinity && (a.playState === 'running' || a.playState === 'pending'));
    let precedente = null;
    let uguali = 0;
    while (performance.now() - t0 < limite) {
      const attive = finite();
      if (attive.length) {
        await Promise.race([Promise.all(attive.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 100))]);
        continue;
      }
      await new Promise((r) => requestAnimationFrame(() => r()));
      const cur = riquadro();
      uguali = cur === precedente ? uguali + 1 : 0;
      precedente = cur;
      if (uguali >= 1 && finite().length === 0) return;
    }
    throw new Error(`elemento ancora in movimento dopo ${limite} ms`);
  }, limite);
  return handle.boundingBox();
};

const PRODOTTO = {
  status: 1,
  product: { product_name: 'Barretta di prova', brands: 'Marca', nutriments: { 'energy-kcal_100g': 370, proteins_100g: 30, carbohydrates_100g: 30, fat_100g: 12, fiber_100g: 5 } },
};

(async () => {
  const server = process.env.MD_BASE ? { base: process.env.MD_BASE, ferma() {} } : await avviaServer();
  const base = server.base;
  const browser = await chromium.launch();
  const problemi = [];

  for (const schema of ['light', 'dark']) {
    const context = await browser.newContext(opzioniIphone({ colorScheme: schema, permissions: ['clipboard-read', 'clipboard-write'] }));
    const page = await context.newPage();
    const mie = osservaPagina(page, schema);
    problemi.push(mie);
    const etichetta = (n) => `[${schema}] ${n}`;

    await prova(etichetta('primo avvio: benvenuto in 3 tocchi, poi Oggi'), async () => {
      await page.goto(base);
      await page.waitForSelector('[data-schermata="benvenuto"] h1');
      assert.match(page.url(), /#\/benvenuto$/);
      await foto(page, `${schema}-benvenuto-1`);
      await page.getByRole('button', { name: 'Avanti' }).click();
      await page.waitForSelector('#benv-data');
      await foto(page, `${schema}-benvenuto-2`);
      await page.getByRole('button', { name: 'Avanti' }).click();
      await page.getByRole('button', { name: 'Inizia' }).waitFor();
      await foto(page, `${schema}-benvenuto-3`);
      await page.getByRole('button', { name: 'Inizia' }).click();
      await page.waitForSelector('[data-schermata="oggi"]');
      const imp = await leggiChiave(page, 'impostazioni');
      assert.equal(imp.onboardingFatto, true);
      assert.match(imp.dataInizioPiano, /^\d{4}-\d{2}-\d{2}$/);
      assert.equal(await leggiChiave(page, '_schema'), 4);
      await page.reload();
      await page.waitForSelector('[data-schermata="oggi"]');
      assert.match(page.url(), /#\/oggi$/);
    });

    await prova(etichetta('titolo: un solo h1 per schermata e titolo dell\'header non intestazione'), async () => {
      await page.goto(base + '#/impostazioni');
      await page.waitForSelector('h2:has-text("Backup")');
      const info = await page.evaluate(() => ({
        h1: document.querySelectorAll('h1').length,
        ruolo: document.getElementById('md-titolo').getAttribute('role'),
        tag: document.getElementById('md-titolo').tagName,
      }));
      assert.equal(info.tag, 'P');
      assert.ok(info.h1 === 0 ? info.ruolo === 'heading' : info.ruolo === 'presentation', JSON.stringify(info));
    });

    await prova(etichetta('impostazioni: Backup in cima, Componenti nascosti, h2 con nome'), async () => {
      const primo = await page.locator('[data-schermata="impostazioni"] section h2').first().innerText();
      assert.equal(primo, 'Backup');
      assert.equal(await page.locator('text=Componenti (riferimento').count(), 0);
      assert.match(await page.locator('.imp-ultimo').innerText(), /mai/);
      await foto(page, `${schema}-impostazioni`);
    });

    await prova(etichetta('esporta: scarica mazzini-diet-AAAA-MM-GG.json e aggiorna "Ultimo backup"'), async () => {
      await page.evaluate(() => localStorage.setItem('md1:diario', JSON.stringify({ '2026-11-01': { tipo: 'ON' } })));
      await page.reload();
      await page.waitForSelector('h2:has-text("Backup")');
      const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Esporta' }).click()]);
      assert.match(download.suggestedFilename(), /^mazzini-diet-\d{4}-\d{2}-\d{2}\.json$/);
      await toastVisibile(page, 'Backup scaricato');
      assert.match(await page.locator('.imp-ultimo').innerText(), /oggi/);
      const ultimo = await leggiChiave(page, 'ultimoBackup');
      assert.ok(!Number.isNaN(Date.parse(ultimo)));
      const copia = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
      assert.equal(copia.schema, 4);
      assert.ok(!('ultimoBackup' in copia.dati));
    });

    await prova(etichetta('toast "Annulla": Azzera aggiustamento e poi Annulla ripristina'), async () => {
      await page.evaluate(() => localStorage.setItem('md1:impostazioni', JSON.stringify({ tema: 'auto', aggiustamentoKcal: 150, onboardingFatto: true })));
      await page.reload();
      await page.waitForSelector('h2:has-text("Backup")');
      await page.getByRole('button', { name: 'Azzera' }).click();
      await toastVisibile(page, 'Aggiustamento azzerato');
      assert.equal((await leggiChiave(page, 'impostazioni')).aggiustamentoKcal, 0);
      const annulla = page.locator('.md-toast__azione', { hasText: 'Annulla' });
      const box = await boxFerma(annulla);
      assert.ok(box.height >= 44, `altezza "Annulla" ${box.height}`);
      await annulla.click();
      assert.equal((await leggiChiave(page, 'impostazioni')).aggiustamentoKcal, 150);
      await page.evaluate(() => localStorage.setItem('md1:impostazioni', JSON.stringify({ tema: 'auto', onboardingFatto: true })));
    });

    await prova(etichetta('alimenti miei: aggiunta a mano, elenco, selezione in Oggi, eliminazione con Annulla'), async () => {
      await page.goto(base + '#/impostazioni');
      await page.waitForSelector('h2:has-text("I miei alimenti")');
      await page.getByRole('button', { name: 'Aggiungi un alimento' }).click();
      await page.waitForSelector('.md-foglio [aria-describedby="err-nome"]');
      await foto(page, `${schema}-alimento-editor`);
      await page.locator('.md-foglio').getByLabel('Nome', { exact: true }).fill('Yogurt di prova');
      await page.locator('.md-foglio').getByLabel('Energia (kcal)').fill('64');
      await page.locator('.md-foglio').getByLabel('Proteine (g)').fill('10,5');
      await page.locator('.md-foglio').getByLabel('Carboidrati (g)').fill('4');
      await page.locator('.md-foglio').getByLabel('Grassi (g)').fill('0,2');
      await page.locator('.md-foglio').getByLabel('Codice a barre').fill('123');
      await page.locator('.md-foglio').getByRole('button', { name: 'Salva' }).click();
      assert.match(await page.locator('#err-ean').innerText(), /8, 12, 13 o 14/);
      await page.locator('.md-foglio').getByLabel('Codice a barre').fill('');
      await page.locator('.md-foglio').getByRole('button', { name: 'Salva' }).click();
      await toastVisibile(page, 'aggiunto ai tuoi alimenti');
      const lista = await leggiChiave(page, 'alimentiUtente');
      assert.equal(lista.length, 1);
      assert.equal(lista[0].id, 'u-yogurt-di-prova');
      assert.equal(lista[0].per100.proteine, 10.5);
      assert.equal(lista[0].fonte, 'etichetta');
      await page.waitForSelector('.imp-alimento:has-text("Yogurt di prova")');
      await foto(page, `${schema}-alimenti-elenco`);
      // Il catalogo lo contiene: compare nel selettore degli extra di Oggi
      await page.goto(base + '#/oggi');
      await page.waitForSelector('[data-schermata="oggi"] h2');
      const nelCatalogo = await page.evaluate(async () => {
        const m = await import('./nucleo/dati.js');
        const c = await m.caricaCatalogo({ alimentiUtente: JSON.parse(localStorage.getItem('md1:alimentiUtente')) });
        return c.alimenti.has('u-yogurt-di-prova');
      });
      assert.equal(nelCatalogo, true);
      // Eliminazione e Annulla
      await page.goto(base + '#/impostazioni');
      await page.getByRole('button', { name: 'Elimina Yogurt di prova' }).click();
      await toastVisibile(page, 'eliminato');
      assert.equal((await leggiChiave(page, 'alimentiUtente')).length, 0);
      await page.locator('.md-toast__azione', { hasText: 'Annulla' }).last().click();
      assert.equal((await leggiChiave(page, 'alimentiUtente')).length, 1);
      // Usato nel diario: non si elimina
      await page.evaluate(() => localStorage.setItem('md1:diario', JSON.stringify({ '2026-11-01': { tipo: 'ON', extra: [{ id: 'e1', nome: 'x', voci: [{ alimentoId: 'u-yogurt-di-prova', grammi: 100 }] }] } })));
      await page.reload();
      await page.waitForSelector('.imp-alimento');
      await page.getByRole('button', { name: 'Elimina Yogurt di prova' }).click();
      await toastVisibile(page, 'Non posso eliminare');
      assert.equal((await leggiChiave(page, 'alimentiUtente')).length, 1);
    });

    await prova(etichetta('codice a barre: ricerca Open Food Facts (simulata), offline, non trovato'), async () => {
      await page.route('https://world.openfoodfacts.org/**', (r) => {
        const u = r.request().url();
        if (u.includes('8076800195057')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(PRODOTTO) });
        if (u.includes('96385074')) return r.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
        return r.abort('internetdisconnected');
      });
      await page.goto(base + '#/impostazioni');
      await page.getByRole('button', { name: 'Aggiungi un alimento' }).click();
      const f = page.locator('.md-foglio');
      await f.getByLabel('Codice a barre').fill('8076800195057');
      await f.getByRole('button', { name: 'Cerca' }).click();
      await f.locator('.md-avviso', { hasText: 'Origine: Open Food Facts' }).waitFor();
      assert.equal(await f.getByLabel('Energia (kcal)').inputValue(), '370');
      assert.match(await f.getByLabel('Nome', { exact: true }).inputValue(), /Barretta di prova \(Marca\)/);
      await foto(page, `${schema}-alimento-off`);
      await f.getByRole('button', { name: 'Salva' }).click();
      await toastVisibile(page, 'aggiunto');
      const salvato = (await leggiChiave(page, 'alimentiUtente')).find((a) => a.ean === '8076800195057');
      assert.equal(salvato.fonte, 'Open Food Facts');
      // non trovato
      await page.getByRole('button', { name: 'Aggiungi un alimento' }).click();
      await f.getByLabel('Codice a barre').fill('96385074');
      await f.getByRole('button', { name: 'Cerca' }).click();
      await f.locator('text=non trovato').first().waitFor();
      await f.getByRole('button', { name: 'Chiudi' }).click();
      // rete assente
      await page.getByRole('button', { name: 'Aggiungi un alimento' }).click();
      await f.getByLabel('Codice a barre').fill('5000159407236');
      await f.getByRole('button', { name: 'Cerca' }).click();
      await f.locator('text=a mano').first().waitFor();
      await f.getByRole('button', { name: 'Chiudi' }).click();
      await page.unroute('https://world.openfoodfacts.org/**');
    });

    await prova(etichetta('bersagli tattili ≥ 44 px (segmentati, chip, summary, spunta)'), async () => {
      await page.goto(base + '#/impostazioni');
      await page.waitForSelector('.md-seg__opt');
      await page.evaluate(() => {
        const c = document.createElement('div');
        c.id = 'prova-tocco';
        c.innerHTML = '<button class="md-chip">Chip</button><details><summary>Titolo</summary>x</details><button class="md-spunta" role="checkbox" aria-checked="false" aria-label="s"></button>';
        document.querySelector('main').append(c);
      });
      const dim = (b) => ({ w: Math.round(b.width), h: Math.round(b.height) });
      const misure = {
        seg: dim(await boxFerma(page.locator('.md-seg__opt'))),
        chip: dim(await boxFerma(page.locator('.md-chip'))),
        summary: dim(await boxFerma(page.locator('#prova-tocco summary'))),
        spuntaVisiva: dim(await boxFerma(page.locator('.md-spunta'))),
        areaTocco: await page.evaluate(() => { const area = getComputedStyle(document.querySelector('.md-spunta'), '::after'); return [area.top, area.left, area.right, area.bottom]; }),
      };
      assert.ok(misure.seg.h >= 44 && misure.seg.w >= 44, JSON.stringify(misure));
      assert.ok(misure.chip.h >= 44, JSON.stringify(misure));
      assert.ok(misure.summary.h >= 44, JSON.stringify(misure));
      assert.deepEqual(misure.areaTocco, ['-8px', '-8px', '-8px', '-8px']);
    });

    await prova(etichetta('foglio: pulsante Fine (opzione fine: true) e toast in alto sopra il foglio'), async () => {
      await page.goto(base + '#/impostazioni');
      await page.getByRole('button', { name: 'Aggiungi un alimento' }).click();
      await page.waitForSelector('.md-foglio');
      await page.evaluate(() => import('./nucleo/ui.js').then((u) => { u.toast('Prova in alto', { tipo: 'ok' }); u.apriFoglio({ titolo: 'Con Fine', contenuto: document.createTextNode('contenuto'), fine: true }); }));
      // il foglio e il toast entrano con animazioni: si misura solo quando sono fermi
      const fine = page.locator('.md-foglio', { hasText: 'Con Fine' }).getByRole('button', { name: 'Fine' });
      const b = await boxFerma(fine);
      const t = await boxFerma(page.locator('.md-toast', { hasText: 'Prova in alto' }));
      assert.ok(t.y < 120, `toast in alto, y=${t.y}`);
      assert.ok(b.y + b.height <= 844 && b.y > 500, `Fine in basso, y=${b.y}`);
      await foto(page, `${schema}-foglio-fine`);
      await fine.click();
      assert.equal(await page.locator('.md-foglio', { hasText: 'Con Fine' }).count(), 0);
    });

    await prova(etichetta('rinfresca conserva focus e details aperti'), async () => {
      await page.goto(base + '#/impostazioni');
      await page.waitForSelector('h2:has-text("Backup")');
      const esito = await page.evaluate(async () => {
        const { rinfresca, h } = await import('./nucleo/ui.js');
        const c = document.createElement('div');
        document.body.append(c);
        const disegna = () => c.replaceChildren(h('details', {}, h('summary', {}, 'A'), 'x'), h('button', { 'data-focus': 'b' }, 'Bottone'));
        disegna();
        c.querySelector('details').open = true;
        c.querySelector('button').focus();
        rinfresca(c, disegna);
        const r = { aperto: c.querySelector('details').open, focus: document.activeElement?.getAttribute('data-focus') };
        c.remove();
        return r;
      });
      assert.deepEqual(esito, { aperto: true, focus: 'b' });
    });

    await prova(etichetta('valore corrotto: messo da parte con avviso'), async () => {
      await page.evaluate(() => localStorage.setItem('md1:misure', '{rotto'));
      await page.reload();
      await toastVisibile(page, 'illeggibile');
      await page.goto(base + '#/progressi');
      await page.waitForSelector('[data-schermata="progressi"]');
      const chiavi = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('md1:_corrotto:misure')));
      assert.ok(chiavi.length >= 1, 'copia in _corrotto');
      assert.equal(await page.evaluate(() => localStorage.getItem('md1:misure')), null);
    });

    await prova(etichetta('cancellazione dei dati del sito: rilevata e segnalata, con copia interna'), async () => {
      const p2 = await context.newPage();
      mie.push(...osservaPagina(p2, `${schema}-p2`));
      await p2.goto(base + '#/impostazioni');
      await p2.evaluate(() => localStorage.setItem('md1:diario', JSON.stringify({ '2026-11-01': { tipo: 'ON' } })));
      await p2.reload();
      await p2.waitForSelector('h2:has-text("Backup")');
      // la copia interna (IndexedDB) deve già sapere che ci sono dati
      await p2.waitForFunction(() => new Promise((ok) => {
        const r = indexedDB.open('mazzini-diet-sicurezza', 1);
        r.onerror = () => ok(false);
        r.onsuccess = () => {
          const db = r.result;
          if (!db.objectStoreNames.contains('kv')) { db.close(); return ok(false); }
          const g = db.transaction('kv').objectStore('kv').get('sentinella');
          g.onsuccess = () => { db.close(); ok(g.result?.haDati === true); };
          g.onerror = () => { db.close(); ok(false); };
        };
      }), null, { polling: 150, timeout: 8000 });
      // il sistema cancella localStorage ma non IndexedDB
      await p2.evaluate(() => localStorage.clear());
      await p2.reload();
      await p2.getByText('I dati sembrano cancellati').first().waitFor({ timeout: 4000 });
      await foto(p2, `${schema}-perdita-dati`);
      const chiudiToast = p2.locator('.md-toast', { hasText: 'I dati sembrano cancellati' }).getByRole('button', { name: 'Chiudi' });
      const box = await boxFerma(chiudiToast);
      assert.ok(Math.round(box.width) >= 44 && Math.round(box.height) >= 44, `Chiudi ≥ 44 px (${box.width}×${box.height})`);
      await chiudiToast.click();
      assert.equal(await p2.locator('.md-toast', { hasText: 'I dati sembrano cancellati' }).count(), 0, 'toast chiuso');
      await p2.getByRole('button', { name: /Ripristina la copia interna/ }).click();
      await p2.locator('.md-foglio').getByRole('button', { name: 'Ripristina', exact: true }).click();
      await toastVisibile(p2, 'Copia ripristinata');
      assert.equal(Object.keys(await leggiChiave(p2, 'diario')).length, 1);
      await p2.close();
    });

    await page.evaluate(() => localStorage.clear());
    await context.close();
  }

  const falliti = esiti.filter((e) => !e.ok);
  for (const e of esiti) console.log(`${e.ok ? 'PASSA   ' : 'FALLISCE'} ${e.nome}${e.ok ? '' : ' — ' + e.dettaglio}`);
  const brutti = problemi.flat().filter((p) => !/clipboard|openfoodfacts/i.test(p.dettaglio));
  for (const p of brutti) console.log('  problema:', JSON.stringify(p));
  await browser.close();
  server.ferma();
  process.exit(falliti.length || brutti.length ? 1 : 0);
})();
