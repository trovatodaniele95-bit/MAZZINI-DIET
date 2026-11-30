// Ospiti per pasto nella Spesa. Modulo puro: nessun DOM, nessun accesso al dispositivo.
// Ogni pasto scelto (`{ giorno, pasto, ricettaId, ospiti? }`) può avere da 0 a 12 ospiti; ogni ospite mangia una porzione del piano
// (fattore 1) su tutti gli ingredienti di quel pasto. Le quantità dell'utente non cambiano.
import { MAX_OSPITI, limitaOspiti, selezioneConOspiti } from '../nucleo/migrazioni.js';

export { MAX_OSPITI, limitaOspiti, selezioneConOspiti };

/** Ospiti di un pasto scelto (0 se manca o non è valido). */
export const ospitiDi = (pasto) => limitaOspiti(pasto?.ospiti);

/** "1 ospite", "2 ospiti". */
export const testoOspiti = (n) => `${n} ${n === 1 ? 'ospite' : 'ospiti'}`;

/** Somma degli ospiti su tutti i pasti scelti (una persona che mangia 2 pasti conta 2). */
export const totaleOspiti = (pasti = []) => pasti.reduce((t, p) => t + ospitiDi(p), 0);

/** Il numero più alto di ospiti su un singolo pasto: quante persone in più siedono al tavolo nel pasto più affollato. */
export const ospitiMassimi = (pasti = []) => pasti.reduce((m, p) => Math.max(m, ospitiDi(p)), 0);

const stessoPasto = (a, b) => a.giorno === b.giorno && a.pasto === b.pasto;

/** Nuovo elenco con `ospiti` impostato sui pasti indicati (`chiavi` = [{ giorno, pasto }]). A 0 il campo sparisce. Non muta l'input. */
export function impostaOspiti(pasti, chiavi, n) {
  const k = limitaOspiti(n);
  return pasti.map((p) => {
    if (!chiavi.some((c) => stessoPasto(c, p))) return p;
    const { ospiti, ...resto } = p;
    void ospiti;
    return k > 0 ? { ...resto, ospiti: k } : resto;
  });
}

/** Riporta sui pasti `nuovi` gli ospiti che gli stessi giorno e pasto avevano in `vecchi` (cambiando la scelta non si perdono). */
export function conservaOspiti(nuovi, vecchi = []) {
  return nuovi.map((p) => {
    const prima = vecchi.find((v) => stessoPasto(v, p));
    const n = prima ? ospitiDi(prima) : 0;
    return n > 0 ? { ...p, ospiti: n } : p;
  });
}
