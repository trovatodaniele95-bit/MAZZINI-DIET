// Registro delle schermate (SPEC §3.3). Campi facoltativi: `etichetta` (testo della scheda in barra, se diverso dal titolo);
// `genitore` (A2) per le schermate fuori barra: id della scheda da evidenziare e a cui torna "Indietro"; `null` = torna a dove si era (history.back).
// Nuove schermate solo dal pacchetto Fondamenta (es. benvenuto); le altre riempiono il proprio modulo.
export const SCHERMATE = [
  { id: 'oggi',         titolo: 'Oggi',         icona: 'oggi',        modulo: '../oggi/schermata.js',            tab: true },
  { id: 'costruttore',  titolo: 'Costruttore',  etichetta: 'Piatto', icona: 'costruttore', modulo: '../costruttore/schermata.js',     tab: true },
  { id: 'ricette',      titolo: 'Ricette',      icona: 'ricette',     modulo: '../ricette/schermata.js',         tab: true },
  { id: 'spesa',        titolo: 'Spesa',        icona: 'spesa',       modulo: '../spesa/schermata.js',           tab: true },
  { id: 'progressi',    titolo: 'Progressi',    icona: 'progressi',   modulo: '../progressi/schermata.js',       tab: true },
  { id: 'impostazioni', titolo: 'Impostazioni', icona: 'impostazioni',modulo: '../impostazioni/schermata.js',    tab: false, genitore: null },
  { id: 'benvenuto',    titolo: 'Benvenuto',    icona: 'info',        modulo: '../onboarding/schermata.js',      tab: false },
  { id: 'importa',      titolo: 'Importa da Salute', icona: 'salute', modulo: '../salute/schermata-importa.js',  tab: false, genitore: 'progressi' },
];
export const SCHERMATA_PREDEFINITA = 'oggi';
