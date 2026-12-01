// S2: scarico automatico della dispensa, ospiti dell'ultimo momento, fabbisogno mancante (app/spesa/consumi.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva } from '../aiuti/fixture.js';
import { vistaGiorno, conStatoPasto, conCaffe, conExtra } from '../../app/oggi/diario.js';
import { conOspitiProgrammati } from '../../app/piano/settimana.js';
import { consumiDaDiario } from '../../app/spesa/dispensa.js';
import {
  fabbisognoPasto, mancantiPasto, sincronizzaScarico, allineaScarichi, registroDelGiorno, giaScaricato, chiaveExtra, personePasto,
} from '../../app/spesa/consumi.js';

const cat = catalogoProva();
const D = '2026-11-30';
const pranzo = (opzioni = {}, diario = {}) => vistaGiorno(cat, diario, D, opzioni).pasti.find((p) => p.slot === 'pranzo');
const grammi = (disp, id) => disp.find((x) => x.alimentoId === id)?.grammi;
const dispensa = () => [{ alimentoId: 'petto-pollo', grammi: 200 }, { alimentoId: 'pasta-semola', grammi: 500 }, { alimentoId: 'zucchine', grammi: 1000 }];

test('fabbisognoPasto: tu + ospiti, una porzione del piano ciascuno; le voci q.b. restano fuori', () => {
  const p = pranzo();
  const solo = Object.fromEntries(fabbisognoPasto(p, 1).map((x) => [x.alimentoId, x.grammi]));
  assert.equal(solo['petto-pollo'], 140);
  assert.equal(solo.aglio, undefined);
  const tre = Object.fromEntries(fabbisognoPasto(p, 3).map((x) => [x.alimentoId, x.grammi]));
  assert.equal(tre['petto-pollo'], 420);
  assert.equal(tre['pasta-semola'], 255);
});

test('fabbisognoPasto: gli ospiti mangiano la porzione del piano, non quella adeguata alla tua', () => {
  const p = { voci: [{ alimentoId: 'a', grammi: 120 }, { alimentoId: 'b', grammi: 50 }], adeguamento: { modifiche: [{ alimentoId: 'a', da: 100, a: 120 }] } };
  const r = Object.fromEntries(fabbisognoPasto(p, 3).map((x) => [x.alimentoId, x.grammi]));
  assert.equal(r.a, 120 + 2 * 100);
  assert.equal(r.b, 150);
});

test('mancantiPasto: confronta il fabbisogno con la dispensa; dispensa vuota = nessun controllo', () => {
  const p = pranzo();
  const m = mancantiPasto(p, 3, dispensa());
  assert.deepEqual(m.map((x) => x.alimentoId), ['olio-evo', 'parmigiano', 'petto-pollo']);
  const pollo = m.find((x) => x.alimentoId === 'petto-pollo');
  assert.deepEqual({ serve: pollo.serve, ce: pollo.ce, mancano: pollo.mancano }, { serve: 420, ce: 200, mancano: 220 });
  assert.equal(m.find((x) => x.alimentoId === 'pasta-semola'), undefined); // 255 g su 500 g: basta
  assert.deepEqual(mancantiPasto(p, 3, []), []);
  assert.deepEqual(mancantiPasto(p, 3, [{ alimentoId: 'petto-pollo', grammi: 0 }]), []);
  assert.deepEqual(mancantiPasto(p, 1, [{ alimentoId: 'petto-pollo', grammi: 140 }, { alimentoId: 'pasta-semola', grammi: 85 }, { alimentoId: 'zucchine', grammi: 250 }, { alimentoId: 'olio-evo', grammi: 10 }, { alimentoId: 'parmigiano', grammi: 10 }]), []);
});

