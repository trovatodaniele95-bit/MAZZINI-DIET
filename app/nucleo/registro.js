// Registro delle schermate (SPEC §3.3). Nuove schermate solo dal pacchetto Fondamenta (es. benvenuto); le altre riempiono il proprio modulo.
export const SCHERMATE = [
  { id: 'oggi',         titolo: 'Oggi',         icona: 'oggi',        modulo: '../oggi/schermata.js',            tab: true },
  { id: 'costruttore',  titolo: 'Costruttore',  icona: 'costruttore', modulo: '../costruttore/schermata.js',     tab: true },
  { id: 'ricette',      titolo: 'Ricette',      icona: 'ricette',     modulo: '../ricette/schermata.js',         tab: true },
  { id: 'spesa',        titolo: 'Spesa',        icona: 'spesa',       modulo: '../spesa/schermata.js',           tab: true },
  { id: 'progressi',    titolo: 'Progressi',    icona: 'progressi',   modulo: '../progressi/schermata.js',       tab: true },
  { id: 'impostazioni', titolo: 'Impostazioni', icona: 'impostazioni',modulo: '../impostazioni/schermata.js',    tab: false },
  { id: 'benvenuto',    titolo: 'Benvenuto',    icona: 'info',        modulo: '../onboarding/schermata.js',      tab: false },
  { id: 'importa',      titolo: 'Importa da Salute', icona: 'salute', modulo: '../salute/schermata-importa.js',  tab: false },
];
export const SCHERMATA_PREDEFINITA = 'oggi';
