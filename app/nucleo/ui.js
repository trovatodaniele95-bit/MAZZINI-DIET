// Aiuti UI (SPEC §7.4). Costruiscono elementi DOM senza framework né innerHTML con dati dell'utente.
import { ICONE } from './icone.js';
import { formattaNumero, formattaMacro } from './numeri.js';

const NS_SVG = 'http://www.w3.org/2000/svg';

/**
 * h(tag, attributi, ...figli) → HTMLElement.
 * Attributi: class, on<Evento>: funzione, dataset: {…}, aria-… e altri → setAttribute; false/null/undefined → omesso.
 * Figli: nodi, stringhe, numeri, array annidati; falsy (tranne 0) ignorati.
 */
export function h(tag, attributi = {}, ...figli) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attributi ?? {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  aggiungi(el, figli);
  return el;
}

function aggiungi(el, figli) {
  for (const f of figli.flat(Infinity)) {
    if (f === null || f === undefined || f === false) continue;
    el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
}

/** Icona SVG dal catalogo di nucleo/icone.js. */
export function icona(nome) {
  const svg = document.createElementNS(NS_SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'md-icona');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML = ICONE[nome] ?? ICONE.info; // contenuto statico del nostro catalogo
  return svg;
}

/** Normalizza per la ricerca: minuscolo, senza accenti, spazi compattati. */
export function normalizzaTesto(s) {
  return String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
}

/* ---------- Stato → colore ---------- */
/**
 * Unica mappa stato → colore per barre, anelli e liste (A4): sotto → testo secondario, ok → verde, sopra → colore del testo (--md-attenzione).
 * Nel design Aurora «sopra l'obiettivo» non si distingue dal colore: si dice sempre con parola + triangolo di attenzione, «in linea» con parola + spunta
 * (vedi ICONA_STATO e barraMacro). L'errore vero usa --md-errore.
 */
export const COLORE_STATO = Object.freeze({
  sotto: 'var(--md-testo-2)',
  ok: 'var(--md-ok)',
  sopra: 'var(--md-attenzione)',
});
/** Icona che accompagna ogni stato (mai solo il colore): sotto → nessuna, ok → spunta, sopra → triangolo di attenzione. */
export const ICONA_STATO = Object.freeze({ sotto: null, ok: 'spunta', sopra: 'attenzione' });

/* ---------- Toast ---------- */
let contenitoreToast = null;
let toastCorrente = null;
const TOAST_MINIMO = 5000; // ms: tempo minimo per leggere (A10)
const TOAST_MINIMO_AZIONE = 10000; // ms: con "Annulla" serve più tempo per decidere
const ICONA_TOAST = { ok: 'spunta', info: 'info', attenzione: 'attenzione', errore: 'errore' };

/**
 * toast(messaggio, {tipo: 'info'|'ok'|'errore'|'attenzione', durata, azione?: {etichetta, onClick}, azioni?: [{etichetta, onClick, id?}], chiudibile?: boolean}) → {chiudi()}.
 * `azioni`: pulsanti in più (prima di `azione`, di solito "Annulla"); con due o più pulsanti il testo occupa la riga e i pulsanti vanno sotto.
 * `id` diventa l'attributo `data-toast-azione`.
 * Ogni tipo ha la sua icona prima del testo (non solo il colore). Superficie: scura nel tema scuro (token --md-toast-*).
 * chiudibile: true aggiunge il pulsante "Chiudi" (44×44 px), utile per i toast con durata 0.
 * Durata predefinita: 5 s, oppure 10 s se c'è un'azione. Una durata esplicita viene portata almeno a quei minimi; durata 0 = resta finché non si chiude.
 * Il conto alla rovescia si ferma mentre un dito o il puntatore è sul toast o ha il focus, poi riparte (almeno 3 s).
 * Sopra un foglio aperto il contenitore passa in alto (CSS) per non coprire i pulsanti del foglio.
 * Un solo toast visibile alla volta: il nuovo sostituisce il precedente. Per le azioni annullabili vedi `toastAnnulla` e `ctx.annullabile`.
 */
export function toast(messaggio, { tipo = 'info', durata, azione, azioni = [], chiudibile = false } = {}) {
  if (!contenitoreToast || !contenitoreToast.isConnected) {
    contenitoreToast = h('div', { class: 'md-toast-contenitore', 'aria-live': 'polite' });
    document.body.append(contenitoreToast);
  }
  toastCorrente?.chiudi(); // un solo toast alla volta
  const extra = (azioni ?? []).filter((x) => x?.etichetta && typeof x.onClick === 'function');
  const minimo = azione || extra.length ? TOAST_MINIMO_AZIONE : TOAST_MINIMO;
  const tempo = durata === 0 ? 0 : Math.max(durata ?? minimo, minimo);
  let timer = null;
  let scadenza = 0;
  const avvia = (ms) => { clearTimeout(timer); scadenza = Date.now() + ms; timer = setTimeout(chiudi, ms); };
  const ferma = () => { clearTimeout(timer); timer = null; };
  const chiudi = () => { clearTimeout(timer); el.remove(); if (toastCorrente === esito) toastCorrente = null; };
  const simbolo = icona(ICONA_TOAST[tipo] ?? 'info');
  simbolo.classList.add('md-toast__icona');
  const pulsante = (x) => h('button', { class: 'md-toast__azione', type: 'button', 'data-toast-azione': x.id, onClick: () => { chiudi(); x.onClick(); } }, x.etichetta);
  const tutte = [...extra, ...(azione ? [azione] : [])];
  const el = h('div', { class: `md-toast md-toast--${tipo}${tutte.length > 1 ? ' md-toast--doppia' : ''}`, role: 'status' },
    simbolo,
    h('span', { class: 'md-toast__testo' }, messaggio),
    tutte.length > 1 ? h('div', { class: 'md-toast__azioni' }, tutte.map(pulsante)) : tutte.map(pulsante),
    chiudibile && h('button', { class: 'md-toast__chiudi', type: 'button', 'aria-label': 'Chiudi', onClick: chiudi }, icona('chiudi')),
  );
  if (tempo > 0) {
    const riprendi = () => { if (el.isConnected && timer === null) avvia(Math.max(3000, scadenza - Date.now())); };
    el.addEventListener('pointerenter', ferma);
    el.addEventListener('pointerdown', ferma);
    el.addEventListener('focusin', ferma);
    el.addEventListener('pointerleave', riprendi);
    el.addEventListener('pointercancel', riprendi);
    el.addEventListener('focusout', riprendi);
  }
  contenitoreToast.replaceChildren(el);
  if (tempo > 0) avvia(tempo);
  const esito = { chiudi };
  toastCorrente = esito;
  return esito;
}

/** toastAnnulla(messaggio, onAnnulla, {tipo = 'ok', durata = 10000, etichetta = 'Annulla'}): toast con il pulsante "Annulla" (10 s). */
export function toastAnnulla(messaggio, onAnnulla, { tipo = 'ok', durata = TOAST_MINIMO_AZIONE, etichetta = 'Annulla' } = {}) {
  return toast(messaggio, { tipo, durata, azione: { etichetta, onClick: onAnnulla } });
}

/* ---------- Ridisegno che conserva focus, scorrimento e sezioni aperte ---------- */
const FOCALIZZABILI = 'button, a[href], input, select, textarea, summary';
const nomeDi = (el) => el.getAttribute('data-focus') ?? el.getAttribute('aria-label') ?? el.id ?? (el.textContent ?? '').trim().slice(0, 40);

/**
 * rinfresca(contenitore, disegna): esegue `disegna()` (che ricostruisce il contenuto) e poi ripristina i `details` aperti,
 * l'elemento con il focus (stesso `data-focus`, nome o posizione) e lo scorrimento. Evita che VoiceOver riparta dall'inizio.
 * Funziona anche se `disegna` è asincrona.
 */
export function rinfresca(contenitore, disegna) {
  const attivo = document.activeElement;
  const elenco = [...contenitore.querySelectorAll(FOCALIZZABILI)];
  const posizione = attivo && contenitore.contains(attivo) ? elenco.indexOf(attivo) : -1;
  const nome = posizione >= 0 ? nomeDi(attivo) : null;
  const aperti = [...contenitore.querySelectorAll('details')].map((d, i) => (d.open ? i : -1)).filter((i) => i >= 0);
  const y = globalThis.scrollY ?? 0;
  const ripristina = () => {
    contenitore.querySelectorAll('details').forEach((d, i) => { if (aperti.includes(i)) d.open = true; });
    if (posizione >= 0) {
      const nuovi = [...contenitore.querySelectorAll(FOCALIZZABILI)];
      const stesso = nuovi.find((e) => nomeDi(e) === nome && nuovi.indexOf(e) === posizione) ?? nuovi.find((e) => nomeDi(e) === nome) ?? nuovi[posizione];
      stesso?.focus({ preventScroll: true });
    }
    globalThis.scrollTo?.(0, y);
  };
  const esito = disegna();
  if (esito && typeof esito.then === 'function') return esito.then((r) => { ripristina(); return r; });
  ripristina();
  return esito;
}

/* ---------- Foglio dal basso ---------- */
/**
 * apriFoglio({titolo, contenuto, centro = false, alChiudere, fine = false, azione, daSalvare}) → {chiudi()}.
 * Un solo modo esplicito di chiudere (A8):
 *  - foglio informativo (predefinito): ✕ in testata (aria-label "Chiudi");
 *  - `fine: true` o un testo ("Fine", "Chiudi"): pulsante in fondo, nella zona del pollice, e niente ✕;
 *  - `azione: {etichetta, onClick({chiudi})}`: foglio con modifiche; testata con "Annulla" a sinistra e l'azione ("Salva", "Aggiungi") a destra, niente ✕.
 *    L'azione decide lei se chiudere (chiamando chiudi). Il piede con il pulsante principale resta possibile nel contenuto.
 *  - `centro: true` (finestra di conferma): nessuna ✕, nessuna maniglia; il focus iniziale va sulla finestra, non su un pulsante.
 * Tocco sullo sfondo, trascinamento verso il basso ed Esc chiudono come "Annulla". `daSalvare: () => boolean`: se vero,
 * quei gesti (e ✕/Annulla) chiedono prima "Eliminare le modifiche?" (pulsanti "Elimina modifiche" e "Continua a modificare").
 * Il `chiudi()` restituito chiude sempre senza chiedere (dopo un salvataggio).
 */
export function apriFoglio({ titolo, contenuto, centro = false, alChiudere, fine = false, azione, daSalvare } = {}) {
  const precedente = document.activeElement;
  let chiuso = false;
  let chiedendo = false;
  // Il foglio è il riquadro di vetro (bordo speculare e sfocatura); il contenuto scorre nel suo interno (.md-foglio__scorri).
  const scorri = h('div', { class: 'md-foglio__scorri' });
  const foglio = h('div', { class: 'md-foglio', role: centro ? 'alertdialog' : 'dialog', 'aria-modal': 'true', 'aria-label': titolo ?? 'Finestra' }, scorri);
  const sipario = h('div', { class: 'md-sipario' + (centro ? ' md-sipario--centro' : '') }, foglio);

  function chiudi() {
    if (chiuso) return;
    chiuso = true;
    document.removeEventListener('keydown', suTasto);
    sipario.remove();
    if (precedente && precedente.focus) precedente.focus();
    alChiudere?.();
  }
  /** Chiusura richiesta dall'utente: con modifiche non salvate chiede conferma. */
  async function richiediChiusura() {
    if (chiuso || chiedendo) return;
    if (daSalvare?.()) {
      chiedendo = true;
      const elimina = await conferma('Le modifiche fatte andranno perse.', { titolo: 'Eliminare le modifiche?', ok: 'Elimina modifiche', annulla: 'Continua a modificare', pericolo: true });
      chiedendo = false;
      if (!elimina) return;
    }
    chiudi();
  }
  function suTasto(e) {
    if (e.key !== 'Escape' || chiedendo) return;
    const aperti = document.querySelectorAll('.md-sipario');
    if (aperti[aperti.length - 1] !== sipario) return; // Esc chiude solo il foglio in cima
    richiediChiusura();
  }

  const conPiede = !centro && !azione && fine !== false && fine !== null && fine !== undefined;
  let riga = null;
  if (!centro && azione) {
    riga = h('div', { class: 'md-foglio__riga md-foglio__riga--azioni' },
      h('button', { class: 'md-btn md-btn--fantasma', type: 'button', onClick: richiediChiusura }, 'Annulla'),
      h('h2', { class: 'md-foglio__titolo' }, titolo ?? ''),
      h('button', { class: 'md-btn md-btn--fantasma', type: 'button', onClick: () => azione.onClick?.({ chiudi }) }, azione.etichetta),
    );
  } else if (!centro) {
    riga = h('div', { class: 'md-foglio__riga' },
      h('h2', { class: 'md-foglio__titolo' }, titolo ?? ''),
      !conPiede && h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': 'Chiudi', onClick: richiediChiusura }, icona('chiudi')),
    );
  }
  const testa = h('div', { class: 'md-foglio__testa' }, centro ? null : h('div', { class: 'md-foglio__maniglia' }), riga);
  scorri.append(testa, contenuto ?? '');
  if (conPiede) {
    foglio.classList.add('md-foglio--con-piede');
    scorri.append(h('div', { class: 'md-foglio__piede' },
      h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: richiediChiusura }, typeof fine === 'string' ? fine : 'Fine')));
  }

  // Trascinamento verso il basso dalla testata
  let y0 = null;
  testa.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; y0 = e.clientY; testa.setPointerCapture?.(e.pointerId); });
  testa.addEventListener('pointermove', (e) => {
    if (y0 === null) return;
    const dy = Math.max(0, e.clientY - y0);
    foglio.style.transform = `translateY(${dy}px)`;
    foglio.style.transition = 'none';
  });
  const finePuntatore = (e) => {
    if (y0 === null) return;
    const dy = e.clientY - y0;
    y0 = null;
    foglio.style.transition = '';
    if (dy > 90) { if (daSalvare?.()) foglio.style.transform = ''; richiediChiusura(); } else foglio.style.transform = '';
  };
  testa.addEventListener('pointerup', finePuntatore);
  testa.addEventListener('pointercancel', finePuntatore);

  sipario.addEventListener('pointerdown', (e) => { if (e.target === sipario) richiediChiusura(); });
  document.addEventListener('keydown', suTasto);
  document.body.append(sipario);
  if (centro || azione) { foglio.tabIndex = -1; (foglio.querySelector('[autofocus]') ?? foglio).focus({ preventScroll: true }); }
  else (foglio.querySelector('[autofocus]') ?? testa.querySelector('button') ?? foglio).focus({ preventScroll: true });
  return { chiudi };
}