test('scarico: segnare Mangiato toglie gli ingredienti dalla dispensa, mai sotto zero, solo quelli presenti', () => {
  const disp = [{ alimentoId: 'petto-pollo', grammi: 100 }, { alimentoId: 'pasta-semola', grammi: 500 }, { alimentoId: 'riso', grammi: 300 }];
  const diario = conStatoPasto({}, D, 'pranzo', 'mangiato');
  const r = sincronizzaScarico({ catalogo: cat, diario, dispensa: disp, data: D });
  assert.equal(grammi(r.dispensa, 'petto-pollo'), 0); // 100 g su 140 g: svuotato, non negativo
  assert.equal(grammi(r.dispensa, 'pasta-semola'), 415);
  assert.equal(grammi(r.dispensa, 'riso'), 300); // non è nel pasto
  assert.equal(r.dispensa.length, 3); // niente righe nuove per gli alimenti non presenti
  assert.equal(r.tolto, 2);
  assert.ok(r.dispensa.every((x) => x.grammi >= 0));
  const reg = registroDelGiorno(r.diario, D);
  assert.equal(reg.pranzo.persone, 1);
  assert.equal(reg.pranzo.tolti.find((x) => x.alimentoId === 'petto-pollo').grammi, 100);
  assert.equal(reg.pranzo.fabbisogno.find((x) => x.alimentoId === 'petto-pollo').grammi, 140);
  assert.ok(giaScaricato(r.diario, D, 'pranzo'));
});

test('scarico con ospiti: persone indicate o ospiti del piano (tu + K)', () => {
  const diario = conStatoPasto({}, D, 'pranzo', 'mangiato');
  const a = sincronizzaScarico({ catalogo: cat, diario, dispensa: dispensa(), data: D, persone: { pranzo: 3 } });
  assert.equal(grammi(a.dispensa, 'petto-pollo'), 0); // 420 richiesti, 200 presenti
  assert.equal(grammi(a.dispensa, 'pasta-semola'), 500 - 255);
  assert.equal(registroDelGiorno(a.diario, D).pranzo.persone, 3);
  // ospiti scritti da Oggi nel piano: persone = 1 + K senza indicarle
  const piano = conOspitiProgrammati({}, D, 'pranzo', 2);
  assert.equal(personePasto(piano, D, 'pranzo'), 3);
  const b = sincronizzaScarico({ catalogo: cat, diario, dispensa: dispensa(), data: D, opzioni: { pianoSettimana: piano } });
  assert.equal(grammi(b.dispensa, 'pasta-semola'), 245);
  assert.equal(registroDelGiorno(b.diario, D).pranzo.persone, 3);
});

test('scarico: "Ho cucinato per più persone" scala solo la differenza, senza scalare due volte', () => {
  const diario = conStatoPasto({}, D, 'pranzo', 'mangiato');
  const uno = sincronizzaScarico({ catalogo: cat, diario, dispensa: dispensa(), data: D });
  assert.equal(grammi(uno.dispensa, 'pasta-semola'), 415);
  const tre = sincronizzaScarico({ catalogo: cat, diario: uno.diario, dispensa: uno.dispensa, data: D, persone: { pranzo: 3 } });
  assert.equal(grammi(tre.dispensa, 'pasta-semola'), 245);
  assert.equal(registroDelGiorno(tre.diario, D).pranzo.persone, 3);
  // ripetere la stessa sincronizzazione non cambia nulla
  const ancora = sincronizzaScarico({ catalogo: cat, diario: tre.diario, dispensa: tre.dispensa, data: D });
  assert.deepEqual(ancora.dispensa, tre.dispensa);
  assert.equal(ancora.variazioni.length, 0);
});

test('annulla: tornare a "previsto" rimette in dispensa ciò che era uscito (e solo quello)', () => {
  const disp = [{ alimentoId: 'petto-pollo', grammi: 100 }, { alimentoId: 'pasta-semola', grammi: 500 }];
  const mangiato = sincronizzaScarico({ catalogo: cat, diario: conStatoPasto({}, D, 'pranzo', 'mangiato'), dispensa: disp, data: D });
  assert.equal(grammi(mangiato.dispensa, 'petto-pollo'), 0);
  const indietro = sincronizzaScarico({ catalogo: cat, diario: conStatoPasto(mangiato.diario, D, 'pranzo', 'previsto'), dispensa: mangiato.dispensa, data: D });
  assert.deepEqual(indietro.dispensa, disp); // 100 g, non 140
  assert.equal(indietro.rimesso, 2);
  assert.equal(registroDelGiorno(indietro.diario, D).pranzo, undefined);
  assert.equal(indietro.diario[D].scaricati, undefined);
});

