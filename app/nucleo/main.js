// Avvio dell'app (SPEC §2): errori → store e migrazioni → tema → catalogo → header e tab bar → router → service worker.
import { SCHERMATE } from './registro.js';
import { analizzaRotta, naviga } from './router.js';
import { creaStore } from './store.js';
import { caricaCatalogo, creaCatalogo } from './dati.js';
import { oggiISO } from './date.js';
import { eseguiMigrazioni } from './migrazioni.js';
import { creaAnnullabile } from './annulla.js';
import { creaRegistroErrori } from './registro-errori.js';
import { depositoIDB, avviaSicurezza, copiaGiornaliera, segnaDati } from './sicurezza.js';
import * as ui from './ui.js';

const { h, icona } = ui;

export const IMPOSTAZIONI_PREDEFINITE = {
  tema: 'auto', dataInizioPiano: null, aggiustamentoKcal: 0, storicoAggiustamenti: [],
  fontiAttivita: ['fitbit', 'google'], schemaClaude: 'claude', onboardingFatto: false,
};

// Il registro degli errori parte per primo: cattura anche i problemi dell'avvio (F25).
const registroErrori = creaRegistroErrori();
registroErrori.installa();

/* ---------- Tema e dimensione del testo ---------- */
function applicaTema(tema) {
  const radice = document.documentElement;
  if (tema === 'chiaro' || tema === 'scuro') radice.dataset.tema = tema; else delete radice.dataset.tema;
  const scuro = tema === 'scuro' || (tema !== 'chiaro' && matchMedia('(prefers-color-scheme: dark)').matches);
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) { meta = h('meta', { name: 'theme-color' }); document.head.append(meta); }
  meta.setAttribute('content', scuro ? '#0A0E14' : '#F4F6FA');
}

/** Dynamic Type (U28): su iOS il testo segue le impostazioni di sistema, ma non oltre 24 px per non rompere le schermate. */
function limitaDimensioneTesto() {
  try {
    const px = parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (px > 24) document.documentElement.style.fontSize = '24px';
  } catch { /* facoltativo */ }
}

/** Segnaposto con la forma della schermata che sta per aprirsi (U29). */
function scheletro(rotta) {
  const blocchi = rotta.schermata === 'oggi' || rotta.schermata === 'benvenuto'
    ? [['riepilogo'], ['scheda'], ['scheda']]
    : [['scheda'], ['scheda']];
  return blocchi.map(([t]) => h('div', { class: `md-scheletro md-scheletro--${t}`, 'aria-hidden': 'true' }));
}