/**
 * conferma(messaggio, {titolo, ok, annulla, pericolo}) → Promise<boolean>.
 * `titolo` è la domanda ("Eliminare la ricetta?"), `messaggio` la conseguenza ("Non si può annullare."). Senza `titolo`
 * il messaggio diventa il titolo (niente più "Conferma" generico). Nessuna ✕ e nessun pulsante con il focus iniziale (il focus va
 * sulla finestra): "Annulla" è il modo di rinunciare, anche con Esc o toccando fuori.
 */
export function conferma(messaggio, { titolo, ok = 'Conferma', annulla = 'Annulla', pericolo = false } = {}) {
  return new Promise((risolvi) => {
    let esito = false;
    const domanda = titolo ?? messaggio;
    const contenuto = h('div', {},
      h('h2', { class: 'md-conferma__titolo' }, domanda),
      titolo && messaggio && h('p', { class: 'md-conferma__messaggio' }, messaggio),
      h('div', { class: 'md-foglio__azioni' },
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => f.chiudi() }, annulla),
        h('button', { class: 'md-btn ' + (pericolo ? 'md-btn--pericolo' : 'md-btn--primario'), type: 'button', onClick: () => { esito = true; f.chiudi(); } }, ok),
      ),
    );
    const f = apriFoglio({ titolo: domanda, contenuto, centro: true, alChiudere: () => risolvi(esito) });
  });
}

