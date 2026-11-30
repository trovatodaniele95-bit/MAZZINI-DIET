// Anelli (nucleo/anelli.js) e grafico a 7 giorni (nucleo/grafico7.js): geometria, testi per VoiceOver, oltre il 100 %, disegno con un DOM minimo.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';

/* DOM minimo: abbastanza per costruire elementi, attributi, classi e testo. */
class Testo { constructor(t) { this.t = t; } }
class Nodo {
  constructor(tag) { this.tag = tag; this.attr = {}; this.figli = []; this.style = { setProperty: (k, v) => { this.attr[`style:${k}`] = v; } }; }
  setAttribute(k, v) { this.attr[k] = String(v); }
  getAttribute(k) { return this.attr[k] ?? null; }
  set className(v) { this.attr.class = v; }
  get className() { return this.attr.class ?? ''; }
  append(...f) { for (const x of f) this.figli.push(typeof x === 'string' ? new Testo(x) : x); }
  replaceChildren(...f) { this.figli = []; this.append(...f); }
  set textContent(t) { this.figli = [new Testo(t)]; }
  set innerHTML(t) { this._html = t; }
  get testo() { return this.figli.map((f) => (f instanceof Testo ? f.t : f.testo)).join(''); }
  tutti(sel) {
    const out = [];
    const visita = (n) => { for (const f of n.figli) { if (f instanceof Nodo) { if (sel(f)) out.push(f); visita(f); } } };
    visita(this);
    return out;
  }
}
before(() => {
  globalThis.Node = Nodo; // h/icona di ui.js usano instanceof Node
  globalThis.document = { createElement: (t) => new Nodo(t), createElementNS: (ns, t) => new Nodo(t), createTextNode: (t) => new Testo(t) };
});

const { avanzamento, modelloAnelli, descriviAnelli, anelli, GEOMETRIA } = await import('../../app/nucleo/anelli.js');
const { modelloGrafico7, percorsoLiscio, grafico7 } = await import('../../app/nucleo/grafico7.js');
const classe = (n) => n.attr.class ?? '';

const TRE = (k = 1640, p = 112, a = 1.5, ok = 2050) => [
  { id: 'kcal', etichetta: 'Kcal', valore: k, obiettivo: ok, unita: 'kcal', segnalaOltre: true },
  { id: 'proteine', etichetta: 'Proteine', valore: p, obiettivo: 150, unita: 'g' },
  { id: 'acqua', etichetta: 'Acqua', valore: a, obiettivo: 2, unita: 'L', decimali: 2 },
];

test('avanzamento: frazione limitata a 1, percentuale intera, oltre solo se richiesto', () => {
  assert.deepEqual(avanzamento(1640, 2050), { frazione: 1640 / 2050, percentuale: 80, oltre: false });
  assert.deepEqual(avanzamento(2300, 2050), { frazione: 1, percentuale: 112, oltre: false });
  assert.deepEqual(avanzamento(2300, 2050, { segnalaOltre: true }), { frazione: 1, percentuale: 112, oltre: true });
  assert.equal(avanzamento(2050, 2050, { segnalaOltre: true }).oltre, false, 'esattamente al 100 %: non è oltre');
  assert.deepEqual(avanzamento(0, 2050), { frazione: 0, percentuale: 0, oltre: false });
  assert.deepEqual(avanzamento(100, 0), { frazione: 0, percentuale: 0, oltre: false });
  assert.deepEqual(avanzamento(NaN, 100), { frazione: 0, percentuale: 0, oltre: false });
});

test('modelloAnelli: tre raggi concentrici, circonferenza e dashoffset coerenti', () => {
  const m = modelloAnelli(TRE());
  assert.equal(m.length, 3);
  assert.deepEqual(m.map((a) => a.raggio), [64, 49, 34]);
  assert.ok(64 + (GEOMETRIA.spessore + GEOMETRIA.alone) / 2 <= GEOMETRIA.centro, 'l\'anello esterno con alone sta nel viewBox');
  for (const a of m) {
    assert.ok(Math.abs(a.circonferenza - 2 * Math.PI * a.raggio) < 1e-9);
    assert.ok(Math.abs(a.spostamento - a.circonferenza * (1 - a.frazione)) < 1e-9);
    assert.ok(Math.abs(a.angolo - a.frazione * 360) < 1e-9);
  }
  assert.deepEqual(m.map((a) => a.percentuale), [80, 75, 75]);
  assert.ok(m[0].raggio - m[1].raggio >= GEOMETRIA.spessore + 2, 'gli anelli non si toccano');
});

