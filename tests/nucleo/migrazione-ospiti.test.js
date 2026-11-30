// Schema 4: dalle persone scelte nella Spesa agli ospiti per pasto. Migrazione, backup vecchi, condivisione.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creaStore, backendMemoria } from '../../app/nucleo/store.js';
import { SCHEMA_CORRENTE, MIGRAZIONI, migra, eseguiMigrazioni, selezioneConOspiti } from '../../app/nucleo/migrazioni.js';
import { validaPacchetto, applicaPacchetto, creaPacchetto } from '../../app/spesa/condivisione.js';

const PERSONE = [{ id: 'daniele', nome: 'Daniele', principale: true }, { id: 'papa', nome: 'Papà', principale: false, fattore: 1.2 }, { id: 'zia', nome: 'Zia', principale: false }];
const pasti = () => [{ giorno: 'lun', pasto: 'pranzo', ricettaId: 'r1' }, { giorno: 'lun', pasto: 'cena', ricettaId: 'r2', ospiti: 1 }];
const vecchia = (persone) => ({
  persone: PERSONE,
  spesa: { selezione: { pasti: pasti(), tipi: { lun: 'ON' }, persone, includiFissi: true, includiDolce: false, dolceId: 'crema-proteica' }, spuntati: ['a'], vociManuali: [{ id: 'm-1', testo: 'Latte' }], ricorrenti: [], ultimoScarico: null },
});

test('schema 4: la migrazione 3→4 esiste e lo schema corrente la include', () => {
  assert.equal(SCHEMA_CORRENTE, 4);
  assert.deepEqual(MIGRAZIONI.map((m) => [m.da, m.a]), [[1, 2], [2, 3], [3, 4]]);
});

test('migrazione: una persona scelta (oltre alla principale) diventa un ospite su ogni pasto; niente altro cambia', () => {
  const dati = vecchia(['daniele', 'papa']);
  const copia = structuredClone(dati);
  const { dati: nuovi, applicate } = migra(dati, 3);
  assert.deepEqual(dati, copia, 'non muta l\'input');
  assert.equal(applicate.length, 1);
  const s = nuovi.spesa.selezione;
  assert.deepEqual(s.persone, ['daniele']);
  assert.deepEqual(s.pasti, [{ giorno: 'lun', pasto: 'pranzo', ricettaId: 'r1', ospiti: 1 }, { giorno: 'lun', pasto: 'cena', ricettaId: 'r2', ospiti: 2 }]); // 1 già presente + 1
  assert.deepEqual(s.tipi, { lun: 'ON' });
  assert.equal(s.includiFissi, true);
  assert.deepEqual(nuovi.spesa.spuntati, ['a']);
  assert.deepEqual(nuovi.spesa.vociManuali, [{ id: 'm-1', testo: 'Latte' }]);
  assert.deepEqual(nuovi.persone, PERSONE, 'le persone salvate (nome, porzione) restano');
});

test('migrazione: due persone in più = due ospiti; solo la principale o nessuna scelta = nessun ospite; ids sconosciuti ignorati', () => {
  assert.equal(migra(vecchia(['daniele', 'papa', 'zia']), 3).dati.spesa.selezione.pasti[0].ospiti, 2);
  assert.ok(!('ospiti' in migra(vecchia(['daniele']), 3).dati.spesa.selezione.pasti[0]));
  assert.ok(!('ospiti' in migra(vecchia([]), 3).dati.spesa.selezione.pasti[0]));
  assert.ok(!('ospiti' in migra(vecchia(['daniele', 'fantasma']), 3).dati.spesa.selezione.pasti[0]));
  assert.equal(migra(vecchia(['papa']), 3).dati.spesa.selezione.pasti[0].ospiti, 1);
  assert.deepEqual(migra(vecchia(['papa']), 3).dati.spesa.selezione.persone, ['daniele']);
});

test('migrazione: senza elenco di persone né scelta salvata vale il vecchio predefinito (daniele + papà = un ospite)', () => {
  const { dati } = migra({ spesa: { selezione: { pasti: pasti().slice(0, 1), tipi: {} } } }, 3);
  assert.equal(dati.spesa.selezione.pasti[0].ospiti, 1);
  assert.deepEqual(migra({ diario: {} }, 3).dati, { diario: {} }, 'senza Spesa non inventa nulla');
  assert.deepEqual(migra({ spesa: { spuntati: [] } }, 3).dati, { spesa: { spuntati: [] } });
});

test('migrazione: anche le selezioni salvate nello storico delle spese (ricompra) passano agli ospiti', () => {
  const { dati } = migra({
    persone: PERSONE,
    storicoSpese: [{ id: 'x', data: '2026-11-20', voci: [], totale: 12, selezione: vecchia(['daniele', 'papa']).spesa.selezione }, { id: 'y', data: '2026-11-10', voci: [], selezione: null }],
  }, 3);
  assert.equal(dati.storicoSpese[0].selezione.pasti[0].ospiti, 1);
  assert.deepEqual(dati.storicoSpese[0].selezione.persone, ['daniele']);
  assert.equal(dati.storicoSpese[0].totale, 12);
  assert.equal(dati.storicoSpese[1].selezione, null);
});

test('migrazione: è idempotente (ripassare dalla conversione non aggiunge altri ospiti)', () => {
  const una = migra(vecchia(['daniele', 'papa']), 3).dati.spesa.selezione;
  assert.deepEqual(selezioneConOspiti(una, PERSONE), una);
});

