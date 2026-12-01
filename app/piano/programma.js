// Programmazione dei giorni (scheda Settimana, S1). Modulo puro: niente DOM, niente store.
// Unica fonte dei dati: `pianoSettimana` (vedi piano/settimana.js). Un giorno ha già scelte nel diario solo se l'utente le ha
// fatte da Oggi: in quel caso la precedenza resta quella di Oggi (diario > piano > predefinito, `vistaGiorno`) e ogni cambio
// fatto dalla Settimana viene scritto anche nel diario di quel giorno, così le due schermate non si contraddicono mai.
import { vistaGiorno, conScelta, vociPerse } from '../oggi/diario.js';
import { conPianoGiorno } from './settimana.js';
import { aggiungiGiorni } from '../nucleo/date.js';

/** Quanti giorni mostra la Settimana, a partire da oggi. */
export const GIORNI_PROGRAMMABILI = 14;

/** I prossimi `n` giorni (AAAA-MM-GG), oggi per primo. */
export const giorniProgrammabili = (oggi, n = GIORNI_PROGRAMMABILI) => Array.from({ length: n }, (_, i) => aggiungiGiorni(oggi, i));

/**
 * Cambia tipo, pizza, pranzo, cena o dolce di un giorno (non mutando nulla).
 * `dati` = { catalogo, diario, piano, opzioniDi(dataISO) } (opzioniDi = opzioniVista dello store per quella data).
 * → { piano, diario, perse } con `perse` = pasti i cui grammi modificati tornerebbero al piano (da confermare con l'utente);
 * oppure `null` se `data` è prima di `oggi` (i giorni passati non si modificano da qui).
 */
export function cambiaGiorno(dati, data, cambi, { oggi } = {}) {
  if (oggi && data < oggi) return null;
  const { catalogo, diario, piano: piano0, opzioniDi } = dati;
  const vistaDi = (d, p, iso) => vistaGiorno(catalogo, d, iso, { ...opzioniDi(iso), pianoSettimana: p });
  const v = vistaDi(diario, piano0, data);
  const c = { ...cambi };
  // Pizza: il dolce deve essere uno di quelli ammessi (come in Oggi).
  const ammessi = catalogo.menu.pizza.dolciAmmessi ?? [];
  if (c.pizza && c.dolce === undefined && v.scelte.dolce && !ammessi.includes(v.scelte.dolce)) c.dolce = ammessi[0] ?? null;
  const dolce = c.dolce !== undefined ? { dolce: c.dolce } : v.origineDolce !== 'predefinito' ? { dolce: v.scelte.dolce ?? null } : {};
  const piano = conPianoGiorno(piano0, data, { tipo: v.tipo, pizza: v.pizza, pranzo: v.scelte.pranzo ?? null, cena: v.scelte.cena ?? null, ...dolce, ...c });
  let nuovoDiario = diario;
  let perse = [];
  if (diario[data]) {
    const { ospiti, fuori, ...scelta } = c;
    void ospiti; void fuori;
    nuovoDiario = conScelta(diario, data, scelta, { tipo: v.tipo, pizza: v.pizza });
    perse = vociPerse(v, vistaDi(nuovoDiario, piano, data));
  }
  return { piano, diario: nuovoDiario, perse };
}

/** Le scelte di un giorno da riscrivere altrove (copia): tipo, pizza, pranzo, cena e dolce effettivi (diario > piano > predefinito). */
export function scelteDelGiorno(dati, data) {
  const v = vistaGiorno(dati.catalogo, dati.diario, data, { ...dati.opzioniDi(data), pianoSettimana: dati.piano });
  return { tipo: v.tipo, pizza: v.pizza, pranzo: v.scelte.pranzo ?? null, cena: v.scelte.cena ?? null, dolce: v.scelte.dolce ?? null };
}

/**
 * "Copia dal giorno …": le scelte di `da` (anche un giorno passato) diventano quelle di `a`. Ospiti e fuori casa non si copiano
 * (sono propri di quel giorno). → come `cambiaGiorno`.
 */
export function copiaDalGiorno(dati, da, a, { oggi } = {}) {
  if (da === a) return null;
  return cambiaGiorno(dati, a, scelteDelGiorno(dati, da), { oggi });
}

/**
 * "Ripeti la settimana scorsa": ogni giorno da oggi a oggi+6 prende le scelte dello stesso giorno della settimana precedente
 * (oggi−7 … oggi−1, tutti passati: le fonti non cambiano mentre si scrive). → { piano, diario, perse } con le perdite di tutti i giorni.
 */
export function ripetiSettimanaScorsa(dati, oggi) {
  let corrente = { ...dati };
  const perse = [];
  for (let i = 0; i < 7; i++) {
    const a = aggiungiGiorni(oggi, i);
    const da = aggiungiGiorni(a, -7);
    const r = cambiaGiorno(corrente, a, scelteDelGiorno(dati, da), { oggi });
    if (!r) continue;
    corrente = { ...corrente, piano: r.piano, diario: r.diario };
    perse.push(...r.perse.map((p) => ({ ...p, data: a })));
  }
  return { piano: corrente.piano, diario: corrente.diario, perse };
}