test('modelloAnelli: oltre il 100 % l\'anello kcal resta pieno e segnala "oltre"; gli altri no', () => {
  const m = modelloAnelli(TRE(2300, 200, 3));
  assert.equal(m[0].frazione, 1);
  assert.equal(m[0].spostamento, 0);
  assert.equal(m[0].percentuale, 112);
  assert.equal(m[0].oltre, true);
  assert.equal(m[1].oltre, false);
  assert.equal(m[2].oltre, false);
  assert.equal(m[1].frazione, 1);
});

test('descriviAnelli: valori, obiettivi, percentuali in italiano; "oltre l\'obiettivo" solo quando serve', () => {
  assert.equal(descriviAnelli(modelloAnelli(TRE())),
    'Anelli: kcal 1.640 kcal su 2.050 kcal, 80%; proteine 112 g su 150 g, 75%; acqua 1,5 L su 2 L, 75%');
  const sopra = descriviAnelli(modelloAnelli(TRE(2300)));
  assert.match(sopra, /kcal 2\.300 kcal su 2\.050 kcal, 112%, oltre l'obiettivo/);
  assert.equal((sopra.match(/oltre/g) ?? []).length, 1);
});

test('anelli(): role img, aria-label, tre archi; legenda con "oltre" + icona solo quando serve', () => {
  const el = anelli({ anelli: TRE(), centro: '80%' });
  assert.equal(el.getAttribute('role'), 'img');
  assert.match(el.getAttribute('aria-label'), /^Anelli: kcal/);
  assert.equal(el.tutti((n) => n.attr['data-anello']).length, 3);
  assert.equal(el.tutti((n) => classe(n).includes('md-anelli__oltre')).length, 0);
  assert.match(el.tutti((n) => classe(n) === 'md-anelli__centro')[0].testo, /80%/);
  const oltre = anelli({ anelli: TRE(2300), centro: '112%' });
  const ind = oltre.tutti((n) => classe(n) === 'md-anelli__oltre');
  assert.equal(ind.length, 1);
  assert.match(ind[0].testo, /oltre/);
  assert.equal(ind[0].tutti((n) => n.tag === 'svg').length, 1, 'ha l\'icona');
  const senzaLegenda = anelli({ anelli: TRE(2300), legenda: false });
  assert.equal(senzaLegenda.tutti((n) => classe(n).includes('md-anelli__oltre--solo')).length, 1);
  assert.equal(anelli({ anelli: TRE(), dimensione: 80, centro: '80%' }).tutti((n) => classe(n) === 'md-anelli__centro').length, 0, 'sotto i 96 px niente testo al centro');
});

/* ---------- Grafico a 7 giorni ---------- */
const GIORNI = () => ['mar', 'mer', 'gio', 'ven', 'sab', 'dom', 'oggi'].map((e, i) => ({
  etichetta: e, valore: [1980, 2110, 1870, 2050, 2300, 1990, 1640][i], obiettivo: 2050, sopra: i === 4, oggi: i === 6,
}));

test('modelloGrafico7: punti dentro l\'area, x crescenti, y più in alto per valori più alti', () => {
  const m = modelloGrafico7({ giorni: GIORNI(), larghezza: 322, titolo: 'Kcal', unita: 'kcal' });
  assert.equal(m.punti.length, 7);
  for (let i = 1; i < 7; i++) assert.ok(m.punti[i].x > m.punti[i - 1].x);
  assert.ok(m.punti[0].x >= 22 && m.punti[6].x <= 322 - 22 + 1e-9);
  for (const p of m.punti) assert.ok(p.y >= m.top - 1e-9 && p.y <= m.base + 1e-9);
  const alto = m.punti.find((p) => p.valore === 2300); const basso = m.punti.find((p) => p.valore === 1640);
  assert.ok(alto.y < basso.y);
  assert.equal(m.oggi.valore, 1640);
  assert.deepEqual(m.sopra.map((p) => p.etichetta), ['sab']);
  assert.equal(m.giorniX.length, 7);
  assert.ok(m.altezza - 6 > m.base, 'le etichette dei giorni stanno sotto la scala');
  assert.ok(alto.y - 21 >= 0, 'il triangolo del punto più alto non esce dal grafico');
});

test('modelloGrafico7: obiettivo uguale = retta; la larghezza cambia le x ma non le y', () => {
  const a = modelloGrafico7({ giorni: GIORNI(), larghezza: 322 });
  const b = modelloGrafico7({ giorni: GIORNI(), larghezza: 500 });
  assert.match(a.obiettivo, /^M[\d.]+ [\d.]+ H[\d.]+$/);
  assert.equal(a.punti[3].y, b.punti[3].y);
  assert.ok(b.punti[6].x > a.punti[6].x);
  assert.equal(b.larghezza, 500);
});

test('modelloGrafico7: obiettivo diverso per giorno = gradini; giorni senza dato interrompono la linea', () => {
  const g = GIORNI(); g[2].obiettivo = 2650; g[3].valore = null; g[3].sopra = false;
  const m = modelloGrafico7({ giorni: g, larghezza: 322 });
  assert.match(m.obiettivo, /L/);
  assert.equal(m.punti.length, 6);
  assert.equal(m.segmenti.length, 2);
  assert.match(m.aria, /ven nessun dato/);
  assert.match(m.aria, /obiettivo diverso nei giorni ON e OFF/);
});

test('modelloGrafico7: aria-label con tutti i valori e il giorno sopra l\'obiettivo', () => {
  const m = modelloGrafico7({ giorni: GIORNI(), titolo: 'Kcal degli ultimi 7 giorni', unita: 'kcal' });
  assert.equal(m.aria, 'Kcal degli ultimi 7 giorni (kcal), obiettivo 2.050: mar 1.980, mer 2.110, gio 1.870, ven 2.050, sab 2.300 (sopra l\'obiettivo), dom 1.990, oggi 1.640');
});

test('modelloGrafico7: serie piatta, un solo punto, nessun dato non producono NaN', () => {
  for (const vals of [[5, 5, 5], [7], [null, null], []]) {
    const m = modelloGrafico7({ giorni: vals.map((v, i) => ({ etichetta: String(i), valore: v, obiettivo: null, oggi: i === vals.length - 1 })) });
    assert.ok(!JSON.stringify(m).includes('NaN'), JSON.stringify(vals));
  }
});

test('percorsoLiscio: parte dal primo punto e passa per tutti', () => {
  assert.equal(percorsoLiscio([]), '');
  assert.match(percorsoLiscio([[0, 0], [10, 5], [20, 0]]), /^M0\.0 0\.0 C.* 10\.0 5\.0 C.* 20\.0 0\.0$/);
});

test('grafico7(): aria-label, linea, triangolo per il giorno sopra, 7 etichette', () => {
  const el = grafico7({ giorni: GIORNI(), titolo: 'Kcal', unita: 'kcal' });
  assert.equal(el.getAttribute('role'), 'img');
  assert.match(el.getAttribute('aria-label'), /sab 2\.300 \(sopra l'obiettivo\)/);
  assert.equal(el.tutti((n) => n.tag === 'path' && classe(n).includes('md-grafico7__sopra')).length, 1);
  assert.equal(el.tutti((n) => n.tag === 'text' && classe(n).includes('md-grafico7__giorno')).length, 7);
  assert.equal(el.tutti((n) => classe(n).includes('md-grafico7__linea')).length, 1);
  assert.equal(el.tutti((n) => classe(n).includes('md-grafico7__oggi')).length, 1);
});
