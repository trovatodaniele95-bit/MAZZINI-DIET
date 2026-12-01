// Pacchetto settimana condivisibile (F19). Modulo puro (usa solo CompressionStream/btoa, disponibili anche in Node).
// Il pacchetto contiene SOLO ciò che serve a chi fa la spesa: scelte dei pasti, persone (nome e porzione), voci a mano
// e piano della settimana. Mai `misure`, `diario`, `profilo` né altre chiavi personali: la costruzione è a elenco chiuso
// (si copiano campi uno per uno) e anche l'import ignora tutto il resto.
import { GIORNI } from '../nucleo/date.js';
import { limitaOspiti, selezioneConOspiti } from './ospiti.js';
import { dolciDellaSelezione, chiaveGiorno } from './dolci.js';
import { giorniOrdinati } from './dalpiano.js';
import { MAX_GRAMMI_PRODOTTO } from './genera.js';

export const VERSIONE_PACCHETTO = 1;
export const TIPO_PACCHETTO = 'mazzini-settimana';
/** Chiavi dello store che non devono mai finire in un pacchetto. */
export const CHIAVI_VIETATE = ['misure', 'diario', 'profilo', 'salute-log', 'allenamenti', 'acqua'];
const MAX_BYTE = 200_000;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[\w-]{1,60}$/;

const testo = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');
const èOggetto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function puliscePersone(lista) {
  if (!Array.isArray(lista)) return [];
  return lista.slice(0, 8).map((p) => ({
    id: ID.test(p?.id) ? p.id : null, nome: testo(p?.nome, 40),
    fattore: Number.isFinite(p?.fattore) ? Math.min(3, Math.max(0.3, Math.round(p.fattore * 10) / 10)) : 1,
    principale: p?.principale === true,
  })).filter((p) => p.id && p.nome);
}

function pulisciSelezione(sel) {
  const s = èOggetto(sel) ? sel : {};
  const pasti = (Array.isArray(s.pasti) ? s.pasti : []).slice(0, 28)
    .filter((p) => chiaveGiorno(p?.giorno) && ['pranzo', 'cena'].includes(p?.pasto) && typeof p?.ricettaId === 'string' && p.ricettaId.length <= 80)
    .map((p) => ({ giorno: p.giorno, pasto: p.pasto, ricettaId: p.ricettaId, ...(limitaOspiti(p.ospiti) > 0 ? { ospiti: limitaOspiti(p.ospiti) } : {}) }));
  const tipi = {};
  for (const g of GIORNI) if (s.tipi?.[g] === 'ON' || s.tipi?.[g] === 'OFF') tipi[g] = s.tipi[g];
  // Spesa dal piano (S1): i giorni scelti e i pasti esclusi; pasti, dolci e ospiti stanno nel piano della settimana del pacchetto.
  const dalPiano = Array.isArray(s.giorni) ? {
    giorni: giorniOrdinati(s.giorni).slice(0, 14),
    esclusi: (Array.isArray(s.esclusi) ? s.esclusi : []).filter((x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}\|(pranzo|cena|dolce)$/.test(x)).slice(0, 42),
  } : {};
  return {
    pasti, tipi, ...dalPiano,
    persone: (Array.isArray(s.persone) ? s.persone : []).filter((x) => ID.test(x)).slice(0, 8),
    includiFissi: s.includiFissi !== false,
    // Dolci giorno per giorno (G3b); un pacchetto vecchio con `includiDolce` e `dolceId` diventa un dolce per ogni giorno con pasti.
    dolci: dolciDellaSelezione({ ...s, pasti }).filter((d) => d.dolceId.length <= 60),
    // I pacchetti nuovi portano gli ospiti dentro ai pasti; quelli vecchi (senza il segno) hanno le persone scelte.
    ...(s.ospitiPerPasto === true ? { ospitiPerPasto: true } : {}),
  };
}

/**
 * Voce a mano del pacchetto: id e testo; i prodotti del database portano anche `alimentoId`, `grammi` e `reparto` (campi nuovi,
 * facoltativi: i pacchetti vecchi non li hanno e restano voci di solo testo).
 */
function puliziaVoce(m) {
  const base = { id: ID.test(m?.id) ? m.id : null, testo: testo(m?.testo, 80) };
  if (typeof m?.alimentoId === 'string' && ID.test(m.alimentoId) && Number.isFinite(m?.grammi) && m.grammi > 0) {
    base.alimentoId = m.alimentoId;
    base.grammi = Math.min(MAX_GRAMMI_PRODOTTO, Math.round(m.grammi * 10) / 10);
    if (typeof m.reparto === 'string' && ID.test(m.reparto)) base.reparto = m.reparto;
  }
  return base;
}

