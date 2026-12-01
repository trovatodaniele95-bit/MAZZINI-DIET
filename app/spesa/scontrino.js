// Scontrino → dispensa (pacchetto SC, DECISIONI 56). Modulo puro: niente DOM, niente store.
// 1. analizzaScontrino(testo): righe di uno scontrino italiano → acquisti (descrizione, quantità o peso, prezzo, sconto) e totale.
// 2. proponiAlimento / preparaRighe: abbinamento di ogni riga a un alimento, usando prima la memoria (`scontrinoMemoria`).
// 3. Memoria: `scontrinoMemoria` = { versione: 1, righe: [{ chiave, testo, alimentoId|null, ignora, grammiPezzo|null, data, volte }] }.
//    La chiave è il testo della riga normalizzato (minuscolo, senza accenti, senza prezzi, quantità né pesi letti): lo stesso
//    prodotto in uno scontrino successivo ha la stessa chiave e riusa la risposta data l'ultima volta.
// 4. applicaScontrino: cosa cambia nello store alla conferma (voci spuntate, dispensa, memoria, totale).
import { arrotonda } from '../nutrizione/calcolo.js';
import { sommaInDispensa } from './dispensa.js';
import { eProdotto } from './genera.js';

/* ---------- Testo → righe ---------- */

const IMPORTO = String.raw`\d{1,5}\s?[,.]\s?\d{2}(?!\d)`;
const RE_IMPORTI = new RegExp(String.raw`-?${IMPORTO}`, 'g');
// Importo in fondo alla riga, con il codice IVA facoltativo ("A", "B", "22%", "*") e il segno meno anche dopo ("0,16-").
const RE_FINE = new RegExp(String.raw`(-?${IMPORTO})\s*(?:€|eur|euro)?\s*(?:[A-Za-z]|\d{1,2}\s?%|\*)?\s*(-)?\s*$`, 'i');
const RE_TOTALE = new RegExp(String.raw`^\s*totale(?:\s+(?:complessivo|euro|eur|da\s+pagare|dovuto|importo))?\s*(?:€|eur|euro)?\s*[:.]?\s*(?:€|eur|euro)?\s*(${IMPORTO})`, 'i');
const RE_IMPORTO_PAGATO = new RegExp(String.raw`^\s*importo\s+(?:pagato|da\s+pagare|dovuto)\s*(?:€|eur)?\s*[:.]?\s*(${IMPORTO})`, 'i');
// Peso letto: "0,532 kg x 2,99 €/kg" oppure "KG 0,532 x 2,99".
const PREZZO_KG = String.raw`\s*(?:€|eur|euro)?\s*(?:\/\s*(?:kg|hg)|al\s*kg)?`;
const RE_PESO = new RegExp(String.raw`(\d{1,3}(?:[.,]\d{1,3})?)\s*(kg|hg|gr|g)\b\s*[xX*]\s*(${IMPORTO})${PREZZO_KG}`, 'i');
const RE_PESO_INV = new RegExp(String.raw`\b(kg|hg|gr|g)\s*(\d{1,3}[.,]\d{1,3})\s*[xX*]\s*(${IMPORTO})${PREZZO_KG}`, 'i');
// Peso decimale in kg/hg senza prezzo al kg: "0,450 KG".
const RE_PESO_SOLO = /(?:^|\s)(\d{1,3}[.,]\d{1,3})\s*(kg|hg)\b/i;
// Quantità: "2 x 1,29" (con prezzo a due decimali, così "6X125G" non conta).
const RE_QUANTITA = new RegExp(String.raw`(?:^|\s)(\d{1,3})\s*[xX*]\s*(${IMPORTO})`);
const RE_SCONTO = /^\W*(sconto|scont\.|promo|promozione|offerta|riduzione|risparmio|abbuono|coupon|buono\s+sconto|ribasso|sc\.|sconti)\b/i;
const RE_IGNORA = /^\W*(subtotale|totale|imponibile|iva\b|di cui|resto|contant|pagament|bancomat|importo|arrotond|n\.?\s*art|num\.?\s*art|nr\.?\s*art|documento|scontrino|doc\.|cassa|cassiere|operatore|p\.?\s?iva|c\.?\s?f\.|cod\.?\s*fisc|tel\b|tel\.|via\b|viale\b|piazza\b|corso\b|grazie|arrivederci|punti\b|saldo\b|data\b|ora\b|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/i;

const numero = (s) => Number(String(s).replace(/\s/g, '').replace(',', '.'));
/** Importo da testo "1,29" / "1.29" / "1, 29" (anche negativo). */
export function leggiEuro(s) {
  const n = numero(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

/** Normalizza per confronti: minuscolo, senza accenti. */
const senzaAccenti = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * Chiave di una riga: la descrizione normalizzata. Toglie codici lunghi, punteggiatura e spazi doppi; "500 g" diventa "500g".
 * Due righe dello stesso prodotto in scontrini diversi hanno la stessa chiave.
 */
export function chiaveRiga(descrizione) {
  return senzaAccenti(descrizione)
    // Pesi letti ("0,450 kg", "1,2 kg"), prezzi ("5,40", "2,99 €/kg") e quantità ("2 x") non fanno parte del prodotto.
    .replace(/\d+\s?[.,]\s?\d+\s*(?:kg|hg|gr|g|ml|cl|lt|l)?\b\s*(?:€|eur|euro)?(?:\s*\/\s*(?:kg|hg))?/g, ' ')
    .replace(/(?:^|\s)\d{1,3}\s*[x*](?=\s|$)/g, ' ')
    .replace(/(?:€|eur|euro)\s*\/\s*(?:kg|hg)|\/\s*(?:kg|hg)/g, ' ')
    .replace(/(\d)\s+(kg|gr|g|ml|cl|lt|l)\b/g, '$1$2')
    .replace(/[^a-z0-9% ]+/g, ' ')
    .split(' ').filter((t) => t && !/^\d{5,}$/.test(t)).join(' ');
}

/** Formato letto dalla descrizione ("500G", "1L", "6X125G") in grammi o millilitri; null se non c'è. */
export function formatoDaDescrizione(descrizione) {
  const t = senzaAccenti(descrizione).replace(/,/g, '.');
  const u = { kg: 1000, g: 1, gr: 1, l: 1000, lt: 1000, cl: 10, ml: 1 };
  const m = t.match(/(?:(\d{1,2})\s*x\s*)?(\d{1,4}(?:\.\d{1,3})?)\s*(kg|gr|g|ml|cl|lt|l)\b/);
  if (!m) return null;
  const v = Number(m[2]) * u[m[3]] * (m[1] ? Number(m[1]) : 1);
  return Number.isFinite(v) && v > 0 && v <= 20000 ? arrotonda(v, 1) : null;
}

const pesoInGrammi = (valore, unita) => {
  const v = numero(valore);
  const f = { kg: 1000, hg: 100, g: 1, gr: 1 }[unita.toLowerCase()];
  return Number.isFinite(v) && f ? arrotonda(v * f, 1) : null;
};

/** Toglie da una descrizione ciò che non la descrive: codici a inizio riga, asterischi, parole "peso/netto", "€/kg". */
function pulisciDescrizione(s) {
  return s.replace(/\b(peso|netto|lordo|prezzo)\b/gi, ' ').replace(/(?:€|eur|euro)\s*\/\s*(?:kg|hg)|\/\s*(?:kg|hg)/gi, ' ')
    .replace(/^\W*\d{5,}\s+/, '').replace(/^[\s*#.\-:]+|[\s*#.\-:€]+$/g, '').replace(/\s{2,}/g, ' ').trim();
}

const haLettere = (s) => (s.match(/\p{L}/gu) ?? []).length >= 2;

/**
 * analizzaScontrino(testo) → { righe, totale, sommaRighe, scartate }.
 * righe: [{ testo, chiave, quantita|null, pesoGrammi|null, formatoGrammi|null, prezzo|null, sconto }] nell'ordine dello scontrino.
 * Formati: "DESCRIZIONE  1,29 A"; "DESCRIZIONE 2 x 1,19  2,38"; descrizione sola e riga seguente "2 x 1,19  2,38";
 * a peso "BANANE" + "0,532 kg x 2,99 €/kg  1,59" (anche "PESO KG 0,532 x 2,99"); sconti ("SCONTO", "PROMO", importi negativi)
 * attribuiti alla riga precedente. Si ferma al "TOTALE": intestazione, IVA, pagamenti e resto sono ignorati.
 * `totale` è il totale letto (null se manca); `sommaRighe` la somma dei prezzi netti, per accorgersi di righe perse.
 */
export function analizzaScontrino(testo) {
  const righe = [];
  const scartate = [];
  let totale = null;
  let pendente = null; // descrizione senza prezzo, in attesa della riga con peso/quantità
  const ultima = () => righe[righe.length - 1] ?? null;

  const nuova = (desc, extra) => {
    const r = { testo: desc, chiave: chiaveRiga(desc), quantita: null, pesoGrammi: null, formatoGrammi: formatoDaDescrizione(desc), prezzo: null, sconto: 0, ...extra };
    righe.push(r);
    return r;
  };

  for (const grezza of String(testo ?? '').split(/\r?\n/)) {
    const L = grezza.replace(/\s+/g, ' ').trim();
    if (!L) continue;
    const t = L.match(RE_TOTALE) ?? L.match(RE_IMPORTO_PAGATO);
    if (t) { totale = leggiEuro(t[1]); break; } // dopo il totale restano IVA, pagamenti e resto
    if (/^\W*subtotale/i.test(L)) { pendente = null; continue; }

    let resto = L;
    // Peso letto e quantità si tolgono dalla riga prima di cercare descrizione e prezzo.
    let pesoGrammi = null; let prezzoKg = null; let quantita = null; let prezzoUnita = null;
    let m = resto.match(RE_PESO);
    if (m) { pesoGrammi = pesoInGrammi(m[1], m[2]); prezzoKg = leggiEuro(m[3]); resto = resto.replace(m[0], ' '); }
    else if ((m = resto.match(RE_PESO_INV))) { pesoGrammi = pesoInGrammi(m[2], m[1]); prezzoKg = leggiEuro(m[3]); resto = resto.replace(m[0], ' '); }
    // Peso sulla stessa riga della descrizione ("PETTO POLLO 0,450 KG 5,40"): è la quantità letta, non un formato di confezione.
    if (pesoGrammi === null && (m = resto.match(RE_PESO_SOLO))) { pesoGrammi = pesoInGrammi(m[1], m[2]); resto = resto.replace(m[0], ' '); }
    if (pesoGrammi === null && (m = resto.match(RE_QUANTITA))) { quantita = Number(m[1]); prezzoUnita = leggiEuro(m[2]); resto = resto.replace(m[0], ' '); }

    // Prezzo di riga: l'ultimo importo.
    let prezzo = null;
    const f = resto.match(RE_FINE);
    if (f) {
      prezzo = leggiEuro(f[1]);
      if (f[2] && prezzo > 0) prezzo = -prezzo; // "0,16-"
      resto = resto.slice(0, f.index);
    }
    const desc = pulisciDescrizione(resto.replace(RE_IMPORTI, ' '));
    const modifica = pesoGrammi !== null || quantita !== null;
    // Prezzo calcolato da "peso × prezzo al kg" o "quantità × prezzo" quando la riga non riporta il totale.
    const calcolato = pesoGrammi !== null && prezzoKg !== null ? arrotonda((pesoGrammi / 1000) * prezzoKg, 2)
      : quantita !== null && prezzoUnita !== null ? arrotonda(quantita * prezzoUnita, 2) : null;

    // Sconti: riga che lo dichiara o importo negativo → alla riga precedente.
    if ((RE_SCONTO.test(desc) || (prezzo !== null && prezzo < 0)) && !modifica) {
      const u = ultima();
      if (u && prezzo !== null) u.sconto = arrotonda(u.sconto + Math.abs(prezzo), 2);
      else scartate.push(L);
      pendente = null;
      continue;
    }
    if (RE_IGNORA.test(L) && !modifica) { scartate.push(L); pendente = null; continue; }

    if (!haLettere(desc)) {
      // Riga di sola quantità/peso/prezzo: completa la descrizione in attesa o la riga precedente.
      if (modifica || prezzo !== null) {
        const dest = pendente ? nuova(pendente, {}) : ultima();
        if (pendente) pendente = null;
        if (!dest) { scartate.push(L); continue; }
        if (pesoGrammi !== null) dest.pesoGrammi = pesoGrammi;
        if (quantita !== null) dest.quantita = quantita;
        const tot = prezzo !== null && prezzo > 0 ? prezzo : calcolato;
        if (tot !== null && (dest.prezzo === null || modifica)) dest.prezzo = tot;
      } else scartate.push(L);
      continue;
    }

    if (prezzo === null && !modifica) { pendente = desc; continue; } // descrizione sola: forse il peso è sulla riga dopo
    pendente = null;
    nuova(desc, { quantita, pesoGrammi, prezzo: prezzo !== null && prezzo > 0 ? prezzo : calcolato });
  }

  const sommaRighe = arrotonda(righe.reduce((t, r) => t + Math.max(0, (r.prezzo ?? 0) - r.sconto), 0), 2);
  return { righe, totale, sommaRighe, scartate };
}

/* ---------- Abbinamento a un alimento ---------- */

const PAROLE_VUOTE = new Set(['di', 'del', 'della', 'dei', 'delle', 'da', 'in', 'al', 'alla', 'allo', 'con', 'senza', 'e', 'il', 'la', 'le', 'lo', 'un', 'una', 'uno', 'per', 'kg', 'gr', 'ml', 'lt', 'cl', 'pz', 'conf', 'x', 'bio', 'fresco', 'fresca', 'freschi', 'fresche']);
// Abbreviazioni frequenti sugli scontrini (la chiave è già senza accenti).
const ABBREVIAZIONI = {
  parz: 'parzialmente', screm: 'scremato', scremat: 'scremato', integr: 'integrale', pom: 'pomodori', pomod: 'pomodori', mozz: 'mozzarella',
  prosc: 'prosciutto', parm: 'parmigiano', reggiano: 'parmigiano', grana: 'grana', tacch: 'tacchino', macin: 'macinato', ins: 'insalata',
  yog: 'yogurt', yogh: 'yogurt', gr: 'greco', fiocc: 'fiocchi', tonn: 'tonno', salm: 'salmone', cioc: 'cioccolato', ciocc: 'cioccolato',
  banane: 'banana', zucch: 'zucchine', melanz: 'melanzane', peper: 'peperoni', pat: 'patate', cipol: 'cipolla', carot: 'carote',
};

/** Parole significative di una descrizione (senza numeri, unità, articoli), con le abbreviazioni espanse. */
export function parole(testo) {
  return chiaveRiga(testo).split(' ')
    .map((t) => t.replace(/%$/, ''))
    .filter((t) => t.length >= 3 && !/\d/.test(t) && !PAROLE_VUOTE.has(t))
    .map((t) => ABBREVIAZIONI[t] ?? t);
}
const radice = (t) => (t.length > 3 ? t.replace(/[aeio]$/, '') : t);
/** Due parole coincidono se hanno la stessa radice (singolare/plurale) o una è un'abbreviazione di almeno 4 lettere dell'altra. */
const stessaParola = (a, b) => {
  if (a === b) return true;
  const ra = radice(a); const rb = radice(b);
  if (ra === rb) return true;
  const [corta, lunga] = a.length <= b.length ? [a, b] : [b, a];
  return corta.length >= 4 && lunga.startsWith(corta);
};

const SOGLIA_PROPOSTA = 0.5;

/**
 * proponiAlimento(descrizione, alimenti, { listaIds }) → { alimento, punteggio } | null.
 * Somiglianza (coefficiente di Dice sulle parole) con il nome dell'alimento; le parole dei tag contano la metà. `listaIds` (Set di id
 * di alimenti della lista della spesa) dà un piccolo vantaggio a parità. Sotto 0,5 non propone nulla.
 */
export function proponiAlimento(descrizione, alimenti, { listaIds = null } = {}) {
  const pr = parole(descrizione);
  if (!pr.length) return null;
  let migliore = null;
  for (const a of alimenti) {
    const pa = parole(a.nome ?? a.id);
    if (!pa.length) continue;
    const libere = new Set(pa.keys());
    let punti = 0;
    for (const p of pr) {
      const i = [...libere].find((k) => stessaParola(p, pa[k]));
      if (i !== undefined) { libere.delete(i); punti += 1; continue; }
      if ((a.tag ?? []).some((tg) => stessaParola(p, senzaAccenti(tg)))) punti += 0.5;
    }
    if (punti === 0) continue;
    const dice = (2 * punti) / (pr.length + pa.length);
    const punteggio = Math.min(1, dice + (listaIds?.has(a.id) ? 0.12 : 0));
    if (dice < SOGLIA_PROPOSTA && punteggio < SOGLIA_PROPOSTA) continue;
    if (!migliore || punteggio > migliore.punteggio + 1e-9 || (Math.abs(punteggio - migliore.punteggio) < 1e-9 && pa.length < migliore.n)) migliore = { alimento: a, punteggio, n: pa.length };
  }
  return migliore ? { alimento: migliore.alimento, punteggio: arrotonda(migliore.punteggio, 2) } : null;
}

/** Grammi (o ml) di un pezzo/confezione quando non si sa altro: il formato letto, il pezzo dell'alimento, la sua confezione. */
export function grammiPezzoPredefinito(alimento, formatoGrammi = null) {
  if (formatoGrammi > 0) return formatoGrammi;
  if (alimento?.unita?.grammi > 0) return alimento.unita.grammi;
  if (alimento?.confezione?.grammi > 0) return alimento.confezione.grammi;
  return null;
}

/** Grammi totali di una riga: il peso letto, oppure pezzi × grammi per pezzo. null se non si sa. */
export function grammiRiga(r) {
  if (r.ignora) return 0;
  if (r.peso > 0) return arrotonda(r.peso, 1);
  if (r.pezzi > 0 && r.grammiPezzo > 0) return arrotonda(r.pezzi * r.grammiPezzo, 1);
  return null;
}

/** Cosa manca a una riga per poterla confermare (null se è completa). Una riga ignorata è sempre completa. */
export function cosaManca(r) {
  if (r.ignora) return null;
  if (!r.alimentoId) return 'Scegli l\'alimento o ignora la riga';
  if (r.metti && !(grammiRiga(r) > 0)) return 'Indica la quantità';
  return null;
}

/**
 * preparaRighe(letto, { memoria, alimenti (Map id → alimento), listaIds }) → righe di lavoro per il foglio di revisione.
 * stato: 'riconosciuta' (risposta già data in uno scontrino precedente), 'proposta' (alimento suggerito, da confermare), 'da-scegliere'.
 */
export function preparaRighe(righeLette, { memoria = null, alimenti, listaIds = null } = {}) {
  return righeLette.map((r, i) => {
    const base = {
      id: i, testo: r.testo, chiave: r.chiave, prezzo: r.prezzo, sconto: r.sconto ?? 0, formatoGrammi: r.formatoGrammi ?? null,
      peso: r.pesoGrammi ?? null, pezzi: r.quantita ?? 1, ignora: false, alimentoId: null, grammiPezzo: null, metti: true, stato: 'da-scegliere',
    };
    const m = cercaInMemoria(memoria, r.chiave);
    if (m?.ignora) return { ...base, ignora: true, stato: 'riconosciuta' };
    const a = m?.alimentoId ? alimenti.get(m.alimentoId) : null;
    if (a) return { ...base, alimentoId: a.id, grammiPezzo: m.grammiPezzo ?? grammiPezzoPredefinito(a, base.formatoGrammi), stato: 'riconosciuta' };
    const p = proponiAlimento(r.testo, alimenti.values(), { listaIds });
    if (p) return { ...base, alimentoId: p.alimento.id, grammiPezzo: grammiPezzoPredefinito(p.alimento, base.formatoGrammi), stato: 'proposta' };
    return base;
  });
}

/* ---------- Memoria ---------- */

export const MAX_MEMORIA = 400;
export const MEMORIA_VUOTA = Object.freeze({ versione: 1, righe: [] });

/** Memoria valida da qualunque valore salvato (backup vecchi senza la chiave, dati rovinati): le voci non valide si scartano. */
export function leggiMemoria(valore) {
  const righe = Array.isArray(valore?.righe) ? valore.righe : [];
  const buone = righe.filter((x) => x && typeof x.chiave === 'string' && x.chiave
    && (x.ignora === true || typeof x.alimentoId === 'string'))
    .map((x) => ({
      // Le chiavi salvate prima (con pesi e prezzi dentro) si ricalcolano dal testo con la regola nuova.
      chiave: (typeof x.testo === 'string' && chiaveRiga(x.testo)) || x.chiave, testo: typeof x.testo === 'string' ? x.testo : x.chiave, alimentoId: x.ignora === true ? null : x.alimentoId, ignora: x.ignora === true,
      grammiPezzo: Number.isFinite(x.grammiPezzo) && x.grammiPezzo > 0 ? x.grammiPezzo : null,
      data: typeof x.data === 'string' ? x.data : '', volte: Number.isFinite(x.volte) && x.volte > 0 ? Math.floor(x.volte) : 1,
    }));
  const viste = new Set();
  const uniche = buone.filter((x) => !viste.has(x.chiave) && viste.add(x.chiave));
  return { versione: 1, righe: uniche.slice(0, MAX_MEMORIA) };
}

export function cercaInMemoria(memoria, chiave) {
  return leggiMemoria(memoria).righe.find((x) => x.chiave === chiave) ?? null;
}

/**
 * registraInMemoria(memoria, risposte, oggi) → nuova memoria. `risposte` = [{ chiave, testo, alimentoId|null, ignora, grammiPezzo|null }].
 * Una chiave già nota viene aggiornata (e conta una volta in più); se si supera il massimo si scartano le meno recenti.
 */
export function registraInMemoria(memoria, risposte, oggi) {
  const righe = leggiMemoria(memoria).righe.map((x) => ({ ...x }));
  for (const r of risposte) {
    if (!r?.chiave || (!r.ignora && !r.alimentoId)) continue;
    const voce = {
      chiave: r.chiave, testo: r.testo ?? r.chiave, alimentoId: r.ignora ? null : r.alimentoId, ignora: !!r.ignora,
      grammiPezzo: r.ignora || !(r.grammiPezzo > 0) ? null : arrotonda(r.grammiPezzo, 1), data: oggi ?? '', volte: 1,
    };
    const i = righe.findIndex((x) => x.chiave === r.chiave);
    if (i >= 0) righe[i] = { ...voce, volte: righe[i].volte + 1 }; else righe.push(voce);
  }
  righe.sort((a, b) => b.data.localeCompare(a.data));
  return { versione: 1, righe: righe.slice(0, MAX_MEMORIA) };
}

export function rimuoviDaMemoria(memoria, chiave) {
  return { versione: 1, righe: leggiMemoria(memoria).righe.filter((x) => x.chiave !== chiave) };
}

/** Corregge una voce della memoria (alimento, "non è cibo", grammi per pezzo). */
export function correggiInMemoria(memoria, chiave, modifiche) {
  return { versione: 1, righe: leggiMemoria(memoria).righe.map((x) => (x.chiave === chiave ? leggiMemoria({ righe: [{ ...x, ...modifiche }] }).righe[0] ?? x : x)) };
}

/* ---------- Conferma ---------- */

/**
 * applicaScontrino({ righe, spesa, lista, dispensa, memoria, oggi, totale }) → { spesa, dispensa, memoria, riepilogo }. Non muta gli input.
 * - le voci della lista (e i prodotti a mano) con lo stesso alimento delle righe si segnano come prese, anche per una quantità parziale;
 * - le righe con alimento e "Metti in dispensa" si sommano alla dispensa, anche se non erano in lista;
 * - ogni riga risolta (alimento o "non è cibo") si salva nella memoria;
 * - `spesa.daScontrino` ricorda gli alimenti già messi in dispensa dallo scontrino (così "Chiudi spesa" non li somma due volte);
 * - `spesa.totaleScontrini` accumula il totale letto, che "Chiudi spesa" propone nel suo campo.
 * Le righe senza alimento e non ignorate non fanno nulla (il foglio non le lascia confermare).
 */
export function applicaScontrino({ righe, spesa, lista = null, dispensa = [], memoria = null, oggi = '', totale = null }) {
  const attive = righe.filter((r) => !r.ignora && r.alimentoId);
  const inLista = new Set((lista?.reparti ?? []).flatMap((x) => x.voci).filter((v) => !v.inDispensa).map((v) => v.alimentoId));
  const spuntati = new Set(spesa?.spuntati ?? []);
  const manuali = (spesa?.vociManuali ?? []).filter(eProdotto);
  let spuntate = 0;
  const alimentiInLista = new Set();
  for (const r of attive) {
    if (inLista.has(r.alimentoId)) { if (!spuntati.has(r.alimentoId)) spuntate += 1; spuntati.add(r.alimentoId); alimentiInLista.add(r.alimentoId); }
    for (const m of manuali) if (m.alimentoId === r.alimentoId) { if (!spuntati.has(m.id)) spuntate += 1; spuntati.add(m.id); alimentiInLista.add(r.alimentoId); }
  }
  const daMettere = attive.filter((r) => r.metti && grammiRiga(r) > 0).map((r) => ({ alimentoId: r.alimentoId, grammi: grammiRiga(r), metti: true }));
  const { dispensa: nuovaDispensa, aggiunti } = sommaInDispensa(dispensa, daMettere);
  const nuovaMemoria = registraInMemoria(memoria, righe.map((r) => ({
    chiave: r.chiave, testo: r.testo, alimentoId: r.alimentoId, ignora: r.ignora, grammiPezzo: r.peso > 0 ? null : r.grammiPezzo, // un peso letto è la quantità acquistata: i grammi per pezzo si ricordano solo per gli acquisti a pezzi
  })), oggi);
  const messi = new Set(daMettere.map((x) => x.alimentoId));
  const nuovaSpesa = {
    ...spesa, spuntati: [...spuntati],
    daScontrino: [...new Set([...(spesa?.daScontrino ?? []), ...messi])],
    totaleScontrini: Number.isFinite(totale) && totale > 0 ? arrotonda((Number(spesa?.totaleScontrini) || 0) + totale, 2) : (Number(spesa?.totaleScontrini) || 0),
  };
  return {
    spesa: nuovaSpesa, dispensa: nuovaDispensa, memoria: nuovaMemoria,
    riepilogo: {
      righe: righe.length, ignorate: righe.filter((r) => r.ignora).length, spuntate, inDispensa: messi.size,
      fuoriLista: [...messi].filter((id) => !alimentiInLista.has(id)).length, aggiunti,
    },
  };
}
