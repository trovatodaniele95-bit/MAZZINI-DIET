import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva } from '../aiuti/fixture.js';
import {
  leggiMantenimento, mantenimentoAttivo, kcalMantenimento, giorniRimasti, avviaMantenimento, terminaMantenimento,
  promemoriaMantenimento, rimandaPromemoria, giorniControllo, alternaGiornoControllo, azzeraControllo, obiettivoEffettivo,
} from '../../app/salute/mantenimento.js';
import { conAderenza, effettoAggiustamento, SOGLIA_ADERENZA } from '../../app/salute/aggiustamento.js';

const OGGI = '2026-11-30';

test('leggiMantenimento: valori mancanti o rovinati tornano ai predefiniti', () => {
  assert.deepEqual(leggiMantenimento(null), { inizio: null, fino: null, kcal: 300, storico: [], rimandatoFino: null, controllo: [] });
  const v = leggiMantenimento({ inizio: 'ieri', fino: 5, kcal: -3, storico: [{ inizio: '2026-01-01' }, { inizio: '2026-01-01', fino: '2026-01-07' }], controllo: ['x', '2026-11-29'] });
  assert.equal(v.inizio, null);
  assert.equal(v.kcal, 300);
  assert.deepEqual(v.storico, [{ inizio: '2026-01-01', fino: '2026-01-07' }]);
  assert.deepEqual(v.controllo, ['2026-11-29']);
});

test('avvia e termina: +300 kcal solo nell\'intervallo, poi storico', () => {
  const m = avviaMantenimento(null, OGGI, 7);
  assert.equal(m.fino, '2026-12-06');
  assert.equal(mantenimentoAttivo(m, OGGI), true);
  assert.equal(mantenimentoAttivo(m, '2026-12-06'), true);
  assert.equal(mantenimentoAttivo(m, '2026-12-07'), false);
  assert.equal(mantenimentoAttivo(m, '2026-11-29'), false);
  assert.equal(kcalMantenimento(m, '2026-12-03'), 300);
  assert.equal(kcalMantenimento(m, '2026-12-08'), 0);
  assert.equal(giorniRimasti(m, OGGI), 7);
  assert.equal(giorniRimasti(m, '2026-12-06'), 1);
  assert.equal(giorniRimasti(m, '2026-12-09'), 0);
  const fine = terminaMantenimento(m, '2026-12-02');
  assert.equal(fine.inizio, null);
  assert.deepEqual(fine.storico, [{ inizio: OGGI, fino: '2026-12-02' }]);
  assert.equal(kcalMantenimento(fine, '2026-12-02'), 0);
  assert.deepEqual(avviaMantenimento(null, OGGI, 14).fino, '2026-12-13');
  assert.equal(terminaMantenimento(null, OGGI).storico.length, 0);
});

test('promemoria: dopo 8 settimane dal piano o dall\'ultimo mantenimento, non in mantenimento, rimandabile', () => {
  assert.equal(promemoriaMantenimento(null, { oggi: OGGI }).dovuto, false); // nessun riferimento
  assert.equal(promemoriaMantenimento(null, { oggi: OGGI, dataInizioPiano: '2026-10-06' }).dovuto, false); // 8 settimane meno un giorno
  const p = promemoriaMantenimento(null, { oggi: OGGI, dataInizioPiano: '2026-10-05' });
  assert.equal(p.dovuto, true);
  assert.equal(p.settimane, 8);
  assert.equal(promemoriaMantenimento(avviaMantenimento(null, OGGI, 7), { oggi: OGGI, dataInizioPiano: '2026-01-01' }).dovuto, false);
  const rimandato = rimandaPromemoria(null, OGGI, 7);
  assert.equal(promemoriaMantenimento(rimandato, { oggi: '2026-12-07', dataInizioPiano: '2026-01-01' }).dovuto, false);
  assert.equal(promemoriaMantenimento(rimandato, { oggi: '2026-12-08', dataInizioPiano: '2026-01-01' }).dovuto, true);
  // dopo un mantenimento il riferimento è la sua fine
  const dopo = { ...avviaMantenimento(null, '2026-09-01', 7), };
  const chiuso = terminaMantenimento(dopo, '2026-09-30');
  assert.equal(promemoriaMantenimento(chiuso, { oggi: '2026-10-25', dataInizioPiano: '2026-01-01' }).dovuto, false);
  assert.equal(promemoriaMantenimento(chiuso, { oggi: '2026-11-25', dataInizioPiano: '2026-01-01' }).riferimento, '2026-09-07');
});

