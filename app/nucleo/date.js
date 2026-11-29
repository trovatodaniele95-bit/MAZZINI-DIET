// Date in ora locale, formato 'AAAA-MM-GG'. Modulo puro: l'aritmetica usa UTC, quindi nessun problema di ora legale.

export const GIORNI = ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'];
export const NOMI_GIORNI = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];
const MESI_BREVI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

const pad = (n, l = 2) => String(n).padStart(l, '0');

function aUTC(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) throw new Error(`Data non valida: ${iso}`);
  return Date.UTC(+m[1], +m[2] - 1, +m[3]);
}
function daUTC(ms) {
  const d = new Date(ms);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Data locale di `adesso` (predefinito: ora). */
export function oggiISO(adesso = new Date()) {
  return `${pad(adesso.getFullYear(), 4)}-${pad(adesso.getMonth() + 1)}-${pad(adesso.getDate())}`;
}

export function aggiungiGiorni(iso, n) {
  return daUTC(aUTC(iso) + n * 86400000);
}

/** Indice 0 = lunedì … 6 = domenica. */
function indiceGiorno(iso) {
  return (new Date(aUTC(iso)).getUTCDay() + 6) % 7;
}

/** 'lun' … 'dom'. */
export function giornoSettimana(iso) {
  return GIORNI[indiceGiorno(iso)];
}

/** Lunedì della settimana che contiene `iso`. */
export function lunediDi(iso) {
  return aggiungiGiorni(iso, -indiceGiorno(iso));
}

/** Settimana ISO 8601 (lunedì–domenica; la settimana 1 contiene il primo giovedì dell'anno). */
export function settimanaISO(iso) {
  const lunedi = lunediDi(iso);
  const giovedi = aggiungiGiorni(lunedi, 3);
  const anno = new Date(aUTC(giovedi)).getUTCFullYear();
  const settimana = Math.floor((aUTC(giovedi) - Date.UTC(anno, 0, 1)) / 86400000 / 7) + 1;
  return { anno, settimana, chiave: `${anno}-W${pad(settimana)}`, inizio: lunedi };
}

/** Formati: 'breve' "lun 30 nov" (predefinito) · 'lungo' "Lunedì 30 novembre 2026" · 'giorno-mese' "30/11". */
export function formattaData(iso, formato = 'breve') {
  const d = new Date(aUTC(iso));
  const g = d.getUTCDate();
  const m = d.getUTCMonth();
  const i = indiceGiorno(iso);
  if (formato === 'giorno-mese') return `${pad(g)}/${pad(m + 1)}`;
  if (formato === 'lungo') return `${NOMI_GIORNI[i]} ${g} ${MESI[m]} ${d.getUTCFullYear()}`;
  return `${GIORNI[i]} ${g} ${MESI_BREVI[m]}`;
}
