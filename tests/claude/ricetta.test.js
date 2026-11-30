import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva } from '../aiuti/fixture.js';
import { estraiJsonRicetta, validaRicettaClaude, aggiungiARicetteUtente } from '../../app/claude/ricetta.js';

const cat = catalogoProva();
const buona = () => ({
  nome: 'Pasta pollo e zucchine veloce', categoria: 'primi', pasti: ['pranzo', 'cena'], cucina: 'italiana', tag: ['pasta', 'carne-bianca', 'veloce'], tempoMin: 20,
  procedimento: 'Cuoci la pasta in acqua salata. Salta il pollo e le zucchine con l\'olio. Unisci tutto e servi.',
  ingredienti: [
    { alimentoId: 'pasta-semola', grammi: 85, ruolo: 'A' }, { alimentoId: 'petto-pollo', grammi: 140, ruolo: 'B' },
    { alimentoId: 'zucchine', grammi: 250, ruolo: 'C' }, { alimentoId: 'olio-evo', grammi: 10, ruolo: 'D' },
    { alimentoId: 'aglio', grammi: 0, ruolo: 'extra', qb: true },
  ],
});
const ok = (o) => validaRicettaClaude('Ecco la ricetta:\n```json\n' + JSON.stringify(o) + '\n```\nBuon appetito!', cat);

test('estraiJsonRicetta: blocco con recinti, testo attorno, virgole finali, virgolette tipografiche', () => {
  assert.equal(estraiJsonRicetta('```json\n{"nome":"x"}\n```').dati.nome, 'x');
  assert.equal(estraiJsonRicetta('Prima {"nome":"y",} dopo').dati.nome, 'y');
  assert.equal(estraiJsonRicetta('{“nome”:“z”}').dati.nome, 'z');
  assert.equal(estraiJsonRicetta('{"ricetta":{"nome":"w"}}').dati.nome, 'w');
  assert.ok(estraiJsonRicetta('').errore);
  assert.ok(estraiJsonRicetta('nessun json').errore);
  assert.ok(estraiJsonRicetta('{"nome": ').errore);
});

test('ricetta valida: id nuovo, fonte utente, totali calcolati dal codice', () => {
  const r = ok(buona());
  assert.equal(r.ok, true, r.errori.join(' | '));
  assert.match(r.ricetta.id, /^utente-pasta-pollo-e-zucchine-veloce-\d+$/);
  assert.equal(r.ricetta.fonte, 'utente');
  assert.equal(r.ricetta.ingredienti.at(-1).qb, true);
  assert.ok(r.totali.kcal > 0 && r.totali.proteine > 0);
  const salvata = aggiungiARicetteUtente({ aggiunte: [], modificate: {}, nascoste: ['x'] }, r.ricetta);
  assert.equal(salvata.aggiunte.length, 1);
  assert.deepEqual(salvata.nascoste, ['x']);
});

test('errori bloccanti: alimento sconosciuto, ruolo, grammi, ruolo A fuori tabella, senza B', () => {
  const casi = [
    [(o) => { o.ingredienti[1].alimentoId = 'unicorno'; }, /Alimento sconosciuto: "unicorno"/],
    [(o) => { o.ingredienti[1].ruolo = 'Z'; }, /Ruolo non valido/],
    [(o) => { o.ingredienti[2].grammi = 0; }, /Grammi a 0/],
    [(o) => { o.ingredienti[2].grammi = -5; }, /Grammi non validi/],
    [(o) => { o.ingredienti[2].ruolo = 'A'; }, /non è in tabella A/],
    [(o) => { o.ingredienti = o.ingredienti.filter((i) => i.ruolo !== 'B'); }, /ruolo B/],
    [(o) => { o.procedimento = 'Una sola frase.'; }, /1 frasi/],
    [(o) => { o.tag = ['pasta']; }, /almeno 2 tag/],
    [(o) => { o.categoria = 'menu'; }, /Categoria non valida/],
    [(o) => { o.pasti = ['colazione']; }, /pranzo/],
    [(o) => { o.cucina = 'marziana'; }, /Cucina non valida/],
    [(o) => { o.tempoMin = 'tanto'; }, /tempoMin/],
    [(o) => { delete o.nome; }, /nome/],
  ];
  for (const [muta, atteso] of casi) {
    const o = buona();
    muta(o);
    const r = ok(o);
    assert.equal(r.ok, false, String(atteso));
    assert.equal(r.ricetta, null);
    assert.ok(r.errori.some((m) => atteso.test(m)), `${atteso} in ${r.errori.join(' | ')}`);
  }
});

test('avvisi non bloccanti: tag fuori vocabolario scartati, macro fuori misura', () => {
  const o = buona();
  o.tag.push('esotico');
  o.ingredienti[1].grammi = 40; // poca proteina e poche kcal
  const r = ok(o);
  assert.equal(r.ok, true);
  assert.deepEqual(r.ricetta.tag, ['pasta', 'carne-bianca', 'veloce']);
  assert.ok(r.avvisi.some((a) => /esotico/.test(a)));
  assert.ok(r.avvisi.some((a) => /kcal|proteine/.test(a)));
});

test('un nome identico a uno esistente non sovrascrive: l\'id è sempre nuovo', () => {
  const a = ok(buona()).ricetta.id;
  const catalogoConA = { ...cat, ricette: new Map([...cat.ricette, [a, { id: a }]]) };
  const b = validaRicettaClaude(JSON.stringify(buona()), catalogoConA).ricetta.id;
  assert.notEqual(a, b);
});
