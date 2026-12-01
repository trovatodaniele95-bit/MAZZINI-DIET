// Design P3 (docs/revisione-apple-design.md): Oggi e Settimana. Controlli sui sorgenti: C3, A4, A5, A6, A2 (gesto), N2, N3.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leggi = (p) => readFileSync(new URL(`../../app/${p}`, import.meta.url), 'utf8');
const css = leggi('oggi/oggi.css');
const cssPiano = leggi('piano/piano.css');
const oggi = leggi('oggi/schermata.js');
const fogli = leggi('oggi/fogli.js');
const piano = leggi('piano/schermata.js');

test('C3: i pasti saltati non usano opacity e mostrano l\'etichetta "Saltato"', () => {
  assert.doesNotMatch(css.match(/\.oggi-pasto--saltato[^{]*\{[^}]*\}/g).join(''), /opacity/);
  assert.match(css, /\.oggi-pasto--saltato\s*\{[^}]*--md-superficie-2/);
  assert.match(oggi, /oggi-pasto__etichetta[^)]*'Saltato'/);
});

test('A4: un\'unica mappa stato → colore, importata da ui.js', () => {
  for (const src of [oggi, piano]) {
    assert.match(src, /import \{ COLORE_STATO(?:, ICONA_STATO)? \} from '\.\.\/nucleo\/ui\.js'/);
    assert.doesNotMatch(src, /const COLORE(_STATO)? = \{ sotto:/);
  }
  assert.match(css, /\.oggi-pasto__kcal\s*\{[^}]*color: var\(--md-testo\)/);
});

test('A5: la casella "Stasera pizza" ha il bordo forte', () => {
  assert.match(css, /\.oggi-pizza \.md-spunta\s*\{[^}]*border: 2px solid var\(--md-bordo-forte\)/);
});

test('A6 / S2: un solo segmentato OFF/ON; Oggi è solo del giorno (niente Frequenze, "Altro", "Copia da…"), "Fuori casa" e il link alla Settimana restano', () => {
  assert.equal((oggi.match(/etichetta: 'Tipo di giorno/g) ?? []).length, 1);
  assert.doesNotMatch(oggi, /Frequenze della settimana|fogli\.altro\(\)|fogli\.copia|fogli\.settimana|href: '#\/oggi\/settimana'/);
  assert.doesNotMatch(fogli, /titolo: 'Altro'|titolo: 'Copia da…'|titolo: 'Frequenze della settimana'/);
  assert.match(oggi, /fogli\.fuoriCasa\(\)/);
  assert.match(oggi, /href: '#\/settimana'[^)]*\)?[^]*?'Programma i prossimi giorni'/);
});

test('A2: il gesto del riepilogo ignora i primi 20 px', () => {
  assert.match(oggi, /BORDO_GESTO = 20/);
  assert.match(oggi, /e\.clientX < BORDO_GESTO/);
});

test('N2: la card delle kcal mancanti non ha bordo colorato; N3: toast concordato', () => {
  assert.doesNotMatch(css, /\.oggi-divario\s*\{[^}]*border-color/);
  assert.match(oggi, /Segnato come mangiato: \$\{NOMI_SLOT\[slot\]\}/);
  assert.doesNotMatch(oggi, /segnato come mangiato`/);
});

test('A11: nessun font-size o font-weight letterale in Oggi e Settimana', () => {
  for (const c of [css, cssPiano]) {
    assert.doesNotMatch(c, /font-size:\s*[\d.]+r?em/);
    assert.doesNotMatch(c, /font-weight:\s*\d/);
  }
  assert.match(css, /\.oggi-riepilogo__numero\s*\{[^}]*--md-font-mono/);
});

test('A6.4: Da fare oggi si riassume in una riga con aria-expanded e bersaglio da 44 px', () => {
  assert.match(oggi, /oggi-dafare__testa[^)]*aria-expanded.: String\(aperto\)/);
  assert.match(oggi, /promemoria`\)/);
  assert.match(css, /\.oggi-dafare__testa\s*\{[^}]*min-height: 44px/);
});
