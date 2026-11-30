// Generatore di 12 mesi di dati realistici per le prove di prestazione (F26). Non è un test.
import { aggiungiGiorni } from '../../app/nucleo/date.js';

/** Numero pseudo-casuale ripetibile (mulberry32), così le prove sono deterministiche. */
function casuale(seme = 42) {
  let a = seme;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Dati di `giorni` giornate che finiscono a `oggi`: diario con pasti modificati, extra e note, misure con peso, vita, passi, sonno,
 * allenamenti e acqua. Le voci usano alimenti reali del catalogo (`ids`).
 */
export function generaDati(oggi, giorni = 365, ids = ['pasta-semola', 'banana', 'olio-evo', 'pane-integrale']) {
  const r = casuale();
  const diario = {};
  const misure = {};
  const allenamenti = {};
  const acqua = {};
  for (let i = giorni - 1; i >= 0; i--) {
    const d = aggiungiGiorni(oggi, -i);
    const tipo = r() < 0.4 ? 'ON' : 'OFF';
    diario[d] = {
      tipo, pizza: r() < 0.05,
      scelte: { pranzo: 'menu-lun-pranzo-a', cena: 'menu-lun-cena-b', dolce: 'crema-proteica' },
      pasti: {
        colazione: { stato: 'mangiato' },
        pranzo: { stato: r() < 0.9 ? 'mangiato' : 'saltato', voci: [
          { alimentoId: ids[0], grammi: 110, ruolo: 'A', qb: false, aggiuntaON: false },
          { alimentoId: ids[2], grammi: 10, ruolo: 'extra', qb: false, aggiuntaON: false },
        ], origine: 'manuale' },
        cena: { stato: 'mangiato' }, spuntino: { stato: r() < 0.5 ? 'mangiato' : 'previsto' },
      },
      extra: [1, 2, 3].slice(0, Math.floor(r() * 4)).map((n) => ({ id: `x${n}`, nome: `Extra ${n}`, voci: [{ alimentoId: ids[1], grammi: 100 + n * 10 }] })),
    };
    if (r() < 0.3) diario[d].note = 'Giornata di prova con una nota abbastanza lunga da occupare spazio';
    misure[d] = {
      peso: Math.round((84 - (giorni - i) * 0.01 + r() * 0.6) * 10) / 10, pesoTs: `${d}T07:00:00+01:00`, pesoFonte: 'manuale',
      vita: Math.round((92 - (giorni - i) * 0.01) * 10) / 10, passi: 5000 + Math.floor(r() * 6000), sonnoMin: 380 + Math.floor(r() * 90),
      massaGrassa: Math.round((22 - (giorni - i) * 0.005) * 10) / 10, forza: ['su', 'stabile', 'giu'][Math.floor(r() * 3)],
    };
    if (tipo === 'ON') allenamenti[d] = { minuti: 60, tipi: ['forza'] };
    acqua[d] = 1500 + Math.floor(r() * 1000);
  }
  return { diario, misure: { giorni: misure }, allenamenti, acqua };
}
