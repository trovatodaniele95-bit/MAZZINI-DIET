import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva } from '../aiuti/fixture.js';
import { vistaGiorno, recuperiAttivi, conRecuperi, conExtra, conStatoPasto, conVociPasto, conScelta, copiaGiorno } from '../../app/oggi/diario.js';
import {
  proponiRicalcolo, proponiSoloRecupero, proposteRecupero, proponiRecupero, applicaRecupero, residuoSignificativo, motivoRecupero, riduciVoci,
  vistaPianoPura, QUOTA_MIN_KCAL_GIORNO, QUOTA_MIN_PROTEINE,
} from '../../app/oggi/ricalcolo.js';
import { extraFuoriPiano } from '../../app/nutrizione/fuoripiano.js';

const cat = catalogoProva();
const DATA = '2026-11-30'; // lunedì
const DOMANI = '2026-12-01';
const DOPO = '2026-12-02';

const conSgarro = (slot, stima, diario = {}) => conExtra(diario, DATA, [...(diario[DATA]?.extra ?? []), extraFuoriPiano(slot, { id: 'p1', nome: 'Sgarro', stima })]);
const vista = (d, giorno = DATA) => vistaGiorno(cat, d, giorno);
const pasto = (v, slot) => v.pasti.find((p) => p.slot === slot);
const contesto = (diario) => ({ catalogo: cat, diario, data: DATA, opzioniDi: () => ({}) });
/** Sgarro da 900 kcal a pranzo + proposta base sulla cena (lascia un residuo grande). */
function scenario(slot = 'pranzo', stima = { kcal: 900, carboidrati: 90, grassi: 40 }, diario = {}) {
  const d = conSgarro(slot, stima, diario);
  const v = vista(d);
  const proposta = proponiRicalcolo(v, slot, 'successivo', { vistaPiano: vistaPianoPura(cat, d, DATA, {}) });
  return { d, v, proposta };
}
const kcalGiorno = (d, giorno) => vista(d, giorno).totali.proiezione.kcal;

test('residuo significativo: oltre la soglia di "supera"; uno sgarro piccolo si assorbe e non lo è', () => {
  const grande = scenario();
  assert.ok(grande.proposta.residuo.kcal > 100);
  assert.equal(residuoSignificativo(grande.v, grande.proposta), true);
  const piccolo = scenario('pranzo', { kcal: 150, carboidrati: 20, grassi: 5 });
  assert.equal(residuoSignificativo(piccolo.v, piccolo.proposta), false);
  assert.equal(residuoSignificativo(piccolo.v, null), false);
});

test('recupero oggi: il residuo si assorbe anche negli altri pasti di oggi, con le stesse regole', () => {
  // Sgarro a colazione: il ricalcolo base riduce il pranzo, il resto va sulla cena.
  const { d, v, proposta } = scenario('colazione', { kcal: 900, carboidrati: 90, grassi: 40 });
  assert.equal(proposta.slot, 'pranzo');
  assert.equal(residuoSignificativo(v, proposta), true);
  const piano = proponiRecupero(contesto(d), proposta, 'oggi');
  assert.ok(piano);
  const oggi = piano.giorni[0];
  assert.deepStrictEqual(oggi.pasti.map((p) => p.slot), ['pranzo', 'cena']);
  assert.ok(piano.recuperate > 0 && piano.residuo.kcal < proposta.residuo.kcal);
  const cena = oggi.pasti[1];
  assert.ok(cena.dopo.kcal < cena.prima.kcal);
  assert.ok(cena.modifiche.every((m) => m.ruolo !== 'C' && m.a >= 0 && m.a < m.da), 'solo D, A, B in riduzione, verdure intatte');
  const nuovo = applicaRecupero(d, piano);
  assert.equal(nuovo[DATA].pasti.cena.origine, 'ricalcolo');
  assert.equal(nuovo[DATA].pasti.cena.motivo, undefined, 'oggi nessun motivo');
  assert.ok(Math.abs((v.totali.proiezione.kcal - kcalGiorno(nuovo, DATA)) - (piano.recuperate + (proposta.kcalDaTogliere - proposta.residuo.kcal))) < 25);
});

