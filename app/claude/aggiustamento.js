// Suggerimento di aggiustamento calorico (SPEC §5.8). Modulo puro: copia locale della logica di T6,
// che non è ancora su questo branch. Da unificare con app/salute/aggiustamento.js in T8.
import { aggiungiGiorni, lunediDi } from '../nucleo/date.js';
import { arrotonda } from '../nutrizione/calcolo.js';

export const TESTI_AGGIUSTAMENTO = {
  perfetto: { titolo: 'Perfetto: non cambiare nulla' },
  ricomposizione: { titolo: 'Ricomposizione in corso: non cambiare nulla' },
  aumenta: { titolo: 'Aggiungi circa 150 kcal' },
  riduci: { titolo: 'Togli circa 150 kcal' },
  'ricontrolla-poi-riduci': { titolo: 'Ricontrolla le porzioni, poi togli circa 150 kcal' },
  continua: { titolo: 'Continua così e ricontrolla tra una settimana' },
  'dati-insufficienti': { titolo: 'Dati insufficienti' },
};

/**
 * suggerisciAggiustamento(giorni, {oggi, dataInizioPiano, forza}) → {codice, deltaKcal, pesoSettimanale, deltaVita, medie, forza}
 * giorni = il campo `giorni` della chiave `misure` (SPEC §4.8): {"AAAA-MM-GG": Misura}.
 */
export function suggerisciAggiustamento(giorni, { oggi, dataInizioPiano = null, forza = null } = {}) {
  const insufficiente = { codice: 'dati-insufficienti', deltaKcal: 0, pesoSettimanale: null, deltaVita: null, medie: null, forza: null };
  const lun = lunediDi(oggi);
  const W1 = aggiungiGiorni(lun, -21);
  const W2 = aggiungiGiorni(lun, -14);
  const W3 = aggiungiGiorni(lun, -7);
  const fineW3 = aggiungiGiorni(W3, 6);
  if (dataInizioPiano && dataInizioPiano > W1) return insufficiente;

  const valori = (campo, da, a) => Object.keys(giorni ?? {}).sort()
    .filter((d) => d >= da && d <= a && typeof giorni[d]?.[campo] === 'number')
    .map((d) => ({ data: d, valore: giorni[d][campo] }));

  const medie = [];
  for (const W of [W1, W2, W3]) {
    const pesi = valori('peso', W, aggiungiGiorni(W, 6));
    if (pesi.length < 2) return insufficiente;
    medie.push(pesi.reduce((s, x) => s + x.valore, 0) / pesi.length);
  }
  const d = (medie[2] - medie[0]) / 2;

  const vita = valori('vita', W1, fineW3);
  const dv = vita.length >= 2 ? vita[vita.length - 1].valore - vita[0].valore : null;

  const forzaUsata = forza ?? (valori('forza', W1, fineW3).at(-1)?.valore ?? null);

  const pesoStato = d < -0.5 ? 'veloce' : d < -0.1 ? 'lento' : d <= 0.1 ? 'stabile' : 'salita';
  const vitaStato = dv === null ? 'sconosciuta' : dv <= -0.5 ? 'calo' : dv < 0.5 ? 'ferma' : 'salita';

  let codice;
  let deltaKcal = 0;
  if (forzaUsata === 'giu' || pesoStato === 'veloce') { codice = 'aumenta'; deltaKcal = 150; }
  else if (pesoStato === 'salita') { codice = 'ricontrolla-poi-riduci'; deltaKcal = -150; }
  else if (pesoStato === 'lento') codice = vitaStato === 'calo' ? 'perfetto' : 'continua';
  else if (vitaStato === 'calo') codice = 'ricomposizione';
  else if (vitaStato === 'sconosciuta') codice = 'dati-insufficienti';
  else { codice = 'riduci'; deltaKcal = -150; }

  return {
    codice,
    deltaKcal,
    pesoSettimanale: arrotonda(d, 2),
    deltaVita: dv === null ? null : arrotonda(dv, 1),
    medie: medie.map((x) => arrotonda(x, 2)),
    forza: forzaUsata,
  };
}