/* ---------- Avvio ---------- */
async function avvia() {
  const vista = document.getElementById('md-vista');
  const deposito = depositoIDB();

  const store = creaStore({
    alCorrotto: ({ chiave }) => {
      registroErrori.registra(`Dato illeggibile messo da parte: ${chiave}`, 'dati');
      ui.toast(`Il dato "${chiave}" era illeggibile: l'ho messo da parte. Se serve, importa un backup.`, { tipo: 'attenzione', durata: 0 });
    },
  });

  // Migrazioni prima di tutto il resto, con copia di sicurezza interna (F23).
  let migrazione = { stato: 'corrente', applicate: [] };
  try {
    migrazione = await eseguiMigrazioni(store, { copiaSicurezza: (snapshot) => deposito.set('pre-migrazione', snapshot) });
  } catch (e) {
    console.error(e);
  }

  const leggiImpostazioni = () => ({ ...IMPOSTAZIONI_PREDEFINITE, ...store.leggi('impostazioni', {}) });
  applicaTema(leggiImpostazioni().tema);
  limitaDimensioneTesto();
  store.ascolta('impostazioni', () => applicaTema(leggiImpostazioni().tema));
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => applicaTema(leggiImpostazioni().tema));

  // Sentinella e copia giornaliera: se i dati sono spariti dal dispositivo l'app lo dice (F22).
  const sicurezza = { deposito, perdita: false, copie: null };
  try {
    const esito = await avviaSicurezza(store, deposito, { oggi: oggiISO() });
    sicurezza.perdita = esito.perditaRilevata;
    sicurezza.copie = esito.copie;
  } catch (e) { console.error(e); }
  let segnati = false;
  store.ascolta('*', (_, chiave) => {
    if (segnati || !['diario', 'misure'].includes(chiave)) return;
    segnati = true;
    segnaDati(store, deposito).catch(() => {});
  });

  const sceltaRotta = analizzaRotta(location.hash);
  vista.replaceChildren(...scheletro(sceltaRotta));

  const catalogoVuoto = creaCatalogo({ alimenti: [], reparti: [], piano: null, menu: null, ricette: [] });
  let catalogo = null;
  let erroreCatalogo = null;
  const ricetteUtente = () => store.leggi('ricette-utente', { aggiunte: [], modificate: {}, nascoste: [] });
  const alimentiUtente = () => store.leggi('alimentiUtente', []);
  try {
    catalogo = await caricaCatalogo({ ricetteUtente: ricetteUtente(), alimentiUtente: alimentiUtente() });
  } catch (e) {
    erroreCatalogo = e;
    console.error(e);
  }
  // Ricette e alimenti dell'utente cambiano il catalogo: lo si ricostruisce dai dati grezzi.
  const ricostruisci = () => {
    if (!catalogo?.grezzo) return;
    const nuovo = creaCatalogo(catalogo.grezzo, ricetteUtente(), alimentiUtente());
    Object.defineProperty(nuovo, 'grezzo', { value: catalogo.grezzo, enumerable: false });
    catalogo = nuovo;
  };
  store.ascolta('ricette-utente', ricostruisci);
  store.ascolta('alimentiUtente', ricostruisci);

  const titolo = document.getElementById('md-titolo');
  const tabbar = document.getElementById('md-tabbar');
  const header = document.getElementById('md-header-azioni');
  let paginaIndietro = null;

  /** Il titolo nell'header: se la schermata ha il proprio h1, quello dell'header non è un'intestazione (U22). */
  function aggiornaRuoloTitolo() {
    const haH1 = !!vista.querySelector('h1');
    if (haH1) { titolo.setAttribute('role', 'presentation'); titolo.removeAttribute('aria-level'); }
    else { titolo.setAttribute('role', 'heading'); titolo.setAttribute('aria-level', '1'); }
  }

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
    /** Esegue un'azione sullo store e mostra il toast con "Annulla": ctx.annullabile(['diario'], () => …, 'Fatto'). */
    annullabile: creaAnnullabile(store, ui.toast),
    registroErrori,
    sicurezza,
    migrazione,
    /** Titolo della pagina e dell'header per le sotto-schermate (es. il nome di una ricetta). */
    impostaTitolo(testo) {
      titolo.textContent = testo;
      document.title = `${testo} · Mazzini Diet`;
    },
    /** Mostra "‹ etichetta" nell'header accanto al titolo (null per toglierlo). Si azzera a ogni cambio di schermata. */
    impostaIndietro(href, etichetta = 'Indietro') {
      paginaIndietro?.remove();
      paginaIndietro = null;
      if (!href) return;
      paginaIndietro = h('a', { class: 'md-btn md-btn--fantasma md-header__indietro', href, 'aria-label': etichetta }, icona('indietro'), h('span', {}, etichetta));
      titolo.before(paginaIndietro);
    },
  };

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

  if (migrazione.stato === 'piu-recente') {
    ui.toast('I dati sono stati salvati da una versione più recente dell\'app: aggiornala prima di modificarli.', { tipo: 'attenzione', durata: 0 });
  }
  if (sicurezza.perdita) {
    ui.toast('I dati sembrano cancellati da questo iPhone. Apri Impostazioni per ripristinare.', {
      tipo: 'attenzione', durata: 0, chiudibile: true, azione: { etichetta: 'Apri', onClick: () => naviga('impostazioni') },
    });
  }

  /* ---------- Router ---------- */
  let smonta = null;
  let numero = 0;

  /** Al primo avvio (nessun dato e benvenuto non fatto) la schermata Oggi cede il posto al benvenuto (U21). */
  function serveBenvenuto(rotta) {
    if (rotta.schermata !== 'oggi' || rotta.parametri.length) return false;
    if (leggiImpostazioni().onboardingFatto) return false;
    return store.chiaviDati().every((k) => k === 'impostazioni');
  }

  async function mostra() {
    let rotta = analizzaRotta(location.hash);
    if (serveBenvenuto(rotta)) {
      history.replaceState(null, '', '#/benvenuto');
      rotta = analizzaRotta('#/benvenuto');
    }
    const sch = SCHERMATE.find((s) => s.id === rotta.schermata);
    const mio = ++numero;
    if (typeof smonta === 'function') { try { smonta(); } catch (e) { console.error(e); } }
    smonta = null;
    ctx.impostaIndietro(null);
    titolo.textContent = sch.titolo;
    document.title = `${sch.titolo} · Mazzini Diet`;
    for (const v of voci) {
      if (v.dataset.schermata === sch.id) v.setAttribute('aria-current', 'page'); else v.removeAttribute('aria-current');
    }
    const vaiImp = document.getElementById('md-vai-impostazioni');
    if (sch.id === 'impostazioni') vaiImp.setAttribute('aria-current', 'page'); else vaiImp.removeAttribute('aria-current');
    const contenitore = h('div', { class: 'md-schermata', dataset: { schermata: sch.id } }, scheletro(rotta));
    vista.replaceChildren(contenitore);
    window.scrollTo(0, 0);

    if (erroreCatalogo && sch.id !== 'impostazioni') {
      contenitore.replaceChildren(
        h('h1', { class: 'md-vista__titolo' }, 'Dati mancanti'),
        ui.avviso('errore', `Non riesco a caricare i dati dell'app (${erroreCatalogo.message}). Controlla la connessione e riprova.`),
        h('p', {}, h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: () => location.reload() }, 'Riprova')),
      );
      aggiornaRuoloTitolo();
      return;
    }
    try {
      const modulo = await import(new URL(sch.modulo, import.meta.url).href);
      if (mio !== numero) return; // nel frattempo si è cambiata schermata
      if (modulo.titolo) titolo.textContent = modulo.titolo;
      contenitore.replaceChildren();
      const risultato = await modulo.monta(contenitore, ctx, rotta);
      if (mio !== numero) { if (typeof risultato === 'function') risultato(); return; }
      smonta = typeof risultato === 'function' ? risultato : null;
    } catch (e) {
      console.error(e);
      if (mio === numero) {
        contenitore.replaceChildren(ui.avviso('errore', `Questa schermata non si apre: ${e.message}`));
      }
    }
    if (mio === numero) {
      aggiornaRuoloTitolo();
      setTimeout(aggiornaRuoloTitolo, 400);
      // Il focus passa al contenuto: VoiceOver riparte dall'inizio della nuova schermata, non dalla tab bar (U23).
      if (!vista.contains(document.activeElement)) vista.focus({ preventScroll: true });
    }
  }
  window.addEventListener('hashchange', mostra);
  await mostra();

  // Copia di sicurezza interna, al massimo una volta al giorno (F22). Non blocca nulla.
  copiaGiornaliera(store, deposito, oggiISO()).catch(() => {});

  /* ---------- Service worker e archiviazione persistente ---------- */
  const locale = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if ('serviceWorker' in navigator && !locale) {
    try {
      // Ricarica su controllerchange solo se la pagina era già controllata: è l'aggiornamento chiesto con "Aggiorna".
      // Alla prima installazione (clients.claim) niente ricarica, per non perdere ciò che l'utente sta compilando.
      const avevaController = !!navigator.serviceWorker.controller;
      const reg = await navigator.serviceWorker.register('./sw.js');
      const avvisaAggiornamento = (sw) => ui.toast('Nuova versione disponibile', {
        durata: 0,
        azione: { etichetta: 'Aggiorna', onClick: () => sw.postMessage({ tipo: 'salta-attesa' }) },
      });
      if (reg?.waiting && navigator.serviceWorker.controller) avvisaAggiornamento(reg.waiting);
      reg?.addEventListener('updatefound', () => {
        const nuovo = reg.installing;
        nuovo?.addEventListener('statechange', () => {
          if (nuovo.state === 'installed' && navigator.serviceWorker.controller) avvisaAggiornamento(nuovo);
        });
      });
      let ricaricato = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (ricaricato || !avevaController) return;
        ricaricato = true;
        location.reload();
      });
    } catch (e) {
      console.error('Service worker non registrato', e);
    }
  }
  try { await navigator.storage?.persist?.(); } catch { /* facoltativo */ }
}