test('backup vecchi: schema 1, 2 e 3 si importano e arrivano allo schema corrente con gli ospiti', () => {
  for (const schema of [1, 2, 3]) {
    const store = creaStore({ backend: backendMemoria() });
    const backup = { formato: 'mazzini-diet-backup', versione: 1, schema, esportatoIl: '2026-11-01T10:00:00.000Z', dati: vecchia(['daniele', 'papa']) };
    const esame = store.esamina(backup);
    assert.ok(esame.applicate.includes('Ospiti per pasto nella Spesa'), `schema ${schema}`);
    const r = store.importa(backup);
    assert.deepEqual(r.scartate, []);
    assert.ok(r.chiavi.includes('spesa') && r.chiavi.includes('persone'));
    assert.equal(store.leggi('spesa').selezione.pasti[0].ospiti, 1);
    assert.deepEqual(store.leggi('persone'), PERSONE);
    assert.equal(store.esporta().schema, SCHEMA_CORRENTE);
  }
});

test('backup nuovi: un backup dello schema corrente conserva gli ospiti così come sono', () => {
  const store = creaStore({ backend: backendMemoria() });
  const dati = { spesa: { selezione: { pasti: [{ giorno: 'mar', pasto: 'cena', ricettaId: 'r', ospiti: 4 }], tipi: {}, persone: ['daniele'] } } };
  store.importa({ formato: 'mazzini-diet-backup', versione: 1, schema: SCHEMA_CORRENTE, dati });
  assert.equal(store.leggi('spesa').selezione.pasti[0].ospiti, 4);
});

test('avvio: i dati salvati con lo schema 3 vengono migrati sul posto, con copia di sicurezza', async () => {
  const store = creaStore({ backend: backendMemoria() });
  const d = vecchia(['daniele', 'papa']);
  store.scrivi('persone', d.persone);
  store.scrivi('spesa', d.spesa);
  store.scrivi('_schema', 3);
  let copia = null;
  const r = await eseguiMigrazioni(store, { copiaSicurezza: (b) => { copia = b; } });
  assert.equal(r.stato, 'aggiornato');
  assert.equal(copia.dati.spesa.selezione.pasti[0].ospiti, undefined, 'la copia è quella di prima');
  assert.equal(store.leggi('spesa').selezione.pasti[0].ospiti, 1);
  assert.equal(store.leggi('_schema'), SCHEMA_CORRENTE);
});

test('condivisione: un pacchetto vecchio (persone scelte) diventa ospiti; uno nuovo porta gli ospiti nei pasti', () => {
  const grezzo = {
    tipo: 'mazzini-settimana', v: 1, creato: '2026-11-20', persone: [{ id: 'daniele', nome: 'Daniele', principale: true }, { id: 'papa', nome: 'Papà', principale: false }],
    selezione: { pasti: pasti().slice(0, 1), tipi: { lun: 'ON' }, persone: ['daniele', 'papa'], includiFissi: true, includiDolce: false, dolceId: null },
    vociManuali: [], ricorrenti: [], pianoSettimana: {},
  };
  const v = validaPacchetto(grezzo);
  assert.ok(v.ok);
  assert.ok(!v.pacchetto.selezione.ospitiPerPasto);
  // Il telefono del papà: la principale è lui.
  const locale = { persone: [{ id: 'papa', nome: 'Papà', principale: true }], spesa: {}, pianoSettimana: {} };
  const out = applicaPacchetto(locale, v.pacchetto);
  assert.deepEqual(out.spesa.selezione.persone, ['papa']);
  assert.equal(out.spesa.selezione.pasti[0].ospiti, 1);

  // Pacchetto nuovo, creato da dati locali già con ospiti: andata e ritorno senza ospiti in più.
  const nuovo = creaPacchetto({ persone: PERSONE.slice(0, 2), spesa: { selezione: { pasti: [{ giorno: 'lun', pasto: 'pranzo', ricettaId: 'r1', ospiti: 3 }], tipi: {}, persone: ['daniele'] } } }, { oggi: '2026-11-30' });
  assert.equal(nuovo.selezione.ospitiPerPasto, true);
  assert.equal(nuovo.selezione.pasti[0].ospiti, 3);
  const v2 = validaPacchetto(JSON.parse(JSON.stringify(nuovo)));
  assert.ok(v2.ok);
  const out2 = applicaPacchetto(locale, v2.pacchetto);
  assert.equal(out2.spesa.selezione.pasti[0].ospiti, 3, 'niente ospite in più per la persona "daniele" aggiunta alle persone');
  assert.deepEqual(out2.spesa.selezione.persone, ['papa']);
  assert.ok(!('ospitiPerPasto' in out2.spesa.selezione));
});

test('condivisione: gli ospiti del pacchetto sono limitati a 0–12', () => {
  const v = validaPacchetto({
    tipo: 'mazzini-settimana', v: 1, persone: [], selezione: { pasti: [{ giorno: 'lun', pasto: 'pranzo', ricettaId: 'r', ospiti: 500 }, { giorno: 'mar', pasto: 'pranzo', ricettaId: 'r', ospiti: -2 }], ospitiPerPasto: true },
  });
  assert.deepEqual(v.pacchetto.selezione.pasti.map((p) => p.ospiti), [12, undefined]);
});
