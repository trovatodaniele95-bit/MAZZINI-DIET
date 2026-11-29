// Tappa 8 — integrazione sui dati reali: ricette, menù, giornate, prodotti di marca.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogoReale, leggiJSON, leggiTesto, nutrientiValidi } from './aiuti.js';
import { vociPasto } from '../../app/nutrizione/pasti.js';
import { componiGiorno } from '../../app/nutrizione/giornata.js';
import { calcolaVoci, sommaNutrienti, arrotonda } from '../../app/nutrizione/calcolo.js';
import { obiettiviDelGiorno, confrontaObiettivi } from '../../app/nutrizione/obiettivi.js';

const cat = catalogoReale();

test('ogni ricetta (ricettario e menù) si compone in OFF e ON, a pranzo e a cena, con nutrienti validi', () => {
  assert.equal(cat.ricette.size, 150);
  for (const r of cat.ricette.values()) {
    for (const tipo of ['OFF', 'ON']) {
      for (const pasto of ['pranzo', 'cena']) {
        const voci = vociPasto(cat, r.id, { tipo, pasto });
        for (const v of voci) {
          assert.ok(Number.isFinite(v.grammi) && v.grammi >= 0, `${r.id} ${tipo} ${pasto}: grammi non validi per ${v.alimentoId}`);
          if (v.qb) assert.equal(v.grammi, 0, `${r.id}: voce q.b. con grammi`);
        }
        const tot = sommaNutrienti(calcolaVoci(cat.alimenti, voci).map((v) => v.nutrienti));
        assert.ok(nutrientiValidi(tot), `${r.id} ${tipo} ${pasto}: nutrienti non validi`);
        assert.ok(tot.kcal > 0, `${r.id}: zero kcal`);
      }
    }
    // il pane ON compare solo a cena
    assert.ok(vociPasto(cat, r.id, { tipo: 'ON', pasto: 'cena' }).some((v) => v.aggiuntaON));
    assert.ok(!vociPasto(cat, r.id, { tipo: 'ON', pasto: 'pranzo' }).some((v) => v.aggiuntaON));
  }
});

test('ogni giorno del menù si compone senza errori: 4 combinazioni A/B × OFF/ON × ogni dolce o nessuno, più la pizza', () => {
  const dolci = [...cat.piano.dolci.map((d) => d.id), null];
  for (const g of cat.menu.giorni) {
    for (const tipo of ['OFF', 'ON']) {
      for (const pranzoId of g.pranzo) {
        for (const cenaId of g.cena) {
          for (const dolceId of dolci) {
            const giorno = componiGiorno(cat, { giorno: g.giorno, tipo, pranzoId, cenaId, dolceId });
            assert.ok(nutrientiValidi(giorno.totali), `${g.giorno} ${tipo} ${pranzoId} ${cenaId} ${dolceId}`);
            assert.equal(giorno.pasti.length, dolceId ? 7 : 6);
            const conf = confrontaObiettivi(giorno.totali, obiettiviDelGiorno(cat.piano, tipo));
            assert.ok(Object.values(conf).every((x) => ['sotto', 'ok', 'sopra'].includes(x)));
          }
        }
      }
      for (const dolceId of [...cat.menu.pizza.dolciAmmessi, null]) {
        const p = componiGiorno(cat, { giorno: g.giorno, tipo, dolceId, pizza: true });
        assert.ok(nutrientiValidi(p.totali));
        const cena = p.pasti.find((x) => x.slot === 'cena');
        assert.equal(cena.ricettaId, cat.menu.pizza.cena);
        assert.ok(!cena.voci.some((v) => v.aggiuntaON), 'niente pane ON a cena con la pizza');
      }
    }
  }
});

test('conteggio ricette: 120 di ricettario (30 per file, ≥ 20 italiane per file, ≥ 2/3 italiane) + 30 del menù', () => {
  const tutte = [...cat.ricette.values()];
  const perCat = (c) => tutte.filter((r) => r.categoria === c);
  for (const c of ['primi', 'legumi', 'secondi', 'veloci']) {
    assert.equal(perCat(c).length, 30, c);
    assert.ok(perCat(c).filter((r) => r.cucina === 'italiana').length >= 20, c);
  }
  const ricettario = tutte.filter((r) => r.categoria !== 'menu');
  assert.equal(ricettario.length, 120);
  assert.ok(ricettario.filter((r) => r.cucina === 'italiana').length * 3 >= ricettario.length * 2);
  assert.equal(perCat('menu').length, 30);
  assert.equal(new Set(tutte.map((r) => r.nome)).size, tutte.length, 'nomi duplicati');
});

