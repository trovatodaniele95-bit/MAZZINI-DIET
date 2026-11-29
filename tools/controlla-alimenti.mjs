#!/usr/bin/env node
// Controllo del database alimenti (SPEC §9 T1). Uso: node tools/controlla-alimenti.mjs
// Esce con 0 se tutto è corretto, con 1 se ci sono errori.
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const RADICE = new URL('../app/dati/', import.meta.url);
const leggi = (p) => JSON.parse(readFileSync(new URL(p, RADICE), 'utf8'));

const CATEGORIE = ['A', 'B', 'C', 'D', 'E', 'X'];
const GRUPPI_B = ['carne-bianca', 'carne-rossa', 'pesce-magro', 'pesce-grasso', 'pesce-scatola', 'uova', 'latticini', 'vegetale', 'legumi'];
const FONTI = ['CREA', 'etichetta', 'generico'];
const NUTRIENTI = ['kcal', 'proteine', 'carboidrati', 'grassi', 'fibre'];
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// Elenco obbligatorio di SPEC §4.2: id -> [reparto, categoria]
const OBBLIGATORI = {
  A: 'pasta-semola pasta-integrale pasta-uovo gnocchi-patate riso-bianco riso-basmati riso-integrale farro orzo-perlato bulgur couscous quinoa polenta-farina fiocchi-avena pane-integrale pane-comune gallette-riso gallette-mais patate patate-dolci',
  B: 'petto-pollo fesa-tacchino coscia-pollo macinato-tacchino manzo-magro vitello macinato-manzo-5 lonza-maiale bresaola merluzzo nasello sogliola platessa orata branzino pesce-spada tonno-fresco gamberi calamari seppie polpo alici sardine salmone sgombro tonno-naturale sgombro-naturale salmone-affumicato uovo albume mozzarella-light fiocchi-latte ricotta-light tofu tempeh edamame lenticchie-scatola ceci-scatola borlotti-scatola cannellini-scatola piselli',
  C: 'zucchine broccoli cavolfiore cavolo-nero cavolini-bruxelles verza cime-rapa carciofi finocchi cicoria spinaci bietole radicchio carote zucca funghi-champignon lattuga rucola peperoni melanzane fagiolini pomodori pomodorini cetrioli cavolo-rosso cipolla sedano verdure-miste soffritto passata-pomodoro',
  D: 'olio-evo avocado noci mandorle nocciole semi-zucca semi-girasole semi-sesamo burro-arachidi parmigiano grana-padano pesto',
  E: 'mela pera arancia mandarini kiwi-verde kiwi-giallo banana cachi uva ananas fragole frutti-di-bosco melagrana mirtilli',
  X: 'muesli-cameo-high-protein alpro-mandorla-senza-zuccheri watt-whey-90-fiordilatte creatina cacao-amaro pasta-nocciola miele savoiardo cioccolato-fondente-85 caffe-espresso yogurt-greco-0 skyr budino-proteico sottiletta-light zucchero sale pepe peperoncino origano rosmarino curcuma zenzero curry paprika cannella basilico prezzemolo aceto salsa-soia capperi aglio limone pangrattato pizza-margherita',
};
const BASE_TRUE = 'sale pepe peperoncino origano rosmarino curcuma zenzero curry paprika cannella basilico prezzemolo aceto olio-evo'.split(' ');
const BASE_FALSE = 'zucchero salsa-soia capperi'.split(' ');
const SENZA_D = 'salmone sgombro sgombro-naturale salmone-affumicato uovo mozzarella-light fiocchi-latte ricotta-light tofu tempeh edamame'.split(' ');
const FILE_RICETTE = ['menu', 'primi', 'legumi', 'secondi', 'veloci'];

const errori = [];
const err = (m) => errori.push(m);

const alimenti = leggi('alimenti.json');
const reparti = leggi('reparti.json');
const piano = leggi('piano.json');
const menu = leggi('menu.json');
const idReparti = new Set(reparti.map((r) => r.id));
const perId = new Map();

if (!Array.isArray(alimenti)) err('alimenti.json non è un array');
if (alimenti.length < 140 || alimenti.length > 175) err(`numero di alimenti ${alimenti.length}: deve essere tra 140 e 175`);

