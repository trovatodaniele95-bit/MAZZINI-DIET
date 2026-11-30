// Caricamento del catalogo (SPEC §4.1, §5.12). Le funzioni sono pure salvo caricaCatalogo, che riceve `fetchFn`.
import { unisciAlimentiUtente } from './alimenti-utente.js';

export const FILE_RICETTE = ['ricette/menu.json', 'ricette/primi.json', 'ricette/legumi.json', 'ricette/secondi.json', 'ricette/veloci.json'];

/** Base con le ricette modificate sostituite per id, senza le nascoste, più le aggiunte. */
export function unisciRicetteUtente(base, ru = { aggiunte: [], modificate: {}, nascoste: [] }) {
  const modificate = ru?.modificate ?? {};
  const nascoste = new Set(ru?.nascoste ?? []);
  const risultato = base.filter((r) => !nascoste.has(r.id)).map((r) => modificate[r.id] ?? r);
  for (const r of ru?.aggiunte ?? []) if (!nascoste.has(r.id)) risultato.push(r);
  return risultato;
}

/** `ricette` è l'elenco di base (senza ricette utente). `alimentiUtente` (facoltativo) si aggiunge agli alimenti. */
export function creaCatalogo({ alimenti, reparti, piano, menu, ricette }, ricetteUtente, alimentiUtente) {
  return {
    alimenti: new Map(unisciAlimentiUtente(alimenti, alimentiUtente).map((a) => [a.id, a])),
    reparti: [...reparti].sort((a, b) => a.ordine - b.ordine),
    piano,
    menu,
    ricette: new Map(unisciRicetteUtente(ricette ?? [], ricetteUtente).map((r) => [r.id, r])),
  };
}

/**
 * Carica i JSON di app/dati/. Obbligatori: alimenti, reparti, piano, menu (altrimenti errore "Dati mancanti").
 * Ogni file di FILE_RICETTE mancante (404) → elenco vuoto.
 * Il catalogo ha in più la proprietà non enumerabile `grezzo` (dati senza ricette utente) per ricostruirlo.
 */
export async function caricaCatalogo({ fetchFn = globalThis.fetch?.bind(globalThis), base = new URL('../dati/', import.meta.url), ricetteUtente, alimentiUtente } = {}) {
  const url = (nome) => new URL(nome, base).href;
  async function leggiJSON(nome, obbligatorio) {
    let risposta;
    try {
      risposta = await fetchFn(url(nome));
    } catch (e) {
      if (obbligatorio) throw new Error(`Dati mancanti: ${nome}`, { cause: e });
      return [];
    }
    if (!risposta.ok) {
      if (obbligatorio) throw new Error(`Dati mancanti: ${nome} (${risposta.status})`);
      if (risposta.status === 404) return [];
      throw new Error(`Errore nel caricamento di ${nome} (${risposta.status})`);
    }
    return risposta.json();
  }
  const [alimenti, reparti, piano, menu] = await Promise.all(
    ['alimenti.json', 'reparti.json', 'piano.json', 'menu.json'].map((n) => leggiJSON(n, true)),
  );
  const elenchi = await Promise.all(FILE_RICETTE.map((n) => leggiJSON(n, false)));
  const grezzo = { alimenti, reparti, piano, menu, ricette: elenchi.flat() };
  const catalogo = creaCatalogo(grezzo, ricetteUtente, alimentiUtente);
  Object.defineProperty(catalogo, 'grezzo', { value: grezzo, enumerable: false });
  return catalogo;
}
