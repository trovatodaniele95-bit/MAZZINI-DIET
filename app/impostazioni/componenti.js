// Vetrina dei componenti del design system nei loro stati: riferimento per le tappe successive.
import { ICONE } from '../nucleo/icone.js';

const COLORI = [
  'sfondo', 'superficie', 'superficie-2', 'bordo', 'testo', 'testo-2', 'accento', 'on', 'off', 'ok', 'attenzione', 'errore', 'p', 'c', 'g', 'fibre',
];

export function vetrina(radice, ctx) {
  const { h, icona, toast, apriFoglio, conferma, segmentato, campoGrammi, barraMacro, anello, vuoto, avviso, spunta, selettoreAlimento } = ctx.ui;
  const blocco = (titolo, ...figli) => h('div', { class: 'md-vetrina__blocco' }, h('div', { class: 'md-etichetta' }, titolo), ...figli);
  const riga = (...figli) => h('div', { class: 'md-vetrina__riga' }, ...figli);

  const foglioDemo = () => apriFoglio({
    titolo: 'Foglio di prova',
    contenuto: h('div', { class: 'md-pila' }, h('p', {}, 'Si chiude con ✕, toccando fuori, con Esc o trascinando verso il basso.'),
      h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: () => toast('Fatto', { tipo: 'ok' }) }, 'Azione')),
  });

  const parti = [
    blocco('Colori (token)', h('div', { class: 'md-vetrina__campioni' },
      COLORI.map((c) => h('div', { class: 'md-vetrina__campione', style: `background:var(--md-${c})` }, h('span', {}, c))))),

    blocco('Tipografia',
      h('div', { style: 'font-size:var(--md-t-titolo-grande);font-weight:var(--md-w-bold)', class: 'md-num' }, '2.475'),
      h('h1', {}, 'Titolo schermata 28'), h('h2', {}, 'Titolo card 20'), h('p', {}, 'Corpo 16'),
      h('p', { class: 'md-secondario' }, 'Secondario 14'), h('p', { class: 'md-etichetta' }, 'Etichetta 12')),

    blocco('Pulsanti (md-btn)',
      riga(h('button', { class: 'md-btn md-btn--primario', type: 'button' }, 'Primario'),
        h('button', { class: 'md-btn md-btn--secondario', type: 'button' }, 'Secondario'),
        h('button', { class: 'md-btn md-btn--fantasma', type: 'button' }, 'Fantasma'),
        h('button', { class: 'md-btn md-btn--pericolo', type: 'button' }, 'Pericolo')),
      riga(h('button', { class: 'md-btn md-btn--primario', type: 'button', disabled: true }, 'Disattivato'),
        h('button', { class: 'md-btn md-btn--secondario md-btn--icona', type: 'button', 'aria-label': 'Aggiungi' }, icona('aggiungi')))),

    blocco('Card', h('div', { class: 'md-card' }, 'md-card'), h('div', { class: 'md-card md-card--attiva' }, 'md-card--attiva')),

    blocco('Controllo segmentato',
      segmentato({ etichetta: 'Giorno', valore: 'ON', opzioni: [{ valore: 'OFF', etichetta: 'OFF' }, { valore: 'ON', etichetta: 'ON' }] }),
      segmentato({ etichetta: 'Esempio', valore: 'b', blocco: true, opzioni: [{ valore: 'a', etichetta: 'Uno' }, { valore: 'b', etichetta: 'Due' }, { valore: 'c', etichetta: 'Tre' }] })),

    blocco('Chip', h('div', { class: 'md-chip-gruppo' },
      h('button', { class: 'md-chip md-chip--attivo', type: 'button' }, 'Attivo'), h('button', { class: 'md-chip', type: 'button' }, 'Normale'),
      h('button', { class: 'md-chip', type: 'button' }, icona('frigo'), 'Con icona'))),

    blocco('Campi',
      h('input', { class: 'md-campo', type: 'text', placeholder: 'Campo di testo' }),
      h('input', { class: 'md-campo', type: 'text', value: 'Con errore', 'aria-invalid': 'true' }),
      h('span', { class: 'md-campo-errore' }, 'Messaggio di errore sotto il campo'),
      h('select', { class: 'md-campo' }, h('option', {}, 'Selezione A'), h('option', {}, 'Selezione B')),
      h('textarea', { class: 'md-campo', placeholder: 'Area di testo' }),
      h('input', { class: 'md-campo', type: 'text', value: 'Disattivato', disabled: true })),

    blocco('Grammi (md-grammi)', campoGrammi({ valore: 100, passo: 5 }), campoGrammi({ valore: 200, passo: 10, ml: true })),

    blocco('Barre macro (md-barra)',
      barraMacro({ etichetta: 'Proteine', valore: 154.9, min: 170, max: 190, colore: 'var(--md-p)' }),
      barraMacro({ etichetta: 'Carboidrati', valore: 240, max: 285, colore: 'var(--md-c)' }),
      barraMacro({ etichetta: 'Grassi', valore: 82, max: 70, colore: 'var(--md-g)' }),
      barraMacro({ etichetta: 'Fibre', valore: 28, min: 35, colore: 'var(--md-fibre)' })),

    blocco('Anello kcal (md-anello)', riga(anello({ valore: 1760, min: 2550, max: 2650 }), anello({ valore: 2600, min: 2550, max: 2650 }))),

    blocco('Lista, voci e spunte',
      h('ul', { class: 'md-lista' },
        h('li', { class: 'md-voce' }, spunta({ spuntato: true, etichetta: 'Pasta' }), h('div', { class: 'md-voce__corpo' }, h('div', { class: 'md-voce__titolo' }, 'Pasta di semola'), h('div', { class: 'md-voce__dettaglio' }, 'Pasta, riso e cereali')), h('span', { class: 'md-voce__fine' }, '115 g')),
        h('li', { class: 'md-voce' }, spunta({ etichetta: 'Pollo' }), h('div', { class: 'md-voce__corpo' }, h('div', { class: 'md-voce__titolo' }, 'Petto di pollo')), h('span', { class: 'md-voce__fine' }, '140 g')),
        h('li', {}, h('button', { class: 'md-voce', type: 'button' }, h('div', { class: 'md-voce__corpo' }, h('div', { class: 'md-voce__titolo' }, 'Voce toccabile')), icona('avanti'))))),

    blocco('Badge', riga(h('span', { class: 'md-badge md-badge--on' }, 'ON'), h('span', { class: 'md-badge md-badge--off' }, 'OFF'), h('span', { class: 'md-badge' }, 'neutro'))),

    blocco('Avvisi', avviso('info', 'Messaggio informativo.'), avviso('attenzione', 'Attenzione: sotto l\'obiettivo.'), avviso('errore', 'Errore: qualcosa è andato storto.')),

    blocco('Stato vuoto', vuoto({ icona: 'ricette', testo: 'Nessuna ricetta trovata', azione: { etichetta: 'Aggiungi', onClick: () => toast('Aggiungi') } })),

    blocco('Scheletro di caricamento', h('div', { class: 'md-scheletro' })),

    blocco('Foglio, conferma e toast',
      riga(
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: foglioDemo }, 'Apri foglio'),
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: async () => toast((await conferma('Confermi l\'azione?')) ? 'Confermato' : 'Annullato') }, 'Conferma'),
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => toast('Informazione') }, 'Toast'),
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => toast('Salvato', { tipo: 'ok' }) }, 'Toast ok'),
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => toast('Qualcosa non va', { tipo: 'errore' }) }, 'Toast errore'))),

    blocco('Selettore alimento', selettoreAlimento({
      catalogo: ctx.catalogo, onScelta: (a) => toast(`Scelto: ${a.nome ?? a.id}`),
    })),

    blocco('Icone', h('div', { class: 'md-vetrina__riga' }, Object.keys(ICONE).map((n) => h('span', { title: n, style: 'width:44px;height:44px;display:grid;place-items:center' }, icona(n))))),
  ];
  radice.append(h('div', { class: 'md-vetrina' }, ...parti));
}