test('recupero oggi: pasti mangiati o saltati e pasti fissi non si toccano', () => {
  let { d, proposta } = scenario('colazione', { kcal: 900, carboidrati: 90, grassi: 40 });
  assert.ok(proponiRecupero(contesto(d), proposta, 'oggi'));
  for (const stato of ['mangiato', 'saltato']) {
    const d2 = conStatoPasto(d, DATA, 'cena', stato);
    const p2 = proponiRicalcolo(vista(d2), 'colazione', 'successivo', { vistaPiano: vistaPianoPura(cat, d2, DATA, {}) });
    assert.equal(proponiRecupero(contesto(d2), p2, 'oggi'), null, `cena ${stato}: nessun altro pasto`);
  }
  // pranzo e cena di oggi non ancora previsti: quando il pranzo è mangiato non si propone dalla colazione
  const piano = proponiRecupero(contesto(d), proposta, 'oggi');
  const slots = piano.scritture.map((s) => s.slot);
  assert.ok(slots.every((s) => s === 'pranzo' || s === 'cena'), 'colazione, shake e caffè restano');
  assert.equal(new Set(slots).size, slots.length);
});

test('recupero domani: pranzo e cena di domani, motivo "recupero di lunedì", scelte del piano intatte', () => {
  const { d, v, proposta } = scenario();
  const piano = proponiRecupero(contesto(d), proposta, 'domani');
  assert.ok(piano && piano.giorni.length === 2);
  const dom = piano.giorni[1];
  assert.equal(dom.data, DOMANI);
  assert.ok(dom.pasti.length >= 1 && dom.pasti.every((p) => p.dopo.kcal < p.prima.kcal));
  assert.ok(piano.recuperate > 150);
  assert.equal(motivoRecupero(DATA), 'recupero di lunedì');
  const nuovo = applicaRecupero(d, piano);
  const vd = vista(nuovo, DOMANI);
  const mod = vd.pasti.filter((p) => p.modificato);
  assert.ok(mod.length >= 1);
  assert.ok(mod.every((p) => p.origine === 'ricalcolo' && p.motivo === 'recupero di lunedì'));
  // il giorno di domani senza diario: nessuna scelta scritta, il giorno composto è lo stesso del piano
  const prima = vista(d, DOMANI);
  assert.equal(nuovo[DOMANI].scelte, undefined);
  assert.equal(vd.scelte.pranzo, prima.scelte.pranzo);
  assert.equal(vd.scelte.cena, prima.scelte.cena);
  assert.equal(vd.scelte.dolce, prima.scelte.dolce);
  assert.equal(pasto(vd, 'dolce')?.nome, pasto(prima, 'dolce')?.nome);
  assert.ok(vd.totali.proiezione.kcal < prima.totali.proiezione.kcal);
  assert.ok(Math.abs(prima.totali.proiezione.kcal - vd.totali.proiezione.kcal - dom.pasti.reduce((s, p) => s + p.prima.kcal - p.dopo.kcal, 0)) < 1);
  // oggi invariato dalla parte di domani: v non cambia
  assert.equal(v.totali.proiezione.kcal, vista(d).totali.proiezione.kcal);
});

test('recupero domani: una scelta del pranzo nel piano della settimana resta e le voci si azzerano se la scelta cambia', () => {
  const g = cat.menu.giorni.find((x) => x.giorno === vista(scenario().d, DOMANI).giorno);
  const { d, proposta } = scenario();
  const nuovo = applicaRecupero(d, proponiRecupero(contesto(d), proposta, 'domani'));
  const altra = g.pranzo.find((id) => id !== vista(nuovo, DOMANI).scelte.pranzo) ?? g.pranzo[0];
  const cambiato = conScelta(nuovo, DOMANI, { pranzo: altra }, {});
  assert.equal(pasto(vista(cambiato, DOMANI), 'pranzo').modificato, false, 'la scelta nuova riparte dal piano');
});

test('recupero 2 giorni: metà del residuo per giorno su pranzi e cene', () => {
  const { d, proposta } = scenario();
  const piano = proponiRecupero(contesto(d), proposta, 'giorni2');
  assert.deepStrictEqual(piano.giorni.map((g) => g.data), [DATA, DOMANI, DOPO]);
  const tolto = (g) => g.pasti.reduce((s, p) => s + p.prima.kcal - p.dopo.kcal, 0);
  const meta = proposta.residuo.kcal / 2;
  for (const g of piano.giorni.slice(1)) assert.ok(tolto(g) <= meta + 1, `${g.data}: ${tolto(g)} <= ${meta}`);
  assert.ok(piano.giorni[1].pasti.length === 2 && piano.giorni[2].pasti.length === 2, 'pranzo e cena di entrambi i giorni');
  assert.ok(piano.recuperate > proponiRecupero(contesto(d), proposta, 'domani').recuperate);
  const nuovo = applicaRecupero(d, piano);
  for (const iso of [DOMANI, DOPO]) {
    for (const p of vista(nuovo, iso).pasti.filter((x) => x.modificato)) assert.equal(p.motivo, 'recupero di lunedì');
  }
  assert.equal(piano.scritture.filter((s) => s.data === DOPO).length, 2);
});

