// Test dei moduli puri del pacchetto Fondamenta: migrazioni, resilienza, backup, annullabile, registro errori.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creaStore, backendMemoria } from '../../app/nucleo/store.js';
import { SCHEMA_CORRENTE, migra, validaDati, validaSezione, eseguiMigrazioni, èChiaveDati } from '../../app/nucleo/migrazioni.js';
import { nomeFileBackup, statoBackup, registraBackup, descriviUltimoBackup, riassuntoBackup, frasePerRiassunto, GIORNI_PROMEMORIA } from '../../app/nucleo/backup.js';
import { creaAnnullabile } from '../../app/nucleo/annulla.js';
import { creaRegistroErrori } from '../../app/nucleo/registro-errori.js';
import { depositoMemoria, avviaSicurezza, copiaGiornaliera, ripristinaCopia, valutaSentinella, chiudiPerdita, segnaDati } from '../../app/nucleo/sicurezza.js';

/* ---------- Migrazioni (F23) ---------- */
test('migra: da schema 1 a corrente normalizza le ricette utente; non muta l\'input', () => {
  const dati = { diario: { '2026-11-01': { tipo: 'ON' } }, 'ricette-utente': { aggiunte: [{ id: 'x' }] } };
  const copia = structuredClone(dati);
  const { dati: nuovi, applicate } = migra(dati, 1);
  assert.deepEqual(dati, copia);
  assert.equal(applicate.length, SCHEMA_CORRENTE - 1);
  assert.deepEqual(nuovi['ricette-utente'], { aggiunte: [{ id: 'x' }], modificate: {}, nascoste: [] });
  assert.equal(nuovi.impostazioni, undefined, 'la migrazione non inventa sezioni che il backup non ha');
  assert.deepEqual(nuovi.diario, dati.diario);
});

test('migra: già alla versione corrente non fa nulla; migrazione mancante → errore', () => {
  assert.deepEqual(migra({ a: 1 }, SCHEMA_CORRENTE).applicate, []);
  assert.throws(() => migra({}, 1, 3, []), /Migrazione mancante/);
});

test('eseguiMigrazioni: installazione nuova scrive solo _schema; dati vecchi vengono migrati con copia di sicurezza', async () => {
  const nuovo = creaStore({ backend: backendMemoria() });
  assert.equal((await eseguiMigrazioni(nuovo)).stato, 'nuovo');
  assert.equal(nuovo.leggi('_schema'), SCHEMA_CORRENTE);
  assert.deepEqual(nuovo.chiaviDati(), []);

  const s = creaStore({ backend: backendMemoria() });
  s.scrivi('diario', { '2026-11-01': { tipo: 'OFF' } });
  s.scrivi('ricette-utente', { aggiunte: [] });
  let copia = null;
  const esito = await eseguiMigrazioni(s, { copiaSicurezza: async (snap) => { copia = snap; } });
  assert.equal(esito.stato, 'aggiornato');
  assert.equal(copia.formato, 'mazzini-diet-backup');
  assert.deepEqual(s.leggi('ricette-utente'), { aggiunte: [], modificate: {}, nascoste: [] });
  assert.equal(s.leggi('_schema'), SCHEMA_CORRENTE);
  assert.equal((await eseguiMigrazioni(s)).stato, 'corrente');
});

test('eseguiMigrazioni: schema più recente dell\'app → non tocca nulla', async () => {
  const s = creaStore({ backend: backendMemoria() });
  s.scrivi('diario', {});
  s.scrivi('_schema', SCHEMA_CORRENTE + 5);
  const esito = await eseguiMigrazioni(s);
  assert.equal(esito.stato, 'piu-recente');
  assert.equal(s.leggi('_schema'), SCHEMA_CORRENTE + 5);
});

test('un errore nella copia di sicurezza non blocca la migrazione', async () => {
  const s = creaStore({ backend: backendMemoria() });
  s.scrivi('profilo', { nome: 'X' });
  const esito = await eseguiMigrazioni(s, { copiaSicurezza: async () => { throw new Error('IndexedDB assente'); } });
  assert.equal(esito.stato, 'aggiornato');
});

