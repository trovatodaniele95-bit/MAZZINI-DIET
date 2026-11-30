// Ricetta proposta da Claude (F17): estrazione del JSON dal testo incollato e validazione.
// Modulo puro. Le regole sono quelle di tools/controlla-ricette.mjs (ruoli, id degli alimenti, grammi, tag, frasi);
// il testo viene trattato come dato non fidato: mai interpolato in HTML.
import { calcolaVoci, sommaNutrienti, arrotondaNutrienti } from '../nutrizione/calcolo.js';
import { vociPasto } from '../nutrizione/pasti.js';
import { CATEGORIE_MODIFICABILI, CUCINE, TAG_VOCABOLARIO, nuovoId } from '../ricette/editor.js';

export const RUOLI = ['A', 'B', 'C', 'D', 'extra'];
export const CATEGORIE = CATEGORIE_MODIFICABILI.map((c) => c.valore);
const PASTI = ['pranzo', 'cena'];

/** Estrae un oggetto JSON dal testo: blocco ```json, oppure primo "{" fino all'ultimo "}". → {dati} | {errore}. */
export function estraiJsonRicetta(testo) {
  let s = String(testo ?? '').replace(/^﻿/, '').trim();
  if (!s) return { errore: 'Il testo è vuoto: copia la risposta di Claude e riprova.' };
  const blocco = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (blocco) s = blocco[1].trim();
  s = s.replace(/[“”„]/g, '"');
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return { errore: 'Non trovo un blocco JSON nel testo. Chiedi a Claude di rispondere con un blocco JSON.' };
  try {
    let dati = JSON.parse(s.slice(a, b + 1).replace(/,(\s*[\]}])/g, '$1'));
    if (dati && typeof dati === 'object' && !Array.isArray(dati) && dati.ricetta && typeof dati.ricetta === 'object') dati = dati.ricetta;
    if (!dati || typeof dati !== 'object' || Array.isArray(dati)) return { errore: 'Il JSON non descrive una ricetta (serve un oggetto).' };
    return { dati };
  } catch {
    return { errore: 'Il JSON non è valido (testo tagliato o virgole mancanti): chiedi a Claude di riscriverlo.' };
  }
}

function contaFrasi(testo) {
  const t = String(testo ?? '').trim();
  if (!t || !/[.!?]$/.test(t)) return 0;
  return t.split(/(?<=[.!?])\s+/).filter((f) => f.trim()).length;
}

/**
 * validaRicettaClaude(testo, catalogo) → {ok, ricetta, errori: [], avvisi: [], totali}
 * `ricetta` (solo se ok) è pronta per `ricette-utente.aggiunte` (id nuovo, fonte 'utente').
 * Gli errori impediscono il salvataggio; gli avvisi no (macro fuori misura, tag scartati).
 */
