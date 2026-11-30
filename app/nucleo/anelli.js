// Tre anelli luminosi concentrici (Design D2, DECISIONI 47): kcal, proteine, acqua.
// Gradiente per anello (token --md-r1a/b, --md-r2a/b, --md-r3a/b), traccia, alone, punta luminosa, testo centrale facoltativo.
// Il modello (geometria, percentuali, testo per VoiceOver) è puro e testabile senza DOM; il disegno usa solo SVG e CSS (grafici.css).
// Animazione di riempimento all'apertura: solo stroke-dashoffset e transform, ferma con prefers-reduced-motion (grafici.css).
// Oltre il 100 % l'anello resta pieno e compare «oltre» con parola + icona (mai solo il colore) nella legenda, nell'aria-label e,
// se manca la legenda, in un'etichetta sotto gli anelli.
import { icona } from './ui.js';
import { formattaNumero } from './numeri.js';

const NS = 'http://www.w3.org/2000/svg';

/** Geometria del disegno (unità del viewBox 0 0 160 160). Raggi dall'esterno verso l'interno: kcal, proteine, acqua. */
export const GEOMETRIA = Object.freeze({ lato: 160, centro: 80, spessore: 11, raggi: Object.freeze([64, 49, 34]), alone: 9, punta: 7.5, luce: 2.6 });

/** Tre anelli del riepilogo: id, etichetta, unità e token colore (indice 1-3 = --md-r1…r3). */
export const ANELLI_PREDEFINITI = Object.freeze([
  { id: 'kcal', etichetta: 'Kcal', unita: 'kcal' },
  { id: 'proteine', etichetta: 'Proteine', unita: 'g' },
  { id: 'acqua', etichetta: 'Acqua', unita: 'L' },
]);

/**
 * avanzamento(valore, obiettivo, {segnalaOltre}) → { frazione 0–1 (limitata), percentuale (intera, non limitata), oltre }.
 * Obiettivo mancante o non positivo, valore non valido: tutto a zero. `oltre` solo se richiesto e valore > obiettivo.
 */
export function avanzamento(valore, obiettivo, { segnalaOltre = false } = {}) {
  const v = Number(valore);
  const o = Number(obiettivo);
  if (!Number.isFinite(v) || !Number.isFinite(o) || o <= 0 || v <= 0) return { frazione: 0, percentuale: 0, oltre: false };
  const rapporto = v / o;
  return { frazione: Math.min(1, rapporto), percentuale: Math.round(rapporto * 100), oltre: segnalaOltre && v > o };
}

/** Numero all'italiana senza zeri inutili: 2,50 → «2,5», 1640 → «1.640». `dec` = decimali massimi (predefinito 1). */
const num = (x, dec = 1) => formattaNumero(x, dec).replace(/,(\d*?)0+$/, (m, d) => (d ? `,${d}` : ''));

/** Valore con unità come lo si legge: 1640 kcal, 112 g, 1,5 L. */
function testoValore(a, x) {
  return `${num(x, a.decimali)} ${a.unita}`;
}

/**
 * modelloAnelli(anelli) → [{ …anello, indice, raggio, circonferenza, frazione, percentuale, oltre, spostamento, angolo }]
 * anelli: [{ id, etichetta, valore, obiettivo, unita, decimali?, segnalaOltre? }] (fino a 3, in ordine esterno → interno).
 * spostamento = stroke-dashoffset dell'arco (circonferenza × (1 − frazione)); angolo = posizione della punta, in gradi dalle ore 12.
 */
export function modelloAnelli(anelli) {
  return anelli.slice(0, GEOMETRIA.raggi.length).map((a, indice) => {
    const raggio = GEOMETRIA.raggi[indice];
    const circonferenza = 2 * Math.PI * raggio;
    const { frazione, percentuale, oltre } = avanzamento(a.valore, a.obiettivo, { segnalaOltre: !!a.segnalaOltre });
    return {
      ...a, indice, raggio, circonferenza, frazione, percentuale, oltre,
      spostamento: circonferenza * (1 - frazione),
      angolo: frazione * 360,
    };
  });
}

/** Testo per VoiceOver: valori, obiettivi e percentuali di ogni anello; «oltre l'obiettivo» dove serve. */
export function descriviAnelli(modello) {
  const parti = modello.map((a) => {
    const base = `${a.etichetta.toLowerCase()} ${testoValore(a, a.valore)} su ${testoValore(a, a.obiettivo)}, ${a.percentuale}%`;
    return a.oltre ? `${base}, oltre l'obiettivo` : base;
  });
  return `Anelli: ${parti.join('; ')}`;
}

function svgEl(tag, attr = {}) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attr)) if (v !== undefined && v !== null) e.setAttribute(k, String(v));
  return e;
}
function htmlEl(tag, classe, ...figli) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  for (const f of figli) if (f !== null && f !== undefined && f !== false) e.append(f instanceof Node ? f : document.createTextNode(String(f)));
  return e;
}

let contatore = 0;