test('scarico: un giorno senza nulla di mangiato non crea voci nel diario', () => {
  const r = sincronizzaScarico({ catalogo: cat, diario: {}, dispensa: dispensa(), data: D });
  assert.deepEqual(r.diario, {});
  assert.deepEqual(r.dispensa, dispensa());
});

test('scarico: caffè bevuti uno alla volta, extra con alimento, e rimessi se tolti', () => {
  const disp = [{ alimentoId: 'zucchero', grammi: 100 }, { alimentoId: 'zucchine', grammi: 100 }];
  let diario = conCaffe({}, D, 3, { aggiungi: '08:00' });
  let r = sincronizzaScarico({ catalogo: cat, diario, dispensa: disp, data: D });
  assert.equal(grammi(r.dispensa, 'zucchero'), 97.5);
  diario = conCaffe(r.diario, D, 3, { aggiungi: '10:00' });
  r = sincronizzaScarico({ catalogo: cat, diario, dispensa: r.dispensa, data: D });
  assert.equal(grammi(r.dispensa, 'zucchero'), 95);
  diario = conCaffe(r.diario, D, 3, { togli: true });
  r = sincronizzaScarico({ catalogo: cat, diario, dispensa: r.dispensa, data: D });
  assert.equal(grammi(r.dispensa, 'zucchero'), 97.5);
  diario = conExtra(r.diario, D, [{ id: 'e1', nome: 'Spuntino', voci: [{ alimentoId: 'zucchine', grammi: 40 }] }]);
  r = sincronizzaScarico({ catalogo: cat, diario, dispensa: r.dispensa, data: D });
  assert.equal(grammi(r.dispensa, 'zucchine'), 60);
  assert.ok(giaScaricato(r.diario, D, chiaveExtra('e1')));
  r = sincronizzaScarico({ catalogo: cat, diario: conExtra(r.diario, D, []), dispensa: r.dispensa, data: D });
  assert.equal(grammi(r.dispensa, 'zucchine'), 100);
});

test('allineaScarichi: non muta l\'input e un alimento non in dispensa viene ignorato', () => {
  const disp = Object.freeze([Object.freeze({ alimentoId: 'a', grammi: 50 })]);
  const r = allineaScarichi(disp, {}, { pranzo: { persone: 1, fabbisogno: [{ alimentoId: 'a', grammi: 80 }, { alimentoId: 'b', grammi: 30 }] } });
  assert.deepEqual(r.dispensa, [{ alimentoId: 'a', grammi: 0 }]);
  assert.deepEqual(r.registro.pranzo.tolti, [{ alimentoId: 'a', grammi: 50 }]);
  assert.deepEqual(r.variazioni, [{ alimentoId: 'a', grammi: -50 }]);
});

test('niente doppio scarico: il pulsante manuale salta pasti, caffè ed extra già scaricati in automatico', () => {
  let diario = conStatoPasto({}, D, 'pranzo', 'mangiato');
  diario = conStatoPasto(diario, D, 'cena', 'mangiato');
  const prima = consumiDaDiario(cat, diario, D, D);
  assert.ok(prima.find((x) => x.alimentoId === 'petto-pollo' && x.grammi === 140));
  assert.ok(prima.find((x) => x.alimentoId === 'salmone'));
  // il pranzo viene scaricato in automatico, la cena no (dispensa e registro solo per il pranzo)
  const solo = sincronizzaScarico({ catalogo: cat, diario: conStatoPasto({}, D, 'pranzo', 'mangiato'), dispensa: dispensa(), data: D });
  const misto = { ...diario, [D]: { ...diario[D], scaricati: solo.diario[D].scaricati } };
  const dopo = consumiDaDiario(cat, misto, D, D);
  assert.equal(dopo.find((x) => x.alimentoId === 'petto-pollo'), undefined);
  assert.ok(dopo.find((x) => x.alimentoId === 'salmone'));
  // un diario senza registro (dati vecchi) si comporta come prima
  assert.deepEqual(consumiDaDiario(cat, diario, D, D), prima);
});
