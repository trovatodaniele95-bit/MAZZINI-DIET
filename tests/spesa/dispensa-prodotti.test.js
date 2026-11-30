// "Chiudi spesa" mette in dispensa le voci spuntate e prodotti del database nella lista (Spesa).
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva, attesi } from '../aiuti/fixture.js';
import { generaSpesa, eProdotto, nuovoProdotto, repartiConProdotti } from '../../app/spesa/genera.js';
import { vociPerDispensa, sommaInDispensa } from '../../app/spesa/dispensa.js';
import { vociDaArchiviare } from '../../app/spesa/storico.js';
import { testoWhatsApp, descrizioneProdotto } from '../../app/spesa/testo.js';
import { creaPacchetto, validaPacchetto, applicaPacchetto, differenze } from '../../app/spesa/condivisione.js';

const cat = catalogoProva();
const lista = generaSpesa(cat, attesi().C4_spesa3giorni2persone.input);
const voci = lista.reparti.flatMap((r) => r.voci).filter((v) => !v.qb && !v.inDispensa);

test('Chiudi spesa: le voci spuntate con grammi vanno in dispensa, le altre no', () => {
  const [a, b] = voci;
  const r = vociPerDispensa(lista, [], [a.alimentoId]);
  assert.deepEqual(r, [{ alimentoId: a.alimentoId, grammi: a.grammi, metti: true }]);
  assert.ok(!r.some((x) => x.alimentoId === b.alimentoId));
  assert.deepEqual(vociPerDispensa(lista, [], []), []);
});

test('Chiudi spesa: le voci a mano di solo testo restano fuori, i prodotti del database entrano', () => {
  const fuori = { id: 'm-1', testo: 'Detersivo', reparto: 'altro' };
  const prodotto = nuovoProdotto(cat.alimenti.get('mirtilli'), 200, { id: 'm-2' });
  const r = vociPerDispensa({ reparti: [] }, [fuori, prodotto], ['m-1', 'm-2'], cat);
  assert.deepEqual(r, [{ alimentoId: 'mirtilli', grammi: 200, metti: true }]);
  // alimento non più nel catalogo: nessuna riga (non si può mettere in dispensa)
  assert.deepEqual(vociPerDispensa({ reparti: [] }, [{ ...prodotto, alimentoId: 'u-sparito' }], ['m-2'], cat), []);
  // non spuntato: fuori
  assert.deepEqual(vociPerDispensa({ reparti: [] }, [prodotto], [], cat), []);
});

test('Chiudi spesa: lo stesso alimento nella lista e tra i prodotti si somma', () => {
  const a = voci[0];
  const p = nuovoProdotto(cat.alimenti.get(a.alimentoId), 100, { id: 'm-9' });
  const r = vociPerDispensa(lista, [p], [a.alimentoId, 'm-9'], cat);
  assert.equal(r.length, 1);
  assert.equal(r[0].grammi, Math.round((a.grammi + 100) * 10) / 10);
});

test('sommaInDispensa: somma se l\'alimento c\'è già, aggiunge se manca, salta le voci tolte e non muta', () => {
  const disp = [{ alimentoId: 'a', grammi: 300 }, { alimentoId: 'b', grammi: 50 }];
  const copia = structuredClone(disp);
  const r = sommaInDispensa(disp, [
    { alimentoId: 'a', grammi: 120, metti: true },
    { alimentoId: 'c', grammi: 80, metti: true },
    { alimentoId: 'b', grammi: 999, metti: false },
    { alimentoId: 'd', grammi: 0, metti: true },
  ]);
  assert.deepEqual(disp, copia);
  assert.deepEqual(r.dispensa, [{ alimentoId: 'a', grammi: 420 }, { alimentoId: 'b', grammi: 50 }, { alimentoId: 'c', grammi: 80 }]);
  assert.deepEqual(r.aggiunti, [
    { alimentoId: 'a', prima: 300, dopo: 420, grammi: 120 },
    { alimentoId: 'c', prima: 0, dopo: 80, grammi: 80 },
  ]);
  assert.deepEqual(sommaInDispensa(disp, []).aggiunti, []);
});

test('sommaInDispensa: con gli interruttori spenti la dispensa non cambia', () => {
  const disp = [{ alimentoId: 'a', grammi: 300 }];
  const r = sommaInDispensa(disp, [{ alimentoId: 'a', grammi: 100, metti: false }]);
  assert.deepEqual(r.dispensa, disp);
  assert.equal(r.aggiunti.length, 0);
});

