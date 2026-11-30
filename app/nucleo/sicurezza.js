// Resilienza dei dati (F22): sentinella di installazione, rilevamento di una cancellazione dei dati del sito e copia
// di sicurezza rotante di diario e misure in IndexedDB (separata da localStorage: protegge dalla corruzione di una chiave,
// non dall'eliminazione dell'app). Logica pura + un deposito iniettabile (IndexedDB nel browser, memoria nei test).

const COPIE_MASSIME = 2;

/** Deposito chiave → valore in memoria (test e ripiego quando IndexedDB non c'è). */
export function depositoMemoria() {
  const mappa = new Map();
  return {
    async get(k) { return mappa.has(k) ? structuredClone(mappa.get(k)) : null; },
    async set(k, v) { mappa.set(k, structuredClone(v)); },
  };
}

/** Deposito su IndexedDB. Ogni errore (modalità privata, spazio) dà null / ignora: la sicurezza è un extra. */
export function depositoIDB(nomeDb = 'mazzini-diet-sicurezza', idb = globalThis.indexedDB) {
  if (!idb) return depositoMemoria();
  const apri = () => new Promise((risolvi, rifiuta) => {
    const r = idb.open(nomeDb, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => risolvi(r.result);
    r.onerror = () => rifiuta(r.error);
  });
  const richiesta = (db, modo, fn) => new Promise((risolvi, rifiuta) => {
    const t = db.transaction('kv', modo);
    const r = fn(t.objectStore('kv'));
    t.oncomplete = () => risolvi(r?.result ?? null);
    t.onerror = () => rifiuta(t.error);
    t.onabort = () => rifiuta(t.error);
  });
  return {
    async get(k) { try { const db = await apri(); try { return await richiesta(db, 'readonly', (s) => s.get(k)); } finally { db.close(); } } catch { return null; } },
    async set(k, v) { try { const db = await apri(); try { await richiesta(db, 'readwrite', (s) => s.put(v, k)); } finally { db.close(); } } catch { /* ignora */ } },
  };
}

/**
 * Confronta la sentinella nello store con quella nel deposito. Pura.
 * - 'nuova': nessuna traccia ovunque (primo avvio).
 * - 'ok': la sentinella locale c'è.
 * - 'perdita': manca in locale ma il deposito sapeva di avere dati → il dispositivo ha cancellato i dati del sito.
 * - 'reinstallata': manca in locale, il deposito esiste ma senza dati → niente da segnalare.
 */
export function valutaSentinella({ locale, copia }) {
  if (locale) return 'ok';
  if (!copia) return 'nuova';
  return copia.haDati ? 'perdita' : 'reinstallata';
}

const haDatiNelloStore = (store) => store.chiaviDati().some((k) => !['impostazioni', 'ultimoBackup'].includes(k));

/**
 * All'avvio: aggiorna la sentinella (solo se cambia qualcosa) e rileva la perdita dei dati.
 * → { stato, perditaRilevata, copie }
 * La perdita resta segnalata (`_installazione.perditaRilevata`) finché l'utente non la chiude o non importa dati.
 */
export async function avviaSicurezza(store, deposito, { oggi, nuovoId = () => Math.random().toString(36).slice(2, 12) } = {}) {
  const locale = store.leggi('_installazione', null);
  const copia = await deposito.get('sentinella');
  const stato = valutaSentinella({ locale, copia });
  const haDati = haDatiNelloStore(store);
  let corrente = locale;
  if (stato !== 'ok') {
    corrente = { id: nuovoId(), creatoIl: oggi, perditaRilevata: stato === 'perdita' ? { dataCopia: copia.aggiornatoIl ?? null } : false };
    store.scrivi('_installazione', corrente);
  }
  const daScrivere = { id: corrente.id, creatoIl: corrente.creatoIl, haDati, aggiornatoIl: oggi };
  if (!copia || copia.id !== daScrivere.id || copia.haDati !== daScrivere.haDati) await deposito.set('sentinella', daScrivere);
  const perdita = corrente.perditaRilevata || false;
  return { stato, perditaRilevata: perdita, copie: perdita ? await deposito.get('copie') : null };
}

/** Da chiamare alla prima scrittura di dati in una sessione: la sentinella nel deposito ricorda che ci sono dati. */
export async function segnaDati(store, deposito) {
  const locale = store.leggi('_installazione', null);
  const copia = await deposito.get('sentinella');
  if (locale && copia && !copia.haDati) await deposito.set('sentinella', { ...copia, haDati: true });
}

/** Chiude l'avviso di perdita dati. */
export function chiudiPerdita(store) {
  const s = store.leggi('_installazione', null);
  if (s) store.scrivi('_installazione', { ...s, perditaRilevata: false });
}

/**
 * Una volta al giorno (e solo se diario o misure sono cambiati) salva una copia rotante (ultime 2) in IndexedDB.
 * → true se ha scritto.
 */
export async function copiaGiornaliera(store, deposito, oggi) {
  const diario = store.leggi('diario', null);
  const misure = store.leggi('misure', null);
  if (!diario && !misure) return false;
  const copie = (await deposito.get('copie')) ?? [];
  const ultima = copie[copie.length - 1];
  if (ultima?.data === oggi) return false;
  if (ultima && JSON.stringify(ultima.diario) === JSON.stringify(diario) && JSON.stringify(ultima.misure) === JSON.stringify(misure)) return false;
  await deposito.set('copie', [...copie, { data: oggi, diario, misure }].slice(-COPIE_MASSIME));
  return true;
}

/** Ripristina diario e misure dall'ultima copia interna. → { data, giorniDiario, misure } oppure null. */
export function ripristinaCopia(store, copie) {
  const c = copie?.[copie.length - 1];
  if (!c) return null;
  if (c.diario) store.scrivi('diario', c.diario);
  if (c.misure) store.scrivi('misure', c.misure);
  return { data: c.data, giorniDiario: Object.keys(c.diario ?? {}).length, misure: Object.keys(c.misure?.giorni ?? {}).length };
}

/** Stima dello spazio: dati dell'app e quota del sito (se il browser la dà). */
export async function stimaSpazio(store, storage = globalThis.navigator?.storage) {
  let quota = null;
  let usato = null;
  try { const e = await storage?.estimate?.(); quota = e?.quota ?? null; usato = e?.usage ?? null; } catch { /* facoltativo */ }
  return { datiByte: store.byteUsati(), usato, quota };
}
