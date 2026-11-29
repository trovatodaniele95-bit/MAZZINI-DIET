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

/* ---------- Toast ---------- */
let contenitoreToast = null;

/** toast(messaggio, {tipo: 'info'|'ok'|'errore'|'attenzione', durata = 3000, azione?: {etichetta, onClick}}). */
export function toast(messaggio, { tipo = 'info', durata = 3000, azione } = {}) {
  if (!contenitoreToast || !contenitoreToast.isConnected) {
    contenitoreToast = h('div', { class: 'md-toast-contenitore', 'aria-live': 'polite' });
    document.body.append(contenitoreToast);
  }
  const chiudi = () => el.remove();
  const el = h('div', { class: `md-toast md-toast--${tipo}`, role: 'status' },
    h('span', {}, messaggio),
    azione && h('button', { class: 'md-toast__azione', type: 'button', onClick: () => { azione.onClick(); chiudi(); } }, azione.etichetta),
  );
  contenitoreToast.append(el);
  if (durata > 0) setTimeout(chiudi, durata);
  return { chiudi };
}

/* ---------- Foglio dal basso ---------- */
/** apriFoglio({titolo, contenuto}) → {chiudi()}. Chiusura: ✕, tocco fuori, Esc, trascinamento verso il basso. */
export function apriFoglio({ titolo, contenuto, centro = false, alChiudere } = {}) {
  const precedente = document.activeElement;
  let chiuso = false;
  const foglio = h('div', { class: 'md-foglio', role: 'dialog', 'aria-modal': 'true', 'aria-label': titolo ?? 'Finestra' });
  const sipario = h('div', { class: 'md-sipario' + (centro ? ' md-sipario--centro' : '') }, foglio);

  function chiudi() {
    if (chiuso) return;
    chiuso = true;
    document.removeEventListener('keydown', suTasto);
    sipario.remove();
    if (precedente && precedente.focus) precedente.focus();
    alChiudere?.();
  }
  function suTasto(e) { if (e.key === 'Escape') chiudi(); }

  const maniglia = h('div', { class: 'md-foglio__maniglia' });
  const testa = h('div', { class: 'md-foglio__testa' },
    centro ? null : maniglia,
    h('div', { class: 'md-foglio__riga' },
      h('h2', { class: 'md-foglio__titolo' }, titolo ?? ''),
      h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': 'Chiudi', onClick: chiudi }, icona('chiudi')),
    ),
  );
  foglio.append(testa, contenuto ?? '');

  // Trascinamento verso il basso dalla testata
  let y0 = null;
  testa.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; y0 = e.clientY; testa.setPointerCapture?.(e.pointerId); });
  testa.addEventListener('pointermove', (e) => {
    if (y0 === null) return;
    const dy = Math.max(0, e.clientY - y0);
    foglio.style.transform = `translateY(${dy}px)`;
    foglio.style.transition = 'none';
  });
  const fine = (e) => {
    if (y0 === null) return;
    const dy = e.clientY - y0;
    y0 = null;
    foglio.style.transition = '';
    if (dy > 90) chiudi(); else foglio.style.transform = '';
  };
  testa.addEventListener('pointerup', fine);
  testa.addEventListener('pointercancel', fine);

  sipario.addEventListener('pointerdown', (e) => { if (e.target === sipario) chiudi(); });
  document.addEventListener('keydown', suTasto);
  document.body.append(sipario);
  (foglio.querySelector('[autofocus]') ?? testa.querySelector('button')).focus({ preventScroll: true });
  return { chiudi };
}

/** conferma(messaggio, {ok, annulla, pericolo}) → Promise<boolean>. */
export function conferma(messaggio, { ok = 'Conferma', annulla = 'Annulla', pericolo = false } = {}) {
  return new Promise((risolvi) => {
    let esito = false;
    const contenuto = h('div', {},
      h('p', {}, messaggio),
      h('div', { class: 'md-foglio__azioni' },
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => f.chiudi() }, annulla),
        h('button', { class: 'md-btn ' + (pericolo ? 'md-btn--pericolo' : 'md-btn--primario'), type: 'button', autofocus: true, onClick: () => { esito = true; f.chiudi(); } }, ok),
      ),
    );
    const f = apriFoglio({ titolo: 'Conferma', contenuto, centro: true, alChiudere: () => risolvi(esito) });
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
/** barraMacro({etichetta, valore, min, max, colore, unita = 'g'}). max null = solo minimo (es. fibre). */
export function barraMacro({ etichetta, valore, min = null, max = null, colore = 'var(--md-accento)', unita = 'g' }) {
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
  const radice = h('div', { class: 'md-barra', role: 'img', 'aria-label': `${etichetta}: ${formattaMacro(valore)} ${unita}${obiettivo}` },
    h('span', { class: 'md-barra__etichetta' }, etichetta),
    h('span', { class: 'md-barra__valore' }, `${formattaMacro(valore)}${obiettivo} ${unita}`),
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
          h('span', { class: 'md-voce__corpo' }, h('span', { class: 'md-voce__titolo' }, a.nome ?? a.id)))))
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
    icona(tipo === 'info' ? 'info' : 'info'), h('div', {}, testo));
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
