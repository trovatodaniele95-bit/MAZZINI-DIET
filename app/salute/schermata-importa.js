// Importa da Salute (SPEC §6.7): appunti, testo incollato o frammento dell'URL → anteprima → unione nelle misure.
import { analizzaSalute, unisciMisure, unisciAllenamenti, decodificaFrammento, MOTIVI_SCARTO } from './importa.js';
import { formattaNumero } from '../nucleo/numeri.js';
import { formattaData } from '../nucleo/date.js';

export const titolo = 'Importa';

const AVVISO_SAFARI = 'Sei in Safari: i dati salvati qui NON compaiono nell\'app installata sulla Home. Usa il metodo degli appunti oppure tocca "Copia per l\'app".';
const MISURE_VUOTE = { giorni: {} };
const conta = (o) => Object.keys(o ?? {}).length;

function elencoFonti(valore) {
  if (Array.isArray(valore)) return valore.map((f) => String(f).trim()).filter(Boolean);
  if (typeof valore === 'string') return valore.split(',').map((f) => f.trim()).filter(Boolean);
  return ['fitbit', 'google'];
}

export async function monta(contenitore, ctx, rotta) {
  ctx.caricaStile(new URL('./salute.css', import.meta.url));
  const { h, toast, avviso } = ctx.ui;
  const { store } = ctx;
  const radice = h('div', { class: 'sa' });
  contenitore.append(radice);

  let origine = 'testo';
  let anteprima = null; // {risultato}
  let errore = '';
  let svuotaAppunti = true; // dopo l'import da appunti, con consenso (casella), il testo con peso e sonno non resta negli appunti (W18)

  const area = h('textarea', {
    class: 'md-campo sa__testo', id: 'sa-testo', rows: '5', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off',
    placeholder: 'Incolla qui il testo copiato dal Comando rapido "Mazzini Salute"',
    onInput: () => { origine = 'testo'; aggiorna(); },
  });
  const zonaEsito = h('div', { class: 'sa__anteprima', 'aria-live': 'polite' });

  /* ---------- Payload nel frammento ---------- */
  const grezzo = (rotta?.parametri ?? []).join('/');
  let daFrammento = false;
  if (grezzo) {
    try {
      area.value = decodificaFrammento(grezzo);
      origine = 'frammento';
      daFrammento = true;
    } catch {
      errore = 'Il link non è valido: i dati nel frammento sono rovinati.';
    }
    // il dato sparisce dalla cronologia
    try { history.replaceState(null, '', '#/importa'); } catch { /* ambiente senza history */ }
  }

  function leggiFonti() {
    return elencoFonti(store.leggi('impostazioni', {}).fontiAttivita);
  }

  function aggiorna() {
    errore = '';
    anteprima = null;
    const testo = area.value.trim();
    if (testo) {
      try { anteprima = analizzaSalute(testo, { fontiAttivita: leggiFonti() }); } catch (e) { errore = e.message; }
    }
    disegnaEsito();
  }

  function cella(v, dec = 0, fn = (x) => x) { return typeof v === 'number' ? formattaNumero(fn(v), dec) : '–'; }

  /** Note sotto l'anteprima: scarti con motivo, fonti ignorate, doppioni, campioni senza fonte. */
  function noteAnteprima(a) {
    const righe = [];
    const motivi = Object.entries(a.motivi ?? {}).map(([k, n]) => `${MOTIVI_SCARTO[k] ?? k}: ${n}`);
    righe.push(`Campioni scartati: ${a.scartati}${motivi.length ? ` (${motivi.join(', ')})` : ''}.`);
    if (a.duplicati) righe.push(`Campioni doppi ignorati: ${a.duplicati}.`);
    if (a.ignorati?.n) {
      righe.push(`${a.ignorati.n} campioni di passi, calorie o sonno ignorati perché la fonte (${a.ignorati.fonti.join(', ')}) non è tra le fonti attività: se servono, aggiungila in Impostazioni → Fonti attività.`);
    }
    if (a.senzaFonte) righe.push(`${a.senzaFonte} campioni senza fonte usati solo nei giorni senza dati dalle fonti attività.`);
    return righe.map((t) => h('p', { class: 'sa__nota' }, t));
  }

  function disegnaEsito() {
    zonaEsito.replaceChildren();
    if (errore) { zonaEsito.append(avviso('errore', errore)); return; }
    if (!anteprima) return;
    const giorni = Object.entries(anteprima.giorni);
    const allenamenti = Object.entries(anteprima.allenamenti ?? {});
    if (!giorni.length && !allenamenti.length) {
      zonaEsito.append(avviso('attenzione', 'Nessuna misura utilizzabile nel testo: controlla date, valori e fonti.'), ...noteAnteprima(anteprima));
      return;
    }
    const righe = giorni.map(([d, m]) => h('tr', {},
      h('th', { scope: 'row' }, formattaData(d, 'giorno-mese')),
      h('td', {}, cella(m.peso, 2)),
      h('td', {}, cella(m.massaGrassa, 1)),
      h('td', {}, cella(m.passi)),
      h('td', {}, typeof m.energiaAttiva === 'number'
        ? formattaNumero(m.energiaAttiva + (m.energiaRiposo ?? 0)) + (typeof m.energiaRiposo === 'number' ? '' : ' (attive)')
        : '–'),
      h('td', {}, cella(m.sonnoMin, 1, (x) => x / 60))));
    const righeAllenamenti = allenamenti.map(([d, a]) => h('li', { class: 'sa__allenamento' },
      h('strong', {}, formattaData(d, 'giorno-mese')), ` ${formattaNumero(a.minuti)} min · ${a.tipi.join(', ')}`));
    zonaEsito.append(h('section', { class: 'md-card md-pila' }, ...[
      h('h3', { class: 'sa__titolo' }, `Anteprima: ${giorni.length} ${giorni.length === 1 ? 'giorno' : 'giorni'}`),
      giorni.length > 0 && h('div', { class: 'sa__tabella-scroll' }, h('table', { class: 'sa__tabella' },
        h('thead', {}, h('tr', {}, ...['Giorno', 'Peso', 'Grasso', 'Passi', 'Kcal', 'Sonno'].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, righe))),
      allenamenti.length > 0 && h('div', { class: 'sa__allenamenti' },
        h('h3', { class: 'sa__titolo' }, `Allenamenti: ${allenamenti.length} ${allenamenti.length === 1 ? 'giorno' : 'giorni'}`),
        h('ul', { class: 'sa__elenco' }, righeAllenamenti),
        h('p', { class: 'sa__nota' }, 'In Oggi i giorni con allenamento potranno proporti il giorno ON.')),
      ...noteAnteprima(anteprima),
      origine === 'appunti' && h('div', { class: 'sa__svuota' },
        h('span', { class: 'sa__svuota-testo' }, 'Svuota gli appunti dopo l\'import (i dati di Salute non restano copiati)'),
        ctx.ui.interruttore({ acceso: svuotaAppunti, etichetta: 'Svuota gli appunti dopo l\'import', onCambio: (v) => { svuotaAppunti = v; } })),
      h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: conferma }, 'Importa'),
    ].filter(Boolean)));
  }

  function conferma() {
    if (!anteprima || !(conta(anteprima.giorni) || conta(anteprima.allenamenti))) return;
    try {
      const n = conta(anteprima.giorni);
      if (n) store.aggiorna('misure', (m) => unisciMisure(m && m.giorni ? m : MISURE_VUOTE, anteprima), MISURE_VUOTE);
      if (conta(anteprima.allenamenti)) store.aggiorna('allenamenti', (a) => unisciAllenamenti(a, anteprima.allenamenti), {});
      store.aggiorna('salute-log', (log) => [...(Array.isArray(log) ? log : []),
        { il: new Date().toISOString(), giorni: n, allenamenti: conta(anteprima.allenamenti), scartati: anteprima.scartati, origine }].slice(-20), []);
      const na = conta(anteprima.allenamenti);
      let svuotati = false;
      if (origine === 'appunti' && svuotaAppunti) {
        try { navigator.clipboard.writeText('').catch(() => {}); svuotati = true; } catch { /* appunti non scrivibili */ }
      }
      toast(`Importati ${n} ${n === 1 ? 'giorno' : 'giorni'}${na ? ` e ${na} ${na === 1 ? 'allenamento' : 'allenamenti'}` : ''}${svuotati ? ' e appunti svuotati' : ''}`, { tipo: 'ok' });
      ctx.naviga('progressi');
    } catch (e) {
      toast(e.message, { tipo: 'errore' });
    }
  }

  async function incolla() {
    try {
      const t = await navigator.clipboard.readText();
      if (!t || !t.trim()) { toast('Gli appunti sono vuoti', { tipo: 'attenzione' }); return; }
      area.value = t;
      origine = 'appunti';
      aggiorna();
    } catch {
      toast('Non riesco a leggere gli appunti: incolla il testo a mano nell\'area qui sotto.', { tipo: 'attenzione' });
      area.focus();
    }
  }

  async function copiaPerApp() {
    try {
      await navigator.clipboard.writeText(area.value);
      toast('Copiato: apri l\'app dalla Home e usa "Incolla dagli appunti"', { tipo: 'ok' });
    } catch {
      toast('Non riesco a copiare: seleziona il testo e copialo a mano.', { tipo: 'attenzione' });
    }
  }

  const inSafari = navigator.standalone !== true;
  radice.append(...[
    (daFrammento && inSafari) && avviso('attenzione', AVVISO_SAFARI),
    h('div', { class: 'md-card sa__passi' },
      h('p', { class: 'md-secondario' }, 'Esegui il Comando rapido "Mazzini Salute" sull\'iPhone: copia i dati negli appunti. Poi tocca "Incolla dagli appunti". Rifare l\'import non crea doppioni.'),
      h('div', { class: 'sa__azioni' },
        h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: incolla }, 'Incolla dagli appunti'),
        ...((daFrammento && inSafari) ? [h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: copiaPerApp }, 'Copia per l\'app')] : [])),
      h('div', { class: 'md-campo-gruppo' }, h('label', { for: 'sa-testo' }, 'Oppure incolla il testo qui'), area)),
    zonaEsito,
  ].filter(Boolean));
  if (area.value) aggiorna(); else disegnaEsito();
  if (errore) disegnaEsito();
}