test('limite 85%: un giorno futuro non scende sotto l\'85% dell\'obiettivo kcal e il residuo resta dichiarato', () => {
  const { d, proposta } = scenario('pranzo', { kcal: 2500, carboidrati: 250, grassi: 100 });
  for (const ambito of ['domani', 'giorni2']) {
    const piano = proponiRecupero(contesto(d), proposta, ambito);
    const nuovo = applicaRecupero(d, piano);
    for (const g of piano.giorni.filter((x) => !x.oggi)) {
      const v = vista(nuovo, g.data);
      const minimo = QUOTA_MIN_KCAL_GIORNO * v.obiettivi.kcal[0];
      assert.ok(v.totali.proiezione.kcal >= minimo - 1e-6, `${ambito} ${g.data}: ${v.totali.proiezione.kcal} >= ${minimo}`);
      assert.equal(g.giorno.minimoKcal, Math.round(minimo));
    }
    assert.equal(piano.completo, false);
    assert.ok(piano.residuo.kcal > 500, `residuo ${piano.residuo.kcal}`);
  }
  // un giorno già sotto il limite non cede nulla
  const vD = vista(d, DOMANI);
  const poveri = conExtra(d, DOMANI, []);
  const senza = { ...poveri, [DOMANI]: { pasti: { pranzo: { voci: [{ alimentoId: 'pasta-semola', grammi: 30, ruolo: 'A' }] }, cena: { voci: [{ alimentoId: 'spinaci', grammi: 100, ruolo: 'C' }] } } } };
  assert.ok(vista(senza, DOMANI).totali.proiezione.kcal < QUOTA_MIN_KCAL_GIORNO * vD.obiettivi.kcal[0]);
  assert.equal(proponiRecupero(contesto(senza), proposta, 'domani'), null);
});

test('proteine: mai sotto l\'80% del piano nei giorni successivi', () => {
  const { d, proposta } = scenario('pranzo', { kcal: 2500, carboidrati: 250, grassi: 100 });
  const piano = proponiRecupero(contesto({ ...d }), proposta, 'giorni2');
  const nuovo = applicaRecupero(d, piano);
  const base = vistaPianoPura(cat, nuovo, DOMANI, {});
  for (const iso of [DOMANI, DOPO]) {
    const basi = vistaPianoPura(cat, nuovo, iso, {});
    for (const p of vista(nuovo, iso).pasti.filter((x) => x.modificato)) {
      for (const v of p.voci.filter((x) => x.ruolo === 'B' && !x.qb)) {
        const b = basi.pasti.find((x) => x.slot === p.slot).voci.find((x) => x.alimentoId === v.alimentoId);
        assert.ok(v.grammi >= b.grammi * QUOTA_MIN_PROTEINE - 1e-9, `${iso} ${p.slot} ${v.alimentoId}: ${v.grammi} vs ${b.grammi}`);
      }
    }
  }
  assert.ok(base);
  // riduciVoci con `massimo`: un passo che supererebbe il tetto non si applica
  const voci = [{ alimentoId: 'olio-evo', grammi: 20, ruolo: 'D', nutrienti: { kcal: 180, proteine: 0, carboidrati: 0, grassi: 20 } }];
  assert.equal(riduciVoci(voci, voci, 1000, { massimo: 40 }).tolte.kcal, 0, 'un passo da 45 kcal supera 40');
  assert.equal(riduciVoci(voci, voci, 1000, { massimo: 100 }).tolte.kcal, 90);
});

test('giorno futuro con pasto già mangiato o saltato: escluso; se non c\'è nulla da ridurre il piano è null', () => {
  const { d, proposta } = scenario();
  let d2 = conStatoPasto(d, DOMANI, 'pranzo', 'mangiato');
  const piano = proponiRecupero(contesto(d2), proposta, 'domani');
  assert.ok(piano.scritture.filter((s) => s.data === DOMANI).every((s) => s.slot === 'cena'));
  d2 = conStatoPasto(conStatoPasto(d2, DOMANI, 'cena', 'saltato'), DOMANI, 'pranzo', 'saltato');
  assert.equal(proponiRecupero(contesto(d2), proposta, 'domani'), null);
});

