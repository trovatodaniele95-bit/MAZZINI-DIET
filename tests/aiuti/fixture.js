// Aiuti per i test (Tappa 0). Carica i dati di prova di tests/fixtures/ e costruisce
// un catalogo con la stessa forma di quello dell'app (SPEC.md, sezione 4.1 "Catalogo").
// Le tappe possono importare questo file nei propri test; non devono modificarlo.
import { readFileSync } from 'node:fs';

const DIR = new URL('../fixtures/', import.meta.url);

/** Legge un file JSON di tests/fixtures/. */
export function leggiFixture(nome) {
  return JSON.parse(readFileSync(new URL(nome, DIR), 'utf8'));
}

/** Legge un file di tests/fixtures/ come testo (es. salute-prova.json per l'import). */
export function testoFixture(nome) {
  return readFileSync(new URL(nome, DIR), 'utf8');
}

/** Catalogo di prova: { alimenti: Map, ricette: Map, piano, menu, reparti }. Ogni chiamata restituisce copie nuove. */
export function catalogoProva() {
  return {
    alimenti: new Map(leggiFixture('alimenti-prova.json').map((a) => [a.id, a])),
    ricette: new Map(leggiFixture('ricette-prova.json').map((r) => [r.id, r])),
    piano: leggiFixture('piano-prova.json'),
    menu: leggiFixture('menu-prova.json'),
    reparti: leggiFixture('reparti-prova.json'),
  };
}

/** Risultati attesi dei casi di prova (SPEC.md, sezione 10), calcolati da calcola-attesi.mjs. */
export function attesi() {
  return leggiFixture('attesi.json').casi;
}