/** Il disegno SVG dei tre anelli (senza legenda). */
function disegnaSvg(modello, { dimensione, centro }) {
  const id = ++contatore;
  const { lato, centro: c, spessore, alone, punta, luce } = GEOMETRIA;
  const svg = svgEl('svg', { class: 'md-anelli__svg', width: dimensione, height: dimensione, viewBox: `0 0 ${lato} ${lato}`, 'aria-hidden': 'true', focusable: 'false' });
  const defs = svgEl('defs');
  modello.forEach((a) => {
    const g = svgEl('linearGradient', { id: `md-ag${id}-${a.indice}`, x1: 0, y1: 1, x2: 1, y2: 0 });
    g.append(svgEl('stop', { offset: 0, style: `stop-color:var(--md-r${a.indice + 1}a)` }), svgEl('stop', { offset: 1, style: `stop-color:var(--md-r${a.indice + 1}b)` }));
    defs.append(g);
  });
  svg.append(defs);
  const ruotato = svgEl('g', { transform: `rotate(-90 ${c} ${c})` });
  for (const a of modello) {
    const pieno = a.frazione >= 0.999;
    const dash = { 'stroke-dasharray': a.circonferenza.toFixed(1), 'stroke-dashoffset': (pieno ? 0 : a.spostamento).toFixed(1) };
    const base = { cx: c, cy: c, r: a.raggio, fill: 'none', 'stroke-linecap': 'round', ...dash, style: `--c:${a.circonferenza.toFixed(1)}`, stroke: `url(#md-ag${id}-${a.indice})` };
    ruotato.append(svgEl('circle', { class: 'md-anelli__traccia', cx: c, cy: c, r: a.raggio, fill: 'none', 'stroke-width': spessore }));
    if (a.frazione > 0) {
      ruotato.append(
        svgEl('circle', { ...base, class: 'md-anelli__alone md-anelli__arco', 'stroke-width': spessore + alone }),
        svgEl('circle', { ...base, class: 'md-anelli__arco', 'stroke-width': spessore, 'data-anello': a.id }),
        (() => {
          const punto = svgEl('g', { class: 'md-anelli__punta', style: `transform:rotate(${a.angolo.toFixed(1)}deg);--a:${a.angolo.toFixed(1)}deg` });
          punto.append(
            svgEl('circle', { cx: c + a.raggio, cy: c, r: punta, style: `fill:var(--md-r${a.indice + 1}b)`, opacity: 0.28 }),
            svgEl('circle', { cx: c + a.raggio, cy: c, r: luce, fill: '#fff', opacity: 0.95 }),
          );
          return punto;
        })(),
      );
    }
  }
  svg.append(ruotato);
  if (centro) {
    const t = svgEl('text', { class: 'md-anelli__centro', x: c, y: c + 6, 'text-anchor': 'middle' });
    t.textContent = centro;
    svg.append(t);
  }
  return svg;
}

/** Legenda: puntino a gradiente, etichetta con percentuale (o «oltre» con icona), valore. */
function disegnaLegenda(modello) {
  const legenda = htmlEl('div', 'md-anelli__legenda');
  for (const a of modello) {
    const i = htmlEl('i', 'md-anelli__puntino');
    i.style.setProperty('--ga', `var(--md-r${a.indice + 1}a)`);
    i.style.setProperty('--gb', `var(--md-r${a.indice + 1}b)`);
    const etichetta = htmlEl('span', 'md-anelli__etichetta', `${a.etichetta} · ${a.percentuale}%`);
    if (a.oltre) etichetta.append(htmlEl('span', 'md-anelli__oltre', icona('attenzione'), 'oltre'));
    const numero = htmlEl('span', 'md-anelli__numero', num(a.valore, a.decimali), htmlEl('small', '', ` / ${num(a.obiettivo, a.decimali)} ${a.unita}`));
    legenda.append(htmlEl('div', 'md-anelli__voce', i, etichetta, numero));
  }
  return legenda;
}

/**
 * anelli({ anelli, dimensione = 152, centro, legenda = true, etichetta }) → elemento `.md-anelli` (role="img", aria-label con tutti i valori).
 * `centro`: testo al centro (es. «80%»), omesso sotto i 96 px di lato. `legenda: false` → solo i tre anelli; l'indicatore «oltre» compare allora sotto.
 */
export function anelli({ anelli: voci, dimensione = 152, centro = null, legenda = true, etichetta = null }) {
  const modello = modelloAnelli(voci);
  const radice = htmlEl('div', `md-anelli${legenda ? ' md-anelli--con-legenda' : ''}`);
  radice.setAttribute('role', 'img');
  radice.setAttribute('aria-label', etichetta ?? descriviAnelli(modello));
  radice.style.setProperty('--md-anelli-lato', `${dimensione}px`);
  const figura = htmlEl('div', 'md-anelli__figura');
  figura.append(disegnaSvg(modello, { dimensione, centro: dimensione >= 96 ? centro : null }));
  radice.append(figura);
  if (legenda) radice.append(disegnaLegenda(modello));
  else {
    const oltre = modello.find((a) => a.oltre);
    if (oltre) figura.append(htmlEl('span', 'md-anelli__oltre md-anelli__oltre--solo', icona('attenzione'), `${oltre.etichetta} oltre`));
  }
  return radice;
}
