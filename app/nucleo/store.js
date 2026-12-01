// Store dei dati personali sul dispositivo (SPEC §5.11). Il backend è iniettabile (localStorage o memoria per i test).
import { SCHEMA_CORRENTE, migra, validaDati, èChiaveDati, CHIAVI_FUORI_DAL_BACKUP } from './migrazioni.js';

/** Chiavi note dei dati. Il backup esporta TUTTE le chiavi dei dati presenti (anche future), non solo queste. */
export const CHIAVI = [
  'profilo', 'impostazioni', 'diario', 'misure', 'persone', 'spesa', 'dispensa', 'ricette-utente', 'salute-log',
  'alimentiUtente', 'giorniOnAbituali', 'pianoSettimana', 'allenamenti', 'acqua', 'storicoSpese', 'ultimoBackup', 'piatti-miei', 'scontrinoMemoria',
];
/** Valori ammessi di `formato` all'import: il vecchio nome (backup fatti prima del cambio in Diet) e il nuovo. */
const FORMATI_BACKUP = ['mazzini-diet-backup', 'diet-backup'];
const MAX_COPIE_CORROTTE = 3;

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

/**
 * `alCorrotto({chiave, copia})`: chiamata quando un valore illeggibile viene messo da parte (F22).
 * Le chiavi interne iniziano con "_" (es. `_schema`, `_installazione`, `_corrotto:…`): non fanno parte dei dati né del backup.
 */
export function creaStore({ backend = globalThis.localStorage, prefisso = 'md1:', alCorrotto = null } = {}) {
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
      try { return JSON.parse(grezzo); } catch { mettiDaParteCorrotto(chiave, grezzo); }
    }
    return clona(predefinito);
  }

  /** Il valore illeggibile viene spostato in `_corrotto:<chiave>:<ts>` (così una scrittura successiva non lo distrugge). */
  function mettiDaParteCorrotto(chiave, grezzo) {
    let copia = null;
    try {
      copia = `_corrotto:${chiave}:${Date.now()}`;
      backend.setItem(prefisso + copia, grezzo);
      backend.removeItem(prefisso + chiave);
      const vecchie = chiavi().filter((k) => k.startsWith('_corrotto:')).sort();
      for (const k of vecchie.slice(0, Math.max(0, vecchie.length - MAX_COPIE_CORROTTE))) backend.removeItem(prefisso + k);
    } catch { copia = null; /* spazio esaurito: si ripiega sul predefinito */ }
    try { alCorrotto?.({ chiave, copia }); } catch (e) { console.error(e); }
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

  /** Chiavi dei dati presenti (senza quelle interne "_…"). */
  function chiaviDati() {
    return chiavi().filter(èChiaveDati);
  }

  /** Spazio occupato dai dati dell'app, in byte (UTF-16: 2 byte per carattere). */
  function byteUsati() {
    let n = 0;
    for (const k of chiavi()) n += (k.length + (backend.getItem(prefisso + k)?.length ?? 0)) * 2;
    return n;
  }

  function esporta(ora = new Date()) {
    const dati = {};
    for (const k of chiaviDati()) if (!CHIAVI_FUORI_DAL_BACKUP.includes(k)) dati[k] = leggi(k);
    return { formato: 'diet-backup', versione: 1, schema: SCHEMA_CORRENTE, esportatoIl: ora.toISOString(), dati };
  }

  /**
   * Esamina un backup SENZA scrivere nulla (anteprima per la conferma).
   * Lancia un errore leggibile se il file non è un backup valido. → { schema, validi, scartate, ripuliti, applicate }
   */
  function esamina(backup) {
    if (!backup || typeof backup !== 'object' || !FORMATI_BACKUP.includes(backup.formato)) {
      throw new Error('Il file non è un backup di Diet.');
    }
    if (backup.versione !== 1) throw new Error(`Versione del backup non supportata: ${backup.versione}.`);
    if (!backup.dati || typeof backup.dati !== 'object' || Array.isArray(backup.dati)) throw new Error('Il backup non contiene dati.');
    const schema = backup.schema === undefined ? 1 : backup.schema;
    if (!Number.isInteger(schema) || schema < 1) throw new Error('Il backup ha uno schema non valido.');
    if (schema > SCHEMA_CORRENTE) throw new Error('Il backup è stato creato da una versione più recente dell\'app: aggiorna l\'app e riprova.');
    const { dati, applicate } = migra(backup.dati, schema);
    const { validi, scartate, ripuliti } = validaDati(dati);
    for (const k of CHIAVI_FUORI_DAL_BACKUP) delete validi[k];
    return { schema, validi, scartate, ripuliti, applicate };
  }

  /** Importa un backup: applica le migrazioni, valida le forme, scrive le sezioni valide e riporta quelle scartate. */
  function importa(backup) {
    const { validi, scartate, ripuliti, applicate } = esamina(backup);
    const importate = Object.keys(validi);
    if (!importate.length && scartate.length) throw new Error(`Il backup contiene solo dati non validi: ${scartate.map((s) => s.chiave).join(', ')}.`);
    for (const k of importate) scrivi(k, validi[k]);
    return { chiavi: importate, scartate, ripuliti, migrazioni: applicate };
  }

  return { leggi, scrivi, aggiorna, rimuovi, chiavi, chiaviDati, byteUsati, ascolta, esporta, esamina, importa };
}
