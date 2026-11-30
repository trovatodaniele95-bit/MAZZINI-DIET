// Icone locali di Spesa (le icone condivise stanno in app/nucleo/icone.js, fuori dal perimetro di questo pacchetto).
const SVG = 'http://www.w3.org/2000/svg';

/** Casa: per le voci "già in dispensa" (U19). Stesso stile lineare delle icone dell'app. */
export function iconaCasa() {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'md-icona');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML = '<path d="M4 11l8-6.5 8 6.5"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5.5h4V20"/>'; // contenuto statico
  return svg;
}

/** Tre puntini in un cerchio ("ellipsis.circle"): pulsante "Altro" nell'intestazione (A14). */
export function iconaAltro() {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'md-icona');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML = '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="12" r=".8"/><circle cx="12" cy="12" r=".8"/><circle cx="16" cy="12" r=".8"/>'; // contenuto statico
  return svg;
}