test('proposteRecupero: oggi non disponibile se non ci sono altri pasti; Annulla complessivo = il diario di partenza', () => {
  const { d, proposta } = scenario();
  const tutte = proposteRecupero(contesto(d), proposta);
  assert.equal(tutte.oggi, null);
  assert.ok(tutte.domani && tutte.giorni2);
  const snapshot = structuredClone(d);
  const nuovo = applicaRecupero(d, tutte.giorni2);
  assert.deepStrictEqual(d, snapshot, 'il diario di partenza non cambia (Annulla = ripristinare questo oggetto)');
  assert.notDeepStrictEqual(nuovo, d);
  assert.ok(nuovo[DATA].pasti.cena && nuovo[DOMANI].pasti.pranzo && nuovo[DOPO].pasti.pranzo, 'tutto scritto insieme');
  // ripristino singolo di un pasto di un giorno futuro
  const ripristinato = conVociPasto(nuovo, DOMANI, 'pranzo', null);
  assert.equal(pasto(vista(ripristinato, DOMANI), 'pranzo').modificato, false);
  assert.equal(pasto(vista(ripristinato, DOMANI), 'pranzo').motivo, null);
  assert.equal(pasto(vista(ripristinato, DOMANI), 'cena').motivo, 'recupero di lunedì', 'gli altri restano');
});

/* ---------- G1c: recupero anche quando oggi non c'è un pasto da ridurre ---------- */
const cenaSgarro = () => conStatoPasto(conSgarro('cena', { kcal: 900, carboidrati: 90, grassi: 40 }), DATA, 'pranzo', 'mangiato');

test('sgarro a cena con pranzo mangiato: nessun ricalcolo di oggi, proposte solo su domani e 2 giorni', () => {
  const d = cenaSgarro();
  const v = vista(d);
  assert.equal(proponiRicalcolo(v, 'cena', 'precedente', { vistaPiano: vistaPianoPura(cat, d, DATA, {}) }), null);
  assert.equal(proponiRicalcolo(v, 'cena', 'successivo', {}), null);
  const prop = proponiSoloRecupero(v, 'cena');
  assert.ok(prop && prop.slot === null && prop.residuo.kcal > 500);
  assert.equal(residuoSignificativo(v, prop), true);
  const tutte = proposteRecupero(contesto(d), prop);
  assert.equal(tutte.oggi, null);
  assert.deepStrictEqual(tutte.domani.giorni.map((g) => g.data), [DOMANI], 'nessuna scrittura oggi');
  assert.deepStrictEqual(tutte.giorni2.giorni.map((g) => g.data), [DOMANI, DOPO]);
  assert.ok(tutte.domani.scritture.every((s) => s.data === DOMANI && s.kcal > 0));
  assert.ok(tutte.domani.recuperate > 0);
  // sgarro nell'ultimo pasto senza pasti da ridurre prima: lo stesso (pranzo saltato)
  assert.ok(proponiSoloRecupero(vista(conStatoPasto(d, DATA, 'pranzo', 'saltato')), 'cena'));
  // senza sgarro nessuna proposta
  assert.equal(proponiSoloRecupero(vista({}), 'cena'), null);
});

test('recupero su domani: l\'eccesso di oggi si calcola al netto, l\'avviso sparisce o resta il residuo vero', () => {
  const d = cenaSgarro();
  const prop = proponiSoloRecupero(vista(d), 'cena');
  const piano = proponiRecupero(contesto(d), prop, 'giorni2');
  const nuovo = applicaRecupero(d, piano);
  const rec = recuperiAttivi(nuovo, DATA);
  assert.equal(rec.kcal, piano.recuperate, 'registrate le kcal recuperate');
  assert.deepStrictEqual(rec.date, [DOMANI, DOPO]);
  assert.ok(nuovo[DATA].recuperi.every((r) => r.slot && r.kcal > 0 && r.data !== DATA));
  const dopo = proponiSoloRecupero(vista(nuovo), 'cena');
  if (piano.completo) assert.equal(dopo, null, 'recuperato tutto: nessun avviso');
  else assert.ok(Math.abs(dopo.kcalDaTogliere - (prop.kcalDaTogliere - piano.recuperate)) <= 2, `residuo vero ${dopo.kcalDaTogliere}`);
  // un recupero registrato che copre tutto l'eccesso azzera l'avviso
  const piccolo = conStatoPasto(conSgarro('cena', { kcal: 330, carboidrati: 35, grassi: 15 }), DATA, 'pranzo', 'mangiato');
  const p1 = proponiSoloRecupero(vista(piccolo), 'cena');
  assert.ok(p1);
  const coperto = conRecuperi(conVociPasto(piccolo, DOMANI, 'pranzo', [{ alimentoId: 'pasta-semola', grammi: 50, ruolo: 'A' }], 'ricalcolo', motivoRecupero(DATA)), DATA, [{ data: DOMANI, slot: 'pranzo', kcal: p1.kcalDaTogliere }]);
  assert.equal(proponiSoloRecupero(vista(coperto), 'cena'), null, 'avviso sparito');
  assert.equal(vista(coperto).recuperate.kcal, p1.kcalDaTogliere);
});

