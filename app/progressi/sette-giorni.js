// Gli ultimi 7 giorni per il grafico e i riquadri di Progressi (Design D3). Modulo puro: niente DOM, niente store.
// Non calcola nulla di nuovo: usa vistaGiorno (come Oggi) e le stesse regole di statistiche.js:
// - un giorno ha un valore se è "registrato" (almeno un pasto mangiato o un extra); le kcal sono quelle mangiate;
// - un giorno è "completo" se registrato e senza pasti rimasti "previsti": solo i completi entrano in medie e «in linea»;
// - lo stato delle kcal è quello di Oggi (statoKcalConSoglia, tolleranza ±5 %); «sopra» = oltre il massimo dell'intervallo + 5 %.
import { vistaGiorno, statoKcalConSoglia } from '../oggi/diario.js';
import { arrotonda } from '../nutrizione/calcolo.js';
import { aggiungiGiorni, GIORNI, NOMI_GIORNI } from '../nucleo/date.js';
import { giornoRegistrato } from './statistiche.js';
import { acquaDelGiorno } from '../oggi/acqua.js';

export const GIORNI_GRAFICO = 7;

const nomeGiorno = (iso) => {
  const i = GIORNI.indexOf(giornoAbbreviato(iso));
  return NOMI_GIORNI[i].toLowerCase();
};
function giornoAbbreviato(iso) {
  const d = new Date(`${iso}T00:00:00Z`).getUTCDay(); // 0 = domenica
  return GIORNI[(d + 6) % 7];
}

const media = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

/**
 * ultimiSetteGiorni(catalogo, diario, { oggi, opzioni, acqua }) → { giorni, sintesi, sopra }
 * opzioni: funzione(data) → opzioni di vistaGiorno (come in Oggi). acqua: la chiave `acqua` dello store ({ data: ml }).
 * giorni (dal più vecchio a oggi): { data, etichetta, oggi, valore (kcal mangiate o null), obiettivo (massimo kcal del giorno),
 *   intervallo [min, max], stato ('sotto' | 'vicino' | 'ok' | 'sopra' | null), sopra, completo, proteine, acquaMl }.
 * sintesi: { mediaKcal, scostamento (media − obiettivo medio), giorniCompleti, giorniInLinea, proteine, acquaL } (null dove manca il dato).
 * sopra: [{ data, nome (es. "sabato"), valore, eccesso }] i giorni sopra l'obiettivo, in ordine cronologico.
 */
export function ultimiSetteGiorni(catalogo, diario, { oggi, opzioni, acqua = {} }) {
  const giorni = [];
  for (let k = GIORNI_GRAFICO - 1; k >= 0; k--) {
    const data = aggiungiGiorni(oggi, -k);
    const v = vistaGiorno(catalogo, diario, data, typeof opzioni === 'function' ? opzioni(data) : opzioni);
    const registrato = giornoRegistrato(diario?.[data]);
    const kcal = registrato ? arrotonda(v.totali.mangiato.kcal) : null;
    const stato = registrato ? statoKcalConSoglia(kcal, v.obiettivi.kcal) : null;
    giorni.push({
      data, etichetta: k === 0 ? 'oggi' : giornoAbbreviato(data), oggi: k === 0,
      valore: kcal, obiettivo: v.obiettivi.kcal[1], intervallo: v.obiettivi.kcal,
      stato, sopra: stato === 'sopra',
      completo: registrato && !v.pasti.some((p) => p.stato === 'previsto'),
      proteine: registrato ? v.totali.mangiato.proteine : null,
      acquaMl: acquaDelGiorno(acqua, data),
    });
  }
  const completi = giorni.filter((g) => g.completo);
  const conAcqua = giorni.filter((g) => g.acquaMl > 0);
  const mediaKcal = media(completi.map((g) => g.valore));
  const obMedio = media(completi.map((g) => g.obiettivo));
  const mediaAcqua = media(conAcqua.map((g) => g.acquaMl));
  const mediaProteine = media(completi.map((g) => g.proteine));
  return {
    giorni,
    sintesi: {
      mediaKcal: mediaKcal === null ? null : arrotonda(mediaKcal),
      scostamento: mediaKcal === null ? null : arrotonda(mediaKcal - obMedio),
      giorniCompleti: completi.length,
      giorniInLinea: completi.filter((g) => g.stato === 'ok' || g.stato === 'vicino').length,
      proteine: mediaProteine === null ? null : arrotonda(mediaProteine),
      acquaL: mediaAcqua === null ? null : arrotonda(mediaAcqua / 1000, 1),
    },
    sopra: giorni.filter((g) => g.sopra).map((g) => ({ data: g.data, nome: g.oggi ? 'oggi' : nomeGiorno(g.data), valore: g.valore, eccesso: arrotonda(g.valore - g.obiettivo) })),
  };
}
