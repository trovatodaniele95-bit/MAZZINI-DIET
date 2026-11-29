// Tappa 8 — integrazione sui dati reali: lista della spesa di una settimana intera.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogoReale } from './aiuti.js';
import { generaSpesa, pastiDiGiorniInteri, PERSONE_PREDEFINITE } from '../../app/spesa/genera.js';
import { testoWhatsApp, linkWhatsApp } from '../../app/spesa/testo.js';
import { GIORNI } from '../../app/nucleo/date.js';

const cat = catalogoReale();

function controllaLista(lista, etichetta) {
  let n = 0;
  for (const rep of lista.reparti) {
    assert.ok(rep.voci.length > 0, `${etichetta}: reparto vuoto ${rep.id}`);
    for (const v of rep.voci) {
      n++;
      assert.equal(v.reparto, rep.id);
      if (v.qb) {
        assert.equal(v.grammi, null);
        continue;
      }
      for (const k of ['grammi', 'grammiLordi', 'grammiDispensa']) {
        assert.ok(Number.isFinite(v[k]) && v[k] >= 0, `${etichetta}: ${v.alimentoId}.${k} = ${v[k]}`);
      }
      assert.ok(v.grammi <= v.grammiLordi, `${etichetta}: ${v.alimentoId} netto > lordo`);
      if (v.unita) assert.ok(Number.isInteger(v.unita.n) && v.unita.n >= 1, `${etichetta}: ${v.alimentoId} unità`);
      if (v.confezioni) assert.ok(Number.isInteger(v.confezioni.n) && v.confezioni.n >= 1, `${etichetta}: ${v.alimentoId} confezioni`);
      assert.equal(v.inDispensa, v.grammi === 0);
    }
  }
  assert.equal(lista.totaleVoci, n);
  assert.ok(!lista.reparti.some((r) => r.voci.some((v) => v.alimentoId === 'pizza-margherita')), 'la pizza non va in spesa');
}

test('generaSpesa: settimana intera per 2 persone (A e B, OFF, ON e misto) senza grammi negativi o NaN', () => {
  const persone = PERSONE_PREDEFINITE;
  const tipiCasi = {
    OFF: {},
    ON: Object.fromEntries(GIORNI.map((g) => [g, 'ON'])),
    misto: { lun: 'ON', mer: 'ON', ven: 'ON', sab: 'ON' },
  };
  for (const opzione of [0, 1]) {
    const pasti = pastiDiGiorniInteri(cat, GIORNI, opzione);
    assert.equal(pasti.length, 14);
    for (const [nome, tipi] of Object.entries(tipiCasi)) {
      for (const dolceId of cat.piano.dolci.map((d) => d.id)) {
        const lista = generaSpesa(cat, { pasti, tipi, persone, includiFissi: true, includiDolce: true, dolceId, dispensa: [] });
        controllaLista(lista, `opz ${opzione} ${nome} ${dolceId}`);
      }
    }
  }
});

test('generaSpesa: la dispensa (anche più grande del necessario) dà netti ≥ 0 e voci "in dispensa"', () => {
  const pasti = pastiDiGiorniInteri(cat, GIORNI, 0);
  const dispensa = [
    { alimentoId: 'olio-evo', grammi: 5000 }, { alimentoId: 'pasta-semola', grammi: 100 },
    { alimentoId: 'sale', grammi: 500 }, { alimentoId: 'patate', grammi: 99999 }, { alimentoId: 'banana', grammi: 0 },
  ];
  const lista = generaSpesa(cat, { pasti, tipi: { lun: 'ON' }, persone: PERSONE_PREDEFINITE, includiFissi: true, includiDolce: false, dolceId: null, dispensa });
  controllaLista(lista, 'dispensa');
  const voce = (id) => lista.reparti.flatMap((r) => r.voci).find((v) => v.alimentoId === id);
  assert.equal(voce('olio-evo').inDispensa, true);
  assert.equal(voce('patate').grammi, 0);
});

test('generaSpesa: 2 persone = il doppio dei pranzi e delle cene, pasti fissi una volta sola', () => {
  const pasti = pastiDiGiorniInteri(cat, ['lun'], 0);
  const base = { pasti, tipi: {}, includiFissi: true, includiDolce: false, dolceId: null, dispensa: [] };
  const uno = generaSpesa(cat, { ...base, persone: [PERSONE_PREDEFINITE[0]] });
  const due = generaSpesa(cat, { ...base, persone: PERSONE_PREDEFINITE });
  const g = (l, id) => l.reparti.flatMap((r) => r.voci).find((v) => v.alimentoId === id)?.grammiLordi;
  assert.equal(g(due, 'lenticchie-scatola'), 2 * g(uno, 'lenticchie-scatola'));
  assert.equal(g(due, 'muesli-cameo-high-protein'), g(uno, 'muesli-cameo-high-protein'));
});

test('testo WhatsApp della settimana: intestazione, reparti in grassetto, nessun "NaN" o "undefined", link codificato', () => {
  const lista = generaSpesa(cat, { pasti: pastiDiGiorniInteri(cat, GIORNI, 0), tipi: {}, persone: PERSONE_PREDEFINITE, includiFissi: true, includiDolce: true, dolceId: 'crema-proteica', dispensa: [] });
  const testo = testoWhatsApp(lista, { titolo: 'Settimana', vociManuali: [{ id: 'm-1', testo: 'Detersivo', reparto: 'altro' }] });
  assert.ok(testo.startsWith('*Spesa Mazzini Diet* – Settimana\n\n*Frutta e verdura*'));
  assert.ok(testo.includes('*Da aggiungere*\n- Detersivo'));
  assert.ok(!/NaN|undefined|null/.test(testo), testo);
  assert.ok(/- Alpro Mandorla senza zuccheri [\d.]+ ml/.test(testo));
  assert.equal(decodeURIComponent(linkWhatsApp(testo).slice('https://wa.me/?text='.length)), testo);
});
