// Grafici SVG scritti a mano (nessuna libreria). La logica di scala è pura; il disegno usa il DOM solo dentro le funzioni.
import { formattaNumero } from '../nucleo/numeri.js';
import { formattaData } from '../nucleo/date.js';

const NS = 'http://www.w3.org/2000/svg';
const PASSI_BELLI = [1, 2, 2.5, 5, 10];

const pulisci = (x) => Number(x.toFixed(10));

/**
 * Scala dell'asse dei valori con tacche "tonde". Pura.
 * scalaAsse(min, max, nTacche = 4) → {min, max, passo, tacche: [...]} con 3–5 tacche
 * (nTacche è il numero desiderato, limitato a 3–5); min e max sono le tacche estreme e contengono i dati.
 */
export function scalaAsse(min, max, nTacche = 4) {
  const voluto = Math.min(5, Math.max(3, Math.round(nTacche)));
  let lo = Math.min(min, max);
  let hi = Math.max(min, max);
  if (lo === hi) { // serie costante: si apre un intervallo attorno al valore
    const m = Math.max(Math.abs(lo) * 0.02, 1);
    lo -= m; hi += m;
  }
  const grezzo = (hi - lo) / (voluto - 1);
  const esp = Math.floor(Math.log10(grezzo));
  const candidati = [];
  for (let e = esp - 1; e <= esp + 2; e++) {
    for (const b of PASSI_BELLI) candidati.push(pulisci(b * 10 ** e));
  }
  const valutati = candidati.sort((a, b) => a - b).map((passo) => {
    const a = pulisci(Math.floor(lo / passo + 1e-9) * passo);
    const b = pulisci(Math.ceil(hi / passo - 1e-9) * passo);
    return { passo, a, b, n: Math.round((b - a) / passo) + 1 };
  });
  const adatti = valutati.filter((c) => c.n >= 3 && c.n <= 5);
  const scelto = adatti.find((c) => c.n <= voluto) ?? adatti[0] ?? valutati.find((c) => c.n <= 5);
  const tacche = [];
  for (let i = 0; i < scelto.n; i++) tacche.push(pulisci(scelto.a + i * scelto.passo));
  return { min: scelto.a, max: scelto.b, passo: scelto.passo, tacche };
}

const MS_GIORNO = 86400000;
const giornoNum = (iso) => Math.round(Date.parse(`${iso}T00:00:00Z`) / MS_GIORNO);

function el(tag, attr = {}, testo) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attr)) if (v !== undefined && v !== null) e.setAttribute(k, String(v));
  if (testo !== undefined) e.textContent = testo;
  return e;
}

const L = 340; const A = 170; const MS = 44; const MD = 12; const MA = 14; const MB = 24;

/** Base comune: assi, tacche, date. `punti` = [{data, valore}], `extra` = valori da includere nella scala (es. 0 per le barre). */
function impianto({ punti, decimali, etichetta, extra = [], da = null, a = null }) {
  const valori = [...punti.map((p) => p.valore), ...extra];
  const asse = scalaAsse(Math.min(...valori), Math.max(...valori), 4);
  const g0 = da ? giornoNum(da) : giornoNum(punti[0].data);
  const g1 = a ? giornoNum(a) : giornoNum(punti[punti.length - 1].data);
  const span = Math.max(g1 - g0, 1);
  const x = (data) => MS + ((giornoNum(data) - g0) / span) * (L - MS - MD);
  const y = (v) => MA + (1 - (v - asse.min) / (asse.max - asse.min)) * (A - MA - MB);

  // Descrizione per VoiceOver (W9): primo e ultimo valore e il periodo coperto.
  const primo = punti[0]; const ultimo = punti[punti.length - 1];
  const descrizione = `${etichetta}: da ${formattaNumero(primo.valore, decimali)} a ${formattaNumero(ultimo.valore, decimali)}, dal ${formattaData(primo.data, 'giorno-mese')} al ${formattaData(ultimo.data, 'giorno-mese')}`;
  const svg = el('svg', { viewBox: `0 0 ${L} ${A}`, class: 'pr-grafico', role: 'img', 'aria-label': descrizione, preserveAspectRatio: 'xMidYMid meet' });
  for (const t of asse.tacche) {
    svg.append(el('line', { x1: MS, x2: L - MD, y1: y(t), y2: y(t), class: 'pr-grafico__griglia' }));
    svg.append(el('text', { x: MS - 6, y: y(t) + 4, class: 'pr-grafico__tacca', 'text-anchor': 'end' }, formattaNumero(t, decimali)));
  }
  const date = [...new Set([punti[0].data, punti[Math.floor((punti.length - 1) / 2)].data, punti[punti.length - 1].data])];
  date.forEach((d, i) => {
    const ancora = date.length === 1 ? 'middle' : i === 0 ? 'start' : i === date.length - 1 ? 'end' : 'middle';
    svg.append(el('text', { x: x(d), y: A - 6, class: 'pr-grafico__tacca', 'text-anchor': ancora }, formattaData(d, 'giorno-mese')));
  });
  return { svg, x, y, asse };
}

