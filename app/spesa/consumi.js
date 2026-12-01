// Scarico automatico della dispensa e controllo del fabbisogno di un pasto (S2, DECISIONI punti 52, 53). Modulo puro: niente DOM, niente store.
//
// Idea: ciò che si è mangiato in un giorno (pasti "mangiato", caffè bevuti, extra e voci fuori piano con un alimento) è il
// FABBISOGNO del giorno; il registro `diario[data].scaricati` dice cosa è già stato tolto dalla dispensa. `sincronizzaScarico`
// confronta i due e muove solo la differenza: segnare "Mangiato" toglie, rimettere "previsto", togliere un caffè o un extra
// rimette in dispensa. Un solo Annulla (ripristino di diario e dispensa) annulla tutto insieme.
//
// Registro (campo nuovo e facoltativo del diario del giorno; assente nei dati vecchi):
//   scaricati: { [chiave]: { persone?, fabbisogno: [{ alimentoId, grammi }], tolti: [{ alimentoId, grammi }] } }
//   chiave = slot del pasto ('pranzo', 'cena', 'caffe', …) oppure 'x:<id extra>'.
//   `fabbisogno` = grammi che servivano (per tutte le persone), `tolti` = grammi realmente usciti dalla dispensa
//   (solo alimenti presenti, mai sotto zero). `persone` = persone a tavola (tu + ospiti) per i pasti.
// Il pulsante manuale "Scarica quanto ho mangiato" (dispensa.js) salta i pasti e gli extra che hanno già una voce nel registro.
import { vistaGiorno } from '../oggi/diario.js';
import { ospitiProgrammati } from '../piano/settimana.js';
import { arrotonda } from '../nutrizione/calcolo.js';
import { limitaOspiti } from '../nucleo/migrazioni.js';

/** Chiave del registro per un extra del giorno. */
export const chiaveExtra = (id) => `x:${id}`;

const MAX_PERSONE = 13; // tu + 12 ospiti
const limitaPersone = (n) => Math.min(MAX_PERSONE, Math.max(1, Math.trunc(Number(n)) || 1));

const somma = (voci) => {
  const m = new Map();
  for (const v of voci) {
    if (!v?.alimentoId || v.qb || !Number.isFinite(v.grammi) || v.grammi <= 0) continue;
    m.set(v.alimentoId, (m.get(v.alimentoId) ?? 0) + v.grammi);
  }
  return m;
};
const comeElenco = (m) => [...m].map(([alimentoId, grammi]) => ({ alimentoId, grammi: arrotonda(grammi, 1) })).filter((x) => x.grammi > 0).sort((a, b) => a.alimentoId.localeCompare(b.alimentoId));

/**
 * Grammi per ogni alimento di un pasto della vista di Oggi, per `persone` a tavola (1 = solo tu).
 * La tua porzione è quella mostrata (con l'eventuale adeguamento); ogni ospite mangia una porzione del piano (come nella Spesa, ospiti.js):
 * i grammi del piano senza adeguamento. Le voci "q.b." non hanno grammi e sono ignorate. → [{ alimentoId, grammi }]
 */
export function fabbisognoPasto(pasto, persone = 1) {
  const n = limitaPersone(persone);
  const daPiano = new Map((pasto?.adeguamento?.modifiche ?? []).map((m) => [m.alimentoId, m.da]));
  const m = new Map();
  for (const v of pasto?.voci ?? []) {
    if (v.qb || !Number.isFinite(v.grammi) || v.grammi <= 0) continue;
    const ospite = daPiano.get(v.alimentoId) ?? v.grammi;
    m.set(v.alimentoId, (m.get(v.alimentoId) ?? 0) + v.grammi + (n - 1) * ospite);
  }
  return comeElenco(m);
}

/**
 * Cosa manca in dispensa per un pasto: confronta il fabbisogno (tu + ospiti) con la dispensa.
 * `dispensa` = [{ alimentoId, grammi }]. → [{ alimentoId, serve, ce, mancano }] (solo gli alimenti che non bastano), ordinato per alimentoId.
 * Se la dispensa è vuota non si controlla nulla ([]): chi non la usa non riceve una lista infinita.
 */
