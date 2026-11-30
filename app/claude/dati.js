// Costruzione dei dati per il prompt (SPEC §5.9, DatiPrompt). Modulo puro: riceve tutto come parametri.
import { vistaGiorno } from '../oggi/diario.js';
import { arrotondaNutrienti } from '../nutrizione/calcolo.js';
import { lunediDi } from '../nucleo/date.js';
import { suggerisciAggiustamento, TESTI_AGGIUSTAMENTO, forzaSettimana } from '../salute/aggiustamento.js';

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
export function costruisciDatiPrompt({ catalogo, oggi, diario = {}, misure = {}, profilo = {}, impostazioni = {}, domanda = '' }) {
  const vista = vistaGiorno(catalogo, diario, oggi, { aggiustamentoKcal: impostazioni.aggiustamentoKcal ?? 0 });
  const giorni = misure ?? {};
  const compilato = (x) => x !== null && x !== undefined && String(x).trim() !== '';
  const profiloPulito = { nome: String(profilo.nome ?? '').trim() };
  for (const k of ['altezzaCm', 'annoNascita', 'note']) if (compilato(profilo[k])) profiloPulito[k] = profilo[k];

  const sugg = suggerisciAggiustamento({ giorni }, { oggi, dataInizioPiano: impostazioni.dataInizioPiano ?? null, forza: forzaSettimana({ giorni }, oggi) });
  const misureDati = {};
  for (const campo of SERIE) misureDati[campo] = serie(giorni, campo);
  misureDati.mediaPesoSettimana = mediaPesoSettimana(giorni, oggi);

  return {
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
    totaliMangiato: arrotondaNutrienti(vista.totali.mangiato),
    totaliPrevisto: arrotondaNutrienti(vista.totali.proiezione),
    obiettivi: vista.obiettivi,
    misure: misureDati,
    suggerimento: { codice: sugg.codice, titolo: TESTI_AGGIUSTAMENTO[sugg.codice].titolo },
    domanda,
  };
}