/* ---------- Validazione ---------- */
test('validaSezione/validaDati: forme minime, voci per data non valide scartate, sezioni errate riportate', () => {
  assert.equal(validaSezione('persone', {}).ok, false);
  assert.equal(validaSezione('giorniOnAbituali', [true, false]).ok, false);
  assert.equal(validaSezione('giorniOnAbituali', [true, false, true, false, true, false, true]).ok, true);
  const r = validaSezione('diario', { '2026-11-01': { tipo: 'ON' }, rotto: { tipo: 'ON' }, '2026-11-02': 5 });
  assert.deepEqual(Object.keys(r.valore), ['2026-11-01']);
  assert.equal(r.ripuliti, 2);
  assert.equal(validaSezione('misure', { giorni: [] }).ok, false);
  assert.deepEqual(validaSezione('acqua', { '2026-11-01': 1500, '2026-11-02': 'x' }).valore, { '2026-11-01': 1500 });
  const v = validaDati({ diario: null, profilo: { nome: 'A' }, '_interna': {}, dispensa: [] });
  assert.deepEqual(Object.keys(v.validi).sort(), ['dispensa', 'profilo']);
  assert.deepEqual(v.scartate.map((s) => s.chiave).sort(), ['_interna', 'diario']);
});

test('èChiaveDati: le chiavi interne con "_" non sono dati', () => {
  assert.ok(èChiaveDati('diario') && èChiaveDati('ricette-utente') && èChiaveDati('alimentiUtente'));
  assert.ok(!èChiaveDati('_schema') && !èChiaveDati('_corrotto:diario:1') && !èChiaveDati(''));
});

/* ---------- Store: backup, import, resilienza (F21, F22, F23) ---------- */
test('esporta: tutte le chiavi dei dati (anche future), senza chiavi interne né ultimoBackup; porta lo schema', () => {
  const s = creaStore({ backend: backendMemoria() });
  s.scrivi('diario', { '2026-11-01': {} });
  s.scrivi('alimentiUtente', [{ id: 'u-x' }]);
  s.scrivi('chiaveFutura', { a: 1 });
  s.scrivi('ultimoBackup', '2026-11-01T10:00:00.000Z');
  s.scrivi('_schema', 2);
  s.scrivi('_errori', []);
  const b = s.esporta(new Date('2026-11-30T10:00:00Z'));
  assert.equal(b.versione, 1);
  assert.equal(b.schema, SCHEMA_CORRENTE);
  assert.deepEqual(Object.keys(b.dati).sort(), ['alimentiUtente', 'chiaveFutura', 'diario']);
});

test('importa: migra un backup vecchio, scarta le sezioni non valide, rifiuta schema futuro, nessuna scrittura in anteprima', () => {
  const s = creaStore({ backend: backendMemoria() });
  const vecchio = { formato: 'mazzini-diet-backup', versione: 1, dati: { diario: { '2026-11-01': { tipo: 'ON' }, malformato: 3 }, misure: 7, 'ricette-utente': { aggiunte: [] } } };
  const esame = s.esamina(vecchio);
  assert.deepEqual(s.chiaviDati(), []);
  assert.deepEqual(esame.scartate.map((x) => x.chiave), ['misure']);
  assert.equal(esame.ripuliti, 1);
  const esito = s.importa(vecchio);
  assert.deepEqual(esito.chiavi.sort(), ['diario', 'ricette-utente']);
  assert.deepEqual(s.leggi('diario'), { '2026-11-01': { tipo: 'ON' } });
  assert.deepEqual(s.leggi('ricette-utente'), { aggiunte: [], modificate: {}, nascoste: [] });
  assert.throws(() => s.importa({ formato: 'mazzini-diet-backup', versione: 1, schema: SCHEMA_CORRENTE + 1, dati: { diario: {} } }), /più recente/);
  assert.throws(() => s.importa({ formato: 'mazzini-diet-backup', versione: 1, dati: { diario: null } }), /non validi/);
  assert.throws(() => s.importa({ formato: 'mazzini-diet-backup', versione: 1, dati: [] }), /non contiene dati/);
});

test('importa non scrive ultimoBackup né chiavi interne presenti nel file', () => {
  const s = creaStore({ backend: backendMemoria() });
  s.importa({ formato: 'mazzini-diet-backup', versione: 1, dati: { ultimoBackup: '2020-01-01T00:00:00Z', _schema: 99, dispensa: [] } });
  assert.deepEqual(s.chiavi(), ['dispensa']);
});

test('valore corrotto: messo da parte in _corrotto, avviso, il valore successivo non lo distrugge; al massimo 3 copie', () => {
  const backend = backendMemoria();
  const visti = [];
  const s = creaStore({ backend, alCorrotto: (x) => visti.push(x) });
  backend.setItem('md1:diario', '{rotto');
  assert.deepEqual(s.leggi('diario', {}), {});
  assert.equal(visti.length, 1);
  assert.equal(visti[0].chiave, 'diario');
  assert.equal(backend.getItem('md1:diario'), null);
  assert.equal(backend.getItem('md1:' + visti[0].copia), '{rotto');
  assert.deepEqual(s.chiaviDati(), []);
  for (let i = 0; i < 5; i++) {
    backend.setItem('md1:misure', `{rotto${i}`);
    s.leggi('misure', {});
    backend.setItem(`md1:_corrotto:vecchia:${i}`, 'x');
  }
  assert.ok(s.chiavi().filter((k) => k.startsWith('_corrotto:')).length <= 3 + 5, 'le copie vecchie sono limitate ai nuovi spostamenti');
  s.leggi('diario', {});
  assert.equal(visti.length, 1 + 5, 'nessun nuovo avviso per un valore già spostato');
});

