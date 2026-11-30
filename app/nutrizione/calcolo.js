// Calcolo dei macro (SPEC §5.0–5.1). Modulo puro: nessun accesso a DOM o storage.

export const NUTRIENTI = ['kcal', 'proteine', 'carboidrati', 'grassi', 'fibre'];

/** Arrotonda a `d` decimali; normalizza -0 a 0. */
export function arrotonda(x, d = 0) {
  const f = 10 ** d;
  const r = Math.round(x * f) / f;
  return Object.is(r, -0) ? 0 : r;
}

export function zeroNutrienti() {
  return { kcal: 0, proteine: 0, carboidrati: 0, grassi: 0, fibre: 0 };
}

/** Nutrienti di una voce {alimentoId, grammi, qb?}; "quanto basta" vale zero. */
export function nutrientiVoce(alimenti, voce) {
  if (voce.qb) return zeroNutrienti();
  // Voce "diretta" (pasto fuori casa, stima libera): nutrienti dichiarati, senza alimento del catalogo.
  if (voce.diretto && typeof voce.diretto === 'object') {
    const d = zeroNutrienti();
    for (const k of NUTRIENTI) d[k] = Number.isFinite(Number(voce.diretto[k])) ? Number(voce.diretto[k]) : 0;
    return d;
  }
  const a = alimenti.get(voce.alimentoId);
  if (!a) throw new Error('Alimento sconosciuto: ' + voce.alimentoId);
  const n = zeroNutrienti();
  for (const k of NUTRIENTI) n[k] = (a.per100[k] * voce.grammi) / 100;
  return n;
}

export function sommaNutrienti(lista) {
  const t = zeroNutrienti();
  for (const n of lista) for (const k of NUTRIENTI) t[k] += n[k];
  return t;
}

/** kcal intere; proteine, carboidrati, grassi, fibre a 0,1 g. */
export function arrotondaNutrienti(n) {
  return {
    kcal: arrotonda(n.kcal, 0),
    proteine: arrotonda(n.proteine, 1),
    carboidrati: arrotonda(n.carboidrati, 1),
    grassi: arrotonda(n.grassi, 1),
    fibre: arrotonda(n.fibre, 1),
  };
}

export function calcolaVoci(alimenti, voci) {
  return voci.map((v) => {
    const a = alimenti.get(v.alimentoId);
    if (!a && !v.diretto) throw new Error('Alimento sconosciuto: ' + v.alimentoId);
    return { ...v, nome: a ? a.nome : (v.nome ?? 'Fuori casa'), nutrienti: nutrientiVoce(alimenti, v) };
  });
}
