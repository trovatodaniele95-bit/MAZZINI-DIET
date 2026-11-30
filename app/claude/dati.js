// Costruzione dei dati per il prompt (SPEC §5.9, DatiPrompt). Modulo puro: riceve tutto come parametri.
import { vistaGiorno } from '../oggi/diario.js';
import { arrotondaNutrienti } from '../nutrizione/calcolo.js';
import { lunediDi } from '../nucleo/date.js';
import { suggerisciAggiustamento, TESTI_AGGIUSTAMENTO, forzaSettimana } from '../salute/aggiustamento.js';
import { statisticheSettimanali, aderenzaRecente, stimaFabbisogno, sintesiMisure } from '../progressi/statistiche.js';
import { opzioniVistaDaStore } from './opzioni.js';
import { acquaDelGiorno, obiettivoAcqua } from '../oggi/acqua.js';

export const MODALITA = ['giornata', 'settimana', 'stasera', 'ricetta'];

/** Elenco degli alimenti ammessi per una ricetta, per ruolo: {A: [id], B: [id], C, D, extra}. */
export function alimentiPerRuolo(catalogo) {
  const righeA = new Set((catalogo.piano?.tabelle?.A ?? []).map((x) => x.alimentoId));
  const out = { A: [], B: [], C: [], D: [], extra: [] };
  for (const a of catalogo.alimenti.values()) {
    const c = a.categoria;
    if (c === 'A') (righeA.has(a.id) ? out.A : out.extra).push(a.id);
    else if (c === 'B' || c === 'C' || c === 'D') out[c].push(a.id);
    else out.extra.push(a.id);
  }
  return out;
}

const SERIE = ['peso', 'vita', 'passi', 'sonnoMin', 'massaGrassa'];

/** Serie cronologica di un campo: [{data, valore}] solo per i giorni con valore numerico. */
function serie(giorni, campo) {
  return Object.keys(giorni).sort()
    .filter((d) => typeof giorni[d]?.[campo] === 'number')
    .map((d) => ({ data: d, valore: giorni[d][campo] }));
}

/** Media dei pesi dalla lunedì della settimana in corso fino a oggi; null se non ci sono pesi. */
function mediaPesoSettimana(giorni, oggi) {
  const inizio = lunediDi(oggi);
  const pesi = serie(giorni, 'peso').filter((x) => x.data >= inizio && x.data <= oggi);
  if (!pesi.length) return null;
  return Math.round((pesi.reduce((s, x) => s + x.valore, 0) / pesi.length) * 100) / 100;
}

/**
 * costruisciDatiPrompt({catalogo, oggi, diario, misure, profilo, impostazioni, domanda}) → DatiPrompt.
 * misure = il campo `giorni` della chiave `misure` (SPEC §4.8). Il profilo tiene solo i campi compilati.
 */
export function costruisciDatiPrompt({ catalogo, oggi, diario = {}, misure = {}, profilo = {}, impostazioni = {}, valori = {}, domanda = '', modalita = 'giornata', dispensa = [], richiesta = {} }) {
  // valori = { mantenimento, pianoSettimana, giorniOnAbituali, acqua } (chiavi dello store): stesse opzioni di Oggi.
  const opzioni = (data) => opzioniVistaDaStore({ ...valori, impostazioni }, data);
  const vista = vistaGiorno(catalogo, diario, oggi, opzioni(oggi));
  const giorni = misure ?? {};
  const compilato = (x) => x !== null && x !== undefined && String(x).trim() !== '';
  const profiloPulito = { nome: String(profilo.nome ?? '').trim() };
  for (const k of ['altezzaCm', 'annoNascita', 'note']) if (compilato(profilo[k])) profiloPulito[k] = profilo[k];

  const sugg = suggerisciAggiustamento({ giorni }, { oggi, dataInizioPiano: impostazioni.dataInizioPiano ?? null, forza: forzaSettimana({ giorni }, oggi) });
  const misureDati = {};
  for (const campo of SERIE) misureDati[campo] = serie(giorni, campo);
  misureDati.mediaPesoSettimana = mediaPesoSettimana(giorni, oggi);

  const extra = {};
  if (modalita === 'settimana') {
    const settimane = statisticheSettimanali(catalogo, diario, { oggi, settimane: 4, opzioni });
    extra.modalita = modalita;
    extra.settimana = {
      settimane, aderenza: aderenzaRecente(settimane), sintesi: sintesiMisure({ giorni }), stima: stimaFabbisogno(settimane, { giorni }),
    };
  } else if (modalita === 'stasera') {
    const o = vista.obiettivi;
    const m = vista.totali.mangiato;
    const resto = (v, [a, b]) => [Math.max(0, Math.round(a - v)), Math.max(0, Math.round(b - v))];
    extra.modalita = modalita;
    extra.rimanente = { kcal: resto(m.kcal, o.kcal), proteine: resto(m.proteine, o.proteine), fibre: Math.max(0, Math.round(o.fibreMin - m.fibre)) };
    extra.dispensa = (dispensa ?? []).map((d) => ({ nome: catalogo.alimenti.get(d.alimentoId)?.nome ?? d.alimentoId, grammi: d.grammi })).filter((d) => d.nome);
  } else if (modalita === 'ricetta') {
    extra.modalita = modalita;
    extra.richiesta = {
      ingredienti: (richiesta.ingredienti ?? []).map(String).filter(Boolean), tempoMin: richiesta.tempoMin ?? null,
      tipo: richiesta.tipo === 'ON' || richiesta.tipo === 'OFF' ? richiesta.tipo : vista.tipo, pasto: richiesta.pasto === 'cena' ? 'cena' : 'pranzo',
    };
    extra.alimenti = alimentiPerRuolo(catalogo);
  }

  return {
    ...extra,
    profilo: profiloPulito,
    data: oggi,
    tipo: vista.tipo,
    pasti: vista.pasti.map((p) => ({
      slot: p.slot,
      nome: p.nome,
      stato: p.stato,
      totali: arrotondaNutrienti(p.totali),
      voci: p.voci.map((v) => (v.qb ? { nome: v.nome, grammi: 0, qb: true } : { nome: v.nome, grammi: v.grammi })),
    })),
    acqua: { ml: acquaDelGiorno(valori.acqua, oggi), obiettivo: obiettivoAcqua(vista.tipo) },
    totaliMangiato: arrotondaNutrienti(vista.totali.mangiato),
    totaliPrevisto: arrotondaNutrienti(vista.totali.proiezione),
    obiettivi: vista.obiettivi,
    misure: misureDati,
    suggerimento: { codice: sugg.codice, titolo: TESTI_AGGIUSTAMENTO[sugg.codice].titolo },
    domanda,
  };
}