test('byteUsati stima lo spazio in byte UTF-16', () => {
  const s = creaStore({ backend: backendMemoria() });
  s.scrivi('a', 'xx'); // valore JSON "xx" = 4 caratteri, chiave 'a' = 1
  assert.equal(s.byteUsati(), (1 + 4) * 2);
});

/* ---------- Backup (F21, U24) ---------- */
test('nome del file e stato del backup: mai, recente, vecchio; senza dati non serve', () => {
  assert.equal(nomeFileBackup('2026-11-30'), 'mazzini-diet-2026-11-30.json');
  const s = creaStore({ backend: backendMemoria() });
  assert.deepEqual(statoBackup(s, '2026-11-30'), { ultimo: null, giorni: null, haDati: false, serve: false });
  s.scrivi('diario', { '2026-11-29': { tipo: 'OFF' } });
  assert.equal(statoBackup(s, '2026-11-30').serve, true);
  assert.equal(descriviUltimoBackup(statoBackup(s, '2026-11-30')), 'mai');
  registraBackup(s, new Date(2026, 10, 20, 9, 0, 0));
  const st = statoBackup(s, '2026-11-30');
  assert.equal(st.giorni, 10);
  assert.equal(st.serve, false);
  assert.match(descriviUltimoBackup(st), /10 giorni fa/);
  assert.equal(statoBackup(s, '2026-12-04').serve, true);
  assert.equal(GIORNI_PROMEMORIA, 14);
  assert.equal(statoBackup(s, '2026-12-04').giorni, 14);
});

test('riassunto del backup per l\'anteprima', () => {
  const r = riassuntoBackup({ diario: { a: {}, b: {} }, misure: { giorni: { a: {} } }, 'ricette-utente': { aggiunte: [{}, {}] }, alimentiUtente: [{}] });
  assert.deepEqual(r, { giorniDiario: 2, misure: 1, ricetteUtente: 2, alimentiUtente: 1, sezioni: 4 });
  assert.equal(frasePerRiassunto(r), '2 giornate di diario, 1 misura, 2 ricette tue, 1 alimento tuo');
  assert.match(frasePerRiassunto({ giorniDiario: 0, misure: 0, ricetteUtente: 0, alimentiUtente: 0, sezioni: 3 }), /3 sezioni/);
});

/* ---------- Annullabile (U7) ---------- */
test('annullabile: ripristina i valori precedenti e rimuove le chiavi nuove; una sola volta', () => {
  const s = creaStore({ backend: backendMemoria() });
  s.scrivi('diario', { a: 1 });
  const toast = [];
  const annullabile = creaAnnullabile(s, (m, o) => toast.push({ m, o }));
  annullabile(['diario', 'acqua'], () => { s.scrivi('diario', { a: 2 }); s.scrivi('acqua', { x: 1 }); }, 'Fatto');
  assert.equal(toast[0].m, 'Fatto');
  assert.equal(toast[0].o.durata, 6000);
  assert.equal(toast[0].o.azione.etichetta, 'Annulla');
  toast[0].o.azione.onClick();
  assert.deepEqual(s.leggi('diario'), { a: 1 });
  assert.equal(s.leggi('acqua'), undefined);
  s.scrivi('diario', { a: 3 });
  toast[0].o.azione.onClick();
  assert.deepEqual(s.leggi('diario'), { a: 3 }, 'il secondo "Annulla" non fa nulla');
});

test('annullabile: se l\'azione lancia non c\'è toast; azioni asincrone ammesse', async () => {
  const s = creaStore({ backend: backendMemoria() });
  const toast = [];
  const annullabile = creaAnnullabile(s, (m) => toast.push(m));
  assert.throws(() => annullabile(['x'], () => { throw new Error('no'); }, 'm'), /no/);
  assert.equal(toast.length, 0);
  await annullabile(['x'], async () => { s.scrivi('x', 1); }, 'async ok');
  assert.deepEqual(toast, ['async ok']);
});