const nonVuota = (s) => typeof s === 'string' && s.trim() !== '';
const numeroValido = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0;

for (const a of alimenti) {
  const c = `[${a?.id}]`;
  if (!a || typeof a !== 'object') { err('voce non valida'); continue; }
  if (!nonVuota(a.id) || !KEBAB.test(a.id)) err(`${c} id non valido (kebab-case ASCII)`);
  if (perId.has(a.id)) err(`${c} id duplicato`);
  perId.set(a.id, a);
  if (!nonVuota(a.nome)) err(`${c} nome mancante`);
  if (!idReparti.has(a.reparto)) err(`${c} reparto sconosciuto: ${a.reparto}`);
  if (!CATEGORIE.includes(a.categoria)) err(`${c} categoria non valida: ${a.categoria}`);
  if (!a.per100 || typeof a.per100 !== 'object') { err(`${c} per100 mancante`); continue; }
  for (const k of NUTRIENTI) if (!numeroValido(a.per100[k])) err(`${c} per100.${k} non è un numero >= 0`);
  for (const k of Object.keys(a.per100)) if (!NUTRIENTI.includes(k)) err(`${c} per100.${k} non previsto`);
  if (a.categoria === 'B') {
    if (!GRUPPI_B.includes(a.gruppoB)) err(`${c} gruppoB mancante o non valido (categoria B)`);
  } else if (a.gruppoB !== null) err(`${c} gruppoB deve essere null se la categoria non è B`);
  if (typeof a.senzaD !== 'boolean') err(`${c} senzaD non è booleano`);
  if (a.unita !== null) {
    if (!a.unita || !nonVuota(a.unita.nome) || !nonVuota(a.unita.plurale) || !(a.unita.grammi > 0)) err(`${c} unita non valida`);
  }
  if (a.confezione !== null) {
    if (!a.confezione || !(a.confezione.grammi > 0) || !nonVuota(a.confezione.nome)) err(`${c} confezione non valida`);
  }
  for (const k of ['ml', 'base']) if (typeof a[k] !== 'boolean') err(`${c} ${k} non è booleano`);
  if (!Array.isArray(a.tag) || a.tag.some((t) => typeof t !== 'string' || t !== t.toLowerCase())) err(`${c} tag non validi (array di stringhe minuscole)`);
  if (!FONTI.includes(a.fonte)) err(`${c} fonte non valida: ${a.fonte}`);
  if (typeof a.nota !== 'string') err(`${c} nota non è una stringa`);

  const p = a.per100;
  if (NUTRIENTI.every((k) => numeroValido(p[k]))) {
    const somma = p.proteine + p.carboidrati + p.grassi + p.fibre;
    if (somma > 105) err(`${c} P+C+G+fibre = ${somma.toFixed(1)} g > 105 g`);
    const giustificato = typeof a.nota === 'string' && a.nota.startsWith('energia:');
    const stima = 4 * p.proteine + 4 * p.carboidrati + 9 * p.grassi + 2 * p.fibre;
    const soglia = Math.max(20, 0.15 * p.kcal);
    if (!giustificato && Math.abs(p.kcal - stima) > soglia) {
      err(`${c} energia incoerente: kcal ${p.kcal}, stima ${stima.toFixed(0)} (soglia ${soglia.toFixed(0)}); aggiungere una nota che inizia con "energia:" se voluto`);
    }
  }
}

