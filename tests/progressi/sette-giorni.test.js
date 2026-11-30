import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva } from '../aiuti/fixture.js';
import { ultimiSetteGiorni } from '../../app/progressi/sette-giorni.js';
import { vistaGiorno } from '../../app/oggi/diario.js';
import { arrotonda } from '../../app/nutrizione/calcolo.js';

const cat = catalogoProva();
const OGGI = '2026-11-30'; // lunedì
const SLOT = ['colazione', 'shakeLeggero', 'pranzo', 'shakeClassico', 'cena', 'dolce', 'caffe'];
const completo = () => ({ pasti: Object.fromEntries(SLOT.map((s) => [s, { stato: 'mangiato' }])) });

test('ultimiSetteGiorni: 7 giorni da lunedì scorso a oggi, etichette in italiano, oggi per ultimo', () => {
  const r = ultimiSetteGiorni(cat, {}, { oggi: OGGI, opzioni: {} });
  assert.deepEqual(r.giorni.map((g) => g.etichetta), ['mar', 'mer', 'gio', 'ven', 'sab', 'dom', 'oggi']);
  assert.equal(r.giorni[0].data, '2026-11-24');
  assert.ok(r.giorni.every((g) => g.valore === null && g.obiettivo > 0));
  assert.deepEqual(r.sintesi, { mediaKcal: null, scostamento: null, giorniCompleti: 0, giorniInLinea: 0, proteine: null, acquaL: null });
  assert.deepEqual(r.sopra, []);
});

test('ultimiSetteGiorni: i valori sono quelli di vistaGiorno; giorno sopra l\'obiettivo con eccesso', () => {
  const diario = { '2026-11-28': completo(), '2026-11-27': { ...completo(), extra: [{ id: 'x', nome: 'Extra', voci: [{ alimentoId: 'banana', grammi: 1500 }] }] } };
  const r = ultimiSetteGiorni(cat, diario, { oggi: OGGI, opzioni: {}, acqua: { '2026-11-28': 2000, '2026-11-27': 3000 } });
  const v = vistaGiorno(cat, diario, '2026-11-28', {});
  const g = r.giorni.find((x) => x.data === '2026-11-28');
  assert.equal(g.valore, arrotonda(v.totali.mangiato.kcal));
  assert.equal(g.obiettivo, v.obiettivi.kcal[1]);
  assert.equal(g.completo, true);
  const s = r.giorni.find((x) => x.data === '2026-11-27');
  assert.equal(s.sopra, true);
  assert.equal(r.sopra.length, 1);
  assert.equal(r.sopra[0].nome, 'venerdì');
  assert.equal(r.sopra[0].eccesso, s.valore - s.obiettivo);
  assert.equal(r.sintesi.giorniCompleti, 2);
  assert.equal(r.sintesi.acquaL, 2.5);
  assert.ok(r.sintesi.giorniInLinea <= 1);
});

test('ultimiSetteGiorni: un giorno con pasti ancora previsti ha il valore ma non entra nelle medie', () => {
  const diario = { [OGGI]: { pasti: { colazione: { stato: 'mangiato' } } } };
  const r = ultimiSetteGiorni(cat, diario, { oggi: OGGI, opzioni: {} });
  const oggi = r.giorni[6];
  assert.ok(oggi.valore > 0 && oggi.completo === false);
  assert.equal(r.sintesi.giorniCompleti, 0);
  assert.equal(r.sintesi.mediaKcal, null);
});