function evidenzia(svg, px, py, valore, decimali) {
  svg.append(el('circle', { cx: px, cy: py, r: 5.5, class: 'pr-grafico__ultimo' }));
  const sinistra = px > L - 56;
  svg.append(el('text', {
    x: sinistra ? px + 4 : px + 9, y: Math.max(py - (sinistra ? 12 : 8), 12), class: 'pr-grafico__valore', 'text-anchor': sinistra ? 'end' : 'start',
  }, formattaNumero(valore, decimali)));
}

/**
 * Linea con punti. serie = [{data, valore}] (≥ 2 punti); media = linea facoltativa [{data, valore}] (media settimanale).
 */
export function graficoLinea({ serie, media = [], decimali = 1, etichetta = 'Grafico' }) {
  const { svg, x, y } = impianto({
    punti: serie, decimali, etichetta, extra: media.map((m) => m.valore),
    da: serie[0].data, a: serie[serie.length - 1].data,
  });
  if (media.length >= 2) {
    svg.append(el('polyline', { points: media.map((m) => `${x(m.data)},${y(m.valore)}`).join(' '), class: 'pr-grafico__media' }));
  } else if (serie.length >= 2) {
    svg.append(el('polyline', { points: serie.map((p) => `${x(p.data)},${y(p.valore)}`).join(' '), class: 'pr-grafico__linea' }));
  }
  serie.forEach((p, i) => {
    if (i === serie.length - 1) return;
    svg.append(el('circle', { cx: x(p.data), cy: y(p.valore), r: 3, class: 'pr-grafico__punto' }));
  });
  const u = serie[serie.length - 1];
  evidenzia(svg, x(u.data), y(u.valore), u.valore, decimali);
  return svg;
}

/** Barre (base a zero). serie = [{data, valore}] (≥ 2 punti). */
export function graficoBarre({ serie, decimali = 0, etichetta = 'Grafico', fattore = 1 }) {
  const punti = serie.map((p) => ({ data: p.data, valore: p.valore * fattore }));
  const { svg, x, y, asse } = impianto({ punti, decimali, etichetta, extra: [0] });
  const larghezza = Math.max(2, Math.min(18, ((L - MS - MD) / Math.max(punti.length, 2)) * 0.7));
  punti.forEach((p, i) => {
    const cima = y(p.valore);
    const base = y(Math.max(asse.min, 0));
    svg.append(el('rect', {
      x: x(p.data) - larghezza / 2, y: Math.min(cima, base), width: larghezza, height: Math.max(1, Math.abs(base - cima)),
      rx: 2, class: i === punti.length - 1 ? 'pr-grafico__barra pr-grafico__barra--ultima' : 'pr-grafico__barra',
    }));
  });
  const u = punti[punti.length - 1];
  svg.append(el('text', {
    x: Math.min(x(u.data), L - MD), y: Math.max(y(u.valore) - 5, 12), class: 'pr-grafico__valore', 'text-anchor': x(u.data) > L - 56 ? 'end' : 'middle',
  }, formattaNumero(u.valore, decimali)));
  return svg;
}
