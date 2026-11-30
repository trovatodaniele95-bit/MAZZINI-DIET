// Prompt per Claude (SPEC §5.9). Modulo puro: niente DOM, niente rete.
import { formattaNumero, formattaMacro, formattaQuantita } from '../nucleo/numeri.js';
import { formattaData } from '../nucleo/date.js';
import { confrontaObiettivi } from '../nutrizione/obiettivi.js';

export const LIMITE_URL = 14000;
export const DOMANDA_PREDEFINITA = 'Dimmi se la giornata va bene e cosa posso migliorare.';

const PREFISSI = { claude: 'claude://claude.ai/new?q=', https: 'https://claude.ai/new?q=' };

/** Numero con al massimo `decimali` cifre, senza zeri finali: num(70.4, 2) = "70,4"; num(71, 2) = "71". */
function num(x, decimali = 1) {
  const s = formattaNumero(x, decimali);
  return s.includes(',') ? s.replace(/0+$/, '').replace(/,$/, '') : s;
}

/** Macro di un totale: "2.475 kcal · P 201,3 · C 259,4 · G 68,7 · Fibre 38,7". */
function riepilogoMacro(t) {
  return `${formattaNumero(t.kcal)} kcal · P ${formattaMacro(t.proteine)} · C ${formattaMacro(t.carboidrati)} · G ${formattaMacro(t.grassi)} · Fibre ${formattaMacro(t.fibre)}`;
}

function righePasti(dati, livello) {
  const righe = [];
  for (const p of dati.pasti) {
    righe.push(`[${p.stato}] ${p.nome}: ${riepilogoMacro(p.totali)}`);
    if (livello >= 3 && p.voci?.length) {
      righe.push(`  ${p.voci.map((v) => (v.qb ? `${v.nome} q.b.` : `${v.nome} ${formattaQuantita(v.grammi)}`)).join(', ')}`);
    }
  }
  return righe;
}

function righeUltimiDati(dati, livello) {
  const n = livello >= 2 ? 7 : 1;
  const m = dati.misure ?? {};
  const serie = (lista) => (lista ?? []).slice(-n);
  const righe = [];
  const voci = (etichetta, lista, fmt, extra = '') => {
    const v = serie(lista);
    if (v.length) righe.push(`${etichetta}: ${v.map((x) => `${formattaData(x.data, 'giorno-mese')} ${fmt(x.valore)}`).join(' · ')}${extra}`);
  };
  const mediaPeso = m.mediaPesoSettimana != null ? ` (media settimana ${num(m.mediaPesoSettimana, 2)} kg)` : '';
  voci('Peso', m.peso, (v) => `${num(v, 2)} kg`, mediaPeso);
  voci('Massa grassa', m.massaGrassa, (v) => `${num(v, 1)} %`);
  voci('Vita', m.vita, (v) => `${num(v, 1)} cm`);
  voci('Passi', m.passi, (v) => formattaNumero(v, 0));
  voci('Sonno', m.sonnoMin, (min) => `${Math.floor(min / 60)} h ${min % 60} min`);
  if (dati.suggerimento?.titolo) righe.push(`Suggerimento dell'app: ${dati.suggerimento.titolo}`);
  return righe;
}

function righeProfilo(p) {
  const parti = [];
  const presente = (x) => x !== null && x !== undefined && String(x).trim() !== '';
  if (presente(p?.altezzaCm)) parti.push(`Altezza: ${formattaNumero(p.altezzaCm)} cm`);
  if (presente(p?.annoNascita)) parti.push(`Anno di nascita: ${p.annoNascita}`);
  if (presente(p?.note)) parti.push(`Note: ${String(p.note).trim()}`);
  return parti.length ? [parti.join(' · ')] : [];
}

/**
 * costruisciPrompt(dati, {livello}) → testo. livello 3 = tutto; 2 = senza righe degli ingredienti;
 * 1 = come 2 con un solo ultimo valore per serie; 0 = solo giornata, totali, confronto e domanda.
 */