test('Chiudi spesa + Annulla: un solo ripristino riporta dispensa, storico e lista', async () => {
  const { creaAnnullabile } = await import('../../app/nucleo/annulla.js');
  const mappa = new Map([['dispensa', [{ alimentoId: 'a', grammi: 300 }]], ['spesa', { spuntati: ['a'], vociManuali: [] }]]);
  const store = {
    chiavi: () => [...mappa.keys()], leggi: (k, d) => (mappa.has(k) ? structuredClone(mappa.get(k)) : d),
    scrivi: (k, v) => mappa.set(k, structuredClone(v)), rimuovi: (k) => mappa.delete(k),
  };
  let azione = null;
  const annullabile = creaAnnullabile(store, (_m, o) => { azione = o.azione; });
  const { dispensa } = sommaInDispensa(store.leggi('dispensa'), [{ alimentoId: 'a', grammi: 100, metti: true }, { alimentoId: 'z', grammi: 40, metti: true }]);
  annullabile(['storicoSpese', 'spesa', 'dispensa'], () => {
    store.scrivi('storicoSpese', [{ id: 'x' }]);
    store.scrivi('dispensa', dispensa);
    store.scrivi('spesa', { spuntati: [], vociManuali: [] });
  }, 'Spesa archiviata');
  assert.deepEqual(store.leggi('dispensa'), [{ alimentoId: 'a', grammi: 400 }, { alimentoId: 'z', grammi: 40 }]);
  azione.onClick();
  assert.deepEqual(store.leggi('dispensa'), [{ alimentoId: 'a', grammi: 300 }]);
  assert.deepEqual(store.leggi('spesa'), { spuntati: ['a'], vociManuali: [] });
  assert.equal(store.leggi('storicoSpese', null), null);
});

test('Prodotti: eProdotto riconosce solo voci con alimento e grammi validi', () => {
  assert.equal(eProdotto({ id: 'm', testo: 'x', alimentoId: 'mirtilli', grammi: 100 }), true);
  assert.equal(eProdotto({ id: 'm', testo: 'x' }), false);
  assert.equal(eProdotto({ id: 'm', testo: 'x', alimentoId: 'mirtilli', grammi: 0 }), false);
  assert.equal(eProdotto({ id: 'm', testo: 'x', alimentoId: 'mirtilli', grammi: 'molti' }), false);
  const p = nuovoProdotto(cat.alimenti.get('kiwi-giallo'), 180, { id: 'm-1', ricorrente: true });
  assert.deepEqual(p, { id: 'm-1', testo: cat.alimenti.get('kiwi-giallo').nome, reparto: 'ortofrutta', alimentoId: 'kiwi-giallo', grammi: 180, ricorrente: true });
});

test('Prodotti: stanno nel reparto del loro alimento, le voci di solo testo in "Da aggiungere"', () => {
  const p = nuovoProdotto(cat.alimenti.get('mirtilli'), 150, { id: 'm-2' });
  const t = { id: 'm-1', testo: 'Detersivo', reparto: 'altro' };
  const d = repartiConProdotti({ reparti: [] }, [t, p], cat);
  assert.deepEqual(d.testi, [t]);
  assert.equal(d.reparti.length, 1);
  assert.equal(d.reparti[0].id, 'ortofrutta');
  assert.deepEqual(d.reparti[0].prodotti, [p]);
  const conLista = repartiConProdotti(lista, [p], cat);
  const rep = conLista.reparti.find((r) => r.id === 'ortofrutta');
  assert.ok(rep.voci.length > 0 && rep.prodotti.length === 1);
});

test('Prodotti: descrizione con grammi, millilitri e pezzi', () => {
  assert.equal(descrizioneProdotto({ grammi: 250 }, cat.alimenti.get('mirtilli')), '250 g');
  assert.equal(descrizioneProdotto({ grammi: 270 }, cat.alimenti.get('kiwi-giallo')), '270 g (3 kiwi)');
  assert.equal(descrizioneProdotto({ grammi: 90 }, cat.alimenti.get('kiwi-giallo')), '90 g (1 kiwi)');
  assert.equal(descrizioneProdotto({ grammi: 1000 }, cat.alimenti.get('alpro-mandorla-senza-zuccheri')), '1.000 ml');
  assert.equal(descrizioneProdotto({ grammi: 80 }, null), '80 g');
});

