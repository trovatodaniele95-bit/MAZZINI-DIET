// Riscrive la sezione <elenco-precache> di app/sw.js con tutti i file di app/ e una versione calcolata.
// Uso: node tools/genera-precache.mjs            (scrive)
//      node tools/genera-precache.mjs --check    (esce con 1 se la sezione non è aggiornata)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const APP = fileURLToPath(new URL('../app/', import.meta.url));
const INIZIO = '// <elenco-precache>';
const FINE = '// </elenco-precache>';

/** Percorsi (relativi ad app/, con '/') di tutti i file da precache, ordinati. */
export function elencaFile(radice = APP) {
  const out = [];
  (function visita(dir) {
    for (const voce of readdirSync(dir, { withFileTypes: true })) {
      if (voce.name.startsWith('.')) continue;
      const completo = path.join(dir, voce.name);
      if (voce.isDirectory()) { visita(completo); continue; }
      const rel = path.relative(radice, completo).split(path.sep).join('/');
      if (rel === 'sw.js' || rel.endsWith('.md')) continue;
      out.push(rel);
    }
  })(radice);
  return out.sort();
}

/** 'v-' + primi 10 caratteri dello SHA-256 di (percorso + contenuto) di tutti i file. */
export function calcolaVersione(files, radice = APP) {
  const h = createHash('sha256');
  for (const f of files) {
    h.update(f);
    h.update(readFileSync(path.join(radice, f)));
  }
  return 'v-' + h.digest('hex').slice(0, 10);
}

export function costruisciSezione(radice = APP) {
  const files = elencaFile(radice);
  const versione = calcolaVersione(files, radice);
  const voci = ['./', ...files.map((f) => './' + f)];
  return [
    `${INIZIO} generato da tools/genera-precache.mjs: non modificare a mano`,
    `const VERSIONE = '${versione}';`,
    'const ELENCO = [',
    ...voci.map((v) => `  '${v}',`),
    '];',
    FINE,
  ].join('\n');
}

/** Sostituisce la sezione delimitata in `testo`. */
export function applicaSezione(testo, sezione) {
  const a = testo.indexOf(INIZIO);
  const b = testo.indexOf(FINE);
  if (a < 0 || b < 0 || b < a) throw new Error('Sezione <elenco-precache> non trovata in sw.js');
  return testo.slice(0, a) + sezione + testo.slice(b + FINE.length);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const fileSw = path.join(APP, 'sw.js');
  const attuale = readFileSync(fileSw, 'utf8');
  const nuovo = applicaSezione(attuale, costruisciSezione());
  if (process.argv.includes('--check')) {
    if (nuovo !== attuale) {
      console.error('app/sw.js non è aggiornato: esegui `node tools/genera-precache.mjs`.');
      process.exit(1);
    }
    console.log('app/sw.js è aggiornato.');
  } else {
    if (nuovo !== attuale) writeFileSync(fileSw, nuovo);
    console.log(nuovo !== attuale ? 'app/sw.js aggiornato.' : 'app/sw.js era già aggiornato.');
  }
}
