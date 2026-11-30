// Vista del giorno e aggiornamenti del diario (SPEC §5.10). Modulo puro: niente DOM, niente store.
import { calcolaVoci, sommaNutrienti, arrotonda } from '../nutrizione/calcolo.js';
import { componiGiorno, sceltePredefinite } from '../nutrizione/giornata.js';
import { obiettiviDelGiorno, confrontaObiettivi } from '../nutrizione/obiettivi.js';
import { giornoSettimana } from '../nucleo/date.js';

const conRuolo = (voci) => voci.map((v) => ({ ruolo: 'extra', qb: false, aggiuntaON: false, ...v }));

/** Vista di un giorno: pasti composti dal piano, grammi modificati, stati, extra, totali e confronto con gli obiettivi. */
export function vistaGiorno(catalogo, diario, dataISO, { aggiustamentoKcal = 0 } = {}) {
  const giorno = giornoSettimana(dataISO);
  const rec = diario?.[dataISO] ?? {};
  const tipo = rec.tipo ?? 'OFF';
  const scelte = { ...sceltePredefinite(catalogo, giorno), ...rec.scelte };
  // Ricette o dolci che non esistono più (ricetta dell'utente eliminata, ricetta nascosta) non bloccano il giorno.
  const opzioniMenu = catalogo.menu.giorni.find((x) => x.giorno === giorno) ?? {};
  for (const slot of ['pranzo', 'cena']) {
    if (scelte[slot] && !catalogo.ricette.has(scelte[slot])) {
      scelte[slot] = (opzioniMenu[slot] ?? []).find((id) => catalogo.ricette.has(id)) ?? null;
    }
  }
  if (scelte.dolce && !catalogo.piano.dolci.some((d) => d.id === scelte.dolce)) scelte.dolce = null;
  const pizza = !!rec.pizza && catalogo.ricette.has(catalogo.menu.pizza.pranzo) && catalogo.ricette.has(catalogo.menu.pizza.cena);
  const comp = componiGiorno(catalogo, { giorno, tipo, pranzoId: scelte.pranzo, cenaId: scelte.cena, dolceId: scelte.dolce, pizza });

  const pasti = comp.pasti.map((p) => {
    const o = rec.pasti?.[p.slot] ?? {};
    const voci = o.voci ? calcolaVoci(catalogo.alimenti, conRuolo(o.voci)) : p.voci;
    return {
      slot: p.slot, nome: p.nome, ricettaId: p.ricettaId ?? null, dolceId: p.dolceId ?? null,
      stato: o.stato ?? 'previsto', modificato: !!o.voci, origine: o.voci ? (o.origine ?? 'manuale') : 'piano',
      voci, totali: sommaNutrienti(voci.map((v) => v.nutrienti)), totaliPiano: p.totali,
    };
  });
  const extra = (rec.extra ?? []).map((e) => {
    const voci = calcolaVoci(catalogo.alimenti, conRuolo(e.voci));
    return { id: e.id, nome: e.nome, voci, totali: sommaNutrienti(voci.map((v) => v.nutrienti)) };
  });
  const totExtra = extra.map((e) => e.totali);
  const mangiato = sommaNutrienti(pasti.filter((p) => p.stato === 'mangiato').map((p) => p.totali).concat(totExtra));
  const proiezione = sommaNutrienti(pasti.filter((p) => p.stato !== 'saltato').map((p) => p.totali).concat(totExtra));
  const obiettivi = obiettiviDelGiorno(catalogo.piano, tipo, aggiustamentoKcal);
  const pr = pasti.find((p) => p.slot === 'pranzo');
  const ce = pasti.find((p) => p.slot === 'cena');
  const soglia = catalogo.piano.regole.fruttaSeEntrambiSotto;
  const suggerisciFrutta = !!pr && !!ce && pr.stato !== 'saltato' && ce.stato !== 'saltato'
    && arrotonda(pr.totali.kcal, 0) < soglia && arrotonda(ce.totali.kcal, 0) < soglia;
  return {
    data: dataISO, giorno, tipo, pizza, scelte, pasti, extra,
    totali: { mangiato, proiezione, piano: comp.totali },
    obiettivi, confronto: confrontaObiettivi(proiezione, obiettivi), suggerisciFrutta,
  };
}

