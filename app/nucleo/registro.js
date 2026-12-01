// Registro delle schermate (SPEC §3.3). Campi facoltativi: `etichetta` (testo della scheda in barra, se diverso dal titolo);
// `genitore` (A2) per le schermate fuori barra: id della scheda da evidenziare e a cui torna "Indietro"; `null` = torna a dove si era (history.back).
// `genitoreDa(rotta)` (S1, facoltativo) sceglie il genitore dalla rotta: il Costruttore, aperto da un pasto della Settimana
// (`#/costruttore/AAAA-MM-GG/pranzo|cena`), appartiene alla Settimana; altrimenti a Ricette.
// Nuove schermate solo dal pacchetto Fondamenta (es. benvenuto); le altre riempiono il proprio modulo.
export const SCHERMATE = [
  { id: 'oggi',         titolo: 'Oggi',         icona: 'oggi',        modulo: '../oggi/schermata.js',            tab: true },
  { id: 'settimana',    titolo: 'Settimana',    icona: 'settimana',   modulo: '../piano/schermata.js',           tab: true },
  { id: 'ricette',      titolo: 'Ricette',      icona: 'ricette',     modulo: '../ricette/schermata.js',         tab: true },
  { id: 'spesa',        titolo: 'Spesa',        icona: 'spesa',       modulo: '../spesa/schermata.js',           tab: true },
  { id: 'progressi',    titolo: 'Progressi',    icona: 'progressi',   modulo: '../progressi/schermata.js',       tab: true },
  { id: 'costruttore',  titolo: 'Costruttore',  icona: 'costruttore', modulo: '../costruttore/schermata.js',     tab: false, genitore: 'ricette',
    genitoreDa: (rotta) => (rotta?.parametri?.length ? 'settimana' : 'ricette') },
  { id: 'impostazioni', titolo: 'Impostazioni', icona: 'impostazioni',modulo: '../impostazioni/schermata.js',    tab: false, genitore: null },
  { id: 'benvenuto',    titolo: 'Benvenuto',    icona: 'info',        modulo: '../onboarding/schermata.js',      tab: false },
  { id: 'importa',      titolo: 'Importa', icona: 'salute', modulo: '../salute/schermata-importa.js',  tab: false, genitore: 'progressi' },
];
export const SCHERMATA_PREDEFINITA = 'oggi';
