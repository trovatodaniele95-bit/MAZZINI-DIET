// Statistiche di Progressi (F16, U3). Modulo puro: niente DOM, niente store.
//
// Regole dichiarate (valgono anche per le note mostrate a schermo):
// - Un giorno è "registrato" se nel diario ha almeno un pasto segnato "mangiato" o almeno un extra.
// - Un giorno è "completo" se è registrato e nessun pasto è rimasto "previsto" (tutti mangiati o saltati).
//   Le medie di kcal e macro e la stima del fabbisogno usano solo i giorni completi.
// - Aderenza = pasti "mangiato" senza grammi modificati ÷ pasti di tutti i giorni registrati.
//   Un pasto rimasto "previsto", "saltato" o con grammi cambiati non conta come aderente.
import { vistaGiorno } from '../oggi/diario.js';
import { confrontaObiettivi } from '../nutrizione/obiettivi.js';
import { arrotonda } from '../nutrizione/calcolo.js';
import { aggiungiGiorni, lunediDi, settimanaISO } from '../nucleo/date.js';
import { medieSettimanali, serie } from '../salute/medie.js';

export const KCAL_PER_KG = 7700; // indicativo
export const MIN_GIORNI_STIMA = 4;

const MACRO = ['kcal', 'proteine', 'carboidrati', 'grassi', 'fibre'];

/** Il giorno ha qualcosa di segnato nel diario? */
export function giornoRegistrato(rec) {
  if (!rec || typeof rec !== 'object') return false;
  if ((rec.extra ?? []).length > 0) return true;
  return Object.values(rec.pasti ?? {}).some((p) => p?.stato === 'mangiato');
}

/** Opzioni di vistaGiorno per un giorno: oggetto uguale per tutti i giorni, oppure funzione(data) → oggetto (come Oggi). */
function opzioniDel(opzioni, data) {
  return typeof opzioni === 'function' ? opzioni(data) : opzioni;
}

/** Sintesi di un solo giorno registrato, oppure null. */
function sintesiGiorno(catalogo, diario, data, opzioni) {
  if (!giornoRegistrato(diario?.[data])) return null;
  const v = vistaGiorno(catalogo, diario, data, opzioniDel(opzioni, data));
  const conta = { mangiato: 0, previsto: 0, saltato: 0 };
  let modificati = 0;
  let aderenti = 0;
  for (const p of v.pasti) {
    conta[p.stato] = (conta[p.stato] ?? 0) + 1;
    if (p.modificato) modificati++;
    if (p.stato === 'mangiato' && !p.modificato) aderenti++;
  }
  return {
    data, tipo: v.tipo, totali: v.totali.mangiato, kcalOk: confrontaObiettivi(v.totali.mangiato, v.obiettivi).kcal === 'ok',
    completo: conta.previsto === 0, pasti: v.pasti.length, conta, modificati, aderenti,
  };
}

/**
 * statisticheSettimanali(catalogo, diario, {oggi, settimane = 8, aggiustamentoKcal = 0, opzioni = null}) → array in ordine cronologico
 * `opzioni` (come vistaGiorno, da opzioniVistaDaStore) può essere una funzione(data) → opzioni, così ogni giorno
 * usa le stesse opzioni con cui lo mostra Oggi; senza `opzioni` vale solo `aggiustamentoKcal`.
 * (dalla meno recente) di settimane lunedì–domenica, fino a quella di `oggi` compresa:
 * { chiave, inizio, giorniRegistrati, giorniCompleti, giorniON, giorniInIntervallo,
 *   medie: {kcal, proteine, carboidrati, grassi, fibre} | null (sui giorni completi),
 *   pasti: {totale, mangiato, previsto, saltato, modificati, aderenti}, aderenza: 0–100 | null }
 */