test('i 3 prodotti di marca hanno esattamente i valori di SPEC §4.2', () => {
  const attesi = {
    'muesli-cameo-high-protein': { kcal: 420, proteine: 30, carboidrati: 25, grassi: 19, fibre: 14 },
    'alpro-mandorla-senza-zuccheri': { kcal: 13, proteine: 0.5, carboidrati: 0, grassi: 1.1, fibre: 0 },
    'watt-whey-90-fiordilatte': { kcal: 376.67, proteine: 92, carboidrati: 1.67, grassi: 1.67, fibre: 0 },
  };
  for (const [id, per100] of Object.entries(attesi)) {
    const a = cat.alimenti.get(id);
    assert.deepStrictEqual(a.per100, per100, id);
    assert.equal(a.fonte, 'etichetta', id);
  }
  const alpro = cat.alimenti.get('alpro-mandorla-senza-zuccheri');
  assert.equal(alpro.ml, true);
  assert.equal(alpro.confezione.grammi, 1000);
  assert.equal(cat.alimenti.get('muesli-cameo-high-protein').confezione.grammi, 375);
  assert.equal(cat.alimenti.get('watt-whey-90-fiordilatte').confezione.grammi, 750);
  // 30 g di whey = 113 kcal, P 27,6 come nel brief
  const whey = calcolaVoci(cat.alimenti, [{ alimentoId: 'watt-whey-90-fiordilatte', grammi: 30 }])[0].nutrienti;
  assert.equal(arrotonda(whey.kcal), 113);
  assert.equal(arrotonda(whey.proteine, 1), 27.6);
});

test('pizza: unità = arrotonda(90000 / kcal per 100 g) e la cena pizza vale circa 900 kcal', () => {
  const pizza = cat.alimenti.get('pizza-margherita');
  assert.equal(pizza.unita.grammi, arrotonda(90000 / pizza.per100.kcal));
  const r = cat.ricette.get(cat.menu.pizza.cena);
  assert.deepStrictEqual(r.ingredienti.map((i) => [i.alimentoId, i.grammi, i.ruolo]), [['pizza-margherita', pizza.unita.grammi, 'extra']]);
});

test('le 30 ricette del menù hanno gli stessi ingredienti, grammi e ruoli di docs/piano-sorgente.md §4', () => {
  const sez = leggiTesto('docs/piano-sorgente.md').split('## 4.')[1].split('## 5.')[0];
  const blocchi = sez.split('\n### ').slice(1, 8);
  assert.equal(blocchi.length, 7);
  const ricMenu = leggiJSON('app/dati/ricette/menu.json');
  const leggiVoci = (testo) => testo.split(' · ').map((x) => {
    const m = /^([a-z0-9-]+) (qb|[\d,]+)\*? ?(?:\(([^)]*)\))?/.exec(x.trim());
    assert.ok(m, `voce non leggibile: ${x}`);
    const g = m[2] === 'qb' ? 0 : Number(m[2].replace(',', '.'));
    return `${m[1]} ${g} ${g === 0 ? 'qb' : (m[3] ?? '').split(/[ ,]/)[0]}`;
  }).sort();
  blocchi.forEach((b, i) => {
    const g = cat.menu.giorni[i];
    const ids = [...g.pranzo, ...g.cena];
    const righe = b.split('\n').filter((l) => l.startsWith('- **'));
    assert.equal(righe.length, 4, g.giorno);
    righe.forEach((l, j) => {
      const doc = leggiVoci(l.replace(/^.*?\*\*[^:]*: /, ''));
      const r = ricMenu.find((x) => x.id === ids[j]);
      const app = r.ingredienti.map((x) => `${x.alimentoId} ${x.grammi} ${x.qb ? 'qb' : x.ruolo}`).sort();
      assert.deepStrictEqual(app, doc, ids[j]);
    });
  });
});
