import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { componiGiorno, sceltePredefinite } from '../../app/nutrizione/giornata.js';
import { arrotondaNutrienti } from '../../app/nutrizione/calcolo.js';

const radice = new URL('../../', import.meta.url);
const leggi = (p) => JSON.parse(readFileSync(new URL(p, radice), 'utf8'));

function esegui(script, ...argomenti) {
  return spawnSync(process.execPath, [new URL(script, radice).pathname, ...argomenti], { encoding: 'utf8' });
}

test('controlla-alimenti.mjs esce con 0 sui dati reali', () => {
  const r = esegui('tools/controlla-alimenti.mjs');
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('controlla-ricette.mjs esce con 0 sui dati reali (senza --rigoroso)', () => {
  const r = esegui('tools/controlla-ricette.mjs');
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('controlla-ricette.mjs --json produce JSON valido con 30 ricette del menù', () => {
  const r = esegui('tools/controlla-ricette.mjs', '--json');
  assert.equal(r.status, 0, r.stderr);
  const j = JSON.parse(r.stdout);
  assert.equal(j.ricette.filter((x) => x.categoria === 'menu').length, 30);
  assert.equal(j.errori.length, 0);
});

test('reparti.json ha gli stessi contenuti di reparti-prova.json', () => {
  assert.deepStrictEqual(leggi('app/dati/reparti.json'), leggi('tests/fixtures/reparti-prova.json'));
});

test('il menù reale ha 7 giorni e 30 ricette, e ogni giorno si compone senza errori (OFF e ON)', () => {
  const alimenti = new Map(leggi('app/dati/alimenti.json').map((a) => [a.id, a]));
  const ricette = new Map(leggi('app/dati/ricette/menu.json').map((r) => [r.id, r]));
  const catalogo = { alimenti, ricette, piano: leggi('app/dati/piano.json'), menu: leggi('app/dati/menu.json'), reparti: leggi('app/dati/reparti.json') };
  assert.equal(ricette.size, 30);
  assert.equal(catalogo.menu.giorni.length, 7);
  assert.equal(catalogo.piano.dolci.length, 14);
  for (const g of catalogo.menu.giorni) {
    for (const tipo of ['OFF', 'ON']) {
      for (const pranzoId of g.pranzo) for (const cenaId of g.cena) {
        const s = sceltePredefinite(catalogo, g.giorno);
        const giorno = componiGiorno(catalogo, { giorno: g.giorno, tipo, pranzoId, cenaId, dolceId: s.dolce });
        const t = arrotondaNutrienti(giorno.totali);
        // controllo di sensatezza (non è un obiettivo del piano): una giornata sta tra 1.800 e 3.200 kcal
        assert.ok(t.kcal > 1800 && t.kcal < 3200, `${g.giorno} ${tipo} ${pranzoId} ${cenaId}: ${t.kcal} kcal`);
      }
    }
  }
  const pizza = componiGiorno(catalogo, { giorno: 'mar', tipo: 'OFF', dolceId: null, pizza: true });
  assert.ok(!pizza.pasti.some((p) => p.slot === 'dolce'));
});