test('Prodotti: entrano nel testo per WhatsApp, nel reparto giusto', () => {
  const p = nuovoProdotto(cat.alimenti.get('kiwi-giallo'), 180, { id: 'm-2' });
  const t = { id: 'm-1', testo: 'Detersivo', reparto: 'altro' };
  const testo = testoWhatsApp({ reparti: [] }, { titolo: 'Prova', vociManuali: [p, t], alimenti: cat.alimenti, reparti: cat.reparti });
  assert.match(testo, /\*Frutta e verdura\*\n- Kiwi giallo 180 g \(2 kiwi\)/);
  assert.match(testo, /\*Da aggiungere\*\n- Detersivo$/);
  const semplice = testoWhatsApp({ reparti: [] }, { titolo: 'Prova', vociManuali: [p], alimenti: cat.alimenti });
  assert.match(semplice, /\*Da aggiungere\*\n- Kiwi giallo 180 g \(2 kiwi\)/);
  assert.match(testoWhatsApp(lista, { titolo: 'x', vociManuali: [t] }), /\*Da aggiungere\*\n- Detersivo$/);
});

test('Prodotti: si archiviano come le voci della lista, uniti allo stesso alimento', () => {
  const a = voci[0];
  const p = nuovoProdotto(cat.alimenti.get(a.alimentoId), 100, { id: 'm-3' });
  const altro = nuovoProdotto(cat.alimenti.get('mirtilli'), 50, { id: 'm-4' });
  const arch = vociDaArchiviare(lista, [p, altro, { id: 'm-5', testo: 'Sapone' }], ['m-3', 'm-5']);
  const voce = arch.find((v) => v.alimentoId === a.alimentoId);
  assert.equal(voce.acquistato, true);
  assert.equal(voce.grammi, Math.round((a.grammi + 100) * 10) / 10);
  assert.equal(arch.filter((v) => v.alimentoId === a.alimentoId).length, 1);
  assert.ok(arch.every((v) => !('nome' in v)));
  assert.deepEqual(arch.at(-1), { testo: 'Sapone', acquistato: true });
});

test('Pacchetto: i prodotti viaggiano, le voci vecchie restano valide, la versione non cambia', () => {
  const p = nuovoProdotto(cat.alimenti.get('mirtilli'), 150, { id: 'm-2' });
  const dati = { persone: [], pianoSettimana: {}, spesa: { selezione: { pasti: [{ giorno: 'lun', pasto: 'pranzo', ricettaId: 'r1' }] }, vociManuali: [p, { id: 'm-1', testo: 'Sapone', reparto: 'altro' }], ricorrenti: [{ ...p, id: 'r-1' }] } };
  const pac = creaPacchetto(dati, { oggi: '2026-11-30' });
  assert.equal(pac.v, 1);
  assert.deepEqual(pac.vociManuali[0], { id: 'm-2', testo: p.testo, alimentoId: 'mirtilli', grammi: 150, reparto: 'ortofrutta' });
  assert.deepEqual(pac.vociManuali[1], { id: 'm-1', testo: 'Sapone' });
  assert.equal(pac.ricorrenti[0].alimentoId, 'mirtilli');
  const vecchio = { tipo: 'mazzini-settimana', v: 1, creato: '2026-11-01', persone: [], selezione: pac.selezione, vociManuali: [{ id: 'm-1', testo: 'Sapone' }], ricorrenti: [], pianoSettimana: {} };
  const v = validaPacchetto(vecchio);
  assert.equal(v.ok, true);
  assert.deepEqual(v.pacchetto.vociManuali, [{ id: 'm-1', testo: 'Sapone' }]);
  const sporco = validaPacchetto({ ...vecchio, vociManuali: [{ id: 'm-7', testo: 'X', alimentoId: 'a b!', grammi: 100 }, { id: 'm-8', testo: 'Y', alimentoId: 'mirtilli', grammi: -5 }] });
  assert.deepEqual(sporco.pacchetto.vociManuali, [{ id: 'm-7', testo: 'X' }, { id: 'm-8', testo: 'Y' }]);
  const nuovo = validaPacchetto({ ...vecchio, vociManuali: pac.vociManuali }).pacchetto;
  const importato = applicaPacchetto({ persone: [], spesa: { vociManuali: [] }, pianoSettimana: {} }, nuovo);
  assert.equal(importato.spesa.vociManuali.find((m) => m.id === 'm-2').grammi, 150);
  assert.match(differenze({ persone: [], spesa: {} }, nuovo).join(' '), /Voci a mano aggiunte/);
});

test('Spesa salvata prima di questa funzione: le voci a mano vecchie non sono prodotti', () => {
  assert.equal(eProdotto({ id: 'm-1', testo: 'Latte', reparto: 'altro' }), false);
  assert.equal(eProdotto({ id: 'r-1', testo: 'Latte' }), false);
});
