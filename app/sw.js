// Service worker di Diet (SPEC §7.5): precache completa, cache prima della rete, avvio offline.
// La sezione delimitata sotto è generata da tools/genera-precache.mjs.

// <elenco-precache> generato da tools/genera-precache.mjs: non modificare a mano
const VERSIONE = 'v-0d851319a4';
const ELENCO = [
  './',
  './claude/claude.css',
  './claude/dati.js',
  './claude/opzioni.js',
  './claude/prompt.js',
  './claude/pulsante.js',
  './claude/ricetta.js',
  './costruttore/costruttore.css',
  './costruttore/libero.js',
  './costruttore/piatti.js',
  './costruttore/regole.js',
  './costruttore/schermata.js',
  './dati/alimenti.json',
  './dati/menu.json',
  './dati/piano.json',
  './dati/reparti.json',
  './dati/ricette/legumi.json',
  './dati/ricette/menu.json',
  './dati/ricette/primi.json',
  './dati/ricette/secondi.json',
  './dati/ricette/veloci.json',
  './icone/diet.svg',
  './icone/icona-180.png',
  './icone/icona-192.png',
  './icone/icona-512.png',
  './icone/icona-maskable-512.png',
  './impostazioni/alimenti.js',
  './impostazioni/componenti.js',
  './impostazioni/impostazioni.css',
  './impostazioni/schermata.js',
  './index.html',
  './manifest.webmanifest',
  './nucleo/alimenti-utente.js',
  './nucleo/anelli.js',
  './nucleo/annulla.js',
  './nucleo/backup.js',
  './nucleo/date.js',
  './nucleo/dati.js',
  './nucleo/grafico7.js',
  './nucleo/icone.js',
  './nucleo/main.js',
  './nucleo/migrazioni.js',
  './nucleo/numeri.js',
  './nucleo/registro-errori.js',
  './nucleo/registro.js',
  './nucleo/router.js',
  './nucleo/sicurezza.js',
  './nucleo/store.js',
  './nucleo/ui.js',
  './nutrizione/aggiustamento-porzioni.js',
  './nutrizione/calcolo.js',
  './nutrizione/cena-on.js',
  './nutrizione/fuoricasa.js',
  './nutrizione/fuoripiano.js',
  './nutrizione/giornata.js',
  './nutrizione/obiettivi.js',
  './nutrizione/pasti.js',
  './nutrizione/qualita.js',
  './nutrizione/settimana.js',
  './nutrizione/suggerimenti.js',
  './oggi/acqua.js',
  './oggi/caffe.js',
  './oggi/campo-porzione.js',
  './oggi/diario.js',
  './oggi/fogli.js',
  './oggi/oggi.css',
  './oggi/opzioni.js',
  './oggi/ospiti.js',
  './oggi/promemoria.js',
  './oggi/ricalcolo.js',
  './oggi/schermata.js',
  './onboarding/onboarding.css',
  './onboarding/schermata.js',
  './piano/piano.css',
  './piano/programma.js',
  './piano/schermata.js',
  './piano/settimana.js',
  './progressi/grafico.js',
  './progressi/progressi.css',
  './progressi/promemoria-ics.js',
  './progressi/schermata.js',
  './progressi/sette-giorni.js',
  './progressi/statistiche.js',
  './ricette/editor.js',
  './ricette/filtri.js',
  './ricette/preferiti.js',
  './ricette/ricette.css',
  './ricette/schermata.js',
  './salute/aggiustamento.js',
  './salute/importa.js',
  './salute/mantenimento.js',
  './salute/medie.js',
  './salute/salute.css',
  './salute/schermata-importa.js',
  './spesa/condivisione.js',
  './spesa/consumi.js',
  './spesa/cucina-per-foglio.js',
  './spesa/cucina-per.js',
  './spesa/dalpiano.js',
  './spesa/dispensa.js',
  './spesa/dolci.js',
  './spesa/genera.js',
  './spesa/icone.js',
  './spesa/ocr.js',
  './spesa/ospiti.js',
  './spesa/schermata.js',
  './spesa/scontrino-ui.js',
  './spesa/scontrino.css',
  './spesa/scontrino.js',
  './spesa/selezione.js',
  './spesa/spesa.css',
  './spesa/storico.js',
  './spesa/testo.js',
  './spesa/vecchia-selezione.js',
  './stile/base.css',
  './stile/componenti.css',
  './stile/grafici.css',
  './stile/token.css',
];
// </elenco-precache>

const NOME_CACHE = 'md-' + VERSIONE;

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(NOME_CACHE).then((cache) => cache.addAll(ELENCO.map((u) => new Request(u, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nomi) => Promise.all(nomi.filter((n) => n.startsWith('md-') && n !== NOME_CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (evento) => {
  const richiesta = evento.request;
  if (richiesta.method !== 'GET') return;
  const url = new URL(richiesta.url);
  if (url.origin !== self.location.origin) return;

  if (richiesta.mode === 'navigate') {
    evento.respondWith(
      caches.match('./index.html').then((r) => r || caches.match('./')).then((r) => r || fetch(richiesta)),
    );
    return;
  }
  evento.respondWith(
    caches.match(richiesta).then((r) => r || fetch(richiesta).then((risposta) => {
      // Cache dinamica solo per file dell'app non in elenco (es. dati aggiunti dopo): non blocca l'offline.
      if (risposta.ok) {
        const copia = risposta.clone();
        caches.open(NOME_CACHE).then((cache) => cache.put(richiesta, copia));
      }
      return risposta;
    })),
  );
});

self.addEventListener('message', (evento) => {
  const dati = evento.data || {};
  if (dati.tipo === 'salta-attesa') self.skipWaiting();
  if (dati.tipo === 'versione') {
    const risposta = { tipo: 'versione', versione: VERSIONE };
    if (evento.ports && evento.ports[0]) evento.ports[0].postMessage(risposta);
    else if (evento.source) evento.source.postMessage(risposta);
  }
});
