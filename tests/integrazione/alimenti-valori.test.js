// Tappa 8 — valori per 100 g di app/dati/alimenti.json confrontati con valori di riferimento.
// Riferimenti: tabelle CREA (revisione 2019) richiamate a memoria dal verificatore, perché alimentinutrizione.it
// non era raggiungibile dalla sessione; dove indicato, USDA FoodData Central (SR Legacy). Tolleranza: 10 % su kcal
// e proteine (per proteine < 1 g: ± 0,3 g). I casi fuori tolleranza sono i problemi V7 e V8 di docs/verifica.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogoReale } from './aiuti.js';

const cat = catalogoReale();

// [id, kcal, proteine, fonte del riferimento, problema aperto (se fuori tolleranza oggi)]
const RIFERIMENTI = [
  ['pasta-semola', 353, 10.9, 'CREA'],
  ['pasta-integrale', 324, 13.4, 'CREA'],
  ['riso-bianco', 332, 6.7, 'CREA'],
  ['riso-integrale', 337, 7.5, 'CREA'],
  ['farro', 335, 15.1, 'CREA'],
  ['orzo-perlato', 319, 10.4, 'CREA'],
  ['couscous', 356, 12.0, 'CREA'],
  ['quinoa', 368, 14.1, 'USDA'],
  ['pane-integrale', 224, 7.5, 'CREA'],
  ['pane-comune', 275, 8.6, 'CREA'],
  ['petto-pollo', 100, 23.3, 'CREA'],
  ['fesa-tacchino', 107, 24.0, 'CREA'],
  ['manzo-magro', 118, 21.3, 'CREA'],
  ['bresaola', 151, 32.0, 'CREA'],
  ['merluzzo', 71, 17.0, 'CREA'],
  ['sogliola', 83, 16.9, 'CREA'],
  ['orata', 90, 19.7, 'CREA'],
  ['branzino', 82, 16.5, 'CREA'],
  ['tonno-fresco', 159, 21.5, 'CREA'],
  ['gamberi', 71, 13.6, 'CREA'],
  ['polpo', 57, 10.6, 'CREA'],
  ['alici', 96, 16.8, 'CREA'],
  ['salmone', 185, 18.4, 'CREA'],
  ['sgombro', 170, 17.0, 'CREA'],
  ['uovo', 128, 12.4, 'CREA'],
  ['albume', 43, 10.7, 'CREA'],
  ['tempeh', 192, 20.3, 'USDA'],
  ['edamame', 121, 11.9, 'USDA'],
  ['zucchine', 11, 1.3, 'CREA'],
  ['spinaci', 31, 3.4, 'CREA'],
  ['broccoli', 27, 3.0, 'CREA'],
  ['carote', 35, 1.1, 'CREA'],
  ['pomodori', 19, 1.0, 'CREA'],
  ['rucola', 28, 2.6, 'CREA'],
  ['olio-evo', 899, 0, 'CREA'],
  ['noci', 689, 14.3, 'CREA'],
  ['mandorle', 603, 22.0, 'CREA'],
  ['parmigiano', 392, 33.5, 'CREA'],
  ['banana', 65, 1.2, 'CREA'],
  ['kiwi-verde', 44, 1.2, 'CREA'],
  ['mela', 45, 0.2, 'CREA'],
  ['miele', 304, 0.6, 'CREA'],
  ['zucchero', 392, 0, 'CREA'],
  ['prosciutto-cotto', 215, 19.8, 'CREA'],
  ['ceci-secchi', 316, 20.9, 'CREA'],
  ['lenticchie-secche', 291, 22.7, 'CREA'],
  ['patate', 85, 2.1, 'CREA (USDA: 77 kcal)', 'V7'],
  ['salmone-affumicato', 147, 25.4, 'CREA (USDA: 117 kcal, P 18,3)', 'V8'],
  ['cozze', 84, 11.7, 'CREA (USDA: 86 kcal, P 11,9)', 'V8'],
  ['lattuga', 19, 1.8, 'CREA (USDA: 15 kcal)', 'V8'],
  ['funghi-champignon', 22, 3.1, 'USDA (white mushroom, raw)', 'V8'],
  ['sardine', 129, 20.8, 'CREA', 'V8'],
  ['bulgur', 342, 12.3, 'USDA (bulgur, dry)', 'V8'],
];

const dentro = (valore, rif) => (rif < 1 ? Math.abs(valore - rif) <= 0.3 : Math.abs(valore - rif) / rif <= 0.10);

for (const [id, kcal, proteine, fonte, problema] of RIFERIMENTI) {
  const opzioni = problema ? { todo: problema } : {};
  test(`${id}: kcal e proteine entro il 10 % del riferimento ${fonte} (${kcal} kcal, P ${proteine})`, opzioni, () => {
    const a = cat.alimenti.get(id);
    assert.ok(a, `alimento mancante: ${id}`);
    assert.ok(dentro(a.per100.kcal, kcal), `${id}: kcal ${a.per100.kcal} contro ${kcal}`);
    assert.ok(dentro(a.per100.proteine, proteine), `${id}: proteine ${a.per100.proteine} contro ${proteine}`);
  });
}