export function mancantiPasto(pasto, persone, dispensa) {
  const righe = (dispensa ?? []).filter((d) => d.grammi > 0);
  if (!righe.length) return [];
  const ce = somma(righe);
  return fabbisognoPasto(pasto, persone)
    .map((v) => ({ alimentoId: v.alimentoId, serve: v.grammi, ce: arrotonda(ce.get(v.alimentoId) ?? 0, 1), mancano: arrotonda(v.grammi - (ce.get(v.alimentoId) ?? 0), 1) }))
    .filter((x) => x.mancano > 0.05);
}

/** Persone a tavola di un pasto di una data: tu + ospiti programmati nel piano (o scritti da Oggi). */
export const personePasto = (pianoSettimana, dataISO, slot) => 1 + limitaOspiti(ospitiProgrammati(pianoSettimana, dataISO, slot));

/**
 * Fabbisogno del giorno dalla sua vista: { [chiave]: { persone?, fabbisogno } } per i pasti mangiati, i caffè bevuti e gli extra con alimento.
 * `persone` = { slot: n } per i pasti; senza indicazione valgono quelle del registro, poi tu + ospiti programmati.
 */
export function consumiDelGiorno(vista, { persone = {}, registro = {}, pianoSettimana = null } = {}) {
  const out = {};
  for (const p of vista.pasti) {
    if (p.fuori) continue;
    if (p.slot === 'caffe') {
      const c = p.caffe;
      if (!c || c.bevuti <= 0) continue;
      out.caffe = { fabbisogno: comeElenco(somma(c.vociUnita.map((x) => ({ alimentoId: x.alimentoId, grammi: x.grammi * c.bevuti })))) };
      continue;
    }
    if (p.stato !== 'mangiato') continue;
    const n = limitaPersone(persone[p.slot] ?? registro[p.slot]?.persone ?? personePasto(pianoSettimana, vista.data, p.slot));
    // Le voci fuori piano di un pasto sono extra a parte (chiave x:): qui solo il pasto.
    out[p.slot] = { persone: n, fabbisogno: fabbisognoPasto(p, n) };
  }
  for (const e of vista.extra) {
    const f = comeElenco(somma(e.voci.filter((x) => x.alimentoId)));
    if (f.length) out[chiaveExtra(e.id)] = { fabbisogno: f };
  }
  return out;
}

/**
 * allineaScarichi(dispensa, registro, desiderato) → { dispensa, registro, variazioni }.
 * Per ogni chiave confronta il fabbisogno desiderato con quello già registrato: la parte in più esce dalla dispensa (solo alimenti presenti,
 * mai sotto zero), la parte in meno vi rientra (al massimo quanto era stato tolto). `variazioni` = [{ alimentoId, grammi }] con grammi < 0
 * per ciò che esce dalla dispensa e > 0 per ciò che rientra (somma di tutte le chiavi). Non muta l'input.
 */