/* ---------- Controllo segmentato ---------- */
/** segmentato({opzioni: [{valore, etichetta, tono?: 'on'|'off'}], valore, onCambio}). ON/OFF prendono il colore da soli. */
export function segmentato({ opzioni, valore, onCambio, blocco = false, etichetta = 'Scelta' }) {
  const radice = h('div', { class: 'md-seg' + (blocco ? ' md-seg--blocco' : ''), role: 'radiogroup', 'aria-label': etichetta });
  let corrente = valore;
  const bottoni = opzioni.map((o) => {
    const tono = o.tono ?? (o.valore === 'ON' ? 'on' : o.valore === 'OFF' ? 'off' : null);
    const b = h('button', {
      class: 'md-seg__opt' + (tono ? ` md-seg__opt--${tono}` : ''), type: 'button', role: 'radio',
      'aria-checked': String(o.valore === corrente),
      onClick: () => {
        if (corrente === o.valore) return;
        corrente = o.valore;
        bottoni.forEach((x, i) => x.setAttribute('aria-checked', String(opzioni[i].valore === corrente)));
        onCambio?.(corrente);
      },
    }, o.etichetta);
    return b;
  });
  radice.append(...bottoni);
  return radice;
}

/* ---------- Campo grammi con − e + ---------- */
/** campoGrammi({valore, passo = 5, min = 0, max, ml = false, onCambio}). Il valore mostrato usa la virgola solo nel testo. */
export function campoGrammi({ valore = 0, passo = 5, min = 0, max = Infinity, ml = false, onCambio } = {}) {
  let corrente = valore;
  const campo = h('input', {
    class: 'md-campo md-grammi__campo', type: 'text', inputmode: 'decimal', 'aria-label': ml ? 'Millilitri' : 'Grammi',
    value: String(corrente).replace('.', ','),
  });
  const imposta = (v, notifica = true) => {
    const n = Math.min(max, Math.max(min, Math.round(v * 10) / 10));
    corrente = n;
    campo.value = String(n).replace('.', ',');
    if (notifica) onCambio?.(n);
  };
  const bottone = (testo, delta, etichetta) =>
    h('button', { class: 'md-grammi__bottone', type: 'button', 'aria-label': etichetta, onClick: () => imposta(corrente + delta) }, testo);
  campo.addEventListener('change', () => {
    const n = parseFloat(campo.value.replace(',', '.'));
    if (Number.isFinite(n)) imposta(n); else imposta(corrente, false);
  });
  campo.addEventListener('focus', () => campo.select());
  return h('div', { class: 'md-grammi' },
    bottone('−', -passo, `Meno ${passo}`),
    campo,
    h('span', { class: 'md-grammi__unita' }, ml ? 'ml' : 'g'),
    bottone('+', passo, `Più ${passo}`),
  );
}

