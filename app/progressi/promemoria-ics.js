// Promemoria per il Calendario di iOS (F18 punto 2, W20): file .ics generato in locale, nessun dato lascia il telefono.
// Modulo puro: pesata ogni mattina, vita il lunedì, backup il primo del mese; ogni evento ricorrente ha un avviso (VALARM).
import { aggiungiGiorni, giornoSettimana } from '../nucleo/date.js';

export const NOME_FILE_ICS = 'promemoria-mazzini-diet.ics';

/** Eventi ricorrenti: `quando(oggi)` → prima data utile. Orari "fluttuanti" (ora locale del telefono). */
const EVENTI = [
  { id: 'pesata', titolo: 'Pesati a digiuno', nota: 'Mazzini Diet: inserisci il peso in Progressi.', ora: '073000', regola: 'FREQ=DAILY', primo: (oggi) => oggi },
  {
    id: 'vita', titolo: 'Misura la vita', nota: "Mazzini Diet: vita all'ombelico, ogni lunedì.", ora: '074000', regola: 'FREQ=WEEKLY;BYDAY=MO',
    primo: (oggi) => { let d = oggi; while (giornoSettimana(d) !== 'lun') d = aggiungiGiorni(d, 1); return d; },
  },
  {
    id: 'backup', titolo: 'Esporta il backup', nota: 'Mazzini Diet: Impostazioni, Esporta backup (i dati sono solo su questo telefono).', ora: '200000', regola: 'FREQ=MONTHLY;BYMONTHDAY=1',
    primo: (oggi) => { let d = oggi; while (d.slice(8) !== '01') d = aggiungiGiorni(d, 1); return d; },
  },
];

/** Testo di un valore ICS: virgole, punti e virgola, a capo e backslash vanno protetti. */
const esc = (t) => String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Piega le righe oltre 75 byte (RFC 5545 §3.1): CRLF + spazio. */
function piega(riga) {
  const enc = new TextEncoder();
  if (enc.encode(riga).length <= 75) return riga;
  const parti = []; let corrente = '';
  for (const c of riga) {
    const limite = parti.length ? 74 : 75;
    if (enc.encode(corrente + c).length > limite) { parti.push(corrente); corrente = c; } else corrente += c;
  }
  parti.push(corrente);
  return parti.join('\r\n ');
}

/**
 * generaIcs({ oggi: 'AAAA-MM-GG', adesso: Date }) → testo .ics (righe separate da CRLF).
 */
export function generaIcs({ oggi, adesso = new Date() } = {}) {
  const stamp = adesso.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const righe = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mazzini Diet//Promemoria//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const e of EVENTI) {
    righe.push(
      'BEGIN:VEVENT',
      `UID:${e.id}@mazzini-diet`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${e.primo(oggi).replace(/-/g, '')}T${e.ora}`,
      'DURATION:PT10M',
      `RRULE:${e.regola}`,
      `SUMMARY:${esc(e.titolo)}`,
      `DESCRIPTION:${esc(e.nota)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.titolo)}`, 'TRIGGER:PT0M', 'END:VALARM',
      'END:VEVENT');
  }
  righe.push('END:VCALENDAR');
  return righe.map(piega).join('\r\n') + '\r\n';
}

/** Passa il file al foglio di condivisione di iOS (da lì "Calendario") o, se non c'è, lo scarica. → 'condiviso' | 'scaricato' | 'annullato' */
export async function consegnaIcs(testo, { navigatore = globalThis.navigator, documento = globalThis.document } = {}) {
  const file = new File([testo], NOME_FILE_ICS, { type: 'text/calendar' });
  if (navigatore?.canShare?.({ files: [file] })) {
    try { await navigatore.share({ files: [file], title: 'Promemoria Mazzini Diet' }); return 'condiviso'; } catch (e) { if (e?.name === 'AbortError') return 'annullato'; }
  }
  const url = URL.createObjectURL(file);
  const a = documento.createElement('a');
  a.href = url; a.download = NOME_FILE_ICS;
  documento.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'scaricato';
}
