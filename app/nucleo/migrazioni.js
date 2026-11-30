// Versione dello schema dei dati, migrazioni e validazione delle forme (F23). Modulo puro: niente DOM, niente store.
// I dati sono un oggetto { chiave → valore } (le chiavi dello store senza prefisso). Ogni migrazione è pura.

import { alimentoUtenteValido } from './alimenti-utente.js';

/** Versione corrente dello schema dei dati salvati. Il backup la riporta nel campo `schema`. */
export const SCHEMA_CORRENTE = 4;

const èOggetto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Limite di ospiti per pasto nella Spesa. */
export const MAX_OSPITI = 12;
/** Numero intero di ospiti 0–12 (qualsiasi altro valore diventa 0). */
export const limitaOspiti = (n) => { const x = Math.trunc(Number(n)); return Number.isFinite(x) && x > 0 ? Math.min(MAX_OSPITI, x) : 0; };

/**
 * Dalle persone scelte alla Spesa agli ospiti per pasto (schema 4): ogni persona selezionata oltre alla principale
 * diventa un ospite su ognuno dei pasti scelti. `persone` = elenco salvato (principale = quella con `principale`, altrimenti la prima).
 * Mancando l'elenco delle persone scelte vale il vecchio predefinito (daniele, papa). Idempotente: dopo la conversione
 * `selezione.persone` contiene solo la principale. Non muta l'input.
 */
export function selezioneConOspiti(selezione, persone = [{ id: 'daniele', principale: true }, { id: 'papa' }]) {
  const sel = èOggetto(selezione) ? selezione : {};
  const elenco = Array.isArray(persone) ? persone.filter((p) => èOggetto(p) && typeof p.id === 'string') : [];
  const principale = elenco.find((p) => p.principale) ?? elenco[0] ?? null;
  const scelte = Array.isArray(sel.persone) ? sel.persone : ['daniele', 'papa'];
  const noti = new Set(elenco.map((p) => p.id));
  const extra = new Set(scelte.filter((id) => noti.has(id) && id !== principale?.id)).size;
  const pasti = (Array.isArray(sel.pasti) ? sel.pasti : []).map((p) => {
    if (!èOggetto(p)) return p;
    const n = limitaOspiti((Number(p.ospiti) || 0) + extra);
    const { ospiti, ...resto } = p;
    void ospiti;
    return n > 0 ? { ...resto, ospiti: n } : resto;
  });
  return { ...sel, pasti, persone: principale ? [principale.id] : [] };
}

/** Elenco ordinato delle migrazioni: { da, a, nome, applica(dati) → dati }. Vanno solo aggiunte in coda. */
export const MIGRAZIONI = [
  {
    da: 1, a: 2, nome: 'Ricette utente con le tre parti sempre presenti',
    applica(dati) {
      const out = { ...dati };
      // Le ricette dell'utente hanno sempre le tre parti.
      if (out['ricette-utente'] !== undefined) {
        const r = èOggetto(out['ricette-utente']) ? out['ricette-utente'] : {};
        out['ricette-utente'] = {
          aggiunte: Array.isArray(r.aggiunte) ? r.aggiunte : [],
          modificate: èOggetto(r.modificate) ? r.modificate : {},
          nascoste: Array.isArray(r.nascoste) ? r.nascoste : [],
        };
      }
      return out;
    },
  },
  {
    // A12: l'aspetto segue sempre il sistema, la scelta manuale del tema non esiste più.
    da: 2, a: 3, nome: 'Tema sempre automatico',
    applica(dati) {
      const out = { ...dati };
      if (èOggetto(out.impostazioni) && out.impostazioni.tema !== undefined && out.impostazioni.tema !== 'auto') {
        out.impostazioni = { ...out.impostazioni, tema: 'auto' };
      }
      return out;
    },
  },
  {
    // Spesa: niente più scelta delle persone, ma ospiti per pasto. Una persona selezionata (oltre alla principale) = un ospite
    // su ogni pasto scelto. Le persone salvate (nome, porzione) restano com'erano: non si perde nulla.
    da: 3, a: 4, nome: 'Ospiti per pasto nella Spesa',
    applica(dati) {
      const out = { ...dati };
      const persone = Array.isArray(out.persone) && out.persone.length ? out.persone : undefined;
      if (èOggetto(out.spesa) && èOggetto(out.spesa.selezione)) {
        out.spesa = { ...out.spesa, selezione: selezioneConOspiti(out.spesa.selezione, persone) };
      }
      if (Array.isArray(out.storicoSpese)) {
        out.storicoSpese = out.storicoSpese.map((s) => (èOggetto(s) && èOggetto(s.selezione) ? { ...s, selezione: selezioneConOspiti(s.selezione, persone) } : s));
      }
      return out;
    },
  },
];

/** Applica in ordine le migrazioni da `daSchema` a `aSchema`. Non muta l'input. → { dati, applicate: [nome…] } */
export function migra(dati, daSchema = 1, aSchema = SCHEMA_CORRENTE, migrazioni = MIGRAZIONI) {
  let corrente = structuredClone(dati ?? {});
  const applicate = [];
  let v = Number.isInteger(daSchema) && daSchema >= 1 ? daSchema : 1;
  while (v < aSchema) {
    const m = migrazioni.find((x) => x.da === v);
    if (!m) throw new Error(`Migrazione mancante da schema ${v}`);
    corrente = m.applica(corrente);
    applicate.push(m.nome);
    v = m.a;
  }
  return { dati: corrente, applicate };
}

