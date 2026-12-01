// Avvio dell'app (SPEC §2): errori → store e migrazioni → meta tema → catalogo → header e tab bar → router → service worker.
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
// A12: nessuna impostazione di aspetto nell'app, il tema segue il sistema (prefers-color-scheme in token.css).
// In index.html ci sono due meta theme-color con `media`: decide il sistema. Questa funzione serve solo se ne manca uno.
function applicaTema() {
  if (document.querySelector('meta[name="theme-color"]')) return;
  const scuro = matchMedia('(prefers-color-scheme: dark)').matches;
  document.head.append(h('meta', { name: 'theme-color', content: scuro ? '#06130A' : '#F8FFEC' }));
}

/** Dynamic Type (U28, C1): su iOS il testo segue le impostazioni di sistema, fino a 34 px (200 % della dimensione predefinita di 17 px). */
const LIMITE_TESTO_PX = 34;
function limitaDimensioneTesto() {
  const radice = document.documentElement;
  const segna = () => {
    // Oltre ~141 % (24 px) l'intestazione non ha spazio per l'etichetta di Indietro (vedi base.css).
    radice.classList.toggle('md-testo-grande', parseFloat(getComputedStyle(radice).fontSize) >= 24);
  };
  try {
    const px = parseFloat(getComputedStyle(radice).fontSize);
    if (px > LIMITE_TESTO_PX) radice.style.fontSize = `${LIMITE_TESTO_PX}px`;
    segna();
    // Se la dimensione cambia dopo l'avvio (prove, strumenti per sviluppatori) la classe si riallinea.
    new MutationObserver(segna).observe(radice, { attributes: true, attributeFilter: ['style'] });
  } catch { /* facoltativo */ }
}

/**
 * Campo di colore (.md-aurora, index.html): si muove lentissimo (solo transform, via CSS) al massimo 20 s dopo l'apertura o il ritorno
 * in primo piano, poi resta fermo; fermo anche con «Riduci movimento» e mentre la pagina è in secondo piano.
 * Barra in alto: html.md-scorso (vetro e titolo) compare appena la pagina scorre.
 */