test('Ripristina di un pasto recuperato: la quota torna non recuperata e l\'avviso ricompare', () => {
  const piccolo = conStatoPasto(conSgarro('cena', { kcal: 330, carboidrati: 35, grassi: 15 }), DATA, 'pranzo', 'mangiato');
  const prima = proponiSoloRecupero(vista(piccolo), 'cena');
  const piano = proponiRecupero(contesto(piccolo), prima, 'domani');
  const n1 = applicaRecupero(piccolo, piano);
  const slotDomani = piano.scritture.map((s) => s.slot);
  assert.ok(Math.abs(proponiSoloRecupero(vista(n1), 'cena').kcalDaTogliere - (prima.kcalDaTogliere - piano.recuperate)) <= 2);
  let n2 = n1;
  for (const slot of slotDomani) n2 = conVociPasto(n2, DOMANI, slot, null); // "Ripristina"
  assert.equal(recuperiAttivi(n2, DATA).kcal, 0);
  assert.equal(proponiSoloRecupero(vista(n2), 'cena').kcalDaTogliere, prima.kcalDaTogliere, 'tutta la quota torna da recuperare');
  // ripristino di uno solo: torna solo la sua quota
  if (slotDomani.length > 1) {
    const n3 = conVociPasto(n1, DOMANI, slotDomani[0], null);
    const attese = piano.scritture.filter((s) => s.slot !== slotDomani[0]).reduce((x, s) => x + s.kcal, 0);
    assert.equal(recuperiAttivi(n3, DATA).kcal, attese);
  }
  // avviso sparito con un recupero che copre tutto, poi Ripristina lo fa ricomparire
  const coperto = conRecuperi(conVociPasto(piccolo, DOMANI, 'pranzo', [{ alimentoId: 'pasta-semola', grammi: 50, ruolo: 'A' }], 'ricalcolo', motivoRecupero(DATA)), DATA, [{ data: DOMANI, slot: 'pranzo', kcal: prima.kcalDaTogliere }]);
  assert.equal(proponiSoloRecupero(vista(coperto), 'cena'), null);
  assert.ok(proponiSoloRecupero(vista(conVociPasto(coperto, DOMANI, 'pranzo', null)), 'cena'), 'avviso di nuovo');
  // un recupero spento non rivive se il pasto viene ricalcolato di nuovo: applicaRecupero lo pota
  const spento = conRecuperi(piccolo, DATA, [{ data: DOMANI, slot: 'pranzo', kcal: 999 }]);
  const rinnovato = applicaRecupero(spento, proponiRecupero(contesto(spento), proponiSoloRecupero(vista(spento), 'cena'), 'domani'));
  assert.ok(rinnovato[DATA].recuperi.every((r) => r.kcal < 999), 'quota spenta eliminata');
});

test('dati vecchi senza il campo recuperi: stesso comportamento di prima', () => {
  const { d, v, proposta } = scenario();
  assert.equal(d[DATA].recuperi, undefined);
  assert.deepStrictEqual(v.recuperate, { kcal: 0, date: [] });
  assert.equal(recuperiAttivi({}, DATA).kcal, 0);
  assert.equal(recuperiAttivi(undefined, DATA).kcal, 0);
  assert.ok(proposta && proposta.kcalDaTogliere > 500, 'ricalcolo normale invariato');
  // il recupero registrato con un sgarro che ha pasto di destinazione riduce il residuo successivo
  const piano = proponiRecupero(contesto(d), proposta, 'domani');
  const nuovo = applicaRecupero(d, piano);
  const dopo = proponiRicalcolo(vista(nuovo), 'pranzo', 'successivo', { vistaPiano: vistaPianoPura(cat, nuovo, DATA, {}) });
  assert.ok(!dopo || dopo.kcalDaTogliere < 20 || dopo.kcalDaTogliere <= proposta.residuo.kcal - piano.recuperate + 25);
  // copiare il giorno non porta con sé i recuperi
  assert.equal(copiaGiorno(nuovo, DATA, '2026-12-10')['2026-12-10'].recuperi, undefined);
});