function puliscePiano(piano) {
  const out = {};
  if (!èOggetto(piano)) return out;
  for (const [d, r] of Object.entries(piano).slice(0, 62)) {
    if (!ISO.test(d) || !èOggetto(r)) continue;
    const id = (x) => (typeof x === 'string' && x.length <= 80 ? x : null);
    const ospiti = Object.fromEntries(['pranzo', 'cena', 'dolce'].map((k) => [k, limitaOspiti(r.ospiti?.[k])]).filter(([, n]) => n > 0));
    const fuori = ['pranzo', 'cena'].filter((k) => Array.isArray(r.fuori) && r.fuori.includes(k));
    out[d] = { pranzo: id(r.pranzo), cena: id(r.cena), tipo: r.tipo === 'ON' ? 'ON' : 'OFF', pizza: r.pizza === true, ...(r.dolce === null || id(r.dolce) ? { dolce: id(r.dolce) } : {}),
      ...(Object.keys(ospiti).length ? { ospiti } : {}), ...(fuori.length ? { fuori } : {}) };
  }
  return out;
}

/** Elenco chiuso: copia solo i campi ammessi. `dati` = { persone, spesa, pianoSettimana }. */
export function creaPacchetto(dati, { oggi, daLocale = true } = {}) {
  const spesa = èOggetto(dati?.spesa) ? dati.spesa : {};
  const piano = èOggetto(dati?.pianoSettimana) ? dati.pianoSettimana : {};
  const futuro = oggi ? Object.fromEntries(Object.entries(piano).filter(([d]) => d >= oggi)) : piano;
  return {
    tipo: TIPO_PACCHETTO, v: VERSIONE_PACCHETTO, creato: oggi ?? null,
    persone: puliscePersone(dati?.persone),
    selezione: pulisciSelezione(spesa.selezione && daLocale ? { ...selezioneConOspiti(spesa.selezione, dati?.persone), ospitiPerPasto: true } : spesa.selezione),
    vociManuali: (Array.isArray(spesa.vociManuali) ? spesa.vociManuali : []).slice(0, 100)
      .map(puliziaVoce).filter((m) => m.id && m.testo),
    ricorrenti: (Array.isArray(spesa.ricorrenti) ? spesa.ricorrenti : []).slice(0, 30)
      .map(puliziaVoce).filter((m) => m.id && m.testo),
    pianoSettimana: puliscePiano(futuro),
  };
}

/** Controlla e ripulisce un pacchetto ricevuto. → { ok: true, pacchetto } | { ok: false, errore } */
export function validaPacchetto(grezzo) {
  if (!èOggetto(grezzo) || grezzo.tipo !== TIPO_PACCHETTO) return { ok: false, errore: 'Non è un pacchetto settimana di Diet.' };
  if (!Number.isInteger(grezzo.v) || grezzo.v > VERSIONE_PACCHETTO) return { ok: false, errore: 'Il pacchetto è di una versione più recente: aggiorna l\'app.' };
  const p = creaPacchetto({
    persone: grezzo.persone, pianoSettimana: grezzo.pianoSettimana,
    spesa: { selezione: grezzo.selezione, vociManuali: grezzo.vociManuali, ricorrenti: grezzo.ricorrenti },
  }, { oggi: null, daLocale: false });
  p.creato = typeof grezzo.creato === 'string' && ISO.test(grezzo.creato) ? grezzo.creato : null;
  if (!p.selezione.pasti.length && !p.selezione.giorni?.length && !Object.keys(p.pianoSettimana).length && !p.vociManuali.length) {
    return { ok: false, errore: 'Il pacchetto è vuoto: non contiene pasti né voci.' };
  }
  return { ok: true, pacchetto: p };
}

