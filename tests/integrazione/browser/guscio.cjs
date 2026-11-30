// Pacchetto P1 della revisione di design: barra schede (C1, C2), navigazione (A2, A7, A19).
// NON fa parte di `npm test`. Uso (dalla radice): node tests/integrazione/browser/guscio.cjs [cartella-screenshot]
// Esce con 1 se una verifica fallisce. Gli screenshot (facoltativi) vanno in una cartella FUORI dal repository.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { opzioniIphone, avviaServer, osservaPagina } = require('./aiuti-browser.cjs');

const CARTELLA = process.argv[2] ?? null;
if (CARTELLA) fs.mkdirSync(CARTELLA, { recursive: true });
const RICETTA = 'primi-pasta-zucchine-gamberi';

(async () => {
  const server = await avviaServer();
  const base = server.base;
  const browser = await chromium.launch();
  const falliti = [];
  const verifica = (ok, msg) => { if (!ok) falliti.push(msg); };
  const problemiPagina = [];

  for (const schema of ['light', 'dark']) {
    const context = await browser.newContext(opzioniIphone({ colorScheme: schema, deviceScaleFactor: 1 }));
    const page = await context.newPage();
    problemiPagina.push(osservaPagina(page, schema));
    const foto = async (nome) => { if (CARTELLA) await page.screenshot({ path: path.join(CARTELLA, `guscio-${schema}-${nome}.png`) }); };
    const apri = async (hash) => {
      await page.goto(base + hash);
      await page.waitForSelector('#md-vista > .md-schermata *', { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(400);
    };
    const hashAttuale = () => new URL(page.url()).hash;

    await page.goto(base);
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('md1:impostazioni', JSON.stringify({ onboardingFatto: true })); });

    /* C2: scheda attiva con icona piena ed etichetta in grassetto */
    await apri('#/oggi');
    const attiva = await page.evaluate(() => {
      const v = document.querySelector('.md-tabbar__voce[aria-current="page"]');
      const vis = (e) => getComputedStyle(e).display !== 'none';
      return { id: v.dataset.schermata, peso: getComputedStyle(v.querySelector('span')).fontWeight, linea: vis(v.querySelector('.md-icona--linea')), piena: vis(v.querySelector('.md-icona--piena')),
        altre: [...document.querySelectorAll('.md-tabbar__voce:not([aria-current])')].map((a) => ({ peso: getComputedStyle(a.querySelector('span')).fontWeight, piena: vis(a.querySelector('.md-icona--piena')) })) };
    });
    verifica(attiva.id === 'oggi' && attiva.peso === '700' && !attiva.linea && attiva.piena, `${schema} C2: scheda attiva ${JSON.stringify(attiva)}`);
    verifica(attiva.altre.every((a) => a.peso === '600' && !a.piena), `${schema} C2: schede inattive ${JSON.stringify(attiva.altre)}`);
    const etichette = await page.$$eval('.md-tabbar__voce span', (els) => els.map((e) => e.textContent));
    verifica(etichette.join() === 'Oggi,Piatto,Ricette,Spesa,Progressi', `${schema} A3: etichette ${etichette}`);
    await foto('oggi-normale');

    /* C1: testo a 34 px (200 %): etichette a 11 px, nessuna sovrapposizione, nessuno scorrimento orizzontale */
    for (const hash of ['#/oggi', '#/costruttore', '#/ricette', '#/progressi']) {
      await apri(hash);
      await page.evaluate(() => { document.documentElement.style.fontSize = '34px'; });
      await page.waitForTimeout(250);
      const r = await page.evaluate(() => {
        const voci = [...document.querySelectorAll('.md-tabbar__voce')];
        const rect = voci.map((v) => v.getBoundingClientRect());
        const testi = voci.map((v) => { const s = v.querySelector('span'); const b = s.getBoundingClientRect(); const c = v.getBoundingClientRect(); return { px: getComputedStyle(s).fontSize, dentro: b.left >= c.left - 1 && b.right <= c.right + 1 }; });
        const sovr = rect.some((a, i) => rect.slice(i + 1).some((b) => a.right > b.left + 1));
        return { testi, sovr, largo: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      });
      verifica(r.testi.every((t) => t.px === '11px' && t.dentro), `${schema} C1 ${hash}: etichette ${JSON.stringify(r.testi)}`);
      verifica(!r.sovr, `${schema} C1 ${hash}: schede sovrapposte`);
      verifica(r.largo <= 0, `${schema} C1 ${hash}: scorrimento orizzontale +${r.largo}px (la Spesa resta a P4)`);
      if (hash === '#/oggi' || hash === '#/costruttore') await foto(`testo-grande-${hash.slice(2)}`);
      await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    }

    /* A2: Importa da Salute → Indietro "Progressi" e scheda Progressi attiva */
    await apri('#/progressi');
    await apri('#/importa');
    const imp = await page.evaluate(() => ({
      indietro: document.querySelector('.md-header__indietro')?.getAttribute('aria-label'),
      scheda: document.querySelector('.md-tabbar__voce[aria-current="page"]')?.dataset.schermata,
    }));
    verifica(imp.indietro === 'Progressi' && imp.scheda === 'progressi', `${schema} A2 importa: ${JSON.stringify(imp)}`);
    await foto('importa');
    await page.click('.md-header__indietro');
    await page.waitForTimeout(300);
    verifica(hashAttuale() === '#/progressi', `${schema} A2 importa: Indietro porta a ${page.url()}`);

    /* A2: Impostazioni → Indietro con la storia; aperta direttamente porta a Oggi */
    await apri('#/ricette');
    await page.click('#md-vai-impostazioni');
    await page.waitForTimeout(400);
    const imp2 = await page.evaluate(() => ({ indietro: !!document.querySelector('.md-header__indietro'), scheda: document.querySelector('.md-tabbar__voce[aria-current="page"]')?.dataset.schermata ?? null }));
    verifica(imp2.indietro && imp2.scheda === null, `${schema} A2 impostazioni: ${JSON.stringify(imp2)}`);
    await foto('impostazioni');
    await page.click('.md-header__indietro');
    await page.waitForTimeout(400);
    verifica(hashAttuale() === '#/ricette', `${schema} A2 impostazioni: Indietro porta a ${page.url()}`);
    await apri('#/impostazioni');
    await page.click('.md-header__indietro');
    await page.waitForTimeout(400);
    verifica(hashAttuale() === '#/oggi', `${schema} A2 impostazioni (apertura diretta): Indietro porta a ${page.url()}`);

    /* A2: scorrimento dal bordo sinistro (eventi touch sintetici) */
    const swipe = (x0, x1, y1 = 400) => page.evaluate(([a, b, y]) => {
      const mk = (tipo, x) => { const t = new Touch({ identifier: 1, target: document.body, clientX: x, clientY: y }); return new TouchEvent(tipo, { touches: tipo === 'touchend' ? [] : [t], changedTouches: [t], bubbles: true }); };
      document.dispatchEvent(mk('touchstart', a));
      document.dispatchEvent(mk('touchend', b));
    }, [x0, x1, y1]);
    await apri('#/importa');
    await swipe(120, 260);
    await page.waitForTimeout(300);
    verifica(hashAttuale() === '#/importa', `${schema} A2 gesto: non deve partire fuori dal bordo`);
    await swipe(5, 40);
    await page.waitForTimeout(300);
    verifica(hashAttuale() === '#/importa', `${schema} A2 gesto: troppo corto`);
    await swipe(5, 130);
    await page.waitForTimeout(400);
    verifica(hashAttuale() === '#/progressi', `${schema} A2 gesto: da Importa va a ${page.url()}`);
    await swipe(5, 130);
    await page.waitForTimeout(300);
    verifica(hashAttuale() === '#/progressi', `${schema} A2 gesto: sulla radice di una scheda non fa nulla`);

    /* A7 / A19: ricordare rotta e scorrimento; la scheda attiva torna alla radice o in cima */
    await apri(`#/ricette/${RICETTA}`);
    await page.evaluate(() => { document.body.style.minHeight = '3000px'; window.scrollTo(0, 300); });
    await page.waitForTimeout(250);
    await page.tap('.md-tabbar__voce[data-schermata="oggi"]');
    await page.waitForTimeout(500);
    const hrefRicette = await page.getAttribute('.md-tabbar__voce[data-schermata="ricette"]', 'href');
    verifica(hrefRicette === `#/ricette/${RICETTA}`, `${schema} A7: href della scheda Ricette = ${hrefRicette}`);
    await page.evaluate(() => { document.body.style.minHeight = '3000px'; });
    await page.tap('.md-tabbar__voce[data-schermata="ricette"]');
    await page.waitForTimeout(100);
    await page.evaluate(() => { document.body.style.minHeight = '3000px'; });
    await page.waitForTimeout(700);
    const dopo = await page.evaluate(() => ({ hash: location.hash, y: Math.round(scrollY) }));
    verifica(dopo.hash === `#/ricette/${RICETTA}`, `${schema} A7: ritorno a ${dopo.hash}`);
    verifica(dopo.y > 100, `${schema} A7: scorrimento ripristinato (${dopo.y})`);
    await page.tap('.md-tabbar__voce[data-schermata="ricette"]');
    await page.waitForTimeout(500);
    verifica(hashAttuale() === '#/ricette', `${schema} A19: scheda attiva in sotto-schermata → ${page.url()}`);
    await page.evaluate(() => { document.body.style.minHeight = '3000px'; window.scrollTo(0, 400); });
    await page.waitForTimeout(200);
    await page.tap('.md-tabbar__voce[data-schermata="ricette"]');
    await page.waitForTimeout(1000);
    const y0 = await page.evaluate(() => Math.round(scrollY));
    verifica(y0 === 0, `${schema} A19: scheda attiva alla radice, scorrimento ${y0}`);
    await apri('#/oggi');
    await page.evaluate(() => { document.body.style.minHeight = '3000px'; window.scrollTo(0, 300); });
    await page.waitForTimeout(250);
    await page.evaluate(() => { location.hash = '#/spesa'; });
    await page.waitForTimeout(400);
    await page.evaluate(() => { location.hash = '#/oggi'; });
    await page.waitForTimeout(500);
    verifica(await page.evaluate(() => Math.round(scrollY)) === 0, `${schema} A7: navigazione non da scheda riparte in cima`);

    await context.close();
  }

  await browser.close();
  server.ferma();
  const tutti = problemiPagina.flat();
  for (const p of tutti) console.log(`  [${p.dove}] ${p.tipo}: ${p.dettaglio}`);
  for (const f of falliti) console.log(`FALLITO: ${f}`);
  console.log(`Guscio P1: ${falliti.length} verifiche fallite, ${tutti.length} problemi di pagina`);
  process.exit(falliti.length || tutti.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