/* ---------- Registro errori (F25) ---------- */
test('registro errori: ultimi 20, persistenza, accorpamento dei ripetuti, testo da incollare', () => {
  const backend = backendMemoria();
  const r = creaRegistroErrori({ backend, adesso: () => new Date('2026-11-30T10:00:00Z') });
  for (let i = 0; i < 25; i++) r.registra(new Error(`errore ${i}`));
  r.registra('ripetuto', 'console');
  r.registra('ripetuto', 'console');
  assert.equal(r.elenco().length, 20);
  assert.equal(r.elenco().at(-1).n, 2);
  const riletto = creaRegistroErrori({ backend });
  assert.equal(riletto.elenco().length, 20);
  assert.match(riletto.testo('Versione X'), /^Versione X\n/);
  assert.match(riletto.testo(), /\[console\] x2 ripetuto/);
  riletto.svuota();
  assert.equal(riletto.elenco().length, 0);
  assert.match(riletto.testo(), /nessun errore/);
});

test('registro errori: installa aggancia error, unhandledrejection e console.error senza ricorsione', () => {
  const ascoltatori = {};
  const finestra = { addEventListener: (t, f) => { ascoltatori[t] = f; } };
  const chiamate = [];
  const consoleFinta = { error: (...a) => chiamate.push(a) };
  const r = creaRegistroErrori({ backend: backendMemoria() });
  r.installa(finestra, consoleFinta);
  ascoltatori.error({ error: new Error('boom') });
  ascoltatori.unhandledrejection({ reason: 'rifiutata' });
  consoleFinta.error('dal catch', 5);
  assert.deepEqual(r.elenco().map((e) => e.origine), ['errore', 'promessa', 'console']);
  assert.equal(chiamate.length, 1);
});

/* ---------- Sicurezza (F22) ---------- */
test('valutaSentinella: nuova, ok, perdita, reinstallata', () => {
  assert.equal(valutaSentinella({ locale: null, copia: null }), 'nuova');
  assert.equal(valutaSentinella({ locale: { id: 'a' }, copia: null }), 'ok');
  assert.equal(valutaSentinella({ locale: null, copia: { haDati: true } }), 'perdita');
  assert.equal(valutaSentinella({ locale: null, copia: { haDati: false } }), 'reinstallata');
});

test('avviaSicurezza: primo avvio, poi dati cancellati dal dispositivo → perdita segnalata finché non chiusa', async () => {
  const deposito = depositoMemoria();
  let s = creaStore({ backend: backendMemoria() });
  let n = 0;
  const opz = { oggi: '2026-11-30', nuovoId: () => `id${++n}` };
  assert.equal((await avviaSicurezza(s, deposito, opz)).stato, 'nuova');
  s.scrivi('diario', { '2026-11-30': { tipo: 'ON' } });
  await segnaDati(s, deposito);
  assert.equal((await deposito.get('sentinella')).haDati, true);
  assert.equal((await avviaSicurezza(s, deposito, opz)).stato, 'ok');

  s = creaStore({ backend: backendMemoria() }); // localStorage svuotato dal sistema
  const dopo = await avviaSicurezza(s, deposito, opz);
  assert.equal(dopo.stato, 'perdita');
  assert.ok(dopo.perditaRilevata);
  assert.equal((await avviaSicurezza(s, deposito, opz)).perditaRilevata !== false, true, 'resta segnalata');
  chiudiPerdita(s);
  assert.equal((await avviaSicurezza(s, deposito, opz)).perditaRilevata, false);
});

test('copia giornaliera: una al giorno, solo se cambia, ultime 2, ripristinabile', async () => {
  const deposito = depositoMemoria();
  const s = creaStore({ backend: backendMemoria() });
  assert.equal(await copiaGiornaliera(s, deposito, '2026-11-01'), false, 'senza dati niente copia');
  s.scrivi('diario', { '2026-11-01': { tipo: 'ON' } });
  assert.equal(await copiaGiornaliera(s, deposito, '2026-11-01'), true);
  assert.equal(await copiaGiornaliera(s, deposito, '2026-11-01'), false, 'già fatta oggi');
  assert.equal(await copiaGiornaliera(s, deposito, '2026-11-02'), false, 'dati invariati');
  s.scrivi('diario', { '2026-11-01': { tipo: 'OFF' } });
  assert.equal(await copiaGiornaliera(s, deposito, '2026-11-03'), true);
  s.scrivi('misure', { giorni: { '2026-11-04': { peso: 80 } } });
  assert.equal(await copiaGiornaliera(s, deposito, '2026-11-04'), true);
  const copie = await deposito.get('copie');
  assert.deepEqual(copie.map((c) => c.data), ['2026-11-03', '2026-11-04']);
  const vuoto = creaStore({ backend: backendMemoria() });
  const esito = ripristinaCopia(vuoto, copie);
  assert.deepEqual(esito, { data: '2026-11-04', giorniDiario: 1, misure: 1 });
  assert.deepEqual(vuoto.leggi('diario'), { '2026-11-01': { tipo: 'OFF' } });
  assert.equal(ripristinaCopia(vuoto, []), null);
});
