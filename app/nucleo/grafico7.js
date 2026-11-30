// Grafico a linea dei 7 giorni (Design D2, DECISIONI 47): linea con area sfumata, obiettivo tratteggiato, punto di oggi evidenziato,
// triangolo sui giorni sopra l'obiettivo, etichette dei giorni da almeno 13 px. La larghezza viene dal contenitore (ResizeObserver).
// Il modello (scala, punti, tracciati, testo per VoiceOver) è puro e testabile senza DOM; il disegno usa solo SVG e CSS (grafici.css).
// I colori sono quelli degli anelli (token --md-r1a/r2a/r3a); «sopra l'obiettivo» si dice con il triangolo e con le parole, non col colore.
import { formattaNumero } from './numeri.js';

const NS = 'http://www.w3.org/2000/svg';
const ALTEZZA = 196;
const LATO = 22; // px di margine a destra e a sinistra: il primo e l'ultimo punto non toccano il bordo
const SOPRA = 32; // spazio sopra la scala: ci sta il triangolo del punto più alto
const SOTTO = 34; // spazio sotto la scala: etichette dei giorni (fino a 18 px con testo grande)

const n1 = (x) => x.toFixed(1);

/** Percorso liscio (Catmull-Rom → Bézier) per una serie di punti [x, y]. */
export function percorsoLiscio(P, t = 0.18) {
  if (!P.length) return '';
  let d = `M${n1(P[0][0])} ${n1(P[0][1])}`;
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[i - 1] ?? P[i]; const p1 = P[i]; const p2 = P[i + 1]; const p3 = P[i + 2] ?? p2;
    d += ` C${n1(p1[0] + (p2[0] - p0[0]) * t)} ${n1(p1[1] + (p2[1] - p0[1]) * t)} ${n1(p2[0] - (p3[0] - p1[0]) * t)} ${n1(p2[1] - (p3[1] - p1[1]) * t)} ${n1(p2[0])} ${n1(p2[1])}`;
  }
  return d;
}

/**
 * modelloGrafico7({ giorni, larghezza, altezza, titolo, unita, decimali }) → modello del disegno. Puro.
 * giorni: [{ etichetta, valore (numero o null = nessun dato), obiettivo (numero o null), sopra (bool), oggi (bool) }].
 * Restituisce { larghezza, altezza, base, punti: [{ indice, x, y, valore, etichetta, sopra, oggi }], segmenti: [{ linea, area }],
 *   obiettivo: percorso tratteggiato | null, giorniX: [{ x, etichetta, oggi }], oggi: punto | null, sopra: [punto], etichettaOggi, aria }.
 */