test('giorni di controllo: alterna oggi, conta solo gli ultimi 7 giorni, si azzera', () => {
  let m = alternaGiornoControllo(null, '2026-11-26');
  m = alternaGiornoControllo(m, '2026-11-28');
  m = alternaGiornoControllo(m, OGGI);
  assert.equal(giorniControllo(m, OGGI).length, 3);
  assert.equal(giorniControllo(m, '2026-12-02').length, 3);
  assert.equal(giorniControllo(m, '2026-12-03').length, 2); // il 26 esce dalla finestra
  m = alternaGiornoControllo(m, OGGI);
  assert.deepEqual(giorniControllo(m, OGGI), ['2026-11-26', '2026-11-28']);
  assert.deepEqual(azzeraControllo(m).controllo, []);
});

test('obiettivoEffettivo: somma aggiustamento e mantenimento solo se attivo', () => {
  const { piano } = catalogoProva();
  const base = piano.obiettivi.OFF.kcal;
  const m = avviaMantenimento(null, OGGI, 7);
  const attivo = obiettivoEffettivo(piano, 'OFF', { aggiustamentoKcal: 150, mantenimento: m, oggi: OGGI });
  assert.deepEqual(attivo.kcal, [base[0] + 450, base[1] + 450]);
  const scaduto = obiettivoEffettivo(piano, 'OFF', { aggiustamentoKcal: 150, mantenimento: m, oggi: '2026-12-10' });
  assert.deepEqual(scaduto.kcal, [base[0] + 150, base[1] + 150]);
});

test('conAderenza: sotto il 70% il suggerimento diventa "ricontrolla le porzioni" senza cambiare kcal', () => {
  const sug = { codice: 'riduci', deltaKcal: -150, pesoSettimanale: 0, deltaVita: 0.2, medie: null, forza: null };
  const copia = structuredClone(sug);
  const basso = conAderenza(sug, SOGLIA_ADERENZA - 1);
  assert.equal(basso.codice, 'ricontrolla-aderenza');
  assert.equal(basso.deltaKcal, 0);
  assert.equal(basso.deltaOriginale, -150);
  assert.equal(basso.aderenzaBassa, true);
  assert.deepEqual(sug, copia);
  const ok = conAderenza(sug, SOGLIA_ADERENZA);
  assert.equal(ok.codice, 'riduci');
  assert.equal(ok.deltaKcal, -150);
  assert.equal(ok.aderenza, 70);
  assert.equal(conAderenza(sug, null).codice, 'riduci'); // aderenza sconosciuta: nessun cambio
  assert.equal(conAderenza({ ...sug, codice: 'perfetto', deltaKcal: 0 }, 10).codice, 'perfetto'); // niente da cambiare
});

test('effettoAggiustamento: intervallo prima e dopo per OFF e ON, calcolato dal codice', () => {
  const { piano } = catalogoProva();
  const e = effettoAggiustamento(piano, 0, 150);
  const o = piano.obiettivi;
  assert.deepEqual(e.OFF.da, o.OFF.kcal);
  assert.deepEqual(e.OFF.a, [o.OFF.kcal[0] + 150, o.OFF.kcal[1] + 150]);
  assert.deepEqual(e.ON.a, [o.ON.kcal[0] + 150, o.ON.kcal[1] + 150]);
  const conMant = effettoAggiustamento(piano, 150, -150, 300);
  assert.deepEqual(conMant.OFF.da, [o.OFF.kcal[0] + 450, o.OFF.kcal[1] + 450]);
  assert.deepEqual(conMant.OFF.a, [o.OFF.kcal[0] + 300, o.OFF.kcal[1] + 300]);
});
