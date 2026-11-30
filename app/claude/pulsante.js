// Foglio "Chiedi a Claude" (SPEC §6.8 e §5.9). Nessuna chiamata di rete: il testo va a claude.ai con un link.
// Modalità guidate (F17), domande rapide (U26), anteprima di ciò che viene inviato, import di una ricetta proposta da Claude.
import { costruisciDatiPrompt } from './dati.js';
import { promptAdattato, linkClaude, LIMITE_URL, DOMANDE_RAPIDE, DOMANDE_PREDEFINITE } from './prompt.js';
import { validaRicettaClaude, aggiungiARicetteUtente } from './ricetta.js';
import { formattaData } from '../nucleo/date.js';
import { formattaKcal, formattaNumero } from '../nucleo/numeri.js';

const PROFILO_PREDEFINITO = { nome: 'Daniele', altezzaCm: null, annoNascita: null, note: '' };
const ATTESA_RIPIEGO_MS = 1500;
const DURATA_COPIATO_MS = 2000;
const MODALITA = [
  { valore: 'giornata', etichetta: 'Giornata' },
  { valore: 'stasera', etichetta: 'Stasera' },
  { valore: 'settimana', etichetta: 'Settimana' },
  { valore: 'ricetta', etichetta: 'Ricetta' },
];

/** Riga "Include: …" per la modalità e il livello di dettaglio usati. */
export function descriviInclusioni(modalita, livello) {
  const parti = [];
  if (modalita === 'ricetta') return 'Include: la tua richiesta, il formato JSON da usare e l\'elenco degli alimenti ammessi';
  if (modalita === 'settimana') parti.push('obiettivi di oggi', 'statistiche delle ultime 4 settimane (kcal, aderenza)');
  else {
    parti.push('giornata di oggi');
    if (livello >= 3) parti.push('ingredienti dei pasti');
    if (modalita === 'stasera') parti.push('kcal e proteine che restano', 'dispensa');
  }
  if (livello >= 1) parti.push(livello >= 2 ? 'ultime 7 misure' : 'ultima misura', 'profilo');
  return `Include: ${parti.join(', ')}`;
}

