// Tappa 8 — integrazione sui dati reali: flussi di Oggi con ricette dell'utente, ricette nascoste e diario.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogoReale } from './aiuti.js';
import { vistaGiorno, conScelta, conVociPasto, conStatoPasto } from '../../app/oggi/diario.js';
import { costruisciDatiPrompt } from '../../app/claude/dati.js';
import { componiPiatto } from '../../app/costruttore/regole.js';
import { aggiungiGiorni } from '../../app/nucleo/date.js';

const LUNEDI = '2026-11-30';

test('vistaGiorno funziona per 14 giorni consecutivi, OFF/ON e pizza, con il catalogo reale', () => {
  const cat = catalogoReale();
  for (let i = 0; i < 14; i++) {
    const d = aggiungiGiorni(LUNEDI, i);
    for (const tipo of ['OFF', 'ON']) {
      for (const pizza of [false, true]) {
        const v = vistaGiorno(cat, conScelta({}, d, { tipo, pizza }), d);
        assert.equal(v.tipo, tipo);
        assert.ok(Number.isFinite(v.totali.proiezione.kcal));
        assert.equal(v.pasti.find((p) => p.slot === 'cena').ricettaId, pizza ? cat.menu.pizza.cena : cat.menu.giorni[i % 7].cena[0]);
      }
    }
  }
});

test('una ricetta dell\'utente scelta per oggi è usata da vistaGiorno, anche con la scalatura ON', () => {
  const mia = {
    id: 'utente-prova-0001', nome: 'Prova utente', categoria: 'primi', pasti: ['pranzo', 'cena'],
    ingredienti: [{ alimentoId: 'pasta-semola', grammi: 85, ruolo: 'A' }, { alimentoId: 'petto-pollo', grammi: 140, ruolo: 'B' }],
    procedimento: 'Cuoci. Mangia.', tag: ['pasta', 'carne-bianca'], cucina: 'italiana', tempoMin: 20, fonte: 'utente', nota: '',
  };
  const cat = catalogoReale({ aggiunte: [mia], modificate: {}, nascoste: [] });
  const diario = conScelta({}, LUNEDI, { tipo: 'ON', pranzo: mia.id });
  const v = vistaGiorno(cat, diario, LUNEDI);
  const pranzo = v.pasti.find((p) => p.slot === 'pranzo');
  assert.equal(pranzo.ricettaId, mia.id);
  assert.equal(pranzo.voci.find((x) => x.alimentoId === 'pasta-semola').grammi, 115);
});

test('il Costruttore scrive nel diario voci che vistaGiorno legge (pranzo ON, cena ON con pane)', () => {
  const cat = catalogoReale();
  for (const pasto of ['pranzo', 'cena']) {
    const piatto = componiPiatto(cat, { a: 'riso-basmati', b: 'salmone', c: [{ alimentoId: 'zucchine', grammi: 250 }], d: 'olio-evo', tipo: 'ON', pasto });
    let diario = conScelta({}, LUNEDI, { tipo: 'ON' });
    diario = conVociPasto(diario, LUNEDI, pasto, piatto.voci, 'costruttore');
    diario = conStatoPasto(diario, LUNEDI, pasto, 'mangiato');
    const p = vistaGiorno(cat, diario, LUNEDI).pasti.find((x) => x.slot === pasto);
    assert.equal(p.modificato, true);
    assert.equal(p.origine, 'costruttore');
    assert.equal(Math.round(p.totali.kcal), Math.round(piatto.totali.kcal));
  }
});

test('V1: la ricetta scelta per il giorno non esiste più (eliminata) → Oggi e il prompt usano la scelta predefinita invece di lanciare un errore', { todo: 'V1' }, () => {
  const cat = catalogoReale();
  const diario = conScelta({}, LUNEDI, { cena: 'utente-ricetta-eliminata-0001', dolce: 'dolce-inesistente' });
  const v = vistaGiorno(cat, diario, LUNEDI);
  assert.equal(v.pasti.find((p) => p.slot === 'cena').ricettaId, cat.menu.giorni[0].cena[0]);
  assert.ok(!v.pasti.some((p) => p.slot === 'dolce'), 'un dolce sconosciuto vale "nessun dolce"');
  const dati = costruisciDatiPrompt({ catalogo: cat, oggi: LUNEDI, diario, misure: {}, profilo: { nome: '' }, impostazioni: {}, domanda: '' });
  assert.ok(dati.pasti.length > 0);
});

test('V1: con la ricetta A del menù nascosta il giorno usa l\'opzione B; con le ricette della pizza nascoste la pizza è ignorata', { todo: 'V1' }, () => {
  const cat = catalogoReale({ aggiunte: [], modificate: {}, nascoste: ['menu-lun-pranzo-a', 'menu-pizza-pranzo', 'menu-pizza-cena'] });
  const v = vistaGiorno(cat, {}, LUNEDI);
  assert.equal(v.pasti.find((p) => p.slot === 'pranzo').ricettaId, 'menu-lun-pranzo-b');
  const conPizza = vistaGiorno(cat, conScelta({}, LUNEDI, { pizza: true }), LUNEDI);
  assert.ok(Number.isFinite(conPizza.totali.proiezione.kcal));
});