/* ---------- Codifica per link o file ---------- */
const aBase64Url = (bytes) => {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const daBase64Url = (t) => {
  const b = atob(t.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (t.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};
async function passa(bytes, flusso) {
  const risposta = new Response(new Blob([bytes]).stream().pipeThrough(flusso));
  return new Uint8Array(await risposta.arrayBuffer());
}

/** Pacchetto → testo breve per il frammento dell'URL: "z" + deflate-raw in base64url (oppure "j" + JSON se manca CompressionStream). */
export async function codifica(pacchetto) {
  const bytes = new TextEncoder().encode(JSON.stringify(pacchetto));
  if (typeof CompressionStream === 'function') return 'z' + aBase64Url(await passa(bytes, new CompressionStream('deflate-raw')));
  return 'j' + aBase64Url(bytes);
}

/** Inverso di `codifica`. Lancia un Error in italiano se il testo non è valido. → oggetto grezzo (da passare a `validaPacchetto`). */
export async function decodifica(payload) {
  try {
    const t = String(payload ?? '').trim();
    if (!t || t.length > MAX_BYTE) throw new Error('vuoto o troppo grande');
    let bytes = daBase64Url(t.slice(1));
    if (t[0] === 'z') {
      if (typeof DecompressionStream !== 'function') throw new Error('manca DecompressionStream');
      bytes = await passa(bytes, new DecompressionStream('deflate-raw'));
    } else if (t[0] !== 'j') throw new Error('formato');
    if (bytes.length > MAX_BYTE * 4) throw new Error('troppo grande');
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error('Il codice del pacchetto non è leggibile. Copialo di nuovo per intero.');
  }
}

/** Estrae un pacchetto da quanto incollato: link con #/spesa/importa/<codice>, solo il codice, oppure il JSON del file. */
export async function leggiTestoPacchetto(incollato) {
  const t = String(incollato ?? '').trim();
  if (t.startsWith('{')) { try { return JSON.parse(t); } catch { throw new Error('Il file non è un JSON valido.'); } }
  const m = /importa\/([A-Za-z0-9_-]+)/.exec(t);
  return decodifica(m ? m[1] : t.replace(/\s+/g, ''));
}

export const linkPacchetto = (origine, payload) => `${origine}#/spesa/importa/${payload}`;

/* ---------- Anteprima e applicazione ---------- */
/** Ospiti totali di un pacchetto (anche vecchio: le persone scelte oltre alla principale valgono un ospite per pasto). */
function totaleOspitiPacchetto(pacchetto, personeLocali) {
  const elenco = [...(Array.isArray(personeLocali) ? personeLocali : [])];
  for (const p of pacchetto.persone) if (!elenco.some((x) => x.id === p.id)) elenco.push({ id: p.id, principale: false });
  const sel = pacchetto.selezione.ospitiPerPasto ? pacchetto.selezione : selezioneConOspiti(pacchetto.selezione, elenco);
  return sel.pasti.reduce((t, p) => t + limitaOspiti(p.ospiti), 0);
}

/**
 * Differenze tra i dati locali e il pacchetto, in frasi da mostrare prima di importare.
 * `locale` = { persone, spesa, pianoSettimana } come letti dallo store.
 */
export function differenze(locale, pacchetto) {
  const righe = [];
  const sel = locale?.spesa?.selezione ?? {};
  const giorni = (pasti = []) => new Set(pasti.map((p) => p.giorno)).size;
  const nuovi = giorni(pacchetto.selezione.pasti);
  if (pacchetto.selezione.giorni?.length) {
    const n = pacchetto.selezione.giorni.length;
    righe.push(`I giorni della spesa vengono sostituiti: ${n} ${n === 1 ? 'giorno' : 'giorni'}, con pasti, dolci e ospiti dal piano della settimana.`);
  } else if (pacchetto.selezione.pasti.length) {
    righe.push(`La selezione dei pasti viene sostituita: ${nuovi} ${nuovi === 1 ? 'giorno' : 'giorni'} (ora ${giorni(sel.pasti)}).`);
  }
  const ospiti = pacchetto.selezione.giorni ? 0 : totaleOspitiPacchetto(pacchetto, locale?.persone);
  if (ospiti > 0) righe.push(`Ospiti sui pasti: ${ospiti} ${ospiti === 1 ? 'porzione in più' : 'porzioni in più'} in totale.`);
  const locali = new Map((Array.isArray(locale?.persone) ? locale.persone : []).map((p) => [p.id, p]));
  const nuove = pacchetto.persone.filter((p) => !locali.has(p.id));
  const diverse = pacchetto.persone.filter((p) => locali.has(p.id) && (locali.get(p.id).nome !== p.nome || (locali.get(p.id).fattore ?? 1) !== p.fattore));
  if (nuove.length) righe.push(`Persone aggiunte: ${nuove.map((p) => p.nome).join(', ')}.`);
  if (diverse.length) righe.push(`Persone aggiornate (nome o porzione): ${diverse.map((p) => p.nome).join(', ')}.`);
  const esistenti = new Set((locale?.spesa?.vociManuali ?? []).map((m) => m.testo.toLowerCase()));
  const vNuove = pacchetto.vociManuali.filter((m) => !esistenti.has(m.testo.toLowerCase()));
  if (vNuove.length) righe.push(`Voci a mano aggiunte: ${vNuove.map((m) => m.testo).join(', ')}.`);
  const date = Object.keys(pacchetto.pianoSettimana);
  if (date.length) righe.push(`Piano della settimana: ${date.length} ${date.length === 1 ? 'giorno aggiornato' : 'giorni aggiornati'}.`);
  if (!righe.length) righe.push('Nessuna differenza: hai già gli stessi dati.');
  return righe;
}

/**
 * Applica il pacchetto ai dati locali senza muoverli. → { persone, spesa, pianoSettimana } nuovi.
 * La persona principale resta quella locale; la selezione dei pasti viene sostituita; voci a mano e ricorrenti si uniscono
 * (senza duplicati di testo); il piano si fonde per data.
 */
export function applicaPacchetto(locale, pacchetto) {
  const persone = (Array.isArray(locale?.persone) ? locale.persone : []).map((p) => ({ ...p }));
  for (const p of pacchetto.persone) {
    const i = persone.findIndex((x) => x.id === p.id);
    if (i >= 0) persone[i] = { ...persone[i], nome: p.nome, fattore: p.fattore };
    else persone.push({ id: p.id, nome: p.nome, principale: false, fattore: p.fattore });
  }
  if (persone.length && !persone.some((p) => p.principale)) persone[0].principale = true;
  const spesa0 = locale?.spesa ?? {};
  const unisci = (a = [], b = []) => {
    const visti = new Set(a.map((m) => m.testo.toLowerCase()));
    return [...a, ...b.filter((m) => !visti.has(m.testo.toLowerCase()))];
  };
  const { ospitiPerPasto, ...sel } = pacchetto.selezione;
  // Pacchetto nuovo: gli ospiti sono già nei pasti. Pacchetto vecchio: le persone scelte oltre alla principale diventano ospiti.
  const scelte = ospitiPerPasto ? [persone.find((p) => p.principale)?.id].filter(Boolean) : sel.persone;
  const { pasti: _vecchi, tipi: _tipi, dolci: _dolci, ...senzaVecchi } = spesa0.selezione ?? {};
  void _vecchi; void _tipi; void _dolci;
  const selezione = sel.giorni?.length
    ? { ...senzaVecchi, giorni: sel.giorni, esclusi: sel.esclusi ?? [], includiFissi: sel.includiFissi, persone: [persone.find((p) => p.principale)?.id].filter(Boolean) }
    : sel.pasti.length ? selezioneConOspiti({ ...(spesa0.selezione ?? {}), ...sel, persone: scelte }, persone) : spesa0.selezione;
  const spesa = {
    ...spesa0, selezione,
    spuntati: sel.pasti.length || sel.giorni?.length ? [] : (spesa0.spuntati ?? []),
    vociManuali: unisci(spesa0.vociManuali, pacchetto.vociManuali),
    ricorrenti: unisci(spesa0.ricorrenti, pacchetto.ricorrenti),
  };
  return { persone, spesa, pianoSettimana: { ...(locale?.pianoSettimana ?? {}), ...pacchetto.pianoSettimana } };
}

/**
 * Vista di sola lettura "Cosa si mangia" per chi riceve il pacchetto: solo nomi di ricette, nessun dato personale.
 * → [{ etichetta, tipo, pranzo, cena }] in ordine di giorno o di data.
 */
export function cosaSiMangia(catalogo, pacchetto) {
  const nome = (id) => (id ? catalogo.ricette?.get?.(id)?.nome ?? null : null);
  const righe = [];
  const date = Object.keys(pacchetto.pianoSettimana).sort();
  if (date.length) {
    for (const d of date) {
      const r = pacchetto.pianoSettimana[d];
      righe.push({ etichetta: d, tipo: r.tipo, pranzo: nome(r.pranzo), cena: nome(r.cena) });
    }
    return righe;
  }
  for (const g of GIORNI) {
    const pr = pacchetto.selezione.pasti.find((p) => p.giorno === g && p.pasto === 'pranzo');
    const ce = pacchetto.selezione.pasti.find((p) => p.giorno === g && p.pasto === 'cena');
    if (!pr && !ce) continue;
    righe.push({ etichetta: g, tipo: pacchetto.selezione.tipi[g] ?? 'OFF', pranzo: nome(pr?.ricettaId), cena: nome(ce?.ricettaId) });
  }
  return righe;
}
