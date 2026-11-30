// Piano della settimana (F5, F6). Modulo puro: niente DOM, niente store.
// Chiave `pianoSettimana`: { "AAAA-MM-GG": { pranzo: idRicetta|null, cena: idRicetta|null, tipo: 'ON'|'OFF', pizza: bool, dolce?: idDolce|null } }.
// `dolce` assente = dolce predefinito del piano; `null` = nessun dolce quel giorno (G3b).
// Chiave `giorniOnAbituali`: array di 7 booleani, lunedì → domenica (F6).
// Precedenza per ogni campo di un giorno: scelta esplicita nel diario > pianoSettimana > ON abituale / prima opzione del menù.
import { aggiungiGiorni, giornoSettimana, GIORNI } from '../nucleo/date.js';

export const ABITUALI_PREDEFINITI = [false, false, false, false, false, false, false];

export function normalizzaAbituali(grezzo) {
  const a = Array.isArray(grezzo) ? grezzo : [];
  return ABITUALI_PREDEFINITI.map((_, i) => a[i] === true);
}

/** Tipo predefinito di un giorno secondo i giorni ON abituali. */
export function tipoAbituale(abituali, dataISO) {
  return normalizzaAbituali(abituali)[GIORNI.indexOf(giornoSettimana(dataISO))] ? 'ON' : 'OFF';
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Voce del piano di un giorno, normalizzata, oppure null se il giorno non è pianificato. */
export function vocePiano(pianoSettimana, dataISO) {
  const e = pianoSettimana?.[dataISO];
  if (!e || typeof e !== 'object') return null;
  return {
    pranzo: typeof e.pranzo === 'string' ? e.pranzo : null,
    cena: typeof e.cena === 'string' ? e.cena : null,
    tipo: e.tipo === 'ON' ? 'ON' : e.tipo === 'OFF' ? 'OFF' : null,
    pizza: e.pizza === true,
    // undefined = non scelto (vale il predefinito); null = nessun dolce; stringa = dolce scelto per quel giorno.
    dolce: typeof e.dolce === 'string' ? e.dolce : e.dolce === null ? null : undefined,
  };
}

/**
 * pastiPianificati(pianoSettimana, menu, dataISO, { giorniOnAbituali }) → { tipo, pranzo, cena, pizza }.
 * Contratto con la Spesa. Giorno non pianificato: tipo secondo i giorni ON abituali (OFF se non passati), pranzo e cena = opzione A del menù.
 * Con `pizza` vero, pranzo e cena sono quelli del giorno pizza del menù.
 */
export function pastiPianificati(pianoSettimana, menu, dataISO, { giorniOnAbituali = null } = {}) {
  const g = menu?.giorni?.find((x) => x.giorno === giornoSettimana(dataISO));
  const v = vocePiano(pianoSettimana, dataISO);
  const tipo = v?.tipo ?? tipoAbituale(giorniOnAbituali, dataISO);
  const pizza = !!v?.pizza;
  const dolce = v?.dolce !== undefined ? { dolce: v.dolce } : {};
  if (pizza && menu?.pizza) return { tipo, pranzo: menu.pizza.pranzo, cena: menu.pizza.cena, pizza, ...dolce };
  return { tipo, pranzo: v?.pranzo ?? g?.pranzo?.[0] ?? null, cena: v?.cena ?? g?.cena?.[0] ?? null, pizza, ...dolce };
}

/** Nuovo pianoSettimana con i campi indicati aggiornati per `dataISO` (gli altri restano; giorno nuovo: OFF, nessuna scelta). */
export function conPianoGiorno(pianoSettimana, dataISO, campi) {
  if (!ISO.test(dataISO)) return pianoSettimana ?? {};
  const prima = vocePiano(pianoSettimana, dataISO) ?? { pranzo: null, cena: null, tipo: null, pizza: false };
  const v = { ...prima, ...campi };
  return { ...pianoSettimana, [dataISO]: { pranzo: v.pranzo ?? null, cena: v.cena ?? null, tipo: v.tipo ?? 'OFF', pizza: !!v.pizza, ...(v.dolce !== undefined ? { dolce: v.dolce } : {}) } };
}

/**
 * Allinea il piano a una vista del giorno (vistaGiorno): fotografa tipo, pizza, pranzo e cena effettivi.
 * Il dolce si fotografa solo se è stato scelto (diario o piano): il predefinito resta predefinito.
 */
export function conPianoDaVista(pianoSettimana, vista) {
  const dolce = vista.origineDolce && vista.origineDolce !== 'predefinito' ? { dolce: vista.scelte.dolce ?? null } : {};
  return conPianoGiorno(pianoSettimana, vista.data, { tipo: vista.tipo, pizza: vista.pizza, pranzo: vista.scelte.pranzo ?? null, cena: vista.scelte.cena ?? null, ...dolce });
}

/** I 7 giorni (lunedì → domenica) a partire dal lunedì dato. */
export function giorniDellaSettimana(lunedi) {
  return Array.from({ length: 7 }, (_, i) => aggiungiGiorni(lunedi, i));
}

/** Scambia A↔B di pranzo e cena nei 7 giorni (rotazione rispetto alla settimana scorsa). I giorni con pizza restano uguali. */
export function alternaAB(pianoSettimana, menu, lunedi, { giorniOnAbituali = null } = {}) {
  let piano = { ...pianoSettimana };
  const altra = (opzioni, id) => (opzioni.length > 1 && opzioni.includes(id) ? opzioni[(opzioni.indexOf(id) + 1) % opzioni.length] : id);
  for (const d of giorniDellaSettimana(lunedi)) {
    const g = menu.giorni.find((x) => x.giorno === giornoSettimana(d));
    if (!g) continue;
    const att = pastiPianificati(piano, menu, d, { giorniOnAbituali });
    if (att.pizza) { piano = conPianoGiorno(piano, d, { tipo: att.tipo, pizza: true }); continue; }
    piano = conPianoGiorno(piano, d, { tipo: att.tipo, pizza: false, pranzo: altra(g.pranzo, att.pranzo), cena: altra(g.cena, att.cena) });
  }
  return piano;
}

/** Applica i giorni ON abituali ai 7 giorni della settimana (scrive il tipo nel piano, tenendo le altre scelte). */
export function applicaAbituali(pianoSettimana, menu, lunedi, abituali) {
  let piano = { ...pianoSettimana };
  for (const d of giorniDellaSettimana(lunedi)) {
    const att = pastiPianificati(piano, menu, d, { giorniOnAbituali: abituali });
    piano = conPianoGiorno(piano, d, { tipo: tipoAbituale(abituali, d), pizza: att.pizza, pranzo: att.pizza ? null : att.pranzo, cena: att.pizza ? null : att.cena });
  }
  return piano;
}

/** Selezione per la Spesa (forma di `spesa.selezione`): { pasti: [{giorno, pasto, ricettaId}], tipi: {giorno: 'ON'|'OFF'} }. */
export function selezioneSpesaDaPiano(pianoSettimana, menu, date, { giorniOnAbituali = null } = {}) {
  const pasti = []; const tipi = {};
  for (const d of date) {
    const g = giornoSettimana(d);
    const p = pastiPianificati(pianoSettimana, menu, d, { giorniOnAbituali });
    tipi[g] = p.tipo;
    if (p.pranzo) pasti.push({ giorno: g, pasto: 'pranzo', ricettaId: p.pranzo });
    if (p.cena) pasti.push({ giorno: g, pasto: 'cena', ricettaId: p.cena });
  }
  return { pasti, tipi };
}
