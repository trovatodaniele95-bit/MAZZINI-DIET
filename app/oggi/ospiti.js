// Ospiti dell'ultimo momento e scarico automatico: parti di interfaccia di Oggi (S2, DECISIONI punti 52, 53).
// - contatore "Ospiti" su pranzo e cena (precompilato con `ospitiProgrammati`, scritto nel piano della data: Spesa e scarico lo vedono);
// - avviso "Per N persone mancano: …" con il foglio "Lista per questo pasto" (Condividi, Aggiungi alla lista della spesa);
// - foglio "Hai cucinato per N persone? (tu + K ospiti)" e il secondo pulsante del toast "Ho cucinato per più persone".
// I calcoli (fabbisogno, mancanti, scarico) stanno in app/spesa/consumi.js; qui solo DOM e scrittura nello store.
import { conOspitiProgrammati } from '../piano/settimana.js';
import { MAX_OSPITI } from '../nucleo/migrazioni.js';
import { mancantiPasto } from '../spesa/consumi.js';
import { nuovoProdotto, ordinaReparti } from '../spesa/genera.js';
import { descrizioneProdotto, testoWhatsApp, linkWhatsApp } from '../spesa/testo.js';
import { formattaQuantita } from '../nucleo/numeri.js';

const SPESA_PREDEFINITA = { selezione: { giorni: [], esclusi: [], persone: ['daniele'], includiFissi: true }, spuntati: [], vociManuali: [], ricorrenti: [], ultimoScarico: null };

export const testoOspiti = (n) => (n === 0 ? 'nessuno' : `${n} ${n === 1 ? 'ospite' : 'ospiti'}`);
const personeTesto = (n) => `${n} ${n === 1 ? 'persona' : 'persone'}`;
const NOMI = { pranzo: 'Pranzo', cena: 'Cena', dolce: 'Dolce' };

