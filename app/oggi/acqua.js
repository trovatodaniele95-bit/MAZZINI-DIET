// Idratazione (F15). Modulo puro. Chiave `acqua`: { "AAAA-MM-GG": ml }. Il piano prescrive 2,5–3 litri al giorno.
export const OBIETTIVO_ACQUA = { OFF: 2500, ON: 3000 };
export const MAX_ACQUA_ML = 10000;
export const PASSI_ACQUA = [250, 500];

export const obiettivoAcqua = (tipo) => (tipo === 'ON' ? OBIETTIVO_ACQUA.ON : OBIETTIVO_ACQUA.OFF);

/** ml bevuti nel giorno (0 se manca o il dato è rovinato). */
export function acquaDelGiorno(acqua, data) {
  const v = acqua?.[data];
  return Number.isFinite(v) && v > 0 ? v : 0;
}

/** Nuovo oggetto con `delta` ml aggiunti (o tolti) al giorno; da 0 la chiave sparisce. */
export function conAcqua(acqua, data, delta) {
  const ml = Math.min(MAX_ACQUA_ML, Math.max(0, acquaDelGiorno(acqua, data) + delta));
  const out = { ...acqua };
  if (ml > 0) out[data] = ml; else delete out[data];
  return out;
}

/** "1,5 L" / "750 ml". */
export function formattaAcqua(ml) {
  return ml >= 1000 ? `${(ml / 1000).toFixed(2).replace(/0$/, '').replace(/\.0$/, '').replace('.', ',')} L` : `${ml} ml`;
}
