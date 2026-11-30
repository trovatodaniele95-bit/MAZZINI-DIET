// Modalità mantenimento e "3 giorni di controllo" (F20). Modulo puro.
// Chiave dello store `mantenimento`:
//   { inizio: 'AAAA-MM-GG'|null, fino: 'AAAA-MM-GG'|null, kcal: 300, storico: [{inizio, fino}],
//     rimandatoFino: 'AAAA-MM-GG'|null, controllo: ['AAAA-MM-GG', ...] }
// Il mantenimento è temporaneo e distinto da `impostazioni.aggiustamentoKcal` (non entra nello storico degli aggiustamenti).
// Per chi calcola gli obiettivi: aggiungere kcalMantenimento(m, oggi) all'aggiustamento (vedi obiettivoEffettivo).
import { aggiungiGiorni } from '../nucleo/date.js';
import { obiettiviDelGiorno } from '../nutrizione/obiettivi.js';

export const MANTENIMENTO_PREDEFINITO = { inizio: null, fino: null, kcal: 300, storico: [], rimandatoFino: null, controllo: [] };
export const SETTIMANE_PROMEMORIA = 8;
export const GIORNI_CONTROLLO = 3;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const dataOk = (x) => (typeof x === 'string' && ISO.test(x) ? x : null);

/** Normalizza il valore letto dallo store (può mancare o essere rovinato). */
export function leggiMantenimento(m) {
  const v = m && typeof m === 'object' ? m : {};
  const kcal = Number(v.kcal);
  return {
    inizio: dataOk(v.inizio), fino: dataOk(v.fino),
    kcal: Number.isFinite(kcal) && kcal > 0 && kcal <= 1000 ? Math.round(kcal) : MANTENIMENTO_PREDEFINITO.kcal,
    storico: (Array.isArray(v.storico) ? v.storico : []).filter((s) => dataOk(s?.inizio) && dataOk(s?.fino)).map((s) => ({ inizio: s.inizio, fino: s.fino })),
    rimandatoFino: dataOk(v.rimandatoFino),
    controllo: (Array.isArray(v.controllo) ? v.controllo : []).filter(dataOk).sort(),
  };
}

export function mantenimentoAttivo(m, oggi) {
  const v = leggiMantenimento(m);
  return !!(v.inizio && v.fino && v.inizio <= oggi && oggi <= v.fino);
}

/** kcal da sommare all'obiettivo di `oggi` (0 se il mantenimento non è attivo). */
export function kcalMantenimento(m, oggi) {
  return mantenimentoAttivo(m, oggi) ? leggiMantenimento(m).kcal : 0;
}

/** Giorni che mancano alla fine (oggi compreso), oppure 0. */
export function giorniRimasti(m, oggi) {
  const v = leggiMantenimento(m);
  if (!mantenimentoAttivo(m, oggi)) return 0;
  return Math.round((Date.parse(`${v.fino}T00:00:00Z`) - Date.parse(`${oggi}T00:00:00Z`)) / 86400000) + 1;
}

/** Avvia il mantenimento da oggi per `giorni` giorni (7 o 14). */
export function avviaMantenimento(m, oggi, giorni = 7) {
  const v = leggiMantenimento(m);
  const n = Math.max(1, Math.min(28, Math.round(giorni)));
  return { ...v, inizio: oggi, fino: aggiungiGiorni(oggi, n - 1), rimandatoFino: null };
}

/** Chiude il mantenimento (anche in anticipo) e lo mette nello storico. */
export function terminaMantenimento(m, oggi) {
  const v = leggiMantenimento(m);
  if (!v.inizio || !v.fino) return { ...v, inizio: null, fino: null };
  const fine = v.fino < oggi ? v.fino : oggi < v.inizio ? v.inizio : oggi;
  return { ...v, storico: [...v.storico, { inizio: v.inizio, fino: fine }].slice(-20), inizio: null, fino: null };
}

/**
 * Promemoria "dopo 8 settimane": → {dovuto, settimane, riferimento} oppure {dovuto: false}.
 * Il riferimento è la fine dell'ultimo mantenimento o, in mancanza, la data di inizio del piano.
 * Non è dovuto con il mantenimento attivo o dopo "Più tardi" (rimandatoFino).
 */
export function promemoriaMantenimento(m, { oggi, dataInizioPiano = null } = {}) {
  const v = leggiMantenimento(m);
  if (mantenimentoAttivo(v, oggi)) return { dovuto: false };
  const ultimo = v.storico.length ? v.storico[v.storico.length - 1].fino : null;
  const riferimento = ultimo ?? dataOk(dataInizioPiano);
  if (!riferimento) return { dovuto: false };
  if (v.rimandatoFino && oggi <= v.rimandatoFino) return { dovuto: false };
  const giorni = Math.round((Date.parse(`${oggi}T00:00:00Z`) - Date.parse(`${riferimento}T00:00:00Z`)) / 86400000);
  const settimane = Math.floor(giorni / 7);
  return { dovuto: settimane >= SETTIMANE_PROMEMORIA, settimane, riferimento };
}

export function rimandaPromemoria(m, oggi, giorni = 7) {
  return { ...leggiMantenimento(m), rimandatoFino: aggiungiGiorni(oggi, giorni) };
}

/** Giorni di controllo con la bilancia segnati negli ultimi 7 giorni (oggi compreso). */
export function giorniControllo(m, oggi) {
  const da = aggiungiGiorni(oggi, -6);
  return leggiMantenimento(m).controllo.filter((d) => d >= da && d <= oggi);
}

/** Segna (o toglie) oggi come giorno di controllo. */
export function alternaGiornoControllo(m, oggi) {
  const v = leggiMantenimento(m);
  const c = new Set(v.controllo);
  if (c.has(oggi)) c.delete(oggi); else c.add(oggi);
  return { ...v, controllo: [...c].sort().slice(-14) };
}

export function azzeraControllo(m) {
  return { ...leggiMantenimento(m), controllo: [] };
}

/**
 * Obiettivi del giorno con aggiustamento e mantenimento sommati: {kcal: [min, max], ...}.
 * `piano` è catalogo.piano; il risultato ha la stessa forma di obiettiviDelGiorno.
 */
export function obiettivoEffettivo(piano, tipo, { aggiustamentoKcal = 0, mantenimento = null, oggi } = {}) {
  return obiettiviDelGiorno(piano, tipo, (Number(aggiustamentoKcal) || 0) + kcalMantenimento(mantenimento, oggi));
}
