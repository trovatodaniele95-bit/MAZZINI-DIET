// Suggerimento di aggiustamento delle kcal (SPEC §5.8). Modulo puro.
import { aggiungiGiorni, lunediDi } from '../nucleo/date.js';
import { arrotonda } from '../nutrizione/calcolo.js';
import { obiettiviDelGiorno } from '../nutrizione/obiettivi.js';

export const TESTI_AGGIUSTAMENTO = {
  perfetto: { titolo: 'Perfetto: non cambiare nulla', dettaglio: 'Peso giù di 0,1–0,4 kg a settimana e vita in calo.' },
  ricomposizione: { titolo: 'Ricomposizione in corso: non cambiare nulla', dettaglio: 'Peso stabile e vita in calo.' },
  aumenta: { titolo: 'Aggiungi circa 150 kcal', dettaglio: '+20 g di pasta o riso a pranzo, tutti i giorni.' },
  riduci: { titolo: 'Togli circa 150 kcal', dettaglio: 'Niente pane a cena nei giorni OFF, oppure +2.000 passi al giorno.' },
  'ricontrolla-poi-riduci': { titolo: 'Ricontrolla le porzioni, poi togli circa 150 kcal', dettaglio: 'Pesa tutto con la bilancia per 3 giorni prima di cambiare.' },
  continua: { titolo: 'Continua così e ricontrolla tra una settimana', dettaglio: 'Peso in calo lento ma vita non in calo.' },
  'dati-insufficienti': { titolo: 'Dati insufficienti', dettaglio: 'Servono 3 settimane complete di piano, almeno 2 pesate a settimana e 2 misure della vita.' },
};

const DELTA = { aumenta: 150, 'ricontrolla-poi-riduci': -150, riduci: -150 };
const num = (v) => typeof v === 'number' && Number.isFinite(v);

function esito(codice, extra = {}) {
  return {
    codice, deltaKcal: DELTA[codice] ?? 0,
    pesoSettimanale: null, deltaVita: null, medie: null, forza: null, ...extra,
  };
}

/** Ultima forza ('su' | 'stabile' | 'giu') inserita dal lunedì della settimana di `oggi` fino a `oggi` compreso; altrimenti null. */
export function forzaSettimana(misure, oggi) {
  const giorni = misure?.giorni ?? {};
  const lun = lunediDi(oggi);
  const date = Object.keys(giorni).filter((d) => d >= lun && d <= oggi && giorni[d]?.forza).sort();
  return date.length ? giorni[date[date.length - 1]].forza : null;
}

export function suggerisciAggiustamento(misure, { oggi, dataInizioPiano = null, forza = null } = {}) {
  const giorni = misure?.giorni ?? {};
  const lun = lunediDi(oggi);
  const W = [aggiungiGiorni(lun, -21), aggiungiGiorni(lun, -14), aggiungiGiorni(lun, -7)];
  if (dataInizioPiano && dataInizioPiano > W[0]) return esito('dati-insufficienti');

  const medie = [];
  for (const w of W) {
    const pesi = [];
    for (let i = 0; i < 7; i++) {
      const p = giorni[aggiungiGiorni(w, i)]?.peso;
      if (num(p)) pesi.push(p);
    }
    if (pesi.length < 2) return esito('dati-insufficienti');
    medie.push(pesi.reduce((s, x) => s + x, 0) / pesi.length);
  }
  const d = (medie[2] - medie[0]) / 2;

  const fine = aggiungiGiorni(W[2], 6);
  const finestra = Object.keys(giorni).filter((g) => g >= W[0] && g <= fine).sort();
  const vite = finestra.filter((g) => num(giorni[g].vita)).map((g) => giorni[g].vita);
  const dv = vite.length >= 2 ? vite[vite.length - 1] - vite[0] : null;
  let forzaFinale = forza;
  if (!forzaFinale) {
    const g = [...finestra].reverse().find((x) => giorni[x].forza);
    forzaFinale = g ? giorni[g].forza : null;
  }

  const dr = arrotonda(d, 6); // elimina il rumore dei decimali binari prima delle soglie
  const pesoC = dr < -0.5 ? 'veloce' : dr < -0.1 ? 'lento' : dr <= 0.1 ? 'stabile' : 'salita';
  const dvr = dv === null ? null : arrotonda(dv, 6);
  const vitaC = dvr === null ? 'sconosciuta' : dvr <= -0.5 ? 'calo' : dvr < 0.5 ? 'ferma' : 'salita';

  let codice;
  if (forzaFinale === 'giu' || pesoC === 'veloce') codice = 'aumenta';
  else if (pesoC === 'salita') codice = 'ricontrolla-poi-riduci';
  else if (pesoC === 'lento') codice = vitaC === 'calo' ? 'perfetto' : 'continua';
  else if (vitaC === 'calo') codice = 'ricomposizione';
  else if (vitaC === 'sconosciuta') codice = 'dati-insufficienti';
  else codice = 'riduci';

  return esito(codice, {
    pesoSettimanale: arrotonda(d, 2),
    deltaVita: dv === null ? null : arrotonda(dv, 1),
    medie: medie.map((m) => arrotonda(m, 2)),
    forza: forzaFinale ?? null,
  });
}

/** Sotto questa aderenza (%) il suggerimento chiede prima di ricontrollare le porzioni. */
export const SOGLIA_ADERENZA = 70;

export const TESTO_ADERENZA = {
  titolo: 'Prima ricontrolla le porzioni',
  dettaglio: 'Negli ultimi giorni meno di 7 pasti su 10 sono stati mangiati come da piano: cambiare le kcal ora non sarebbe affidabile. Pesa e segna i pasti per una settimana, poi rivaluta.',
};

/**
 * conAderenza(suggerimento, aderenza) → suggerimento. Se l'aderenza (0–100) è nota e sotto la soglia e il suggerimento
 * vorrebbe cambiare le kcal, restituisce {codice: 'ricontrolla-aderenza', deltaKcal: 0, aderenzaBassa: true,
 * deltaOriginale}; altrimenti lo stesso suggerimento con `aderenza` e `aderenzaBassa: false`. Non modifica l'input.
 */
export function conAderenza(sug, aderenza) {
  const nota = typeof aderenza === 'number' && Number.isFinite(aderenza);
  if (nota && aderenza < SOGLIA_ADERENZA && sug.deltaKcal !== 0) {
    return { ...sug, codice: 'ricontrolla-aderenza', deltaKcal: 0, deltaOriginale: sug.deltaKcal, aderenza, aderenzaBassa: true };
  }
  return { ...sug, aderenza: nota ? aderenza : null, aderenzaBassa: false };
}

/**
 * effettivoAggiustamento(piano, aggiustamentoKcal, deltaKcal, extraKcal = 0) → {OFF, ON}, ciascuno {da: [min, max], a: [min, max]}:
 * l'intervallo di kcal del giorno prima e dopo aver aggiunto `deltaKcal` (extraKcal = mantenimento, che resta in entrambi).
 */
export function effettoAggiustamento(piano, aggiustamentoKcal, deltaKcal, extraKcal = 0) {
  const base = (Number(aggiustamentoKcal) || 0) + extraKcal;
  const out = {};
  for (const tipo of ['OFF', 'ON']) {
    out[tipo] = {
      da: obiettiviDelGiorno(piano, tipo, base).kcal,
      a: obiettiviDelGiorno(piano, tipo, base + deltaKcal).kcal,
    };
  }
  return out;
}
