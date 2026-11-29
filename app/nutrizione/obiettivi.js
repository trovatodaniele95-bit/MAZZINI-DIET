// Obiettivi giornalieri e confronto (SPEC §5.3). Modulo puro.
import { arrotonda, arrotondaNutrienti } from './calcolo.js';

export function obiettiviDelGiorno(piano, tipo, aggiustamentoKcal = 0) {
  const o = piano.obiettivi[tipo];
  return {
    kcal: [o.kcal[0] + aggiustamentoKcal, o.kcal[1] + aggiustamentoKcal],
    proteine: [...o.proteine],
    carboidrati: o.carboidrati,
    grassi: o.grassi,
    fibreMin: o.fibreMin,
  };
}

const intervallo = (v, [a, b]) => (v < a ? 'sotto' : v > b ? 'sopra' : 'ok');
const circa = (v, x) => intervallo(v, [arrotonda(x * 0.9, 1), arrotonda(x * 1.1, 1)]);

export function confrontaObiettivi(totali, ob) {
  const t = arrotondaNutrienti(totali);
  return {
    kcal: intervallo(t.kcal, ob.kcal),
    proteine: intervallo(t.proteine, ob.proteine),
    carboidrati: circa(t.carboidrati, ob.carboidrati),
    grassi: circa(t.grassi, ob.grassi),
    fibre: t.fibre >= ob.fibreMin ? 'ok' : 'sotto',
  };
}