export function modelloGrafico7({ giorni, larghezza = 322, altezza = ALTEZZA, titolo = 'Valori degli ultimi 7 giorni', unita = '', decimali = 0 }) {
  const W = Math.max(160, Math.round(larghezza));
  const H = altezza;
  const top = SOPRA;
  const base = H - SOTTO;
  const n = giorni.length;
  const X = (i) => (n === 1 ? W / 2 : LATO + (i * (W - 2 * LATO)) / (n - 1));
  const noti = giorni.filter((g) => Number.isFinite(g.valore)).map((g) => g.valore);
  const obiettivi = giorni.filter((g) => Number.isFinite(g.obiettivo)).map((g) => g.obiettivo);
  const tutti = [...noti, ...obiettivi];
  let lo = tutti.length ? Math.min(...tutti) : 0;
  let hi = tutti.length ? Math.max(...tutti) : 1;
  const margine = Math.max((hi - lo) * 0.18, Math.abs(hi) * 0.02, 1);
  lo -= margine; hi += margine;
  const Y = (v) => top + ((hi - v) / (hi - lo)) * (base - top);

  const punti = [];
  giorni.forEach((g, indice) => {
    if (Number.isFinite(g.valore)) punti.push({ indice, x: X(indice), y: Y(g.valore), valore: g.valore, etichetta: g.etichetta, sopra: !!g.sopra, oggi: !!g.oggi });
  });

  // Tratti continui: i giorni senza dato interrompono la linea invece di inventare un valore.
  const segmenti = [];
  let corrente = [];
  giorni.forEach((g, i) => {
    if (Number.isFinite(g.valore)) corrente.push([X(i), Y(g.valore)]);
    else if (corrente.length) { segmenti.push(corrente); corrente = []; }
  });
  if (corrente.length) segmenti.push(corrente);
  const tratti = segmenti.map((P) => {
    const linea = percorsoLiscio(P);
    return { linea, area: P.length > 1 ? `${linea} L${n1(P[P.length - 1][0])} ${n1(base)} L${n1(P[0][0])} ${n1(base)} Z` : null, punti: P.length };
  });

  // Obiettivo: retta se uguale ogni giorno, a gradini se cambia (giorni ON e OFF).
  let obiettivo = null;
  const conObiettivo = giorni.map((g, i) => ({ i, v: g.obiettivo })).filter((o) => Number.isFinite(o.v));
  if (conObiettivo.length) {
    const x0 = LATO - 10; const x1 = W - LATO + 10;
    if (conObiettivo.every((o) => o.v === conObiettivo[0].v)) obiettivo = `M${n1(x0)} ${n1(Y(conObiettivo[0].v))} H${n1(x1)}`;
    else {
      const passo = n > 1 ? (W - 2 * LATO) / (n - 1) : W;
      obiettivo = conObiettivo.map((o, k) => {
        const da = k === 0 ? x0 : X(o.i) - passo / 2;
        const a = k === conObiettivo.length - 1 ? x1 : X(o.i) + passo / 2;
        return `${k === 0 ? 'M' : 'L'}${n1(da)} ${n1(Y(o.v))} H${n1(a)}`;
      }).join(' ');
    }
  }

  const oggi = [...punti].reverse().find((p) => p.oggi) ?? null;
  // Valore di oggi scritto accanto al punto: sotto, o sopra se sotto non c'è posto (le etichette dei giorni sono più giù).
  let etichettaOggi = null;
  if (oggi) {
    const sotto = oggi.y + 26 <= base + 4;
    etichettaOggi = { x: oggi.x - 4, y: sotto ? oggi.y + 26 : oggi.y - 16, testo: formattaNumero(oggi.valore, decimali), ancora: 'end' };
  }

  const parti = giorni.map((g) => {
    if (!Number.isFinite(g.valore)) return `${g.etichetta} nessun dato`;
    return `${g.etichetta} ${formattaNumero(g.valore, decimali)}${g.sopra ? ' (sopra l\'obiettivo)' : ''}`;
  });
  const ob = obiettivi.length ? (new Set(obiettivi).size === 1 ? `, obiettivo ${formattaNumero(obiettivi[0], decimali)}` : ', obiettivo diverso nei giorni ON e OFF') : '';
  const aria = `${titolo}${unita ? ` (${unita})` : ''}${ob}: ${parti.join(', ')}`;

  return {
    larghezza: W, altezza: H, top, base, punti, segmenti: tratti, obiettivo,
    giorniX: giorni.map((g, i) => ({ x: X(i), etichetta: g.etichetta, oggi: !!g.oggi })),
    oggi, sopra: punti.filter((p) => p.sopra), etichettaOggi, aria,
  };
}

function svgEl(tag, attr = {}, testo) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attr)) if (v !== undefined && v !== null) e.setAttribute(k, String(v));
  if (testo !== undefined) e.textContent = testo;
  return e;
}

let contatore = 0;