export function allineaScarichi(dispensa, registro = {}, desiderato = {}) {
  const righe = new Map(dispensa.map((d) => [d.alimentoId, { ...d }]));
  const nuovo = {};
  const netto = new Map();
  const nota = (id, g) => netto.set(id, (netto.get(id) ?? 0) + g);
  for (const chiave of new Set([...Object.keys(registro), ...Object.keys(desiderato)])) {
    const prima = registro[chiave];
    const dopo = desiderato[chiave];
    const serviva = new Map((prima?.fabbisogno ?? []).map((v) => [v.alimentoId, v.grammi]));
    const serve = new Map((dopo?.fabbisogno ?? []).map((v) => [v.alimentoId, v.grammi]));
    const tolti = new Map((prima?.tolti ?? []).map((v) => [v.alimentoId, v.grammi]));
    for (const id of new Set([...serviva.keys(), ...serve.keys()])) {
      const delta = (serve.get(id) ?? 0) - (serviva.get(id) ?? 0);
      const riga = righe.get(id);
      if (delta > 0.0001) {
        if (!riga || riga.grammi <= 0) continue;
        const prendi = Math.min(delta, riga.grammi);
        riga.grammi = arrotonda(riga.grammi - prendi, 1);
        tolti.set(id, (tolti.get(id) ?? 0) + prendi);
        nota(id, -prendi);
      } else if (delta < -0.0001) {
        const rendi = Math.min(-delta, tolti.get(id) ?? 0);
        if (rendi <= 0) continue;
        if (riga) riga.grammi = arrotonda(riga.grammi + rendi, 1); else righe.set(id, { alimentoId: id, grammi: arrotonda(rendi, 1) });
        tolti.set(id, (tolti.get(id) ?? 0) - rendi);
        nota(id, rendi);
      }
    }
    if (dopo) {
      nuovo[chiave] = {
        ...(dopo.persone ? { persone: dopo.persone } : {}), fabbisogno: dopo.fabbisogno,
        tolti: comeElenco(tolti),
      };
    }
  }
  // Righe nuove (rientro di un alimento non più in dispensa) in fondo; le esistenti restano nel loro ordine.
  const ordine = dispensa.map((d) => d.alimentoId);
  const finale = [...ordine.map((id) => righe.get(id)), ...[...righe.keys()].filter((id) => !ordine.includes(id)).map((id) => righe.get(id))];
  const variazioni = [...netto].map(([alimentoId, g]) => ({ alimentoId, grammi: arrotonda(g, 1) })).filter((x) => x.grammi !== 0).sort((a, b) => a.alimentoId.localeCompare(b.alimentoId));
  return { dispensa: finale, registro: nuovo, variazioni };
}

/** Nuovo diario con il registro degli scarichi del giorno (vuoto = il campo sparisce). Non muta l'input. */
export function conScaricati(diario, data, registro) {
  if (!Object.keys(registro ?? {}).length && !diario?.[data]?.scaricati) return diario;
  const rec = { ...(diario?.[data] ?? {}) };
  if (Object.keys(registro ?? {}).length) rec.scaricati = registro; else delete rec.scaricati;
  return { ...diario, [data]: rec };
}

/** Registro degli scarichi di un giorno ({} se non ce n'è). */
export const registroDelGiorno = (diario, data) => diario?.[data]?.scaricati ?? {};

/**
 * sincronizzaScarico({ catalogo, diario, dispensa, data, opzioni, persone }) → { diario, dispensa, variazioni, tolto, rimesso }.
 * `diario` è già quello dopo la modifica (pasto segnato mangiato, caffè in più…): l'esito allinea dispensa e registro a ciò che il giorno dice.
 * `opzioni` = opzioniVista(store, data) (contiene il piano della settimana per gli ospiti); `persone` = { slot: n } per forzare il numero di persone.
 * `tolto` / `rimesso` = n. di alimenti che escono / rientrano.
 */
export function sincronizzaScarico({ catalogo, diario, dispensa, data, opzioni = {}, persone = {} }) {
  const vista = vistaGiorno(catalogo, diario, data, opzioni);
  const registro = registroDelGiorno(diario, data);
  const desiderato = consumiDelGiorno(vista, { persone, registro, pianoSettimana: opzioni.pianoSettimana ?? null });
  const r = allineaScarichi(dispensa, registro, desiderato);
  return {
    diario: conScaricati(diario, data, r.registro), dispensa: r.dispensa, variazioni: r.variazioni,
    tolto: r.variazioni.filter((x) => x.grammi < 0).length, rimesso: r.variazioni.filter((x) => x.grammi > 0).length,
  };
}

/** Il pasto (o l'extra) è già stato scaricato? Usato dallo scarico manuale per non scalare due volte. */
export const giaScaricato = (diario, data, chiave) => !!diario?.[data]?.scaricati?.[chiave];