/* ---------- Barra macro ---------- */
/**
 * barraMacro({etichetta, valore, min, max, colore, unita = 'g', stato = true}). max null = solo minimo (es. fibre).
 * Lo stato è scritto anche in parole dopo il valore e nell'aria-label: "sotto" (sotto il minimo), "nel piano", "oltre" (sopra il massimo).
 * `stato: false` lo toglie; `stato: 'testo'` lo sostituisce con un testo proprio. Colori degli stati: vedi COLORE_STATO.
 */
export function barraMacro({ etichetta, valore, min = null, max = null, colore = 'var(--md-accento)', unita = 'g', stato = true }) {
  const alto = Math.max(max ?? 0, min ?? 0, 1);
  const scala = Math.max(alto * 1.25, valore * 1.05, 1);
  const pct = (x) => `${Math.min(100, Math.max(0, (x / scala) * 100))}%`;
  const traccia = h('div', { class: 'md-barra__traccia' },
    h('div', { class: 'md-barra__riempimento', style: `width:${pct(valore)}` }),
  );
  if (min !== null || max !== null) {
    const da = min ?? max;
    const a = max ?? min;
    const banda = h('div', { class: 'md-barra__banda' });
    banda.style.left = pct(da);
    banda.style.width = max === null ? '2px' : `max(2px, calc(${pct(a)} - ${pct(da)}))`;
    traccia.append(banda);
  }
  let obiettivo = '';
  if (min !== null && max !== null && min !== max) obiettivo = ` / ${formattaMacro(min)}–${formattaMacro(max)}`;
  else if (max !== null) obiettivo = ` / ${formattaMacro(max)}`;
  else if (min !== null) obiettivo = ` / min ${formattaMacro(min)}`;
  let parole = '';
  if (stato) {
    if (typeof stato === 'string') parole = stato;
    else if (min !== null && valore < min) parole = 'sotto';
    else if (max !== null && valore > max) parole = 'oltre';
    else if (min !== null || max !== null) parole = 'nel piano';
  }
  // «oltre» e «nel piano» hanno anche un'icona (triangolo, spunta): lo stato non dipende dal colore.
  const iconaStato = parole === 'oltre' ? 'attenzione' : parole === 'nel piano' ? 'spunta' : null;
  const classeStato = parole === 'oltre' ? ' md-barra__stato--oltre' : parole === 'nel piano' ? ' md-barra__stato--nel-piano' : '';
  const radice = h('div', { class: 'md-barra', role: 'img', 'aria-label': `${etichetta}: ${formattaMacro(valore)} ${unita}${obiettivo}${parole ? `, ${parole}` : ''}` },
    h('span', { class: 'md-barra__etichetta' }, etichetta),
    h('span', { class: 'md-barra__valore' }, `${formattaMacro(valore)}${obiettivo} ${unita}`, parole && h('span', { class: 'md-barra__stato' + classeStato }, ' · ', iconaStato && icona(iconaStato), parole)),
    traccia,
  );
  radice.style.setProperty('--md-barra-colore', colore);
  return radice;
}