/** Disegna il modello come SVG. `colori` = tre token CSS (--md-r1a…), `caldo` = token del punto di oggi. */
export function disegnaGrafico7(modello, { colori = ['--md-r1a', '--md-r2a', '--md-r3a'], caldo = '--md-r3a', anima = true } = {}) {
  const id = ++contatore;
  const { larghezza: W, altezza: H, base } = modello;
  const svg = svgEl('svg', { class: 'md-grafico7__svg', width: W, height: H, viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true', focusable: 'false' });
  const defs = svgEl('defs');
  const linea = svgEl('linearGradient', { id: `md-g7s${id}`, gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: W, y2: 0 });
  [0, 0.55, 1].forEach((o, k) => linea.append(svgEl('stop', { offset: o, style: `stop-color:var(${colori[k]})` })));
  const area = svgEl('linearGradient', { id: `md-g7a${id}`, x1: 0, y1: 0, x2: 0, y2: 1 });
  area.append(svgEl('stop', { offset: 0, style: `stop-color:var(${colori[1]})`, 'stop-opacity': 0.42 }), svgEl('stop', { offset: 1, style: `stop-color:var(${colori[1]})`, 'stop-opacity': 0 }));
  defs.append(linea, area);
  svg.append(defs);
  // Filo di base (in alto e in mezzo sono solo luce: i valori stanno nel testo sotto il grafico)
  svg.append(svgEl('line', { class: 'md-grafico7__filo', x1: LATO - 10, x2: W - LATO + 10, y1: base, y2: base }));
  if (modello.obiettivo) svg.append(svgEl('path', { class: 'md-grafico7__obiettivo', d: modello.obiettivo, fill: 'none' }));
  for (const s of modello.segmenti) if (s.area) svg.append(svgEl('path', { class: 'md-grafico7__area', d: s.area, fill: `url(#md-g7a${id})` }));
  for (const s of modello.segmenti) {
    if (s.punti > 1) svg.append(svgEl('path', { class: `md-grafico7__linea${anima ? ' md-grafico7__linea--anima' : ''}`, d: s.linea, pathLength: 1, fill: 'none', stroke: `url(#md-g7s${id})` }));
  }
  for (const p of modello.punti) if (!p.oggi) svg.append(svgEl('circle', { class: 'md-grafico7__punto', cx: n1(p.x), cy: n1(p.y), r: 3.5 }));
  for (const p of modello.sopra) svg.append(svgEl('path', { class: 'md-grafico7__sopra', d: `M${n1(p.x)} ${n1(p.y - 21)}l7.5 13h-15z`, 'data-sopra': p.etichetta }));
  if (modello.oggi) {
    const o = modello.oggi;
    svg.append(
      svgEl('circle', { class: 'md-grafico7__alone', cx: n1(o.x), cy: n1(o.y), r: 11, style: `fill:var(${caldo})` }),
      svgEl('circle', { class: 'md-grafico7__oggi', cx: n1(o.x), cy: n1(o.y), r: 5.5, style: `fill:var(${caldo})` }),
    );
    if (modello.etichettaOggi) svg.append(svgEl('text', { class: 'md-grafico7__valore', x: n1(modello.etichettaOggi.x), y: n1(modello.etichettaOggi.y), 'text-anchor': modello.etichettaOggi.ancora }, modello.etichettaOggi.testo));
  }
  for (const g of modello.giorniX) svg.append(svgEl('text', { class: `md-grafico7__giorno${g.oggi ? ' md-grafico7__giorno--oggi' : ''}`, x: n1(g.x), y: H - 6, 'text-anchor': 'middle' }, g.etichetta));
  return svg;
}

/**
 * grafico7({ giorni, titolo, unita, decimali, altezza, colori, caldo }) → `.md-grafico7` (role="img", aria-label con tutti i valori).
 * La larghezza segue il contenitore: ResizeObserver ridisegna quando cambia (senza rifare l'animazione di ingresso).
 * L'elemento ha il metodo `aggiorna(nuoviGiorni)` e `disconnetti()`.
 */
export function grafico7({ giorni, titolo, unita, decimali = 0, altezza = ALTEZZA, colori, caldo }) {
  const radice = document.createElement('div');
  radice.className = 'md-grafico7';
  radice.setAttribute('role', 'img');
  let correnti = giorni;
  let larghezza = 0;
  let animato = false; // l'ingresso si anima una volta sola (anche se il primo ridisegno arriva con la larghezza vera)
  let osservatore = null;
  const disegna = () => {
    const modello = modelloGrafico7({ giorni: correnti, larghezza: larghezza || 322, altezza, titolo, unita, decimali });
    radice.setAttribute('aria-label', modello.aria);
    radice.replaceChildren(disegnaGrafico7(modello, { colori, caldo, anima: !animato }));
  };
  disegna();
  if (typeof ResizeObserver === 'function') {
    osservatore = new ResizeObserver((voci) => {
      const w = Math.round(voci[0]?.contentRect?.width ?? 0);
      if (w > 0 && w !== larghezza) { const prima = larghezza; larghezza = w; disegna(); if (prima === 0) animato = true; }
    });
    osservatore.observe(radice);
  }
  radice.aggiorna = (nuovi) => { correnti = nuovi; animato = true; disegna(); };
  radice.disconnetti = () => osservatore?.disconnect();
  return radice;
}