// Elenco obbligatorio, reparti/categorie/flag fissati dalla specifica
for (const [cat, ids] of Object.entries(OBBLIGATORI)) {
  for (const id of ids.split(' ')) {
    const a = perId.get(id);
    if (!a) { err(`[${id}] manca (elenco obbligatorio)`); continue; }
    if (a.categoria !== cat) err(`[${id}] categoria ${a.categoria}, attesa ${cat}`);
  }
}
for (const id of BASE_TRUE) if (perId.has(id) && perId.get(id).base !== true) err(`[${id}] base deve essere true`);
for (const id of BASE_FALSE) if (perId.has(id) && perId.get(id).base !== false) err(`[${id}] base deve essere false`);
for (const [id, a] of perId) {
  if (a.categoria === 'B') {
    const atteso = SENZA_D.includes(id);
    if (a.senzaD !== atteso && OBBLIGATORI.B.split(' ').includes(id)) err(`[${id}] senzaD deve essere ${atteso}`);
  }
}
const marca = {
  'muesli-cameo-high-protein': [420, 30, 25, 19, 14],
  'alpro-mandorla-senza-zuccheri': [13, 0.5, 0, 1.1, 0],
  'watt-whey-90-fiordilatte': [376.67, 92, 1.67, 1.67, 0],
};
for (const [id, v] of Object.entries(marca)) {
  const a = perId.get(id);
  if (a && NUTRIENTI.some((k, i) => a.per100[k] !== v[i])) err(`[${id}] valori diversi da SPEC §4.2`);
  if (a && a.fonte !== 'etichetta') err(`[${id}] fonte deve essere "etichetta"`);
}
if (perId.get('alpro-mandorla-senza-zuccheri')?.ml !== true) err('[alpro-mandorla-senza-zuccheri] ml deve essere true');
const pizza = perId.get('pizza-margherita');
if (pizza && pizza.unita && pizza.unita.grammi !== Math.round(90000 / pizza.per100.kcal)) err('[pizza-margherita] unita.grammi deve valere arrotonda(90000 / kcal per 100 g)');

// Riferimenti da piano.json
const riferiti = (dove, id) => { if (!perId.has(id)) err(`${dove}: alimento sconosciuto "${id}"`); };
for (const [slot, f] of Object.entries(piano.pastiFissi)) for (const v of [...f.voci, ...(f.vociON || [])]) riferiti(`piano.pastiFissi.${slot}`, v.alimentoId);
for (const d of piano.dolci) for (const v of d.voci) riferiti(`piano.dolci.${d.id}`, v.alimentoId);
for (const t of ['A', 'B', 'D', 'E']) for (const r of piano.tabelle[t]) {
  riferiti(`piano.tabelle.${t}`, r.alimentoId);
  for (const x of r.extra || []) riferiti(`piano.tabelle.${t}`, x.alimentoId);
}
for (const m of piano.tabelle.C.massimi) riferiti('piano.tabelle.C', m.alimentoId);
for (const k of ['paneCenaON', 'parmigianoPrimo']) riferiti(`piano.regole.${k}`, piano.regole[k].alimentoId);
const AIDS = new Set(piano.tabelle.A.map((r) => r.alimentoId));
for (const [id, a] of perId) if (a.categoria === 'A' && !AIDS.has(id)) err(`[${id}] categoria A senza riga in piano.tabelle.A`);
for (const r of piano.tabelle.B) {
  const a = perId.get(r.alimentoId);
  if (a && a.categoria !== 'B') err(`piano.tabelle.B: ${r.alimentoId} non è di categoria B`);
}

// Riferimenti dalle ricette presenti
const idRicette = new Set();
const cartellaRicette = new URL('ricette/', RADICE);
if (existsSync(cartellaRicette)) {
  for (const f of readdirSync(cartellaRicette).filter((n) => n.endsWith('.json'))) {
    const lista = leggi('ricette/' + f);
    for (const r of lista) {
      idRicette.add(r.id);
      for (const i of r.ingredienti || []) riferiti(`ricette/${f} (${r.id})`, i.alimentoId);
    }
  }
}
for (const g of menu.giorni) for (const id of [...g.pranzo, ...g.cena]) if (!idRicette.has(id)) err(`menu.json: ricetta sconosciuta "${id}"`);
for (const id of [menu.pizza.pranzo, menu.pizza.cena]) if (!idRicette.has(id)) err(`menu.json: ricetta sconosciuta "${id}"`);

if (errori.length) {
  console.error(`controlla-alimenti: ${errori.length} errori`);
  for (const e of errori) console.error(' - ' + e);
  process.exit(1);
}
console.log(`controlla-alimenti: OK (${alimenti.length} alimenti, ${idRicette.size} ricette citate controllate)`);
