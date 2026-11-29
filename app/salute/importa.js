// Import da Salute (SPEC §5.7). Modulo puro: nessun accesso a DOM o storage.
import { arrotonda } from '../nutrizione/calcolo.js';

const LB_IN_KG = 0.45359237;
const KJ_PER_KCAL = 4.184;
const RE_TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const TIPI = ['peso', 'massaGrassa', 'passi', 'energiaAttiva', 'energiaRiposo', 'sonno'];
const RE_FASE_ESCLUSA = /letto|bed|sveglio|awake/i;

function numero(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') return Number(v.trim().replace(',', '.'));
  return NaN;
}

/** Decodifica il frammento `#/importa/<payload>`. */
export function decodificaFrammento(payload) {
  return decodeURIComponent(payload);
}

/** Legge il testo del Comando rapido (involucro o array di campioni). Lancia Error leggibile se non valido. */
function leggiCampioni(testo) {
  let dati;
  try {
    dati = JSON.parse(String(testo).replace(/^﻿/, '').trim());
  } catch {
    throw new Error('Il testo non è un JSON valido: copia di nuovo i dati dal Comando rapido "Mazzini Salute".');
  }
  const campioni = Array.isArray(dati) ? dati : dati?.campioni;
  if (!Array.isArray(campioni)) {
    throw new Error('Nel testo non ci sono campioni da importare: manca l\'elenco "campioni".');
  }
  return campioni;
}

/**
 * importaSalute(testo, {fontiAttivita}) → {giorni: {data: MisuraImportata}, scartati}
 */
export function importaSalute(testo, { fontiAttivita = ['fitbit', 'google'] } = {}) {
  const campioni = leggiCampioni(testo);
  const fonti = (fontiAttivita ?? []).map((f) => String(f).trim().toLowerCase()).filter(Boolean);
  const daFonte = (c) => {
    const f = String(c?.fonte ?? '').toLowerCase();
    return fonti.some((x) => f.includes(x));
  };

  let scartati = 0;
  const ultimi = { peso: new Map(), massaGrassa: new Map() }; // giorno → {v, t, ts, fonte}
  const somme = { passi: new Map(), energiaAttiva: new Map(), energiaRiposo: new Map() };
  const intervalli = new Map(); // giorno → [[a, b]]

  for (const c of campioni) {
    if (!c || typeof c !== 'object' || !TIPI.includes(c.tipo)
      || typeof c.inizio !== 'string' || typeof c.fine !== 'string'
      || !RE_TS.test(c.inizio) || !RE_TS.test(c.fine)) { scartati++; continue; }

    if (c.tipo === 'sonno') {
      if (!daFonte(c)) continue;
      if (RE_FASE_ESCLUSA.test(String(c.valore ?? ''))) continue;
      const a = Date.parse(c.inizio);
      const b = Date.parse(c.fine);
      if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) { scartati++; continue; }
      const giorno = c.fine.slice(0, 10);
      if (!intervalli.has(giorno)) intervalli.set(giorno, []);
      intervalli.get(giorno).push([a, b]);
      continue;
    }

    let v = numero(c.valore);
    if (!Number.isFinite(v)) { scartati++; continue; }
    const giorno = c.inizio.slice(0, 10);
    const unita = String(c.unita ?? '').toLowerCase();

    if (c.tipo === 'peso' || c.tipo === 'massaGrassa') {
      if (c.tipo === 'peso' && /^(lb|lbs|libbre)$/.test(unita)) v *= LB_IN_KG;
      if (c.tipo === 'massaGrassa' && v <= 1) v *= 100;
      const t = Date.parse(c.inizio);
      const precedente = ultimi[c.tipo].get(giorno);
      if (!precedente || t >= precedente.t) ultimi[c.tipo].set(giorno, { v, t, ts: c.inizio, fonte: c.fonte });
      continue;
    }

    // passi, energiaAttiva, energiaRiposo: solo dalla fonte attività
    if (!daFonte(c)) continue;
    if (c.tipo !== 'passi' && unita === 'kj') v /= KJ_PER_KCAL;
    somme[c.tipo].set(giorno, (somme[c.tipo].get(giorno) ?? 0) + v);
  }

  const giorni = {};
  const voce = (g) => (giorni[g] ??= {});
  for (const [g, p] of ultimi.peso) {
    Object.assign(voce(g), { peso: arrotonda(p.v, 2), pesoTs: p.ts, pesoFonte: String(p.fonte ?? '') });
  }
  for (const [g, p] of ultimi.massaGrassa) {
    Object.assign(voce(g), { massaGrassa: arrotonda(p.v, 1), massaGrassaTs: p.ts });
  }
  for (const campo of Object.keys(somme)) {
    for (const [g, s] of somme[campo]) voce(g)[campo] = arrotonda(s, 0);
  }
  for (const [g, lista] of intervalli) {
    const ord = [...lista].sort((x, y) => x[0] - y[0]);
    let totale = 0;
    let [ca, cb] = ord[0];
    for (const [a, b] of ord.slice(1)) {
      if (a <= cb) cb = Math.max(cb, b);
      else { totale += cb - ca; [ca, cb] = [a, b]; }
    }
    totale += cb - ca;
    voce(g).sonnoMin = Math.round(totale / 60000);
  }

  const ordinati = {};
  for (const g of Object.keys(giorni).sort()) ordinati[g] = giorni[g];
  return { giorni: ordinati, scartati };
}

/** unisciMisure(esistenti, importate) → nuove misure {giorni}. Non modifica gli input. */
export function unisciMisure(esistenti, importate) {
  const risultato = { ...structuredClone(esistenti ?? {}), giorni: structuredClone(esistenti?.giorni ?? {}) };
  const imp = importate?.giorni ?? importate ?? {};
  for (const [g, nuovo] of Object.entries(imp)) {
    const es = (risultato.giorni[g] ??= {});
    for (const [campo, ts, extra] of [['peso', 'pesoTs', ['pesoFonte']], ['massaGrassa', 'massaGrassaTs', []]]) {
      if (nuovo[campo] === undefined) continue;
      const sostituisci = es[campo] === undefined || !es[ts] || !(Date.parse(nuovo[ts]) < Date.parse(es[ts]));
      if (sostituisci) {
        es[campo] = nuovo[campo];
        es[ts] = nuovo[ts];
        for (const e of extra) if (nuovo[e] !== undefined) es[e] = nuovo[e];
      }
    }
    for (const campo of ['passi', 'energiaAttiva', 'energiaRiposo', 'sonnoMin']) {
      if (nuovo[campo] === undefined) continue;
      es[campo] = es[campo] === undefined ? nuovo[campo] : Math.max(es[campo], nuovo[campo]);
    }
  }
  return risultato;
}