/** anello({valore, min, max, unita = 'kcal'}) → anello circolare con il valore al centro e la banda dell'obiettivo. */
export function anello({ valore, min = null, max = null, unita = 'kcal' }) {
  const R = 54;
  const C = 2 * Math.PI * R;
  const scala = Math.max(max ?? min ?? 1, valore, 1) * 1.1;
  const arco = (da, a) => `${Math.max(0, ((a - da) / scala) * C)} ${C}`;
  const cerchio = (classe, dash, offset = 0) => {
    const c = document.createElementNS(NS_SVG, 'circle');
    c.setAttribute('cx', '70'); c.setAttribute('cy', '70'); c.setAttribute('r', String(R));
    c.setAttribute('class', classe);
    if (dash) c.setAttribute('stroke-dasharray', dash);
    if (offset) c.setAttribute('stroke-dashoffset', String(offset));
    return c;
  };
  const svg = document.createElementNS(NS_SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 140 140');
  svg.setAttribute('aria-hidden', 'true');
  svg.append(cerchio('md-anello__traccia'));
  if (min !== null) svg.append(cerchio('md-anello__banda', arco(min, max ?? min), -(min / scala) * C));
  svg.append(cerchio('md-anello__valore', arco(0, valore)));
  return h('div', { class: 'md-anello', role: 'img', 'aria-label': `${formattaNumero(valore)} ${unita}` },
    svg,
    h('div', { class: 'md-anello__centro' },
      h('div', { class: 'md-anello__numero' }, formattaNumero(valore)),
      h('div', { class: 'md-anello__unita' }, unita)),
  );
}

/* ---------- Selettore alimento ---------- */
/** selettoreAlimento({catalogo, filtro?, onScelta}) → ricerca con normalizzazione degli accenti (max 40 risultati). */
export function selettoreAlimento({ catalogo, filtro, onScelta }) {
  const campo = h('input', { class: 'md-campo', type: 'search', placeholder: 'Cerca un alimento…', 'aria-label': 'Cerca un alimento', autocomplete: 'off', autocapitalize: 'none' });
  const lista = h('ul', { class: 'md-lista md-selettore__risultati', role: 'listbox' });
  const tutti = [...catalogo.alimenti.values()].filter((a) => !filtro || filtro(a))
    .map((a) => ({ a, chiave: normalizzaTesto(a.nome ?? a.id) }))
    .sort((x, y) => x.chiave.localeCompare(y.chiave, 'it'));
  function disegna() {
    const q = normalizzaTesto(campo.value);
    const trovati = tutti.filter((x) => !q || x.chiave.includes(q)).slice(0, 40);
    lista.replaceChildren(...(trovati.length
      ? trovati.map(({ a }) => h('li', {},
        h('button', { class: 'md-voce', type: 'button', role: 'option', onClick: () => onScelta(a) },
          h('span', { class: 'md-voce__corpo' }, h('span', { class: 'md-voce__titolo' }, a.nome ?? a.id), String(a.id).startsWith('u-') && h('span', { class: 'md-voce__dettaglio' }, ' · tuo')))))
      : [h('li', { class: 'md-voce md-secondario' }, 'Nessun alimento trovato')]));
  }
  campo.addEventListener('input', disegna);
  disegna();
  return h('div', { class: 'md-selettore' }, campo, lista);
}

/* ---------- Stato vuoto ---------- */
/** vuoto({icona, testo, azione?: {etichetta, onClick}}). */
export function vuoto({ icona: nomeIcona = 'info', testo, azione } = {}) {
  return h('div', { class: 'md-vuoto' },
    icona(nomeIcona),
    h('p', {}, testo),
    azione && h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: azione.onClick }, azione.etichetta),
  );
}