/** Schermata di errore di avvio (F25): riprova, esporta i dati grezzi, copia il registro errori. */
function schermataErroreAvvio(e) {
  const vista = document.getElementById('md-vista');
  if (!vista) return;
  const esporta = () => {
    try {
      const testo = JSON.stringify(creaStore().esporta(), null, 2);
      const url = URL.createObjectURL(new Blob([testo], { type: 'application/json' }));
      const a = h('a', { href: url, download: `mazzini-diet-${oggiISO()}.json` });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) { alert(`Esportazione non riuscita: ${err.message}`); }
  };
  const copia = async () => {
    try { await navigator.clipboard.writeText(registroErrori.testo(`Errore di avvio: ${e.message}`)); } catch { alert(registroErrori.testo()); }
  };
  vista.replaceChildren(h('div', { class: 'md-pila' },
    h('h1', {}, 'L\'app non è partita'),
    h('p', {}, `Errore di avvio: ${e.message}`),
    h('p', { class: 'md-secondario' }, 'I tuoi dati sono ancora su questo iPhone. Puoi riprovare oppure esportarli prima di fare altro.'),
    h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: () => location.reload() }, 'Riprova'),
    h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: esporta }, 'Esporta dati'),
    h('button', { class: 'md-btn md-btn--fantasma md-btn--blocco', type: 'button', onClick: copia }, 'Copia il registro errori'),
  ));
}

avvia().catch((e) => {
  console.error(e);
  schermataErroreAvvio(e);
});