export function statisticheSettimanali(catalogo, diario, { oggi, settimane = 8, aggiustamentoKcal = 0, opzioni = null } = {}) {
  const per = opzioni ?? { aggiustamentoKcal };
  const ultimoLunedi = lunediDi(oggi);
  const out = [];
  for (let i = settimane - 1; i >= 0; i--) {
    const inizio = aggiungiGiorni(ultimoLunedi, -7 * i);
    const giorni = [];
    for (let k = 0; k < 7; k++) {
      const d = aggiungiGiorni(inizio, k);
      if (d > oggi) break;
      const s = sintesiGiorno(catalogo, diario, d, per);
      if (s) giorni.push(s);
    }
    const completi = giorni.filter((g) => g.completo);
    const pasti = { totale: 0, mangiato: 0, previsto: 0, saltato: 0, modificati: 0, aderenti: 0 };
    for (const g of giorni) {
      pasti.totale += g.pasti;
      pasti.mangiato += g.conta.mangiato;
      pasti.previsto += g.conta.previsto;
      pasti.saltato += g.conta.saltato;
      pasti.modificati += g.modificati;
      pasti.aderenti += g.aderenti;
    }
    let medie = null;
    if (completi.length) {
      medie = {};
      for (const m of MACRO) medie[m] = arrotonda(completi.reduce((s, g) => s + g.totali[m], 0) / completi.length, m === 'kcal' ? 0 : 1);
    }
    out.push({
      chiave: settimanaISO(inizio).chiave, inizio,
      giorniRegistrati: giorni.length, giorniCompleti: completi.length,
      giorniON: giorni.filter((g) => g.tipo === 'ON').length,
      giorniInIntervallo: completi.filter((g) => g.kcalOk).length,
      medie, pasti,
      aderenza: pasti.totale ? Math.round((pasti.aderenti / pasti.totale) * 100) : null,
    });
  }
  return out;
}

/**
 * Aderenza (0–100) sul complesso delle ultime `n` settimane con registrazioni, oppure null se i giorni
 * registrati sono meno di `minGiorni` (poco per giudicare).
 */
export function aderenzaRecente(stat, { n = 2, minGiorni = 4 } = {}) {
  const ultime = stat.slice(-n);
  const giorni = ultime.reduce((s, w) => s + w.giorniRegistrati, 0);
  const tot = ultime.reduce((s, w) => s + w.pasti.totale, 0);
  const ok = ultime.reduce((s, w) => s + w.pasti.aderenti, 0);
  if (giorni < minGiorni || !tot) return null;
  return Math.round((ok / tot) * 100);
}

/**
 * Stima del fabbisogno reale dall'ultima coppia di settimane consecutive con peso medio e almeno `minGiorni`
 * giorni completi nella seconda: kcal medie − variazione del peso medio × 7.700 / 7. Solo informativa.
 * → {settimana, kcalMedie, deltaPeso, stima} oppure null.
 */
export function stimaFabbisogno(stat, misure) {
  const medie = new Map(medieSettimanali(misure, 'peso').map((s) => [s.inizio, s.media]));
  for (let i = stat.length - 1; i >= 0; i--) {
    const w = stat[i];
    const prec = aggiungiGiorni(w.inizio, -7);
    if (w.giorniCompleti < MIN_GIORNI_STIMA || !w.medie || !medie.has(w.inizio) || !medie.has(prec)) continue;
    const deltaPeso = medie.get(w.inizio) - medie.get(prec);
    return {
      settimana: w.inizio, kcalMedie: w.medie.kcal, deltaPeso: arrotonda(deltaPeso, 2),
      stima: Math.round(w.medie.kcal - (deltaPeso * KCAL_PER_KG) / 7),
    };
  }
  return null;
}

/**
 * Riga di sintesi in cima a Progressi: peso medio (media settimanale più recente), variazione settimanale
 * (differenza con la media della settimana precedente con peso, divisa per le settimane di distanza)
 * e variazione della vita nel periodo (`da` incluso, facoltativo). Valori non disponibili = null.
 */
export function sintesiMisure(misure, { da = null } = {}) {
  const medie = medieSettimanali(misure, 'peso');
  const ult = medie[medie.length - 1] ?? null;
  const prec = medie.length >= 2 ? medie[medie.length - 2] : null;
  let variazioneSettimanale = null;
  if (ult && prec) {
    const sett = Math.max(1, Math.round((Date.parse(`${ult.inizio}T00:00:00Z`) - Date.parse(`${prec.inizio}T00:00:00Z`)) / (7 * 86400000)));
    variazioneSettimanale = arrotonda((ult.media - prec.media) / sett, 2);
  }
  const vita = serie(misure, 'vita', { da });
  return {
    pesoMedio: ult ? arrotonda(ult.media, 1) : null,
    variazioneSettimanale,
    deltaVita: vita.length >= 2 ? arrotonda(vita[vita.length - 1].valore - vita[0].valore, 1) : null,
  };
}