/** avviso(tipo, testo) → blocco md-avviso (info | attenzione | errore). */
export function avviso(tipo, testo) {
  return h('div', { class: `md-avviso md-avviso--${tipo}`, role: tipo === 'errore' ? 'alert' : 'note' },
    icona(tipo === 'attenzione' ? 'attenzione' : tipo === 'errore' ? 'errore' : 'info'), h('div', {}, testo));
}

/** spunta({spuntato, etichetta, onCambio}) → pulsante di spunta md-spunta. */
export function spunta({ spuntato = false, etichetta = 'Spunta', onCambio } = {}) {
  const b = h('button', { class: 'md-spunta', type: 'button', role: 'checkbox', 'aria-checked': String(spuntato), 'aria-label': etichetta }, icona('spunta'));
  b.addEventListener('click', () => {
    const nuovo = b.getAttribute('aria-checked') !== 'true';
    b.setAttribute('aria-checked', String(nuovo));
    onCambio?.(nuovo);
  });
  return b;
}

/* ---------- Interruttore ---------- */
/**
 * interruttore({acceso = false, etichetta, onCambio}) → bottone role="switch" (classe md-sw, 51×31 con bersaglio da 44 px).
 * `etichetta` è il nome accessibile; lo stato è in aria-checked, quindi si legge anche senza il colore.
 */
export function interruttore({ acceso = false, etichetta = 'Interruttore', onCambio } = {}) {
  const b = h('button', { class: 'md-sw', type: 'button', role: 'switch', 'aria-checked': String(acceso), 'aria-label': etichetta });
  b.addEventListener('click', () => {
    const nuovo = b.getAttribute('aria-checked') !== 'true';
    b.setAttribute('aria-checked', String(nuovo));
    onCambio?.(nuovo);
  });
  return b;
}
