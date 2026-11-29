// Medie settimanali e serie di misure (SPEC §5.8). Modulo puro.
import { settimanaISO } from '../nucleo/date.js';

const valido = (v) => typeof v === 'number' && Number.isFinite(v);

/** [{settimana: 'AAAA-Www', inizio, media, n}] in ordine di data, solo settimane con valori. Media non arrotondata. */
export function medieSettimanali(misure, campo) {
  const gruppi = new Map();
  for (const [data, m] of Object.entries(misure?.giorni ?? {}).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const v = m?.[campo];
    if (!valido(v)) continue;
    const { chiave, inizio } = settimanaISO(data);
    const g = gruppi.get(chiave) ?? { settimana: chiave, inizio, somma: 0, n: 0 };
    g.somma += v;
    g.n++;
    gruppi.set(chiave, g);
  }
  return [...gruppi.values()]
    .sort((x, y) => (x.inizio < y.inizio ? -1 : 1))
    .map((g) => ({ settimana: g.settimana, inizio: g.inizio, media: g.somma / g.n, n: g.n }));
}

/** [{data, valore}] in ordine di data, solo giorni con valore; `da`/`a` (inclusi, facoltativi) limitano l'intervallo. */
export function serie(misure, campo, { da = null, a = null } = {}) {
  return Object.entries(misure?.giorni ?? {})
    .filter(([data, m]) => valido(m?.[campo]) && (!da || data >= da) && (!a || data <= a))
    .sort(([x], [y]) => (x < y ? -1 : 1))
    .map(([data, m]) => ({ data, valore: m[campo] }));
}
