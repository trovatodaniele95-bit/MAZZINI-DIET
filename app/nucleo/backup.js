// Backup: nome del file, data dell'ultimo export, promemoria e riepilogo del contenuto (U24, F21). Modulo puro.
// Contratto: la chiave `ultimoBackup` contiene la stringa ISO (con ora) dell'ultimo export riuscito.
import { aggiungiGiorni, formattaData } from './date.js';

/** Dopo quanti giorni senza backup l'app lo ricorda. */
export const GIORNI_PROMEMORIA = 14;

/** `mazzini-diet-AAAA-MM-GG.json` */
export function nomeFileBackup(dataISO) {
  return `mazzini-diet-${dataISO}.json`;
}

/** Parte data (AAAA-MM-GG) di una stringa ISO con ora, nella data locale di quel momento. */
function dataLocaleDi(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Numero di giorni di calendario tra due date AAAA-MM-GG (b − a). */
function giorniTra(a, b) {
  let n = 0;
  let cur = a;
  if (a === b) return 0;
  const avanti = a < b;
  while (cur !== b && n < 100000) { cur = aggiungiGiorni(cur, avanti ? 1 : -1); n++; }
  return avanti ? n : -n;
}

/** Scrive `ultimoBackup` (da chiamare solo dopo un export riuscito). */
export function registraBackup(store, ora = new Date()) {
  store.scrivi('ultimoBackup', ora.toISOString());
}

/**
 * Stato del backup per mostrare la riga in Impostazioni e il promemoria in Oggi.
 * → { ultimo: iso|null, giorni: n|null, haDati, serve }
 * `serve` è vero se ci sono dati (diario o misure) e il backup manca o ha almeno GIORNI_PROMEMORIA giorni.
 */
export function statoBackup(store, oggiISO) {
  const ultimo = store.leggi('ultimoBackup', null);
  const dataUltimo = typeof ultimo === 'string' ? dataLocaleDi(ultimo) : null;
  const giorni = dataUltimo ? Math.max(0, giorniTra(dataUltimo, oggiISO)) : null;
  const diario = store.leggi('diario', {});
  const misure = store.leggi('misure', {});
  const haDati = Object.keys(diario ?? {}).length > 0 || Object.keys(misure?.giorni ?? {}).length > 0;
  return { ultimo: dataUltimo ? ultimo : null, giorni, haDati, serve: haDati && (giorni === null || giorni >= GIORNI_PROMEMORIA) };
}

/** Testo per la riga "Ultimo backup": "12 novembre (3 giorni fa)" / "mai". */
export function descriviUltimoBackup(stato) {
  if (!stato.ultimo || stato.giorni === null) return 'mai';
  const quando = stato.giorni === 0 ? 'oggi' : stato.giorni === 1 ? 'ieri' : `${stato.giorni} giorni fa`;
  return `${formattaData(dataLocaleDi(stato.ultimo), 'breve')} (${quando})`;
}

/** Riepilogo di un backup (già esaminato: oggetto { chiave → valore }) per l'anteprima prima dell'import. */
export function riassuntoBackup(dati) {
  const n = (o) => (o && typeof o === 'object' ? Object.keys(o).length : 0);
  const ru = dati['ricette-utente'] ?? {};
  return {
    giorniDiario: n(dati.diario),
    misure: n(dati.misure?.giorni),
    ricetteUtente: Array.isArray(ru.aggiunte) ? ru.aggiunte.length : 0,
    alimentiUtente: Array.isArray(dati.alimentiUtente) ? dati.alimentiUtente.length : 0,
    sezioni: Object.keys(dati).length,
  };
}

/** Frase leggibile del riepilogo. */
export function frasePerRiassunto(r) {
  const parti = [];
  if (r.giorniDiario) parti.push(`${r.giorniDiario} ${r.giorniDiario === 1 ? 'giornata' : 'giornate'} di diario`);
  if (r.misure) parti.push(`${r.misure} ${r.misure === 1 ? 'misura' : 'misure'}`);
  if (r.ricetteUtente) parti.push(`${r.ricetteUtente} ${r.ricetteUtente === 1 ? 'ricetta tua' : 'ricette tue'}`);
  if (r.alimentiUtente) parti.push(`${r.alimentiUtente} ${r.alimentiUtente === 1 ? 'alimento tuo' : 'alimenti tuoi'}`);
  return parti.length ? parti.join(', ') : `${r.sezioni} sezioni di impostazioni`;
}