/* ---------- Aggiornamenti: restituiscono un nuovo diario, senza mutare l'input ---------- */

function conGiorno(diario, data, fn) {
  const vecchio = diario?.[data] ?? {};
  return { ...diario, [data]: fn({ ...vecchio, pasti: { ...vecchio.pasti }, scelte: vecchio.scelte ? { ...vecchio.scelte } : undefined }) };
}

function pulisci(rec) {
  if (rec.scelte === undefined) delete rec.scelte;
  if (!Object.keys(rec.pasti ?? {}).length) delete rec.pasti;
  return rec;
}

/** stato ∈ 'previsto' | 'mangiato' | 'saltato'. */
export function conStatoPasto(diario, data, slot, stato) {
  return conGiorno(diario, data, (rec) => {
    rec.pasti[slot] = { ...rec.pasti[slot], stato };
    return pulisci(rec);
  });
}

/** voci = null → torna alle voci del piano. origine ∈ 'piano' | 'costruttore' | 'ricetta' | 'manuale'. */
export function conVociPasto(diario, data, slot, voci, origine = 'manuale') {
  return conGiorno(diario, data, (rec) => {
    const p = { ...rec.pasti[slot] };
    if (voci === null || voci === undefined) {
      delete p.voci;
      delete p.origine;
    } else {
      p.voci = voci.map((v) => {
        const o = { alimentoId: v.alimentoId, grammi: v.grammi, ruolo: v.ruolo ?? 'extra' };
        if (v.qb) o.qb = true;
        if (v.aggiuntaON) o.aggiuntaON = true;
        return o;
      });
      p.origine = origine;
    }
    if (Object.keys(p).length) rec.pasti[slot] = p; else delete rec.pasti[slot];
    return pulisci(rec);
  });
}

const TUTTI_GLI_SLOT = ['colazione', 'shakeLeggero', 'pranzo', 'shakeClassico', 'cena', 'dolce', 'caffe'];

/** Cambia tipo, pizza, pranzo, cena o dolce; cancella le voci modificate degli slot interessati. */
export function conScelta(diario, data, { tipo, pizza, pranzo, cena, dolce } = {}) {
  return conGiorno(diario, data, (rec) => {
    const azzera = (slots) => {
      for (const s of slots) {
        if (!rec.pasti[s]) continue;
        const { voci, origine, ...resto } = rec.pasti[s];
        if (Object.keys(resto).length) rec.pasti[s] = resto; else delete rec.pasti[s];
      }
    };
    if (tipo !== undefined) { if (tipo !== (rec.tipo ?? 'OFF')) azzera(TUTTI_GLI_SLOT); rec.tipo = tipo; }
    if (pizza !== undefined) { if (pizza !== !!rec.pizza) azzera(['pranzo', 'cena']); rec.pizza = pizza; }
    const scelte = { ...rec.scelte };
    if (pranzo !== undefined) { if (pranzo !== scelte.pranzo) azzera(['pranzo']); scelte.pranzo = pranzo; }
    if (cena !== undefined) { if (cena !== scelte.cena) azzera(['cena']); scelte.cena = cena; }
    if (dolce !== undefined) { if (dolce !== scelte.dolce) azzera(['dolce']); scelte.dolce = dolce; }
    if (Object.keys(scelte).length) rec.scelte = scelte;
    return pulisci(rec);
  });
}

/** Sostituisce l'elenco degli extra del giorno ({id, nome, voci: [{alimentoId, grammi}]}). */
export function conExtra(diario, data, extra) {
  return conGiorno(diario, data, (rec) => {
    rec.extra = extra.map((e) => ({ id: e.id, nome: e.nome, voci: e.voci.map((v) => ({ alimentoId: v.alimentoId, grammi: v.grammi })) }));
    return pulisci(rec);
  });
}
