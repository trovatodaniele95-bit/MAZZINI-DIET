// Composizione di una giornata (SPEC §5.2). Modulo puro.
import { calcolaVoci, sommaNutrienti } from './calcolo.js';
import { vociPasto, vociFisso, vociDolce } from './pasti.js';

export const SLOT = ['colazione', 'shakeLeggero', 'pranzo', 'shakeClassico', 'cena', 'dolce', 'caffe'];

/** Scelte predefinite del giorno: prima opzione di pranzo e cena, dolce predefinito. */
export function sceltePredefinite(catalogo, giorno) {
  const g = catalogo.menu.giorni.find((x) => x.giorno === giorno);
  if (!g) throw new Error('Giorno sconosciuto: ' + giorno);
  const dolce = catalogo.piano.dolci.find((d) => d.predefinito);
  return { pranzo: g.pranzo[0], cena: g.cena[0], dolce: dolce ? dolce.id : null };
}

function pasto(catalogo, slot, nome, voci, extra = {}) {
  const vc = calcolaVoci(catalogo.alimenti, voci);
  return { slot, nome, ...extra, voci: vc, totali: sommaNutrienti(vc.map((v) => v.nutrienti)) };
}

export function componiGiorno(catalogo, { giorno, tipo, pranzoId, cenaId, dolceId, pizza = false, cenaON = 'piano' }) {
  const pf = catalogo.piano.pastiFissi;
  const pasti = [];
  pasti.push(pasto(catalogo, 'colazione', pf.colazione.nome, vociFisso(catalogo, 'colazione', tipo)));
  pasti.push(pasto(catalogo, 'shakeLeggero', pf.shakeLeggero.nome, vociFisso(catalogo, 'shakeLeggero', tipo)));
  const pId = pizza ? catalogo.menu.pizza.pranzo : pranzoId;
  if (pId) {
    const r = catalogo.ricette.get(pId);
    if (!r) throw new Error('Ricetta sconosciuta: ' + pId);
    pasti.push(pasto(catalogo, 'pranzo', r.nome, vociPasto(catalogo, pId, { tipo, pasto: 'pranzo' }), { ricettaId: pId }));
  }
  pasti.push(pasto(catalogo, 'shakeClassico', pf.shakeClassico.nome, vociFisso(catalogo, 'shakeClassico', tipo)));
  const cId = pizza ? catalogo.menu.pizza.cena : cenaId;
  if (cId) {
    const r = catalogo.ricette.get(cId);
    if (!r) throw new Error('Ricetta sconosciuta: ' + cId);
    pasti.push(pasto(catalogo, 'cena', r.nome, vociPasto(catalogo, cId, { tipo, pasto: 'cena', senzaPaneON: pizza, cenaON }), { ricettaId: cId }));
  }
  if (dolceId) {
    const d = catalogo.piano.dolci.find((x) => x.id === dolceId);
    if (!d) throw new Error('Dolce sconosciuto: ' + dolceId);
    pasti.push(pasto(catalogo, 'dolce', d.nome, vociDolce(catalogo, dolceId), { dolceId }));
  }
  pasti.push(pasto(catalogo, 'caffe', pf.caffe.nome, vociFisso(catalogo, 'caffe', tipo)));
  return { giorno, tipo, pizza, pasti, totali: sommaNutrienti(pasti.map((p) => p.totali)) };
}
