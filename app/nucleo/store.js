// Store dei dati personali sul dispositivo (SPEC §5.11). Il backend è iniettabile (localStorage o memoria per i test).

export const CHIAVI = ['profilo', 'impostazioni', 'diario', 'misure', 'persone', 'spesa', 'dispensa', 'ricette-utente', 'salute-log'];

/** Backend in memoria con la stessa interfaccia di localStorage (per i test). */
export function backendMemoria() {
  const mappa = new Map();
  return {
    getItem: (k) => (mappa.has(k) ? mappa.get(k) : null),
    setItem: (k, v) => { mappa.set(k, String(v)); },
    removeItem: (k) => { mappa.delete(k); },
    key: (i) => [...mappa.keys()][i] ?? null,
    get length() { return mappa.size; },
    clear: () => mappa.clear(),
  };
}

const clona = (v) => (v === undefined ? v : structuredClone(v));

export function creaStore({ backend = globalThis.localStorage, prefisso = 'md1:' } = {}) {
  const ascoltatori = new Map(); // chiave | '*' → Set<callback>

  function avvisa(chiave, valore) {
    for (const k of [chiave, '*']) {
      for (const cb of [...(ascoltatori.get(k) ?? [])]) {
        try { cb(clona(valore), chiave); } catch (e) { console.error(e); }
      }
    }
  }

  function leggi(chiave, predefinito) {
    let grezzo = null;
    try { grezzo = backend.getItem(prefisso + chiave); } catch { grezzo = null; }
    if (grezzo !== null && grezzo !== undefined) {
      try { return JSON.parse(grezzo); } catch { /* dato corrotto: si usa il predefinito */ }
    }
    return clona(predefinito);
  }

  function scrivi(chiave, valore) {
    try {
      backend.setItem(prefisso + chiave, JSON.stringify(valore));
    } catch (e) {
      throw new Error('Spazio esaurito: non riesco a salvare i dati su questo dispositivo. Esporta un backup e libera spazio.', { cause: e });
    }
    avvisa(chiave, valore);
  }

  function aggiorna(chiave, fn, predefinito) {
    const v = fn(leggi(chiave, predefinito));
    scrivi(chiave, v);
    return v;
  }

  function rimuovi(chiave) {
    backend.removeItem(prefisso + chiave);
    avvisa(chiave, undefined);
  }

  function chiavi() {
    const out = [];
    for (let i = 0; i < backend.length; i++) {
      const k = backend.key(i);
      if (k && k.startsWith(prefisso)) out.push(k.slice(prefisso.length));
    }
    return out;
  }

  function ascolta(chiave, callback) {
    if (!ascoltatori.has(chiave)) ascoltatori.set(chiave, new Set());
    ascoltatori.get(chiave).add(callback);
    return () => ascoltatori.get(chiave)?.delete(callback);
  }

  function esporta(ora = new Date()) {
    const presenti = chiavi();
    const dati = {};
    for (const k of CHIAVI) if (presenti.includes(k)) dati[k] = leggi(k);
    return { formato: 'mazzini-diet-backup', versione: 1, esportatoIl: ora.toISOString(), dati };
  }

  function importa(backup) {
    if (!backup || typeof backup !== 'object' || backup.formato !== 'mazzini-diet-backup') {
      throw new Error('Il file non è un backup di Mazzini Diet.');
    }
    if (backup.versione !== 1) throw new Error(`Versione del backup non supportata: ${backup.versione}.`);
    if (!backup.dati || typeof backup.dati !== 'object') throw new Error('Il backup non contiene dati.');
    const importate = CHIAVI.filter((k) => Object.hasOwn(backup.dati, k));
    for (const k of importate) scrivi(k, backup.dati[k]);
    return { chiavi: importate };
  }

  return { leggi, scrivi, aggiorna, rimuovi, chiavi, ascolta, esporta, importa };
}
