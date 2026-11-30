// Costruttore di piatti (SPEC §5.4). Modulo puro: niente DOM.
import { arrotonda, calcolaVoci, sommaNutrienti } from '../nutrizione/calcolo.js';

export const TESTI_AVVISI = {
  'max-settimana': 'Questa proteina si può mangiare al massimo una volta a settimana.',
  'c-sotto-minimo': 'Verdure sotto il minimo del piano: portale ad almeno 250 g.',
  'c-sopra-massimo': 'Una verdura supera la quantità massima prevista dal piano.',
  'senza-d': 'Proteina già grassa: niente porzione D (max 5 g di olio per cuocere).',
  'manca-d': 'Con i legumi serve una porzione D (grasso): sceglila.',
  'kcal-sotto': 'Il piatto è sotto l\'intervallo di calorie di pranzo e cena.',
  'kcal-sopra': 'Il piatto è sopra l\'intervallo di calorie di pranzo e cena.',
};

/**
 * Compone un piatto dalle tabelle A–D del piano.
 * @returns {{voci: object[], totali: object, avvisi: string[]}} totali NON arrotondati (§5.0).
 */
export function componiPiatto(catalogo, { a = null, b = null, c = [], d = null, tipo = 'OFF', pasto = 'pranzo', parmigiano = false } = {}) {
  const piano = catalogo.piano;
  const t = piano.tabelle;
  const avvisi = [];
  const voci = [];
  const voce = (alimentoId, grammi, ruolo, aggiuntaON = false) => ({ alimentoId, grammi, ruolo, qb: false, aggiuntaON });
  const bEntry = b ? t.B.find((x) => x.alimentoId === b) : null;
  const bAlim = b ? catalogo.alimenti.get(b) : null;
  const legumi = !!bAlim && bAlim.gruppoB === 'legumi';
  const onPranzo = tipo === 'ON' && pasto === 'pranzo';

  if (a) {
    const riga = t.A.find((x) => x.alimentoId === a);
    if (!riga) throw new Error('Carboidrato non in tabella A: ' + a);
    const g = legumi ? (onPranzo ? arrotonda((riga.legumi * riga.on) / riga.off, 0) : riga.legumi) : (onPranzo ? riga.on : riga.off);
    voci.push(voce(a, g, 'A'));
  }
  if (b) {
    if (!bEntry) throw new Error('Proteina non in tabella B: ' + b);
    voci.push(voce(b, bEntry.grammi, 'B'));
    for (const x of bEntry.extra ?? []) voci.push(voce(x.alimentoId, x.grammi, 'B'));
    if (bEntry.maxSettimana) avvisi.push('max-settimana');
  }
  let totC = 0;
  for (const v of c) { voci.push(voce(v.alimentoId, v.grammi, 'C')); totC += v.grammi; }
  if (totC < t.C.minimoPasto) avvisi.push('c-sotto-minimo');
  for (const m of t.C.massimi) {
    const v = c.find((x) => x.alimentoId === m.alimentoId);
    if (v && v.grammi > m.grammi) avvisi.push('c-sopra-massimo');
  }
  if (d) {
    if (bAlim?.senzaD) avvisi.push('senza-d');
    else {
      const riga = t.D.find((x) => x.alimentoId === d);
      if (!riga) throw new Error('Grasso non in tabella D: ' + d);
      voci.push(voce(d, riga.grammi, 'D'));
    }
  } else if (legumi) avvisi.push('manca-d');
  if (legumi || parmigiano) {
    const p = piano.regole.parmigianoPrimo;
    voci.push(voce(p.alimentoId, p.grammi, 'extra'));
  }
  if (tipo === 'ON' && pasto === 'cena') {
    const p = piano.regole.paneCenaON;
    voci.push(voce(p.alimentoId, p.grammi, 'A', true));
  }
  const vc = calcolaVoci(catalogo.alimenti, voci);
  const totali = sommaNutrienti(vc.map((v) => v.nutrienti));
  const k = arrotonda(totali.kcal, 0);
  const [kmin, kmax] = piano.regole.pranzoCenaKcal;
  if (k < kmin) avvisi.push('kcal-sotto');
  if (k > kmax) avvisi.push('kcal-sopra');
  return { voci: vc, totali, avvisi };
}

/** Nome proposto per "Salva come ricetta": "Proteina con carboidrato" (es. "Manzo magro con pasta all'uovo"). */
export function nomePredefinito(nomeB, nomeA) {
  const b = String(nomeB ?? '').trim();
  const a = String(nomeA ?? '').trim();
  const aMin = a ? a.charAt(0).toLowerCase() + a.slice(1) : '';
  if (b && aMin) return `${b} con ${aMin}`;
  return b || a;
}
