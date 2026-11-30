// Effetto della cena ON "scalata" (F3). Modulo puro. Misura sulle combinazioni reali del menù (7 giorni × A/B a pranzo × A/B a cena,
// giorno ON, dolce predefinito): kcal medie e quanti giorni stanno sotto il minimo ON. Nessun valore a mente: tutto da componiGiorno.
import { componiGiorno, sceltePredefinite } from './giornata.js';
import { arrotonda } from './calcolo.js';

export function mediaSettimanaON(catalogo, cenaON) {
  const min = catalogo.piano.obiettivi.ON.kcal[0];
  let somma = 0; let n = 0; let sotto = 0;
  for (const g of catalogo.menu.giorni) {
    const dolceId = sceltePredefinite(catalogo, g.giorno).dolce;
    for (const pranzoId of g.pranzo) {
      for (const cenaId of g.cena) {
        if (!catalogo.ricette.has(pranzoId) || !catalogo.ricette.has(cenaId)) continue;
        const k = arrotonda(componiGiorno(catalogo, { giorno: g.giorno, tipo: 'ON', pranzoId, cenaId, dolceId, pizza: false, cenaON }).totali.kcal, 0);
        somma += k; n++; if (k < min) sotto++;
      }
    }
  }
  return n ? { kcalMedie: Math.round(somma / n), sotto, combinazioni: n } : { kcalMedie: 0, sotto: 0, combinazioni: 0 };
}

/** { piano, scalata } con kcal medie e giorni sotto il minimo. */
export function effettoCenaON(catalogo) {
  return { piano: mediaSettimanaON(catalogo, 'piano'), scalata: mediaSettimanaON(catalogo, 'scalata') };
}