export function validaRicettaClaude(testo, catalogo) {
  const est = estraiJsonRicetta(testo);
  if (est.errore) return { ok: false, ricetta: null, errori: [est.errore], avvisi: [], totali: null };
  const r = est.dati;
  const errori = [];
  const avvisi = [];
  const e = (m) => errori.push(m);

  const nome = typeof r.nome === 'string' ? r.nome.trim().slice(0, 80) : '';
  if (!nome) e('Manca il nome della ricetta.');
  const categoria = CATEGORIE.includes(r.categoria) ? r.categoria : null;
  if (!categoria) e(`Categoria non valida: serve una tra ${CATEGORIE.join(', ')}.`);
  const pasti = Array.isArray(r.pasti) ? [...new Set(r.pasti)] : [];
  if (!pasti.length || pasti.some((p) => !PASTI.includes(p))) e('"pasti" deve contenere "pranzo" e/o "cena".');
  const cucina = CUCINE.includes(r.cucina) ? r.cucina : null;
  if (!cucina) e(`Cucina non valida: serve una tra ${CUCINE.join(', ')}.`);
  const tagLista = Array.isArray(r.tag) ? r.tag.map(String) : [];
  const tag = tagLista.filter((t) => TAG_VOCABOLARIO.includes(t));
  if (tagLista.length > tag.length) avvisi.push(`Tag non riconosciuti e scartati: ${tagLista.filter((t) => !tag.includes(t)).join(', ')}.`);
  if (tag.length < 2) e('Servono almeno 2 tag del vocabolario dell\'app.');
  const tempoMin = Number(r.tempoMin);
  if (!Number.isInteger(tempoMin) || tempoMin <= 0 || tempoMin > 600) e('"tempoMin" deve essere un numero intero di minuti.');
  const procedimento = typeof r.procedimento === 'string' ? r.procedimento.trim() : '';
  const frasi = contaFrasi(procedimento);
  if (frasi < 2 || frasi > 4) e(`Il procedimento ha ${frasi} frasi: devono essere da 2 a 4, ognuna chiusa da . ! o ?`);

  const ingredienti = [];
  const grezzi = Array.isArray(r.ingredienti) ? r.ingredienti : [];
  if (!grezzi.length) e('Mancano gli ingredienti.');
  const righeA = new Set((catalogo.piano?.tabelle?.A ?? []).map((x) => x.alimentoId));
  let haB = false;
  let validi = true;
  for (const i of grezzi) {
    const id = String(i?.alimentoId ?? '');
    if (!catalogo.alimenti.has(id)) { e(`Alimento sconosciuto: "${id}" (usa solo gli id dell'elenco ammesso).`); validi = false; continue; }
    if (!RUOLI.includes(i.ruolo)) { e(`Ruolo non valido per ${id}: ${i.ruolo}.`); validi = false; continue; }
    const qb = i.qb === true;
    const grammi = Number(i.grammi ?? 0);
    if (!Number.isFinite(grammi) || grammi < 0 || grammi > 5000) { e(`Grammi non validi per ${id}.`); validi = false; continue; }
    if (!qb && !(grammi > 0)) { e(`Grammi a 0 senza "qb" per ${id}.`); validi = false; continue; }
    if (i.ruolo === 'A' && !qb && !righeA.has(id)) e(`${id} non può avere ruolo A (non è in tabella A): usa un altro ruolo.`);
    if (i.ruolo === 'B') haB = true;
    ingredienti.push(qb ? { alimentoId: id, grammi: 0, ruolo: i.ruolo, qb: true } : { alimentoId: id, grammi, ruolo: i.ruolo });
  }
  if (grezzi.length && !haB) e('Serve almeno un ingrediente con ruolo B (la proteina).');

  let totali = null;
  if (validi && ingredienti.length && !errori.length) {
    try {
      const pasto = pasti[0];
      const prova = { ...catalogo, ricette: new Map([['__prova', { id: '__prova', ingredienti }]]) };
      const voci = calcolaVoci(catalogo.alimenti, vociPasto(prova, '__prova', { tipo: 'OFF', pasto }));
      totali = arrotondaNutrienti(sommaNutrienti(voci.map((v) => v.nutrienti)));
      if (totali.kcal < 550 || totali.kcal > 700) avvisi.push(`${totali.kcal} kcal: il pasto del piano è di 550–700 kcal.`);
      if (totali.proteine < 30) avvisi.push(`${totali.proteine} g di proteine: ne servono almeno 30 g.`);
    } catch (err) { e(err.message); }
  }
  if (errori.length) return { ok: false, ricetta: null, errori, avvisi, totali };
  const ricetta = {
    id: nuovoId(nome, catalogo.ricette), nome, categoria, pasti, ingredienti, procedimento, tag, cucina, tempoMin, fonte: 'utente',
  };
  return { ok: true, ricetta, errori, avvisi, totali };
}

/** Aggiunge la ricetta a `ricette-utente` (nome già usato → errore). Restituisce il nuovo valore. */
export function aggiungiARicetteUtente(ru, ricetta) {
  const base = { aggiunte: [], modificate: {}, nascoste: [], ...(ru ?? {}) };
  return { ...base, aggiunte: [...base.aggiunte, ricetta] };
}