export function costruisciPrompt(dati, { livello = 3 } = {}) {
  const lv = Math.max(0, Math.min(3, Math.trunc(livello)));
  const nome = String(dati.profilo?.nome ?? '').trim();
  const o = dati.obiettivi;
  const c = confrontaObiettivi(dati.totaliPrevisto, o);
  const domanda = String(dati.domanda ?? '').trim() || DOMANDA_PREDEFINITA;

  const intro = `${nome ? `Ciao Claude! Sono ${nome} e uso` : 'Ciao Claude! Uso'} l'app Mazzini Diet per seguire il mio piano alimentare (ricomposizione corporea). Ecco il riepilogo; rispondi in italiano.`;

  const sezioni = [
    ['== GIORNATA ==', [
      `Data: ${formattaData(dati.data, 'lungo').toLowerCase()} · giorno ${dati.tipo}`,
      `Obiettivi: ${formattaNumero(o.kcal[0])}–${formattaNumero(o.kcal[1])} kcal · proteine ${formattaNumero(o.proteine[0])}–${formattaNumero(o.proteine[1])} g · carboidrati ~${formattaMacro(o.carboidrati)} g · grassi ~${formattaMacro(o.grassi)} g · fibre ≥ ${formattaNumero(o.fibreMin)} g`,
    ]],
    ['== PASTI ==', [
      ...(lv >= 1 ? righePasti(dati, lv) : []),
      `Totale mangiato: ${riepilogoMacro(dati.totaliMangiato)}`,
      `Totale previsto a fine giornata: ${riepilogoMacro(dati.totaliPrevisto)}`,
      `Rispetto agli obiettivi (previsto): kcal ${c.kcal} · proteine ${c.proteine} · carboidrati ${c.carboidrati} · grassi ${c.grassi} · fibre ${c.fibre}`,
    ]],
  ];
  if (lv >= 1) {
    const righeDati = righeUltimiDati(dati, lv);
    if (righeDati.length) sezioni.push(['== ULTIMI DATI ==', righeDati]);
    const profilo = righeProfilo(dati.profilo);
    if (profilo.length) sezioni.push(['== PROFILO ==', profilo]);
  }
  sezioni.push(['== DOMANDA ==', [domanda]]);

  return [intro, ...sezioni.map(([titolo, righe]) => [titolo, ...righe].join('\n'))].join('\n\n');
}

/** linkClaude(testo, {schema}) → URL di apertura con il testo codificato. */
export function linkClaude(testo, { schema = 'claude' } = {}) {
  return (schema === 'https' ? PREFISSI.https : PREFISSI.claude) + encodeURIComponent(testo);
}

const entra = (testo, limite) => linkClaude(testo, { schema: 'claude' }).length <= limite;

/** Il numero più alto k in [0, max] per cui ok(k) è vero (ok monotona), oppure -1. */
function massimo(max, ok) {
  let lo = 0;
  let hi = max;
  let migliore = -1;
  while (lo <= hi) {
    const mezzo = (lo + hi) >> 1;
    if (ok(mezzo)) { migliore = mezzo; lo = mezzo + 1; } else hi = mezzo - 1;
  }
  return migliore;
}

/**
 * promptAdattato(dati, {limite, schema}) → {testo, url, livello, troncato}.
 * Scende di livello (3 → 0) finché il link sta nel limite; se nemmeno il livello 0 ci sta, accorcia la domanda.
 */
export function promptAdattato(dati, { limite = LIMITE_URL, schema = 'claude' } = {}) {
  for (let livello = 3; livello >= 0; livello--) {
    const testo = costruisciPrompt(dati, { livello });
    if (entra(testo, limite)) return { testo, url: linkClaude(testo, { schema }), livello, troncato: false };
  }
  const domanda = Array.from(String(dati.domanda ?? '').trim() || DOMANDA_PREDEFINITA);
  const con = (k) => costruisciPrompt({
    ...dati,
    domanda: k >= domanda.length ? domanda.join('') : `${domanda.slice(0, k).join('')}…`,
  }, { livello: 0 });
  const k = massimo(domanda.length - 1, (n) => entra(con(n), limite));
  let testo;
  if (k >= 0) {
    testo = con(k);
  } else {
    // Nemmeno la domanda accorciata ci sta (es. note del profilo molto lunghe): si accorcia il testo.
    const base = con(0);
    const p = massimo(base.length, (n) => entra(`${base.slice(0, n)}…`, limite));
    testo = p >= 0 ? `${base.slice(0, p)}…` : '…';
  }
  return { testo, url: linkClaude(testo, { schema }), livello: 0, troncato: true };
}