/** Le chiavi dei dati sono nomi semplici; quelle che iniziano con "_" sono interne e non fanno parte dei dati. */
export function èChiaveDati(chiave) {
  return typeof chiave === 'string' && /^[A-Za-z][A-Za-z0-9_-]*$/.test(chiave);
}

/** Chiavi che restano sul dispositivo e non viaggiano nel backup. */
export const CHIAVI_FUORI_DAL_BACKUP = ['ultimoBackup'];

/**
 * Valida la forma minima di una sezione. → { ok: true, valore, ripuliti } oppure { ok: false, motivo }.
 * Le sezioni con voci per data scartano le voci non valide (contate in `ripuliti`) invece di rifiutare tutto.
 */
export function validaSezione(chiave, valore) {
  const no = (motivo) => ({ ok: false, motivo });
  const si = (v, ripuliti = 0) => ({ ok: true, valore: v, ripuliti });
  switch (chiave) {
    case 'alimentiUtente': {
      if (!Array.isArray(valore)) return no('deve essere un elenco');
      const buoni = valore.map(alimentoUtenteValido).filter(Boolean);
      return si(buoni, valore.length - buoni.length);
    }
    case 'persone': case 'dispensa': case 'salute-log': case 'storicoSpese': case 'piatti-miei':
      return Array.isArray(valore) ? si(valore) : no('deve essere un elenco');
    case 'giorniOnAbituali':
      return Array.isArray(valore) && valore.length === 7 && valore.every((x) => typeof x === 'boolean') ? si(valore) : no('deve essere un elenco di 7 sì/no');
    case 'ultimoBackup':
      return typeof valore === 'string' ? si(valore) : no('deve essere una data');
    case 'diario': case 'pianoSettimana': case 'allenamenti': case 'acqua': {
      if (!èOggetto(valore)) return no('deve essere un oggetto');
      const out = {};
      let scartati = 0;
      for (const [k, v] of Object.entries(valore)) {
        const buona = ISO.test(k) && (chiave === 'acqua' ? Number.isFinite(v) : èOggetto(v));
        if (buona) out[k] = v; else scartati++;
      }
      return si(out, scartati);
    }
    case 'misure': {
      if (!èOggetto(valore)) return no('deve essere un oggetto');
      if (valore.giorni === undefined) return si(valore);
      if (!èOggetto(valore.giorni)) return no('"giorni" deve essere un oggetto');
      const giorni = {};
      let scartati = 0;
      for (const [k, v] of Object.entries(valore.giorni)) { if (ISO.test(k) && èOggetto(v)) giorni[k] = v; else scartati++; }
      return si({ ...valore, giorni }, scartati);
    }
    default:
      // profilo, impostazioni, spesa, ricette-utente e chiavi future: oggetti.
      return èOggetto(valore) ? si(valore) : no('deve essere un oggetto');
  }
}

/** Valida tutto l'oggetto dei dati. → { validi: {chiave: valore}, scartate: [{chiave, motivo}], ripuliti: n } */
export function validaDati(dati) {
  const validi = {};
  const scartate = [];
  let ripuliti = 0;
  for (const [k, v] of Object.entries(dati ?? {})) {
    if (!èChiaveDati(k)) { scartate.push({ chiave: k, motivo: 'nome non valido' }); continue; }
    const r = validaSezione(k, v);
    if (r.ok) { validi[k] = r.valore; ripuliti += r.ripuliti ?? 0; } else scartate.push({ chiave: k, motivo: r.motivo });
  }
  return { validi, scartate, ripuliti };
}

/**
 * Esegue le migrazioni sullo store all'avvio (prima del montaggio). `copiaSicurezza(snapshot)` è facoltativa (async):
 * riceve il backup completo prima di toccare i dati.
 * → { stato: 'nuovo'|'aggiornato'|'corrente'|'piu-recente', da, a, applicate }
 */
export async function eseguiMigrazioni(store, { copiaSicurezza } = {}) {
  const chiavi = store.chiaviDati();
  const versione = store.leggi('_schema');
  if ((versione === undefined || versione === null) && !chiavi.length) {
    store.scrivi('_schema', SCHEMA_CORRENTE);
    return { stato: 'nuovo', da: SCHEMA_CORRENTE, a: SCHEMA_CORRENTE, applicate: [] };
  }
  const da = Number.isInteger(versione) && versione >= 1 ? versione : 1;
  if (da > SCHEMA_CORRENTE) return { stato: 'piu-recente', da, a: SCHEMA_CORRENTE, applicate: [] };
  if (da === SCHEMA_CORRENTE) return { stato: 'corrente', da, a: da, applicate: [] };
  if (copiaSicurezza) { try { await copiaSicurezza(store.esporta()); } catch { /* la copia è un extra: non blocca */ } }
  const dati = Object.fromEntries(chiavi.map((k) => [k, store.leggi(k)]));
  const { dati: nuovi, applicate } = migra(dati, da, SCHEMA_CORRENTE);
  for (const [k, v] of Object.entries(nuovi)) {
    if (JSON.stringify(v) !== JSON.stringify(dati[k])) store.scrivi(k, v);
  }
  store.scrivi('_schema', SCHEMA_CORRENTE);
  return { stato: 'aggiornato', da, a: SCHEMA_CORRENTE, applicate };
}
