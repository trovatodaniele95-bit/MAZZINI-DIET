// Avvio dell'app (SPEC §2): impostazioni e tema → catalogo → store → header e tab bar → router → service worker.
import { SCHERMATE } from './registro.js';
import { analizzaRotta, naviga } from './router.js';
import { creaStore } from './store.js';
import { caricaCatalogo, creaCatalogo } from './dati.js';
import { oggiISO } from './date.js';
import * as ui from './ui.js';

const { h, icona } = ui;

export const IMPOSTAZIONI_PREDEFINITE = {
  tema: 'auto', dataInizioPiano: null, aggiustamentoKcal: 0, storicoAggiustamenti: [],
  fontiAttivita: ['fitbit', 'google'], schemaClaude: 'claude',
};

/* ---------- Tema ---------- */
function applicaTema(tema) {
  const radice = document.documentElement;
  if (tema === 'chiaro' || tema === 'scuro') radice.dataset.tema = tema; else delete radice.dataset.tema;
  const scuro = tema === 'scuro' || (tema !== 'chiaro' && matchMedia('(prefers-color-scheme: dark)').matches);
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) { meta = h('meta', { name: 'theme-color' }); document.head.append(meta); }
  meta.setAttribute('content', scuro ? '#0A0E14' : '#F4F6FA');
}

/* ---------- Avvio ---------- */
async function avvia() {
  const vista = document.getElementById('md-vista');
  const store = creaStore();
  const leggiImpostazioni = () => ({ ...IMPOSTAZIONI_PREDEFINITE, ...store.leggi('impostazioni', {}) });
  applicaTema(leggiImpostazioni().tema);
  store.ascolta('impostazioni', () => applicaTema(leggiImpostazioni().tema));
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => applicaTema(leggiImpostazioni().tema));

  vista.replaceChildren(h('div', { class: 'md-scheletro', 'aria-label': 'Caricamento' }));

  const catalogoVuoto = creaCatalogo({ alimenti: [], reparti: [], piano: null, menu: null, ricette: [] });
  let catalogo = null;
  let erroreCatalogo = null;
  const ricetteUtente = () => store.leggi('ricette-utente', { aggiunte: [], modificate: {}, nascoste: [] });
  try {
    catalogo = await caricaCatalogo({ ricetteUtente: ricetteUtente() });
  } catch (e) {
    erroreCatalogo = e;
    console.error(e);
  }
  // Le ricette dell'utente cambiano il catalogo: lo si ricostruisce dai dati grezzi.
  store.ascolta('ricette-utente', () => {
    if (catalogo?.grezzo) {
      const nuovo = creaCatalogo(catalogo.grezzo, ricetteUtente());
      Object.defineProperty(nuovo, 'grezzo', { value: catalogo.grezzo, enumerable: false });
      catalogo = nuovo;
    }
  });

  const stiliCaricati = new Set();
  const ctx = {
    get catalogo() { return catalogo ?? catalogoVuoto; },
    store,
    naviga,
    ui,
    caricaStile(url) {
      const href = new URL(url, location.href).href;
      if (stiliCaricati.has(href)) return;
      stiliCaricati.add(href);
      document.head.append(h('link', { rel: 'stylesheet', href }));
    },
    oggiISO: () => oggiISO(),
  };

  const titolo = document.getElementById('md-titolo');
  const tabbar = document.getElementById('md-tabbar');
  const header = document.getElementById('md-header-azioni');

  header.append(
    h('button', {
      class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': 'Chiedi a Claude',
      onClick: async () => {
        try { (await import('../claude/pulsante.js')).apri(ctx); } catch (e) { console.error(e); ui.toast('Non riesco ad aprire Claude', { tipo: 'errore' }); }
      },
    }, icona('claude')),
    h('a', { class: 'md-btn md-btn--fantasma md-btn--icona', href: '#/impostazioni', 'aria-label': 'Impostazioni', id: 'md-vai-impostazioni' }, icona('impostazioni')),
  );
  const voci = SCHERMATE.filter((s) => s.tab).map((s) =>
    h('a', { class: 'md-tabbar__voce', href: `#/${s.id}`, dataset: { schermata: s.id } }, icona(s.icona), h('span', {}, s.titolo)));
  tabbar.append(...voci);

  /* ---------- Router ---------- */
  let smonta = null;
  let numero = 0;

  async function mostra() {
    const rotta = analizzaRotta(location.hash);
    const sch = SCHERMATE.find((s) => s.id === rotta.schermata);
    const mio = ++numero;
    if (typeof smonta === 'function') { try { smonta(); } catch (e) { console.error(e); } }
    smonta = null;
    titolo.textContent = sch.titolo;
    document.title = `${sch.titolo} · Mazzini Diet`;
    for (const v of voci) {
      if (v.dataset.schermata === sch.id) v.setAttribute('aria-current', 'page'); else v.removeAttribute('aria-current');
    }
    const vaiImp = document.getElementById('md-vai-impostazioni');
    if (sch.id === 'impostazioni') vaiImp.setAttribute('aria-current', 'page'); else vaiImp.removeAttribute('aria-current');
    const contenitore = h('div', { class: 'md-schermata', dataset: { schermata: sch.id } });
    vista.replaceChildren(contenitore);
    window.scrollTo(0, 0);

    if (erroreCatalogo && sch.id !== 'impostazioni') {
      contenitore.append(
        h('h1', { class: 'md-vista__titolo' }, 'Dati mancanti'),
        ui.avviso('errore', `Non riesco a caricare i dati dell'app (${erroreCatalogo.message}). Controlla la connessione e riprova.`),
        h('p', {}, h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: () => location.reload() }, 'Riprova')),
      );
      return;
    }
    try {
      const modulo = await import(new URL(sch.modulo, import.meta.url).href);
      if (mio !== numero) return; // nel frattempo si è cambiata schermata
      if (modulo.titolo) titolo.textContent = modulo.titolo;
      const risultato = await modulo.monta(contenitore, ctx, rotta);
      if (mio !== numero) { if (typeof risultato === 'function') risultato(); return; }
      smonta = typeof risultato === 'function' ? risultato : null;
    } catch (e) {
      console.error(e);
      if (mio === numero) {
        contenitore.replaceChildren(ui.avviso('errore', `Questa schermata non si apre: ${e.message}`));
      }
    }
  }
  window.addEventListener('hashchange', mostra);
  await mostra();

  /* ---------- Service worker e archiviazione persistente ---------- */
  const locale = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if ('serviceWorker' in navigator && !locale) {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js');
      const avvisaAggiornamento = (sw) => ui.toast('Nuova versione disponibile', {
        durata: 0,
        azione: { etichetta: 'Aggiorna', onClick: () => sw.postMessage({ tipo: 'salta-attesa' }) },
      });
      if (reg.waiting && navigator.serviceWorker.controller) avvisaAggiornamento(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const nuovo = reg.installing;
        nuovo?.addEventListener('statechange', () => {
          if (nuovo.state === 'installed' && navigator.serviceWorker.controller) avvisaAggiornamento(nuovo);
        });
      });
      let ricaricato = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (ricaricato) return;
        ricaricato = true;
        location.reload();
      });
    } catch (e) {
      console.error('Service worker non registrato', e);
    }
  }
  try { await navigator.storage?.persist?.(); } catch { /* facoltativo */ }
}

avvia().catch((e) => {
  console.error(e);
  const vista = document.getElementById('md-vista');
  if (vista) vista.textContent = `Errore di avvio: ${e.message}`;
});
