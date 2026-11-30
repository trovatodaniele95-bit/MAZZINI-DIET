// Benvenuto al primo avvio (U21): tre passi, al massimo tre tocchi.
// 1) cosa sono i giorni OFF e ON  2) data di inizio del piano  3) i dati restano sul telefono: backup e Home.
// Si chiude con `impostazioni.onboardingFatto = true`. "Salta" fa lo stesso senza chiedere nulla.
import { formattaNumero } from '../nucleo/numeri.js';
import { oggiISO, formattaData } from '../nucleo/date.js';

export const titolo = 'Benvenuto';

export function monta(contenitore, ctx) {
  ctx.caricaStile(new URL('./onboarding.css', import.meta.url));
  const { h } = ctx.ui;
  const { store } = ctx;
  const oggi = oggiISO();
  const ob = ctx.catalogo.piano?.obiettivi;
  const intervalloKcal = (t) => (ob?.[t] ? `${formattaNumero(ob[t].kcal[0])}–${formattaNumero(ob[t].kcal[1])} kcal` : '');
  let passo = 0;
  let inizio = oggi;
  const TOTALE = 3;

  function chiudi() {
    try {
      const imp = store.leggi('impostazioni', {});
      store.scrivi('impostazioni', { ...imp, onboardingFatto: true });
    } catch (e) { ctx.ui.toast(e.message, { tipo: 'errore' }); }
    ctx.naviga('oggi');
  }

  function salvaInizioEAvanti() {
    try {
      const imp = store.leggi('impostazioni', {});
      store.scrivi('impostazioni', { ...imp, dataInizioPiano: inizio });
    } catch (e) { ctx.ui.toast(e.message, { tipo: 'errore' }); return; }
    passo = 2;
    disegna();
  }

  function contenutoPasso() {
    if (passo === 0) {
      return [
        h('h2', { id: 'benv-titolo', tabindex: '-1' }, 'Giorni OFF e giorni ON'),
        h('p', {}, 'Il piano ha due tipi di giornata. In Oggi scegli quale vale per te con un tocco.'),
        h('ul', { class: 'md-lista' },
          h('li', { class: 'md-voce benv__tipo' },
            h('div', { class: 'md-voce__corpo' }, h('span', { class: 'md-badge md-badge--off' }, 'OFF'), h('p', { class: 'md-voce__dettaglio' }, 'Giorno normale, senza allenamento intenso.')),
            h('span', { class: 'md-voce__fine' }, intervalloKcal('OFF'))),
          h('li', { class: 'md-voce benv__tipo' },
            h('div', { class: 'md-voce__corpo' }, h('span', { class: 'md-badge md-badge--on' }, 'ON'), h('p', { class: 'md-voce__dettaglio' }, 'Giorno di allenamento: più carboidrati e più kcal.')),
            h('span', { class: 'md-voce__fine' }, intervalloKcal('ON')))),
        h('p', { class: 'md-secondario' }, `Oggi è ${formattaData(oggi, 'lungo')}: si parte con OFF e lo cambi quando vuoi.`),
      ];
    }
    if (passo === 1) {
      return [
        h('h2', { id: 'benv-titolo', tabindex: '-1' }, 'Quando inizia il piano?'),
        h('p', {}, 'Serve per contare le settimane nei Progressi. Puoi cambiarla in Impostazioni.'),
        h('div', { class: 'md-card' }, h('div', { class: 'md-campo-gruppo' },
          h('label', { for: 'benv-data' }, 'Data di inizio'),
          h('input', { id: 'benv-data', class: 'md-campo', type: 'date', value: inizio, max: oggi, onChange: (e) => { inizio = e.target.value || oggi; } }),
        )),
      ];
    }
    return [
      h('h2', { id: 'benv-titolo', tabindex: '-1' }, 'I tuoi dati restano qui'),
      h('p', {}, 'Diario, misure e ricette stanno solo su questo iPhone, senza server. Se cancelli i dati di Safari o disinstalli l\'app, si perdono.'),
      h('ul', { class: 'md-card benv__elenco' },
        h('li', {}, h('strong', {}, 'Backup: '), 'ogni tanto tocca Impostazioni → Backup → Esporta e salva il file in iCloud Drive. L\'app te lo ricorda dopo 14 giorni.'),
        h('li', {}, h('strong', {}, 'Schermata Home: '), 'in Safari tocca Condividi → Aggiungi alla schermata Home, così si apre a schermo intero e funziona anche offline.'),
      ),
      h('p', { class: 'md-secondario' }, 'La guida completa è in docs/iphone.md del repository.'),
    ];
  }

  function disegna() {
    contenitore.replaceChildren(
      h('div', { class: 'benv' },
        h('div', { class: 'benv__passi', role: 'img', 'aria-label': `Passo ${passo + 1} di ${TOTALE}` },
          Array.from({ length: TOTALE }, (_, i) => h('span', { class: 'benv__punto' + (i === passo ? ' benv__punto--attivo' : '') }))),
        h('h1', { class: 'md-vista__titolo' }, 'Benvenuto in Mazzini Diet'),
        h('div', { class: 'md-pila' }, contenutoPasso()),
        h('div', { class: 'benv__azioni' },
          passo === 0 && h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: () => { passo = 1; disegna(); } }, 'Avanti'),
          passo === 1 && h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: salvaInizioEAvanti }, 'Avanti'),
          passo === 2 && h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: chiudi }, 'Inizia'),
          h('button', { class: 'md-btn md-btn--fantasma md-btn--blocco', type: 'button', onClick: chiudi }, passo === 2 ? 'Chiudi' : 'Salta'),
        ),
      ),
    );
    contenitore.querySelector('#benv-titolo')?.focus({ preventScroll: true });
  }
  // A17: durante il benvenuto niente barra schede, niente azioni in intestazione e titolo vuoto (c'è già l'h1): "Salta" è l'uscita.
  document.body.classList.add('md-benvenuto');
  const titoloHeader = document.getElementById('md-titolo');
  if (titoloHeader) titoloHeader.textContent = '';
  disegna();
  return () => document.body.classList.remove('md-benvenuto');
}
