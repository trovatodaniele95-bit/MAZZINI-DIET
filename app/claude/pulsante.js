// Foglio "Chiedi a Claude" (SPEC §6.8 e §5.9). Nessuna chiamata di rete: il testo va a claude.ai con un link.
import { costruisciDatiPrompt } from './dati.js';
import { promptAdattato, linkClaude, LIMITE_URL } from './prompt.js';
import { formattaData } from '../nucleo/date.js';
import { formattaKcal, formattaNumero } from '../nucleo/numeri.js';

const PROFILO_PREDEFINITO = { nome: 'Daniele', altezzaCm: null, annoNascita: null, note: '' };
const ATTESA_RIPIEGO_MS = 1500;

/** Apre il foglio con la domanda, il contatore dei caratteri e i pulsanti di apertura. */
export async function apri(ctx) {
  ctx.caricaStile(new URL('./claude.css', import.meta.url));
  const { h, apriFoglio, toast } = ctx.ui;
  const oggi = ctx.oggiISO();
  const impostazioni = { aggiustamentoKcal: 0, schemaClaude: 'claude', ...ctx.store.leggi('impostazioni', {}) };
  const schema = impostazioni.schemaClaude === 'https' ? 'https' : 'claude';

  let base;
  try {
    base = costruisciDatiPrompt({
      catalogo: ctx.catalogo,
      oggi,
      diario: ctx.store.leggi('diario', {}),
      misure: ctx.store.leggi('misure', { giorni: {} })?.giorni ?? {},
      profilo: { ...PROFILO_PREDEFINITO, ...ctx.store.leggi('profilo', {}) },
      impostazioni,
      domanda: '',
    });
  } catch (e) {
    console.error(e);
    toast('Non riesco a preparare il riepilogo della giornata', { tipo: 'errore' });
    return;
  }

  const campoDomanda = h('textarea', {
    id: 'claude-domanda', class: 'md-campo claude-domanda', rows: '4',
    placeholder: 'Scrivi qui la tua domanda', 'aria-label': 'La tua domanda',
    onInput: () => aggiorna(),
  });
  const contatore = h('p', { class: 'md-secondario claude-contatore', 'aria-live': 'polite' });
  const linkBrowser = h('a', { class: 'md-btn md-btn--secondario md-btn--blocco', target: '_blank', rel: 'noopener' }, 'Apri claude.ai nel browser');
  const ripiego = h('div', { class: 'md-pila' }, linkBrowser);
  ripiego.hidden = true;

  /** Testo e link aggiornati dalla domanda corrente. */
  function calcola() {
    const p = promptAdattato({ ...base, domanda: campoDomanda.value }, { limite: LIMITE_URL, schema });
    return { ...p, urlBrowser: linkClaude(p.testo, { schema: 'https' }) };
  }

  function aggiorna() {
    const p = calcola();
    contatore.textContent = `${formattaNumero(p.url.length)} / ${formattaNumero(LIMITE_URL)} caratteri${p.troncato ? ' · domanda accorciata per entrare nel limite' : ''}`;
    linkBrowser.href = p.urlBrowser;
  }

  function apriInClaude() {
    const p = calcola();
    location.href = p.url;
    if (schema === 'claude') {
      // Se la pagina è ancora visibile dopo un momento, il collegamento dell'app non si è aperto: si propone il browser.
      setTimeout(() => { if (document.visibilityState === 'visible') ripiego.hidden = false; }, ATTESA_RIPIEGO_MS);
    }
  }

  async function copiaTesto() {
    try {
      await navigator.clipboard.writeText(calcola().testo);
      toast('Testo copiato', { tipo: 'ok' });
    } catch {
      toast('Non riesco a copiare: seleziona il testo a mano', { tipo: 'errore' });
    }
  }

  const mangiatoKcal = base.totaliMangiato.kcal;
  const contenuto = h('div', { class: 'md-pila claude' },
    h('p', { class: 'claude-riepilogo' }, `${formattaData(oggi, 'lungo')} · ${formattaKcal(mangiatoKcal)} mangiate finora`),
    h('label', { class: 'claude-etichetta', for: 'claude-domanda' }, 'La tua domanda'),
    campoDomanda,
    contatore,
    h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: apriInClaude }, 'Apri in Claude'),
    h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: copiaTesto }, 'Copia testo'),
    ripiego,
  );

  apriFoglio({ titolo: 'Chiedi a Claude', contenuto });
  aggiorna();
}
