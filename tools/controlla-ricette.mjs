#!/usr/bin/env node
// Controllo delle ricette (SPEC §9 T1).
// Uso: node tools/controlla-ricette.mjs [file...] [--rigoroso] [--json]
//   senza file: tutti i file di ricette presenti in app/dati/ricette/
//   --rigoroso: le ricette fuori misura (non della categoria "menu") fanno uscire con 1
//   --json:     uscita leggibile da programma
import { readFileSync, existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { calcolaVoci, sommaNutrienti, arrotondaNutrienti } from '../app/nutrizione/calcolo.js';
import { vociPasto } from '../app/nutrizione/pasti.js';

const DATI = new URL('../app/dati/', import.meta.url);
const FILE_RICETTE = ['menu', 'primi', 'legumi', 'secondi', 'veloci'];
const RUOLI = ['A', 'B', 'C', 'D', 'extra'];
const CUCINE = ['italiana', 'mediterranea', 'greca', 'mediorientale', 'asiatica', 'indiana', 'messicana', 'altra'];
const TAG = new Set([
  'carne-bianca', 'carne-rossa', 'pesce-magro', 'pesce-grasso', 'pesce-scatola', 'uova', 'latticini', 'vegetale', 'legumi',
  'pasta', 'riso', 'cereali', 'pane', 'patate', 'gnocchi',
  'veloce', 'forno', 'padella', 'griglia', 'umido', 'zuppa', 'insalata', 'piatto-freddo', 'da-portare', 'piccante',
  'inverno', 'estate',
]);
const PASTI = ['pranzo', 'cena'];
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const args = process.argv.slice(2);
const rigoroso = args.includes('--rigoroso');
const comeJson = args.includes('--json');
const fileArg = args.filter((a) => !a.startsWith('--'));

const leggi = (u) => JSON.parse(readFileSync(u, 'utf8'));
const alimenti = new Map(leggi(new URL('alimenti.json', DATI)).map((a) => [a.id, a]));
const piano = leggi(new URL('piano.json', DATI));
const catalogoBase = { alimenti, piano, ricette: new Map() };
const righeA = new Set(piano.tabelle.A.map((r) => r.alimentoId));

const percorsi = fileArg.length
  ? fileArg.map((f) => resolve(f))
  : FILE_RICETTE.map((n) => new URL(`ricette/${n}.json`, DATI).pathname).filter((p) => existsSync(p));

const errori = []; // {ricetta, messaggio}
const ricetteOut = [];
const fuoriMisura = [];
const conteggioItaliane = [];
const idVisti = new Map();
const nomiVisti = new Map();

function contaFrasi(testo) {
  const t = String(testo || '').trim();
  if (!t || !/[.!?]$/.test(t)) return 0;
  return t.split(/(?<=[.!?])\s+/).filter((f) => f.trim()).length;
}

for (const percorso of percorsi) {
  const file = basename(percorso, '.json');
  const lista = leggi(percorso);
  if (!Array.isArray(lista)) { errori.push({ ricetta: file, messaggio: 'il file non è un array' }); continue; }
  let italiane = 0;
  for (const r of lista) {
    const id = r.id;
    const e = (m) => errori.push({ ricetta: id, messaggio: m });
    if (typeof id !== 'string' || !KEBAB.test(id)) e('id non valido (kebab-case ASCII)');
    if (idVisti.has(id)) e(`id duplicato (anche in ${idVisti.get(id)})`); else idVisti.set(id, file);
    if (nomiVisti.has(r.nome)) e(`nome duplicato "${r.nome}" (anche in ${nomiVisti.get(r.nome)})`); else nomiVisti.set(r.nome, id);
    if (typeof r.nome !== 'string' || !r.nome.trim()) e('nome mancante');
    if (r.categoria !== file) e(`categoria "${r.categoria}" diversa dal file "${file}"`);
    if (!Array.isArray(r.pasti) || r.pasti.length === 0 || r.pasti.some((p) => !PASTI.includes(p))) e('pasti vuoto o non valido');
    if (!CUCINE.includes(r.cucina)) e(`cucina non valida: ${r.cucina}`);
    if (r.cucina === 'italiana') italiane++;
    if (!Array.isArray(r.tag) || r.tag.length < 2) e('servono almeno 2 tag');
    for (const t of r.tag || []) if (!TAG.has(t)) e(`tag fuori vocabolario: ${t}`);
    if (!Number.isInteger(r.tempoMin) || r.tempoMin <= 0) e('tempoMin non valido');
    if (!['piano', 'generata', 'utente'].includes(r.fonte)) e(`fonte non valida: ${r.fonte}`);
    const frasi = contaFrasi(r.procedimento);
    if (frasi < 2 || frasi > 4) e(`procedimento di ${frasi} frasi (devono essere 2-4, ognuna chiusa da . ! ?)`);
    const ingredienti = Array.isArray(r.ingredienti) ? r.ingredienti : [];
    if (!ingredienti.length) e('nessun ingrediente');
    let haB = false;
    let tuttiValidi = true;
    for (const i of ingredienti) {
      if (!alimenti.has(i.alimentoId)) { e(`alimento sconosciuto: ${i.alimentoId}`); tuttiValidi = false; continue; }
      if (!RUOLI.includes(i.ruolo)) { e(`ruolo non valido: ${i.ruolo} (${i.alimentoId})`); tuttiValidi = false; }
      if (i.ruolo === 'A' && !i.qb && !righeA.has(i.alimentoId)) e(`ruolo A su ${i.alimentoId}, che non ha riga in tabelle.A`);
      if (i.ruolo === 'B') haB = true;
      if (!i.qb && !(i.grammi > 0)) e(`grammi 0 senza qb (${i.alimentoId})`);
      if (!(i.grammi >= 0)) { e(`grammi non validi (${i.alimentoId})`); tuttiValidi = false; }
    }
    const soloPizza = r.categoria === 'menu' && ingredienti.length === 1 && ingredienti[0].alimentoId === 'pizza-margherita';
    if (!haB && !soloPizza) e('nessun ingrediente con ruolo B');

    if (!tuttiValidi) continue;
    // macro OFF
    const pasto = (r.pasti || ['pranzo'])[0];
    let tot;
    try {
      const voci = calcolaVoci(alimenti, vociPasto({ ...catalogoBase, ricette: new Map([[id, r]]) }, id, { tipo: 'OFF', pasto }));
      tot = arrotondaNutrienti(sommaNutrienti(voci.map((v) => v.nutrienti)));
    } catch (err) { e(err.message); continue; }
    const cause = [];
    if (tot.kcal < 550) cause.push(`kcal ${tot.kcal} < 550`);
    if (tot.kcal > 700) cause.push(`kcal ${tot.kcal} > 700`);
    if (tot.proteine < 30) cause.push(`proteine ${tot.proteine} g < 30 g`);
    const esito = cause.length ? 'fuori misura' : 'ok';
    if (cause.length) fuoriMisura.push({ id, categoria: r.categoria, cause });
    ricetteOut.push({ id, categoria: r.categoria, kcal: tot.kcal, proteine: tot.proteine, carboidrati: tot.carboidrati, grassi: tot.grassi, fibre: tot.fibre, esito, cause });
  }
  conteggioItaliane.push({ file, totale: lista.length, italiane });
}

const avvisi = [];
for (const c of conteggioItaliane) {
  if (c.file !== 'menu' && c.totale > 0 && c.italiane * 30 < 20 * c.totale) {
    avvisi.push(`${c.file}: solo ${c.italiane} ricette italiane su ${c.totale} (attese almeno 20 su 30)`);
  }
}
const fuoriMisuraBloccanti = fuoriMisura.filter((f) => f.categoria !== 'menu');
const fallisce = errori.length > 0 || (rigoroso && fuoriMisuraBloccanti.length > 0);

if (comeJson) {
  console.log(JSON.stringify({ ricette: ricetteOut, errori, fuoriMisura, avvisi, italiane: conteggioItaliane, esito: fallisce ? 1 : 0 }, null, 1));
} else {
  const pad = (s, n) => String(s).padEnd(n);
  for (const r of ricetteOut) {
    console.log(`${pad(r.id, 40)} ${String(r.kcal).padStart(4)} kcal  P ${String(r.proteine).padStart(5)}  C ${String(r.carboidrati).padStart(5)}  G ${String(r.grassi).padStart(5)}  F ${String(r.fibre).padStart(5)}  ${r.esito}${r.cause.length ? ' (' + r.cause.join('; ') + ')' : ''}`);
  }
  console.log('');
  for (const c of conteggioItaliane) console.log(`${c.file}: ${c.totale} ricette, ${c.italiane} italiane`);
  for (const a of avvisi) console.log('AVVISO: ' + a);
  if (fuoriMisura.length) {
    console.log(`\nRicette fuori misura (550-700 kcal, proteine >= 30 g): ${fuoriMisura.length}${rigoroso ? '' : ' (informativo; bloccante solo con --rigoroso, mai per la categoria menu)'}`);
    for (const f of fuoriMisura) console.log(`  - ${f.id}: ${f.cause.join('; ')}`);
  }
  if (errori.length) {
    console.error(`\n${errori.length} errori`);
    for (const x of errori) console.error(`  - [${x.ricetta}] ${x.messaggio}`);
  } else {
    console.log(`\ncontrolla-ricette: ${ricetteOut.length} ricette, nessun errore strutturale`);
  }
}
process.exit(fallisce ? 1 : 0);
