// Design D1 «Aurora · Agrumi freschi»: contrasti dei token (WCAG 2.1) calcolati nel caso peggiore del vetro, come nel riferimento.
// Il vetro è un velo semitrasparente sopra il campo di colore: qui il velo è sostituito dalle superfici opache equivalenti
// (campo più chiaro e più scuro, con un po' di «inchiostro» dietro, velo con opacità ±8 %, ripiego opaco), e ogni coppia si verifica contro la peggiore.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leggi = (p) => readFileSync(new URL(`../../app/${p}`, import.meta.url), 'utf8');
const token = leggi('stile/token.css');
const corpoDark = (() => {
  const i = token.indexOf('@media (prefers-color-scheme: dark)');
  const j = token.indexOf('@media (prefers-contrast: more)', i);
  return token.slice(i, j);
})();
const corpoLight = token.slice(token.indexOf(':root {'), token.indexOf('@media (prefers-color-scheme: dark)'));

/** Variabili del tema: chiaro = blocco :root; scuro = chiaro con le sostituzioni del blocco scuro. Solo valori esadecimali o numeri. */
function tema(scuro) {
  const leggiBlocco = (b) => Object.fromEntries([...b.matchAll(/(--md-[\w-]+):\s*(#[0-9A-Fa-f]{6}|[\d.]+)\s*[;]/g)].map((m) => [m[1], m[2]]));
  const t = leggiBlocco(corpoLight);
  if (scuro) Object.assign(t, leggiBlocco(corpoDark));
  return t;
}

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
const mix = (a, b, t) => { const x = rgb(a); const y = rgb(b); return hex(x.map((v, i) => v * (1 - t) + y[i] * t)); };
const lum = (h) => { const c = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const rap = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/** Superfici opache equivalenti del vetro (stesso calcolo del riferimento). */
function superfici(p, ink = 0.2) {
  const campi = [p['--md-sfondo'], p['--md-c1'], p['--md-c2'], p['--md-c3'], p['--md-c4']].sort((a, b) => lum(a) - lum(b));
  const fD = campi[0];
  const fL = mix(campi[campi.length - 1], '#FFFFFF', 0.08);
  const tx = p['--md-testo'];
  const fondi = ink ? [fL, fD, mix(fL, tx, ink), mix(fD, tx, ink)] : [fL, fD];
  const al = Number(p['--md-al']); const ab = Number(p['--md-ab']); const as = Number(p['--md-as']);
  const alfa = [al - 8, al + 8, ab, as].map((a) => a / 100);
  const base = [];
  for (const b of fondi) for (const a of alfa) { const s = mix(b, p['--md-velo'], a); base.push(s, mix(s, '#FFFFFF', 0.06)); }
  base.push(p['--md-superficie']);
  const sopra = base.map((s) => mix(s, tx, 0.09)); // riempimento dei controlli sopra il vetro
  return { base, tutte: base.concat(sopra) };
}
const peggiore = (colore, fondi) => Math.min(...fondi.map((f) => rap(colore, f)));

for (const scuro of [false, true]) {
  const nome = scuro ? 'scuro' : 'chiaro';
  const p = tema(scuro);
  const g = (n) => { assert.ok(p[n], `token ${n} (${nome}) mancante o non esadecimale`); return p[n]; };
  const S = superfici(p);
  const Scard = superfici(p, 0); // grafica nelle card: senza l'inchiostro del testo dietro
  const nudo = [p['--md-sfondo'], p['--md-c1'], mix(p['--md-sfondo'], '#FFFFFF', 0.06), mix(p['--md-c1'], '#FFFFFF', 0.06)]; // direttamente sul campo

  test(`Aurora (${nome}): testo e testo secondario ≥ 4,5:1 sul vetro e sul campo`, () => {
    assert.ok(peggiore(g('--md-testo'), S.tutte.concat(nudo)) >= 4.5, `testo ${peggiore(g('--md-testo'), S.tutte.concat(nudo))}`);
    assert.ok(peggiore(g('--md-testo-2'), S.base.concat(nudo)) >= 4.5, `testo-2 ${peggiore(g('--md-testo-2'), S.base.concat(nudo))}`);
    assert.ok(peggiore(g('--md-testo-2'), [g('--md-superficie-2')]) >= 4.5, 'testo-2 su superficie-2 opaca');
  });

  test(`Aurora (${nome}): accento come testo, «in linea», «attenzione» ed errore ≥ 4,5:1`, () => {
    for (const t of ['--md-accento-testo', '--md-ok', '--md-attenzione', '--md-errore']) {
      const m = peggiore(g(t), t === '--md-accento-testo' ? S.tutte : S.base); // come nel riferimento: solo l'accento conta anche sopra i riempimenti
      assert.ok(m >= 4.5, `${t} ${m.toFixed(2)}`);
      assert.ok(peggiore(g(t), [g('--md-superficie'), g('--md-superficie-2')]) >= 4.5, `${t} sul ripiego opaco`);
    }
  });

  test(`Aurora (${nome}): testo nero sul pulsante lime ≥ 4,5:1; spunta sopra --md-accento ≥ 4,5:1`, () => {
    for (const f of ['--md-accento-pieno', '--md-accento-pieno-2']) assert.ok(rap(g('--md-su-accento-pieno'), g(f)) >= 4.5, f);
    assert.ok(rap(g('--md-su-accento'), g('--md-accento-testo')) >= 4.5, 'spunta su accento');
  });

  test(`Aurora (${nome}): grafica (anelli, macro, indicatore, punto, interruttore, bordi) ≥ 3:1`, () => {
    for (const t of ['--md-r1a', '--md-r1b', '--md-r2a', '--md-r2b', '--md-r3a', '--md-r3b', '--md-p', '--md-c', '--md-g', '--md-fibre', '--md-sw-acceso', '--md-indicatore', '--md-off']) {
      const m = peggiore(g(t), Scard.base);
      assert.ok(m >= 3, `${t} ${m.toFixed(2)}`);
    }
    for (const t of ['--md-punto', '--md-indicatore']) assert.ok(peggiore(g(t), S.base.concat(nudo)) >= 3, t);
    assert.ok(peggiore(g('--md-bordo-forte'), [g('--md-superficie'), g('--md-superficie-2'), ...Scard.base]) >= 3, 'bordo forte');
  });

  test(`Aurora (${nome}): l'accento pieno si stacca dal campo dove il pulsante non ha altro bordo (filo scuro in chiaro)`, () => {
    // In chiaro il lime (#A8F000) sul fondo pastello è sotto 3:1: il pulsante ha il filo interno --md-filo-pulsante (lo stesso verde scuro di --md-accento-testo come minimo 3:1).
    if (!scuro) assert.ok(rap(g('--md-accento-testo'), p['--md-superficie']) >= 3);
    else assert.ok(peggiore(g('--md-accento-pieno'), [p['--md-sfondo']]) >= 3);
  });
}

test('Aurora: testo minimo 13 px, raggi del riferimento, nessun font remoto', () => {
  assert.match(token, /--md-t-nota:\s*\.765rem;/);
  assert.match(token, /--md-t-didascalia:\s*\.765rem;/);
  assert.match(token, /--md-raggio:\s*28px;/);
  assert.match(token, /--md-raggio-foglio:\s*36px;/);
  assert.match(token, /--md-raggio-avviso:\s*24px;/);
  assert.match(token, /--md-raggio-pulsante:\s*999px;/);
  assert.match(token, /--md-font-num:\s*ui-rounded, "SF Pro Rounded"/);
  assert.match(token, /--md-accento-pieno:\s*#A8F000;/);
  assert.match(token, /--md-accento-testo:\s*#335800;/);
  assert.match(corpoDark, /--md-accento-testo:\s*#A8F000;/);
  for (const f of ['stile/token.css', 'stile/base.css', 'stile/componenti.css', 'index.html']) assert.doesNotMatch(leggi(f), /fonts\.googleapis|fonts\.gstatic/, f);
});

test('Aurora: ripiego opaco con Riduci trasparenza e movimento fermo con Riduci movimento', () => {
  const comp = leggi('stile/componenti.css');
  const blocco = comp.slice(comp.indexOf('@media (prefers-reduced-transparency: reduce)'));
  assert.match(blocco, /--md-bf:\s*none/);
  assert.match(blocco, /--md-vetro:\s*var\(--md-superficie\)/);
  assert.match(blocco, /backdrop-filter:\s*none/);
  const base = leggi('stile/base.css');
  assert.match(base, /@media \(prefers-reduced-motion: reduce\) \{\s*\.md-aurora i \{ animation: none !important; \}/);
  assert.match(base, /\.md-aurora i \{[^}]*animation-play-state:\s*paused/);
  assert.match(base, /html\.md-aurora-viva \.md-aurora i \{ animation-play-state: running; \}/);
  // il campo si muove solo con transform
  for (const k of base.match(/@keyframes md-deriva-\d \{[^}]*\}[^}]*\}/g)) assert.match(k, /to \{ transform: translate3d/);
});

test('Aurora: backdrop-filter solo su barra schede, barra in alto, fogli, avvisi, liste e card principali', () => {
  const css = leggi('stile/base.css') + leggi('stile/componenti.css');
  const regole = [...css.matchAll(/([^{}]+)\{([^{}]*backdrop-filter:\s*(?!none)[^;}]+[^{}]*)\}/g)].map((m) => m[1].trim());
  const consentiti = /md-header|md-tabbar|md-foglio|md-avviso|md-lista|md-card|md-vetro|ric-fisso|sp__testata|sp__barra-fissa|cos-barra|oggi-barra/;
  for (const r of regole) assert.match(r, consentiti, r);
  assert.doesNotMatch(css, /animation[^;]*filter|@keyframes[^}]*filter/);
});
