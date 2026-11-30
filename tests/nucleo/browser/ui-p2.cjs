// Prova del pacchetto Design P2 (token e componenti condivisi) in Chromium che emula un iPhone (390×844), tema chiaro e scuro.
// NON fa parte di `npm test`. Uso (dalla radice del repository):
//   MD_PORTA=8123 node tests/nucleo/browser/ui-p2.cjs [cartella-screenshot]
// Controlla: toast (durata minima, pausa al tocco, icona per tipo, superficie nel tema scuro, larghezze uguali), fogli (una sola
// chiusura esplicita, daSalvare, testata con Annulla/azione, maniglia), conferma (titolo, niente ✕, nessun pulsante con il focus),
// barraMacro con lo stato in parole, controlli disattivati a .55, etichette non in maiuscolo, nessun bagliore.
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
const foto = async (page, nome) => { if (CARTELLA) await page.waitForTimeout(400); if (CARTELLA) await page.screenshot({ path: path.join(CARTELLA, `${nome}.png`) }); };

(async () => {
  const server = process.env.MD_BASE ? { base: process.env.MD_BASE, ferma() {} } : await avviaServer();
  const base = server.base;
  const browser = await chromium.launch();
  for (const schema of ['light', 'dark']) {
    const ctx = await browser.newContext(opzioniIphone({ colorScheme: schema, serviceWorkers: 'block' }));
    const page = await ctx.newPage();
    const problemi = osservaPagina(page, schema);
    const etichetta = (t) => `[${schema}] ${t}`;
    await page.goto(base + '#/oggi');
    await page.waitForSelector('.md-tabbar');

    await prova(etichetta('toast: durata minima 5 s (10 s con azione), pausa al tocco, icona per tipo'), async () => {
      const r = await page.evaluate(async () => { const u = await import('./nucleo/ui.js');
        const ritardi = []; const cancellati = [];
        const st = window.setTimeout, ct = window.clearTimeout;
        window.setTimeout = (f, ms) => { const id = st(f, ms); ritardi.push([id, ms]); return id; };
        window.clearTimeout = (id) => { cancellati.push(id); return ct(id); };
        const t1 = u.toast('uno', { tipo: 'ok' }); const el1 = [...document.querySelectorAll('.md-toast')].pop();
        const t2 = u.toast('due', { tipo: 'errore', durata: 1000 });
        const t3 = u.toastAnnulla('tre', () => {});
        const t4 = u.toast('quattro', { durata: 0, tipo: 'attenzione' });
        const els = [...document.querySelectorAll('.md-toast')];
        const idUno = ritardi[0][0];
        el1.dispatchEvent(new Event('pointerenter'));
        const pausa = cancellati.includes(idUno);
        window.setTimeout = st; window.clearTimeout = ct;
        const icone = els.map((e) => !!e.querySelector('svg.md-toast__icona'));
        return { ritardi: ritardi.map((x) => x[1]), pausa, icone, n: els.length };
      });
      assert.equal(r.ritardi[0], 5000);
      assert.equal(r.ritardi[1], 5000, 'durata esplicita 1000 portata a 5000');
      assert.equal(r.ritardi[2], 10000, 'con Annulla 10 s');
      assert.equal(r.ritardi.length, 3, 'durata 0: nessun timer');
      assert.equal(r.pausa, true, 'il timer si ferma al tocco');
      assert.ok(r.icone.every(Boolean), 'ogni toast ha la sua icona');
    });

    await prova(etichetta('toast: larghezze uguali, superficie e icone a colori per tipo'), async () => {
      await page.evaluate(() => document.querySelectorAll('.md-toast').forEach((e) => e.remove()));
      await page.evaluate(async () => { const u = await import('./nucleo/ui.js');u.toast('Pasto segnato come mangiato', { tipo: 'ok' }); u.toast('Impossibile salvare: spazio esaurito sul dispositivo', { tipo: 'errore' }); u.toast('Mancano 52 kcal', { tipo: 'attenzione' });});
      const dati = await page.evaluate(() => [...document.querySelectorAll('.md-toast')].map((e) => ({ w: Math.round(e.getBoundingClientRect().width), bg: getComputedStyle(e).backgroundColor, col: getComputedStyle(e).color })));
      assert.equal(new Set(dati.map((d) => d.w)).size, 1, `larghezze uguali: ${JSON.stringify(dati.map((d) => d.w))}`);
      const sfondoToast = dati[0].bg;
      if (schema === 'dark') assert.equal(sfondoToast, 'rgb(36, 53, 38)', 'tema scuro: superficie-2, non la superficie chiara');
      else assert.equal(sfondoToast, 'rgb(14, 26, 10)');
      await foto(page, `${schema}-toast`);
      await page.evaluate(() => document.querySelectorAll('.md-toast').forEach((e) => e.remove()));
    });

    await prova(etichetta('foglio informativo: solo ✕, niente "Fine", maniglia con bordo forte'), async () => {
      await page.evaluate(async () => { const u = await import('./nucleo/ui.js');u.apriFoglio({ titolo: 'Informazioni', contenuto: document.createTextNode('Testo del foglio') });});
      const f = page.locator('.md-foglio', { hasText: 'Informazioni' });
      assert.equal(await f.getByRole('button', { name: 'Chiudi' }).count(), 1);
      assert.equal(await f.getByRole('button', { name: 'Fine' }).count(), 0);
      const mani = await f.locator('.md-foglio__maniglia').evaluate((e) => getComputedStyle(e).backgroundColor);
      assert.equal(mani, schema === 'dark' ? 'rgb(127, 164, 90)' : 'rgb(106, 138, 64)');
      await foto(page, `${schema}-foglio-informativo`);
      await f.getByRole('button', { name: 'Chiudi' }).click();
      assert.equal(await page.locator('.md-foglio').count(), 0);
    });

    await prova(etichetta('foglio con azione e daSalvare: Annulla/Salva in testata, conferma prima di perdere le modifiche'), async () => {
      await page.evaluate(async () => { const u = await import('./nucleo/ui.js');
        window.__sporco = false; window.__salvato = 0;
        const campo = document.createElement('input'); campo.className = 'md-campo'; campo.setAttribute('aria-label', 'Nome'); campo.oninput = () => { window.__sporco = true; };
        u.apriFoglio({ titolo: 'Nuovo', contenuto: campo, daSalvare: () => window.__sporco, azione: { etichetta: 'Salva', onClick: ({ chiudi }) => { window.__salvato++; chiudi(); } } });
      });
      const f = page.locator('.md-foglio', { hasText: 'Nuovo' });
      assert.equal(await f.getByRole('button', { name: 'Chiudi' }).count(), 0, 'niente ✕ con la testata Annulla/Salva');
      await foto(page, `${schema}-foglio-azione`);
      // senza modifiche: Esc chiude subito
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('.md-foglio').count(), 0);
      // con modifiche: Esc, sfondo e Annulla chiedono conferma
      await page.evaluate(async () => { const u = await import('./nucleo/ui.js');
        window.__sporco = true;
        const campo = document.createElement('input'); campo.className = 'md-campo'; campo.setAttribute('aria-label', 'Nome');
        u.apriFoglio({ titolo: 'Nuovo', contenuto: campo, daSalvare: () => window.__sporco, azione: { etichetta: 'Salva', onClick: ({ chiudi }) => chiudi() } });
      });
      await page.keyboard.press('Escape');
      const dlg = page.getByRole('alertdialog');
      await dlg.waitFor();
      assert.match(await dlg.innerText(), /Eliminare le modifiche\?/);
      await foto(page, `${schema}-conferma-modifiche`);
      await dlg.getByRole('button', { name: 'Continua a modificare' }).click();
      assert.equal(await page.locator('.md-foglio', { hasText: 'Nuovo' }).count(), 1, 'il foglio resta aperto');
      await page.mouse.click(195, 30); // sfondo sopra il foglio
      await page.getByRole('alertdialog').waitFor();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Elimina modifiche' }).click();
      await page.waitForFunction(() => document.querySelectorAll('.md-foglio').length === 0);
    });

    await prova(etichetta('conferma: titolo come domanda, nessuna ✕, nessun pulsante con il focus'), async () => {
      await page.evaluate(() => { window.__esito = null; import('./nucleo/ui.js').then((u) => u.conferma('Non si può annullare.', { titolo: 'Eliminare la ricetta?', ok: 'Elimina', pericolo: true }).then((v) => { window.__esito = v; })); });
      const dlg = page.getByRole('alertdialog');
      await dlg.waitFor();
      // attesa su condizione: il focus iniziale è assegnato dopo l'apertura, quindi aspetta che stia dentro la finestra
      await page.waitForFunction(() => { const d = document.querySelector('[role="alertdialog"]'); return !!d && d.contains(document.activeElement); });
      assert.equal(await dlg.getByRole('heading', { name: 'Eliminare la ricetta?' }).count(), 1);
      assert.equal(await dlg.getByRole('button', { name: 'Chiudi' }).count(), 0);
      const focoSuPulsante = await page.evaluate(() => document.activeElement?.tagName === 'BUTTON');
      const focoDentro = await dlg.evaluate((d) => d.contains(document.activeElement));
      assert.equal(focoSuPulsante, false, 'il focus non è su un pulsante');
      assert.equal(focoDentro, true, 'il focus sta dentro la finestra di conferma');
      await foto(page, `${schema}-conferma`);
      await dlg.getByRole('button', { name: 'Annulla' }).click();
      await page.waitForFunction(() => window.__esito === false);
    });

    await prova(etichetta('barraMacro: stato in parole e nell\'aria-label'), async () => {
      const r = await page.evaluate(async () => { const u = await import('./nucleo/ui.js');
        const mk = (o) => u.barraMacro({ etichetta: 'X', ...o });
        const a = mk({ valore: 100, min: 170, max: 190 }), b = mk({ valore: 180, min: 170, max: 190 }), c = mk({ valore: 82, max: 70 }), d = mk({ valore: 28, min: 35 });
        const e = mk({ valore: 5, stato: false });
        return [a, b, c, d, e].map((x) => [x.getAttribute('aria-label'), x.querySelector('.md-barra__stato')?.textContent ?? null]);
      });
      assert.match(r[0][0], /, sotto$/); assert.equal(r[0][1], ' · sotto');
      assert.match(r[1][0], /, nel piano$/);
      assert.match(r[2][0], /, oltre$/);
      assert.match(r[3][0], /, sotto$/);
      assert.equal(r[4][1], null);
    });

    await prova(etichetta('COLORE_STATO: sotto grigio, ok verde, sopra arancione'), async () => {
      const m = await page.evaluate(async () => { const u = await import('./nucleo/ui.js');return u.COLORE_STATO;});
      assert.deepEqual(m, { sotto: 'var(--md-testo-2)', ok: 'var(--md-ok)', sopra: 'var(--md-attenzione)' });
    });

    await prova(etichetta('stile: disattivati a .55, etichette non in maiuscolo, card attiva senza bagliore, cifre in SF Pro Rounded'), async () => {
      const r = await page.evaluate(() => {
        const mk = (html) => { const d = document.createElement('div'); d.innerHTML = html; document.body.append(d); return d; };
        const d = mk('<button class="md-btn md-btn--primario" disabled>Azzera</button><input class="md-campo" disabled><span class="md-etichetta">Giorni e pasti</span><div class="md-card md-card--attiva">x</div><span class="md-grammi__campo">1</span>');
        const cs = (s) => getComputedStyle(d.querySelector(s));
        const out = {
          opBtn: cs('button').opacity, opCampo: cs('input').opacity, trasf: cs('.md-etichetta').textTransform, spaz: cs('.md-etichetta').letterSpacing,
          ombra: cs('.md-card--attiva').boxShadow, ombraToken: getComputedStyle(document.documentElement).getPropertyValue('--md-bagliore').trim(),
          fontNum: getComputedStyle(document.documentElement).getPropertyValue('--md-font-num').trim(),
        };
        d.remove();
        return out;
      });
      assert.equal(r.opBtn, '0.55'); assert.equal(r.opCampo, '0.55');
      assert.equal(r.trasf, 'none'); assert.ok(r.spaz === 'normal' || r.spaz === '0px');
      assert.equal(r.ombraToken, 'none');
      assert.ok(!/0 0 18px/.test(r.ombra), `senza bagliore: ${r.ombra}`);
      assert.ok(r.fontNum.includes('ui-rounded'), `--md-font-num = SF Pro Rounded: ${r.fontNum}`);
    });

    await prova(etichetta('nessun errore di console né richiesta fallita'), async () => {
      const veri = problemi.filter((p) => !/favicon/i.test(p.dettaglio));
      assert.deepEqual(veri, []);
    });
    await ctx.close();
  }
  await browser.close();
  server.ferma();
  let ko = 0;
  for (const e of esiti) { console.log(`${e.ok ? 'PASSA   ' : 'FALLISCE'} ${e.nome}${e.ok ? '' : ' — ' + e.dettaglio}`); if (!e.ok) ko++; }
  console.log(`\n${esiti.length - ko}/${esiti.length} prove superate`);
  process.exit(ko ? 1 : 0);
})();
