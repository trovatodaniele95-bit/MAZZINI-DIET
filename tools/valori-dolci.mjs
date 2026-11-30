#!/usr/bin/env node
// Valori nutrizionali dei dolci del piano (app/dati/piano.json, chiave `dolci`), calcolati con il codice dell'app.
// Uso: node tools/valori-dolci.mjs
// Stampa kcal, proteine, carboidrati, grassi per dolce e verifica che i dolci nuovi (non ESISTENTI) cadano
// nell'intervallo min–max dei dolci esistenti con tolleranza ±10 %. Esce con 1 se qualcosa non rientra.
import { readFileSync } from 'node:fs';
import { caricaCatalogo } from '../app/nucleo/dati.js';
import { vociDolce } from '../app/nutrizione/pasti.js';
import { calcolaVoci, sommaNutrienti, arrotondaNutrienti } from '../app/nutrizione/calcolo.js';

const RADICE = new URL('../app/dati/', import.meta.url);
const MACRO = ['kcal', 'proteine', 'carboidrati', 'grassi'];
// I 6 dolci originali di docs/piano-sorgente.md §3: definiscono l'intervallo di riferimento.
const ESISTENTI = ['crema-proteica', 'tiramisu-veloce', 'skyr-frutti-bosco', 'mela-cotta-ricotta', 'budino-proteico', 'fondente-frutta'];
const TOLLERANZA = 0.1;

const fetchFn = async (url) => {
  const nome = new URL(url).pathname.slice(RADICE.pathname.length);
  try {
    const testo = readFileSync(new URL(nome, RADICE), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(testo) };
  } catch {
    return { ok: false, status: 404 };
  }
};

const catalogo = await caricaCatalogo({ fetchFn });
const dolci = catalogo.piano.dolci;

const valori = dolci.map((d) => {
  const voci = calcolaVoci(catalogo.alimenti, vociDolce(catalogo, d.id));
  const t = arrotondaNutrienti(sommaNutrienti(voci.map((v) => v.nutrienti)));
  return { id: d.id, ...Object.fromEntries(MACRO.map((k) => [k, t[k]])) };
});

const base = valori.filter((v) => ESISTENTI.includes(v.id));
const mancanti = ESISTENTI.filter((id) => !base.some((v) => v.id === id));
if (mancanti.length) {
  console.error('Dolci di riferimento mancanti in piano.json: ' + mancanti.join(', '));
  process.exit(1);
}
const intervallo = Object.fromEntries(MACRO.map((k) => {
  const vals = base.map((v) => v[k]);
  return [k, { min: Math.min(...vals) * (1 - TOLLERANZA), max: Math.max(...vals) * (1 + TOLLERANZA) }];
}));

console.log('Dolce'.padEnd(28) + MACRO.map((k) => k.padStart(13)).join('') + '  esito');
let fuori = 0;
for (const v of valori) {
  const nuovo = !ESISTENTI.includes(v.id);
  const sballati = MACRO.filter((k) => v[k] < intervallo[k].min || v[k] > intervallo[k].max);
  const esito = !nuovo ? 'riferimento' : sballati.length ? `FUORI: ${sballati.join(', ')}` : 'OK';
  if (nuovo && sballati.length) fuori++;
  console.log(v.id.padEnd(28) + MACRO.map((k) => String(v[k]).padStart(13)).join('') + '  ' + esito);
}
console.log('\nIntervallo di riferimento (min–max dei 6 dolci esistenti, ±10 %):');
for (const k of MACRO) console.log(`  ${k.padEnd(13)} ${intervallo[k].min.toFixed(1)} – ${intervallo[k].max.toFixed(1)}`);

if (fuori) {
  console.error(`\n${fuori} dolci fuori intervallo.`);
  process.exit(1);
}