/** Apre il foglio con la domanda, il contatore dei caratteri e i pulsanti di apertura. */
export async function apri(ctx) {
  ctx.caricaStile(new URL('./claude.css', import.meta.url));
  const { h, apriFoglio, toast } = ctx.ui;
  const oggi = ctx.oggiISO();
  const impostazioni = { aggiustamentoKcal: 0, schemaClaude: 'claude', ...ctx.store.leggi('impostazioni', {}) };
  const schema = impostazioni.schemaClaude === 'https' ? 'https' : 'claude';

  let modalita = 'giornata';
  let base;
  const ricostruisci = () => {
    const dispensa = (ctx.store.leggi('dispensa', []) ?? []).filter((d) => d && typeof d.alimentoId === 'string' && d.grammi > 0);
    base = costruisciDatiPrompt({
      catalogo: ctx.catalogo,
      oggi,
      diario: ctx.store.leggi('diario', {}),
      misure: ctx.store.leggi('misure', { giorni: {} })?.giorni ?? {},
      profilo: { ...PROFILO_PREDEFINITO, ...ctx.store.leggi('profilo', {}) },
      impostazioni,
      valori: {
        mantenimento: ctx.store.leggi('mantenimento', null),
        pianoSettimana: ctx.store.leggi('pianoSettimana', {}),
        giorniOnAbituali: ctx.store.leggi('giorniOnAbituali', null),
        acqua: ctx.store.leggi('acqua', {}),
      },
      domanda: '',
      modalita,
      dispensa,
      richiesta: {
        ingredienti: campoIngredienti.value.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean),
        tempoMin: parseInt(campoTempo.value, 10) || null,
      },
    });
  };

  const campoDomanda = h('textarea', {
    id: 'claude-domanda', class: 'md-campo claude-domanda', rows: '3',
    placeholder: 'Scrivi qui la tua domanda', 'aria-label': 'La tua domanda',
    onInput: () => aggiorna(),
  });
  const campoIngredienti = h('input', {
    id: 'claude-ingredienti', class: 'md-campo', type: 'text', autocomplete: 'off', placeholder: 'es. zucchine, tonno, riso',
    'aria-label': 'Ingredienti che hai', onInput: () => aggiorna(true),
  });
  const campoTempo = h('input', {
    id: 'claude-tempo', class: 'md-campo', type: 'number', inputmode: 'numeric', min: '5', max: '120', placeholder: 'es. 20',
    'aria-label': 'Tempo massimo in minuti', onInput: () => aggiorna(true),
  });
  const zonaRicetta = h('div', { class: 'md-pila claude-ricetta', hidden: true },
    h('label', { class: 'claude-etichetta', for: 'claude-ingredienti' }, 'Ingredienti che hai'), campoIngredienti,
    h('label', { class: 'claude-etichetta', for: 'claude-tempo' }, 'Tempo massimo (minuti)'), campoTempo);
  const contatore = h('p', { class: 'md-secondario claude-contatore', 'aria-live': 'polite' });
  const inclusioni = h('summary', { class: 'claude-inclusioni' });
  const anteprima = h('pre', { class: 'claude-anteprima' });
  const linkBrowser = h('a', { class: 'md-btn md-btn--secondario md-btn--blocco', target: '_blank', rel: 'noopener' }, 'Apri claude.ai nel browser');
  const ripiego = h('div', { class: 'md-pila' }, linkBrowser);
  ripiego.hidden = true;

  /** Testo e link aggiornati dalla domanda corrente. */
  function calcola() {
    const p = promptAdattato({ ...base, domanda: campoDomanda.value }, { limite: LIMITE_URL, schema });
    return { ...p, urlBrowser: linkClaude(p.testo, { schema: 'https' }) };
  }

  function aggiorna(ricostruisciDati = false) {
    if (ricostruisciDati) ricostruisci();
    const p = calcola();
    campoDomanda.placeholder = DOMANDE_PREDEFINITE[modalita] ?? 'Scrivi qui la tua domanda';
    contatore.textContent = `${formattaNumero(p.url.length)} / ${formattaNumero(LIMITE_URL)} caratteri${p.troncato ? ' · domanda accorciata per entrare nel limite' : ''}`;
    inclusioni.textContent = `${descriviInclusioni(modalita, p.livello)}. Mostra il testo`;
    anteprima.textContent = p.testo;
    linkBrowser.href = p.urlBrowser;
  }

  const chipModalita = new Map();
  function scegliModalita(valore) {
    modalita = valore;
    for (const [v, b] of chipModalita) { b.classList.toggle('md-chip--attivo', v === valore); b.setAttribute('aria-pressed', String(v === valore)); }
    zonaRicetta.hidden = valore !== 'ricetta';
    ricostruisci();
    aggiorna();
  }

  function apriInClaude() {
    const p = calcola();
    location.href = p.url;
    if (schema === 'claude') {
      // Se la pagina è ancora visibile dopo un momento, il collegamento dell'app non si è aperto: si propone il browser.
      setTimeout(() => { if (document.visibilityState === 'visible') ripiego.hidden = false; }, ATTESA_RIPIEGO_MS);
    }
  }

  const bottoneCopia = h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: copiaTesto }, 'Copia testo');
  async function copiaTesto() {
    try {
      await navigator.clipboard.writeText(calcola().testo);
      // Nel foglio il toast coprirebbe i pulsanti: si cambia l'etichetta per 2 secondi.
      bottoneCopia.textContent = 'Copiato ✓';
      setTimeout(() => { bottoneCopia.textContent = 'Copia testo'; }, DURATA_COPIATO_MS);
    } catch {
      toast('Non riesco a copiare: seleziona il testo a mano', { tipo: 'errore' });
    }
  }

  /* ---------- Importa ricetta da Claude ---------- */
  function apriImportaRicetta() {
    const testo = h('textarea', { id: 'claude-incolla', class: 'md-campo claude-domanda', rows: '5', spellcheck: 'false', autocapitalize: 'off', placeholder: 'Incolla qui la risposta di Claude con il blocco JSON', 'aria-label': 'Risposta di Claude' });
    const esito = h('div', { class: 'md-pila claude-esito', 'aria-live': 'polite' });
    let foglioImporta;
    let valida = null;

    const salva = () => {
      if (!valida?.ok) return;
      try {
        ctx.store.aggiorna('ricette-utente', (ru) => aggiungiARicetteUtente(ru, valida.ricetta), { aggiunte: [], modificate: {}, nascoste: [] });
        const id = valida.ricetta.id;
        foglioImporta.chiudi();
        toast(`Ricetta "${valida.ricetta.nome}" salvata`, { tipo: 'ok', durata: 6000, azione: { etichetta: 'Apri', onClick: () => ctx.naviga(`ricette/${encodeURIComponent(id)}`) } });
      } catch (e) { toast(e.message, { tipo: 'errore' }); }
    };

    function controlla() {
      esito.replaceChildren();
      valida = null;
      if (!testo.value.trim()) return;
      valida = validaRicettaClaude(testo.value, ctx.catalogo);
      if (!valida.ok) {
        esito.append(h('p', { class: 'claude-errori-titolo' }, 'Non posso salvarla così:'),
          h('ul', { class: 'claude-elenco' }, valida.errori.map((m) => h('li', {}, m))),
          h('p', { class: 'md-secondario' }, 'Copia questi messaggi e chiedi a Claude di correggere la ricetta.'));
        return;
      }
      const r = valida.ricetta;
      const t = valida.totali;
      esito.append(
        h('h3', {}, r.nome),
        h('p', { class: 'md-num' }, `${formattaNumero(t.kcal)} kcal · P ${formattaNumero(t.proteine, 1)} · C ${formattaNumero(t.carboidrati, 1)} · G ${formattaNumero(t.grassi, 1)} · Fibre ${formattaNumero(t.fibre, 1)}`),
        h('p', { class: 'md-secondario' }, `${r.categoria} · ${r.cucina} · ${r.tempoMin} min · ${r.ingredienti.length} ingredienti`),
        ...(valida.avvisi.length ? [h('ul', { class: 'claude-elenco claude-elenco--avvisi' }, valida.avvisi.map((m) => h('li', {}, m)))] : []),
        h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: salva }, 'Salva tra le mie ricette'));
    }
    testo.addEventListener('input', controlla);

    const incolla = async () => {
      try {
        const t = await navigator.clipboard.readText();
        if (!t || !t.trim()) { toast('Gli appunti sono vuoti', { tipo: 'attenzione' }); return; }
        testo.value = t;
        controlla();
      } catch {
        toast('Non riesco a leggere gli appunti: incolla il testo a mano qui sotto.', { tipo: 'attenzione' });
        testo.focus();
      }
    };

    foglioImporta = apriFoglio({
      titolo: 'Importa ricetta da Claude',
      contenuto: h('div', { class: 'md-pila claude' },
        h('p', { class: 'md-secondario' }, 'Copia la risposta di Claude (con il blocco JSON) e incollala: l\'app controlla ingredienti, ruoli e grammi e calcola lei i valori nutrizionali.'),
        h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: incolla }, 'Incolla dagli appunti'),
        testo, esito),
    });
  }

  const mangiatoKcal = (ricostruisci(), base.totaliMangiato.kcal);
  const contenuto = h('div', { class: 'md-pila claude' },
    h('p', { class: 'claude-riepilogo' }, `${formattaData(oggi, 'lungo')} · ${formattaKcal(mangiatoKcal)} mangiate finora`),
    h('div', { class: 'md-chip-gruppo claude-rapide', role: 'group', 'aria-label': 'Domande rapide' },
      DOMANDE_RAPIDE.map((d) => h('button', {
        class: 'md-chip', type: 'button',
        onClick: () => { campoDomanda.value = d.domanda; scegliModalita(d.modalita); },
      }, d.etichetta))),
    h('div', { class: 'md-chip-gruppo claude-modalita', role: 'group', 'aria-label': 'Cosa includere' },
      MODALITA.map((m) => {
        const b = h('button', { class: 'md-chip', type: 'button', 'aria-pressed': 'false', onClick: () => scegliModalita(m.valore) }, m.etichetta);
        chipModalita.set(m.valore, b);
        return b;
      })),
    zonaRicetta,
    h('label', { class: 'claude-etichetta', for: 'claude-domanda' }, 'La tua domanda'),
    campoDomanda,
    contatore,
    h('details', { class: 'claude-dettagli' }, inclusioni, anteprima),
    h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: apriInClaude }, 'Apri in Claude'),
    bottoneCopia,
    h('button', { class: 'md-btn md-btn--fantasma md-btn--blocco', type: 'button', onClick: apriImportaRicetta }, 'Importa ricetta da Claude'),
    ripiego,
  );

  apriFoglio({ titolo: 'Chiedi a Claude', contenuto });
  scegliModalita('giornata');
}
