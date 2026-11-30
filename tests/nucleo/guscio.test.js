// Pacchetto P1 (revisione di design): barra schede, icone e navigazione del guscio. Controlli statici, senza browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCHERMATE } from '../../app/nucleo/registro.js';
import { ICONE } from '../../app/nucleo/icone.js';

const APP = new URL('../../app/', import.meta.url);
const leggi = (p) => readFileSync(new URL(p, APP), 'utf8');

test('C2: ogni scheda della barra ha l\'icona a tratto e la variante piena', () => {
  for (const s of SCHERMATE.filter((x) => x.tab)) {
    assert.ok(ICONE[s.icona], s.icona);
    assert.ok(ICONE[`${s.icona}-pieno`], `${s.icona}-pieno`);
  }
  assert.ok(ICONE['impostazioni-pieno']);
});

test('A3: Impostazioni è un ingranaggio, Oggi un calendario, Costruttore un piatto (etichetta "Piatto")', () => {
  assert.ok(!/M12 3v2\.5/.test(ICONE.impostazioni), 'niente più raggi del sole');
  assert.ok(/M10\.34 4\.79/.test(ICONE.impostazioni), 'corona dentata');
  assert.ok(!ICONE.oggi.includes('M12 7.5V12l3 2'), 'niente più lancette');
  assert.ok(ICONE.oggi.includes('<rect'), 'calendario');
  const c = SCHERMATE.find((s) => s.id === 'costruttore');
  assert.equal(c.etichetta, 'Piatto');
  assert.equal(c.titolo, 'Costruttore');
});

test('A2: Importa da Salute ha come genitore Progressi, Impostazioni torna indietro nella storia', () => {
  assert.equal(SCHERMATE.find((s) => s.id === 'importa').genitore, 'progressi');
  const imp = SCHERMATE.find((s) => s.id === 'impostazioni');
  assert.ok('genitore' in imp && imp.genitore === null);
  for (const s of SCHERMATE.filter((x) => x.genitore)) assert.ok(SCHERMATE.some((g) => g.id === s.genitore && g.tab), s.id);
});

test('C1: limite del testo a 34 px e etichette della barra a 11 px fissi', () => {
  const main = leggi('nucleo/main.js');
  assert.match(main, /LIMITE_TESTO_PX = 34/);
  assert.ok(!/24px/.test(main));
  const css = leggi('stile/base.css');
  const voce = /\.md-tabbar__voce \{[^}]*\}/.exec(css)[0];
  assert.match(voce, /font-size: 11px/);
  assert.match(css, /\.md-tabbar__voce span \{[^}]*text-overflow: ellipsis/);
  assert.match(css, /\.md-tabbar__voce\[aria-current="page"\] \{[^}]*font-weight: 700/);
});
