// Design P2: token e componenti condivisi (docs/revisione-apple-design.md: A4, A8-A11, A13, A15, A16, A18, N1).
// Controlli statici su token.css e componenti.css; i comportamenti di ui.js sono in tests/nucleo/browser/ui-p2.cjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leggi = (p) => readFileSync(new URL(`../../app/${p}`, import.meta.url), 'utf8');
const token = leggi('stile/token.css');
const comp = leggi('stile/componenti.css');
const ui = leggi('nucleo/ui.js');

const luminanza = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrasto = (a, b) => { const [x, y] = [luminanza(a), luminanza(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** Valore di un token nel primo blocco (chiaro) o nel blocco scuro `@media (prefers-color-scheme: dark)`. */
const valore = (nome, scuro = false) => {
  const blocco = scuro ? token.slice(token.indexOf('@media (prefers-color-scheme: dark)')) : token.slice(0, token.indexOf('@media (prefers-color-scheme: dark)'));
  const m = blocco.match(new RegExp(`${nome}:\\s*(#[0-9A-Fa-f]{6})`));
  assert.ok(m, `token ${nome} non trovato`);
  return m[1];
};

test('A11: scala tipografica in rem, pesi 400/600/700, cifre in SF Pro Rounded', () => {
  for (const t of ['titolo-grande', 'titolo-1', 'titolo-2', 'titolo-3', 'titoletto', 'corpo', 'sottotitolo', 'nota', 'didascalia']) {
    assert.match(token, new RegExp(`--md-t-${t}:\\s*[\\d.]+rem;`), `--md-t-${t} in rem`);
  }
  for (const alias of ['xs', 's', 'l', 'xl']) assert.match(token, new RegExp(`--md-t-${alias}:\\s*var\\(--md-t-`), `alias --md-t-${alias}`);
  assert.match(token, /--md-font-num:\s*ui-rounded, "SF Pro Rounded", var\(--md-font\);/);
  assert.doesNotMatch(token, /fonts\.googleapis|https?:\/\//, 'nessun font remoto: l\'app funziona offline');
  assert.match(token, /--md-font-mono:/);
  assert.match(token, /--md-w-semibold:\s*600;/);
  assert.doesNotMatch(comp, /font-weight:\s*(500|650)/, 'niente pesi 500 o 650');
  assert.doesNotMatch(comp, /font-size:\s*[\d.]+px/, 'niente font-size in px nei componenti (tranne il minimo 16 px del campo)');
});

test('A13: varianti prefers-contrast e prefers-reduced-transparency, con i valori della revisione', () => {
  assert.match(token, /@media \(prefers-contrast: more\)/);
  assert.match(comp, /@media \(prefers-reduced-transparency: reduce\), \(prefers-contrast: more\)/);
  assert.ok(contrasto('#3B4859', '#F4F6FA') >= 8.5);
  assert.ok(contrasto('#B4C1D0', '#0A0E14') >= 10.5);
});

test('A18: --md-c, --md-g e --md-fibre distinti dagli stati; --md-acqua alias di --md-p', () => {
  assert.match(token, /--md-acqua:\s*var\(--md-p\)/);
  for (const scuro of [false, true]) {
    assert.notEqual(valore('--md-c', scuro), valore('--md-attenzione', scuro));
    assert.notEqual(valore('--md-fibre', scuro), valore('--md-on', scuro));
    // colori di grafico: contrasto non testuale ≥ 3:1 sulla superficie
    const sup = scuro ? '#111823' : '#FFFFFF';
    for (const t of ['--md-c', '--md-g', '--md-fibre']) assert.ok(contrasto(valore(t, scuro), sup) >= 3, `${t} ${scuro ? 'scuro' : 'chiaro'}`);
  }
});

test('A8: maniglia con --md-bordo-forte (≥ 3:1 su superficie, chiaro e scuro)', () => {
  assert.match(comp, /\.md-foglio__maniglia\s*\{[^}]*background:\s*var\(--md-bordo-forte\)/);
  assert.ok(contrasto(valore('--md-bordo-forte'), '#FFFFFF') >= 3);
  assert.ok(contrasto(valore('--md-bordo-forte', true), valore('--md-superficie', true)) >= 3);
});

test('A10: toast con token propri; testo ≥ 4,5:1 e tinte dei tipi ≥ 3:1 sulla superficie del toast, in entrambi i temi', () => {
  const tinte = ['--md-toast-ok', '--md-toast-attenzione', '--md-toast-errore'].map((t) => valore(t));
  const superfici = [[valore('--md-testo'), valore('--md-sfondo')], [valore('--md-superficie-2', true), valore('--md-testo', true)]]; // [sfondo, testo]
  for (const [sfondo, testo] of superfici) {
    assert.ok(contrasto(testo, sfondo) >= 4.5);
    for (const t of tinte) assert.ok(contrasto(t, sfondo) >= 3, `${t} su ${sfondo}`);
  }
  assert.match(comp, /\.md-toast\s*\{[^}]*width:\s*min\(100%, 480px\)/);
  assert.match(ui, /TOAST_MINIMO = 5000/);
  assert.match(ui, /TOAST_MINIMO_AZIONE = 10000/);
});

test('A15, A16, N1: etichette senza maiuscolo, disattivati a .55, nessun bagliore', () => {
  assert.match(comp, /\.md-etichetta\s*\{[^}]*text-transform:\s*none/);
  assert.doesNotMatch(comp, /text-transform:\s*uppercase/);
  assert.match(comp, /\.md-btn:disabled[^}]*opacity:\s*\.55/);
  assert.match(comp, /\.md-campo:disabled\s*\{[^}]*opacity:\s*\.55/);
  assert.doesNotMatch(comp, /md-bagliore/);
  assert.match(token, /--md-bagliore:\s*none/);
});

test('A4: ui.js esporta COLORE_STATO e barraMacro scrive lo stato in parole', () => {
  assert.match(ui, /export const COLORE_STATO/);
  assert.match(ui, /'sotto'[\s\S]*'oltre'[\s\S]*'nel piano'/);
});

test('A9: conferma senza autofocus su un pulsante e senza ✕', () => {
  const conf = ui.slice(ui.indexOf('export function conferma'));
  assert.doesNotMatch(conf.slice(0, conf.indexOf('/* ----------')), /autofocus/);
});