export function creaOspitiUI({ ctx, data, oggi }) {
  const { h, icona, apriFoglio } = ctx.ui;
  const { store, catalogo } = ctx;
  const nomeAlimento = (id) => catalogo.alimenti.get(id)?.nome ?? id;
  const ml = (id) => !!catalogo.alimenti.get(id)?.ml;
  const leggiDispensa = () => { const d = store.leggi('dispensa', []); return Array.isArray(d) ? d : []; };
  const quando = data === oggi ? 'di oggi' : '';

  /** Contatore − N + (0–12). Scrive gli ospiti del pasto nel piano della data. Pulsanti da 44 px. */
  function contatore(slot, n) {
    const imposta = (x) => store.scrivi('pianoSettimana', conOspitiProgrammati(store.leggi('pianoSettimana', {}), data, slot, x));
    const nome = `${NOMI[slot].toLowerCase()} ${quando}`.trim();
    return h('div', { class: 'oggi-ospiti', role: 'group', 'aria-label': `Ospiti, ${nome}`, dataset: { ospiti: slot } },
      h('span', { class: 'oggi-ospiti__et' }, 'Ospiti'),
      h('button', { class: 'md-btn md-btn--secondario md-btn--icona', type: 'button', 'data-focus': `ospiti-${slot}-meno`, 'aria-label': `Togli un ospite, ${nome}`, disabled: n <= 0, onClick: () => imposta(n - 1) }, '−'),
      h('span', { class: 'oggi-ospiti__valore md-num', 'aria-live': 'polite' }, testoOspiti(n)),
      h('button', { class: 'md-btn md-btn--secondario md-btn--icona', type: 'button', 'data-focus': `ospiti-${slot}-piu`, 'aria-label': `Aggiungi un ospite, ${nome}`, disabled: n >= MAX_OSPITI, onClick: () => imposta(n + 1) }, '+'));
  }

  /** "240 g di pollo" per una riga mancante. */
  const quantita = (x) => `${formattaQuantita(x.mancano, { ml: ml(x.alimentoId) })} di ${nomeAlimento(x.alimentoId).toLowerCase()}`;

  /** Avviso nel pasto: con `persone` > 1 e la dispensa che non basta, elenca cosa manca e offre la lista. Null se non serve. */
  function avvisoMancanti(pasto, slot, persone) {
    if (persone <= 1) return null;
    const mancanti = mancantiPasto(pasto, persone, leggiDispensa());
    if (!mancanti.length) return null;
    const mostrati = mancanti.slice(0, 3).map(quantita).join(', ');
    const altri = mancanti.length - 3;
    return h('div', { class: 'md-avviso md-avviso--attenzione oggi-mancano', role: 'status', dataset: { mancano: slot } }, icona('attenzione'),
      h('div', { class: 'oggi-eccesso__corpo' },
        h('p', { class: 'oggi-eccesso__testo' }, `Per ${personeTesto(persone)} mancano: ${mostrati}${altri > 0 ? ` e altri ${altri}` : ''}.`),
        h('div', { class: 'oggi-azioni' }, h('button', { class: 'md-btn md-btn--secondario', type: 'button', 'data-lista-pasto': slot,
          onClick: () => foglioLista(pasto, slot, persone, mancanti) }, 'Lista per questo pasto'))));
  }

  const titoloLista = (slot, persone) => `${NOMI[slot]} ${quando ? `${quando} ` : ''}per ${personeTesto(persone)}`.replace(/\s+/g, ' ');

  /** Voci da condividere o aggiungere: prodotti del database con i grammi che mancano e il reparto dell'alimento. */
  const vociDa = (mancanti, slot) => mancanti.map((x, i) => ({
    ...nuovoProdotto(catalogo.alimenti.get(x.alimentoId) ?? { id: x.alimentoId, nome: x.alimentoId }, x.mancano, { id: `m-${Date.now().toString(36)}${i}${Math.random().toString(36).slice(2, 4)}` }),
    origine: `oggi:${data}:${slot}`,
  }));

  async function condividi(mancanti, slot, persone) {
    const impostazioni = store.leggi('impostazioni', {});
    const testo = testoWhatsApp({ reparti: [], totaleVoci: 0 }, {
      titolo: titoloLista(slot, persone), vociManuali: vociDa(mancanti, slot), alimenti: catalogo.alimenti, reparti: catalogo.reparti, ordineReparti: impostazioni?.ordineReparti ?? null,
    });
    if (typeof navigator !== 'undefined' && navigator.share) {
      try { await navigator.share({ text: testo }); return; } catch (e) { if (e?.name === 'AbortError') return; }
    }
    window.open(linkWhatsApp(testo), '_blank', 'noopener');
  }

  /** Scrive le voci nella lista della spesa (vociManuali, formato "prodotto dal database"). Rifarlo per lo stesso pasto sostituisce le voci di prima. */
  function aggiungiAllaSpesa(mancanti, slot) {
    const voci = vociDa(mancanti, slot);
    const marca = `oggi:${data}:${slot}`;
    ctx.annullabile(['spesa'], () => {
      const s = { ...SPESA_PREDEFINITA, ...store.leggi('spesa', {}) };
      store.scrivi('spesa', { ...s, vociManuali: [...(s.vociManuali ?? []).filter((m) => m.origine !== marca), ...voci] });
    }, `${voci.length} ${voci.length === 1 ? 'voce aggiunta' : 'voci aggiunte'} alla lista della spesa`);
  }

  /** Foglio "Lista per questo pasto": solo ciò che manca, per reparto. */
  function foglioLista(pasto, slot, persone, mancanti) {
    let foglio;
    const reparti = ordinaReparti(catalogo.reparti, store.leggi('impostazioni', {})?.ordineReparti ?? null)
      .map((r) => ({ r, voci: mancanti.filter((x) => catalogo.alimenti.get(x.alimentoId)?.reparto === r.id) }))
      .filter((x) => x.voci.length);
    const senzaReparto = mancanti.filter((x) => !catalogo.alimenti.get(x.alimentoId) || !reparti.some((q) => q.voci.includes(x)));
    if (senzaReparto.length) reparti.push({ r: { id: 'altro', nome: 'Altro' }, voci: senzaReparto });
    const contenuto = h('div', { class: 'md-pila', dataset: { listaPasto: slot } },
      h('p', { class: 'md-secondario oggi-nota' }, `${titoloLista(slot, persone)}: in dispensa non basta per tutti. Qui c'è solo ciò che manca.`),
      ...reparti.map(({ r, voci }) => h('section', { class: 'oggi-lista__reparto' },
        h('h3', { class: 'oggi-lista__titolo' }, r.nome),
        h('ul', { class: 'md-lista' }, voci.map((x) => h('li', { class: 'md-voce' },
          h('div', { class: 'md-voce__corpo' }, h('div', { class: 'md-voce__titolo' }, nomeAlimento(x.alimentoId)),
            h('div', { class: 'md-voce__dettaglio' }, `servono ${formattaQuantita(x.serve, { ml: ml(x.alimentoId) })}, in dispensa ${formattaQuantita(x.ce, { ml: ml(x.alimentoId) })}`)),
          h('span', { class: 'md-voce__fine md-num' }, descrizioneProdotto({ grammi: x.mancano }, catalogo.alimenti.get(x.alimentoId) ?? null)))))),
      ),
      h('div', { class: 'oggi-barra' },
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', 'data-lista': 'condividi', onClick: () => condividi(mancanti, slot, persone) }, 'Condividi'),
        h('button', { class: 'md-btn md-btn--primario', type: 'button', 'data-lista': 'aggiungi', onClick: () => { aggiungiAllaSpesa(mancanti, slot); foglio.chiudi(); } }, 'Aggiungi alla lista della spesa')));
    foglio = apriFoglio({ titolo: 'Lista per questo pasto', contenuto, fine: false });
  }

  /**
   * Foglio "Hai cucinato per N persone? (tu + K ospiti)" con il contatore già impostato a `iniziale`.
   * "Conferma" chiama `onConferma(N)`; "Annulla" (o chiudere) non fa nulla.
   */
  function chiediPersone({ nome, iniziale, onConferma }) {
    let n = Math.min(MAX_OSPITI + 1, Math.max(1, iniziale));
    const domanda = h('p', { class: 'oggi-persone__domanda', 'aria-live': 'polite', 'data-persone-domanda': '' });
    const valore = h('span', { class: 'oggi-persone__valore md-num', 'data-persone-valore': '' });
    const meno = h('button', { class: 'md-btn md-btn--secondario md-btn--icona', type: 'button', 'aria-label': 'Una persona in meno', 'data-persone': 'meno', onClick: () => { n -= 1; aggiorna(); } }, '−');
    const piu = h('button', { class: 'md-btn md-btn--secondario md-btn--icona', type: 'button', 'aria-label': 'Una persona in più', 'data-persone': 'piu', onClick: () => { n += 1; aggiorna(); } }, '+');
    function aggiorna() {
      n = Math.min(MAX_OSPITI + 1, Math.max(1, n));
      const k = n - 1;
      domanda.textContent = `Hai cucinato per ${n} ${n === 1 ? 'persona' : 'persone'}? (tu${k > 0 ? ` + ${k} ${k === 1 ? 'ospite' : 'ospiti'}` : ' da solo'})`;
      valore.textContent = String(n);
      meno.disabled = n <= 1;
      piu.disabled = n >= MAX_OSPITI + 1;
    }
    aggiorna();
    return apriFoglio({
      titolo: 'Persone a tavola',
      azione: { etichetta: 'Conferma', onClick: ({ chiudi }) => { chiudi(); onConferma(n); } },
      contenuto: h('div', { class: 'md-pila oggi-persone' }, domanda,
        h('div', { class: 'oggi-persone__contatore', role: 'group', 'aria-label': 'Persone a tavola' }, meno, valore, piu),
        h('p', { class: 'md-secondario oggi-nota' }, 'Ogni ospite mangia una porzione del piano: la dispensa scala gli ingredienti per tutti.')),
    });
  }

  /**
   * Secondo pulsante del toast più recente (accanto ad "Annulla"): "Ho cucinato per più persone". Il toast di base non conosce due azioni,
   * quindi il pulsante si aggiunge al suo elemento; chiude il toast e chiama `onClick`.
   */
  function aggiungiAzioneAlToast(etichetta, onClick) {
    const el = document.querySelector('.md-toast-contenitore')?.lastElementChild;
    if (!el) return;
    const annulla = el.querySelector('.md-toast__azione');
    const b = h('button', { class: 'md-toast__azione', type: 'button', 'data-toast-azione': 'piu-persone', onClick: () => { el.remove(); onClick(); } }, etichetta);
    // Due azioni: il testo occupa la riga intera e i pulsanti vanno sotto, allineati a destra.
    const riga = h('div', { class: 'md-toast__azioni' }, b);
    if (annulla) riga.append(annulla);
    el.classList.add('md-toast--doppia');
    el.append(riga);
  }

  return { contatore, avvisoMancanti, chiediPersone, aggiungiAzioneAlToast, foglioLista };
}