const DURATA_CAMPO_MS = 20000;
function animaCampoEBarra() {
  const radice = document.documentElement;
  let timer = null;
  const ferma = () => { clearTimeout(timer); radice.classList.remove('md-aurora-viva'); };
  const avvia = () => {
    ferma();
    if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    radice.classList.add('md-aurora-viva');
    timer = setTimeout(ferma, DURATA_CAMPO_MS);
  };
  document.addEventListener('visibilitychange', () => (document.hidden ? ferma() : avvia()));
  avvia();
  const segna = () => radice.classList.toggle('md-scorso', window.scrollY > 4);
  window.addEventListener('scroll', segna, { passive: true });
  segna();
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
  applicaTema();
  limitaDimensioneTesto();
  animaCampoEBarra();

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
  let passiNavigazione = 0; // cambi di rotta dall'avvio: se zero, history.back() non ha dove tornare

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
      document.title = `${testo} · Diet`;
    },
    /** Mostra "‹ etichetta" nell'header accanto al titolo (null per toglierlo). Si azzera a ogni cambio di schermata. */
    impostaIndietro(href, etichetta = 'Indietro', { storia = false } = {}) {
      paginaIndietro?.remove();
      paginaIndietro = null;
      if (!href) return;
      paginaIndietro = h('a', {
        class: 'md-btn md-btn--fantasma md-header__indietro', href, 'aria-label': etichetta,
        // `storia`: si torna a dove si era (history.back); se l'app è stata aperta direttamente qui, si va a `href`.
        onClick: storia ? (e) => { e.preventDefault(); if (passiNavigazione > 0) history.back(); else naviga(href); } : undefined,
      }, icona('indietro'), h('span', {}, etichetta));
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
  // A7 / A19: ogni sezione ricorda l'ultima rotta e lo scorrimento; la scheda già attiva torna alla radice o in cima.
  const ultima = {}; // sezione → { hash, y }
  let sezioneCorrente = null;
  let daScheda = false; // l'ultima navigazione è partita da un tocco sulla barra: solo allora si ripristina lo scorrimento
  // C2: la scheda attiva mostra la variante piena dell'icona (si alterna via CSS con aria-current).
  const voci = SCHERMATE.filter((s) => s.tab).map((s) => {
    const voce = h('a', { class: 'md-tabbar__voce', href: `#/${s.id}`, dataset: { schermata: s.id } },
      icona(s.icona), icona(`${s.icona}-pieno`), h('span', {}, s.etichetta ?? s.titolo));
    voce.children[0].classList.add('md-icona--linea');
    voce.children[1].classList.add('md-icona--piena');
    voce.addEventListener('click', (e) => {
      if (sezioneCorrente === s.id) {
        e.preventDefault();
        if (location.hash !== `#/${s.id}`) naviga(s.id);
        else window.scrollTo({ top: 0, behavior: 'smooth' });
      } else daScheda = true;
    });
    return voce;
  });
  tabbar.append(...voci);
  window.addEventListener('scroll', () => { if (sezioneCorrente && ultima[sezioneCorrente]) ultima[sezioneCorrente].y = window.scrollY; }, { passive: true });

  // A2: scorrimento dal bordo sinistro per tornare indietro (iOS standalone non lo offre), solo dove c'è "Indietro" e nessun foglio aperto.
  let bordo = null;
  document.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    bordo = e.touches.length === 1 && t.clientX < 20 && paginaIndietro && !document.querySelector('.md-sipario') ? { x: t.clientX, y: t.clientY } : null;
  }, { passive: true });
  document.addEventListener('touchcancel', () => { bordo = null; }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (!bordo) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - bordo.x; const dy = t.clientY - bordo.y;
    bordo = null;
    if (dx > 80 && Math.abs(dy) < 30) paginaIndietro?.click();
  }, { passive: true });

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
    // Il vecchio indirizzo della Settimana (dentro Oggi) porta alla scheda Settimana (S1).
    if (/^#\/oggi\/settimana(\/|$)/.test(location.hash)) history.replaceState(null, '', '#/settimana');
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
    document.title = `${sch.titolo} · Diet`;
    // Sezione della barra a cui appartiene la schermata: la propria scheda o quella del genitore (A2).
    const idGenitore = sch.genitoreDa ? sch.genitoreDa(rotta) : sch.genitore;
    const sezione = sch.tab ? sch.id : (idGenitore ?? null);
    if (sch.genitore !== undefined) {
      const gen = idGenitore ? SCHERMATE.find((s) => s.id === idGenitore) : null;
      if (gen) ctx.impostaIndietro(`#/${gen.id}`, gen.etichetta ?? gen.titolo);
      else ctx.impostaIndietro('#/oggi', 'Indietro', { storia: true });
    }
    for (const v of voci) {
      if (v.dataset.schermata === sezione) v.setAttribute('aria-current', 'page'); else v.removeAttribute('aria-current');
    }
    sezioneCorrente = null; // finché non si è azzerato lo scorrimento, gli eventi di scroll non devono sporcare la sezione
    const hashRotta = `#/${[rotta.schermata, ...rotta.parametri].join('/')}`;
    let ripristina = 0;
    if (sezione) {
      const prec = ultima[sezione];
      if (daScheda && prec && prec.hash === hashRotta) ripristina = prec.y;
      // Oggi con una data nel passato non diventa la "ultima rotta": toccando Oggi si torna a oggi.
      const ricorda = !(sezione === 'oggi' && rotta.parametri.length);
      ultima[sezione] = { hash: ricorda ? hashRotta : (prec?.hash ?? `#/${sezione}`), y: ripristina };
      const voce = voci.find((v) => v.dataset.schermata === sezione);
      if (voce) voce.setAttribute('href', ultima[sezione].hash);
    }
    daScheda = false;
    const vaiImp = document.getElementById('md-vai-impostazioni');
    if (sch.id === 'impostazioni') vaiImp.setAttribute('aria-current', 'page'); else vaiImp.removeAttribute('aria-current');
    const contenitore = h('div', { class: 'md-schermata', dataset: { schermata: sch.id } }, scheletro(rotta));
    vista.replaceChildren(contenitore);
    window.scrollTo(0, 0);
    sezioneCorrente = sezione;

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
      if (ripristina) requestAnimationFrame(() => { if (mio === numero) window.scrollTo(0, ripristina); });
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
  window.addEventListener('hashchange', () => { passiNavigazione++; mostra(); });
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
      const a = h('a', { href: url, download: `diet-${oggiISO()}.json` });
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
