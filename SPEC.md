# SPEC — Mazzini Diet

> Dal 30/11/2026 l'app si chiama Diet.

Versione 1 · Tappa 0 (progetto) · 2026-11-29

Questo documento è l'unica fonte di verità per costruire l'app. Chi esegue una tappa NON ha altro contesto: legge questo file, i file del repository indicati e nient'altro. Dove qui c'è scritto "DEVE", è un requisito verificabile.

Fonte dei dati del piano: il documento del piano alimentare (schede "Piano" e "Tabelle e ricette") è stato letto per intero il 2026-11-29 ed estratto, senza alcun dato corporeo o medico, in `docs/piano-sorgente.md` (menù settimanale, 27 ricette, 6 dolci, tabelle A–E, regole). Le tappe usano quel file, non il documento.

Indice: 0 Regole comuni · 1 Obiettivi ed esclusioni · 2 Architettura · 3 Struttura del repository e confini · 4 Modello dei dati · 5 Algoritmi e contratti · 6 Schermate e flussi · 7 Design system · 8 Comando rapido iOS · 9 Tappe: criteri e prompt · 10 Casi di prova numerici · 11 Decisioni di progetto.

---

## 0. Regole comuni (valgono per TUTTE le tappe)

1. **Lingua**: interfaccia, testi, nomi di file, identificatori, commenti e messaggi di commit in italiano (eccezione: parole chiave di JS/HTML/CSS e API del browser).
2. **Nessun passaggio di build, nessuna dipendenza**: HTML + CSS + JavaScript moduli ES nativi (`<script type="module">`, `import`/`export`). Vietati npm a runtime, CDN, framework, TypeScript, bundler, transpiler. `package.json` esiste solo per `"type": "module"` e `npm test`.
3. **Test**: `node --test` con Node 22, file `tests/<cartella>/*.test.js`, solo `node:test` e `node:assert/strict`. Si testano i moduli di logica pura (elenco in §3.4). `npm test` DEVE restare verde a fine di ogni tappa.
4. **Moduli puri**: i file elencati come "puri" in §3.4 non usano `window`, `document`, `localStorage`, `fetch`, `navigator` né al caricamento né nelle funzioni (ricevono tutto come parametri) e sono importabili in Node senza DOM.
5. **Privacy (repository pubblico)**: nel repository NON devono comparire peso, altezza, età, massa magra/grassa, misure, diari, dati di sonno/passi, informazioni mediche o sanitarie di persone reali, né email o numeri di telefono. Il nome "Daniele" compare solo come nome predefinito della persona principale (modificabile). I dati personali vivono solo nel `localStorage` del dispositivo (§4.8). I test usano solo dati inventati di `tests/fixtures/`.
6. **Calcoli**: ogni valore nutrizionale si calcola nel codice dal database alimenti per 100 g (§5). Mai stime "a occhio" o di un modello, mai valori kcal scritti a mano nelle ricette.
7. **Confini**: ogni tappa modifica SOLO i file/cartelle che §3.2 le assegna. Se serve una modifica fuori dal proprio perimetro, NON farla: scrivila nel rapporto finale come "problema aperto".
8. **Git**: si parte dal branch di integrazione `claude/peaceful-albattani-21wg97` aggiornato (`git fetch origin && git checkout -b tappa-N-nome origin/claude/peaceful-albattani-21wg97`), si lavora sul proprio branch `tappa-N-…`, commit piccoli e chiari in italiano con prefisso `Tappa N: …`, poi `git push -u origin tappa-N-…`. Niente pull request, niente merge: unisce il coordinatore.
9. **Rapporto finale**: al termine ogni tappa restituisce un rapporto di massimo 15 righe: cosa ha fatto, file toccati, test eseguiti/superati (numero), problemi aperti.
10. **Fixture**: `tests/fixtures/*` e `tests/aiuti/*` appartengono alla Tappa 0: si leggono, non si modificano. Se un risultato atteso sembra sbagliato, lo si segnala nel rapporto.

---

## 1. Obiettivi e cose escluse

### 1.1 Obiettivi
- PWA per iPhone, installabile da Safari sulla schermata Home, funzionante offline, in italiano, aspetto "tech", tema chiaro/scuro automatico.
- **Oggi**: giorno ON/OFF, pasti previsti, registrazione di ciò che si mangia davvero (anche con grammi diversi), calorie e macro per pasto e per giorno confrontati con gli obiettivi.
- **Costruttore** A+B+C+D con calcolo istantaneo e regole (senza D, legumi, ON/OFF).
- **Ricette**: ≥ 120 ricette di ricettario (in maggioranza italiane) + 30 pasti del menù; ingredienti in grammi OFF con regola ON; procedimento di 2–4 frasi; tag; ricerca, filtri, "cosa ho in frigo", aggiunta e modifica dall'app.
- **Spesa**: selezione per singoli pasti o giorni interi; persone configurabili; pasti fissi solo per la persona principale; dolce opzionale; grammi esatti per reparto Conad; spunte, voci a mano, dispensa sottratta, condivisione WhatsApp.
- **Progressi**: peso, vita, massa grassa, passi, sonno, calorie bruciate; grafici; medie settimanali; suggerimento di aggiustamento.
- **Import da Apple Salute** tramite Comando rapido iOS (appunti in JSON oppure frammento `#` dell'URL; mai parametri di query).
- **Chiedi a Claude**: link `claude://claude.ai/new?q=…` (ripiego `https://claude.ai/new?q=…`) con riepilogo del giorno, ≤ 14.000 caratteri.
- **Backup** JSON esportabile e importabile.

### 1.2 Esclusi (non fare)
- Nessun server, account, sincronizzazione cloud, API (né Anthropic né altre), analytics, notifiche push.
- Nessuna lettura diretta di Apple Salute (impossibile da web app): solo import dal Comando rapido.
- Nessun calcolo di micronutrienti (sodio, vitamine): solo kcal, proteine, carboidrati, grassi, fibre.
- Nessun conteggio automatico delle frequenze settimanali (legumi 4 volte ecc.): sono testo informativo.
- Nessun codice a barre, foto dei piatti, OCR.
- La pizza non entra nella lista della spesa (si compra fuori); il pranzo leggero del giorno pizza sì, se selezionato come pasto.
- Nessuna compatibilità con browser diversi da Safari iOS 17+ oltre al minimo (deve comunque funzionare su Safari/Chrome desktop recenti per lo sviluppo).

---

## 2. Architettura e scelte tecniche

| Tema | Scelta | Motivo |
|---|---|---|
| Linguaggio | HTML + CSS + JS moduli ES, nessuna build | Modelli meno potenti lo gestiscono senza toolchain; file serviti così come sono. |
| Pubblicazione | GitHub Pages, branch `main`, cartella **radice** (`/`); l'app sta in `app/`; `index.html` di radice reindirizza a `app/` | Pages accetta solo `/` o `/docs` come sorgente; `/docs` è usata per la documentazione. Con l'app in `app/` lo scope del service worker e l'elenco di precache coprono solo i file dell'app, non test/strumenti/documenti. Repo già pubblico: nessun costo né chiave. |
| URL | `https://trovatodaniele95-bit.github.io/MAZZINI-DIET/app/` | Percorsi tutti relativi (`./…`), quindi funziona anche in locale (`python3 -m http.server` dalla radice → `http://localhost:8000/app/`). |
| Routing | hash: `#/oggi`, `#/ricette/<id>`, … | Nessuna configurazione server; il frammento non viene mai inviato al server. |
| Dati statici | JSON in `app/dati/` caricati con `fetch` | Facili da validare con script Node e da scrivere per sotto-agenti; in Node si leggono con `fs`. |
| Dati personali | `localStorage`, chiavi con prefisso `md1:` (§4.8), dietro un modulo `store` | Pochi MB bastano; API sincrona e semplice; testabile con un backend in memoria. Si chiede `navigator.storage.persist()`. Le app installate sulla Home non subiscono la cancellazione dopo 7 giorni di Safari. |
| Offline | service worker `app/sw.js` con precache completa e versione calcolata; manifest `app/manifest.webmanifest` | Avvio offline garantito dopo la prima apertura. |
| Grafici | SVG scritto a mano (`app/progressi/grafico.js`) | Niente librerie. |
| Test | `node --test` su moduli puri + fixture con risultati calcolati da script | Riproducibili, senza DOM. |

Avvio (`app/nucleo/main.js`): legge impostazioni e applica tema (superato: dal 30/11/2026 l'app segue l'aspetto di sistema, vedi DECISIONI.md) → `caricaCatalogo()` → crea `store` → monta header e tab bar → router → registra il service worker (non su `localhost`/`127.0.0.1`, per non intralciare lo sviluppo) → `navigator.storage.persist?.()`.

**Limite iOS da conoscere**: un'app installata sulla Home ha uno spazio dati SEPARATO da Safari. Un link aperto da un Comando rapido si apre in Safari, non nell'app installata. Per questo l'import da Salute principale passa dagli **appunti**; il frammento `#/importa/…` resta come alternativa (uso in Safari o test) e la schermata di import lo dice chiaramente (§6.7).

---

## 3. Struttura del repository e confini

### 3.1 Albero dei file

```
/                                   radice del repository = radice di GitHub Pages
├─ index.html                       T3  reindirizza a ./app/ (meta refresh + link)
├─ .nojekyll                        T3  file vuoto: Pages non elabora con Jekyll
├─ package.json                     T0  {"type":"module","scripts":{"test":"node --test"}}
├─ README.md                        T9
├─ SPEC.md, DECISIONI.md            T0 / coordinatore
├─ STATUS.md                        coordinatore (nessuna tappa lo tocca)
├─ docs/
│  ├─ piano-sorgente.md             T0  menù, 27 ricette, dolci, tabelle (dati iniziali)
│  ├─ ricette-correzioni.md         T2b registro delle correzioni
│  ├─ verifica.md                   T8  rapporto di verifica
│  └─ iphone.md                     T9  installazione, Comando rapido, automazione, backup
├─ tools/                           script Node (non serviti dall'app, non precache)
│  ├─ controlla-alimenti.mjs        T1
│  ├─ controlla-ricette.mjs         T1
│  ├─ genera-precache.mjs           T3
│  └─ genera-icone.mjs              T3  (scrive PNG con node:zlib, nessuna dipendenza)
├─ tests/
│  ├─ fixtures/                     T0  dati di prova + calcola-attesi.mjs + attesi.json
│  ├─ aiuti/                        T0  fixture.js (catalogoProva, attesi…), attesi.test.js
│  ├─ nutrizione/ dati/             T1
│  ├─ nucleo/                       T3
│  ├─ oggi/ costruttore/ ricette/   T4
│  ├─ spesa/                        T5
│  ├─ salute/ progressi/            T6
│  ├─ claude/                       T7
│  └─ integrazione/                 T8
└─ app/                             TUTTO ciò che l'app serve (scope del service worker)
   ├─ index.html                    T3  guscio: header, <main id="md-vista">, tab bar
   ├─ manifest.webmanifest          T3
   ├─ sw.js                         T3  (sezione generata da tools/genera-precache.mjs)
   ├─ icone/                        T3  icona-180.png, icona-192.png, icona-512.png, icona-maskable-512.png
   ├─ stile/                        T3  token.css, base.css, componenti.css
   ├─ nucleo/                       T3  main.js, registro.js, router.js, store.js, dati.js, ui.js, icone.js, numeri.js, date.js
   ├─ impostazioni/                 T3  schermata.js, impostazioni.css
   ├─ dati/                         T1  alimenti.json, reparti.json, piano.json, menu.json
   │  └─ ricette/                   menu.json (T1); primi.json, legumi.json, secondi.json, veloci.json (T2a, poi T2b)
   ├─ nutrizione/                   T1  calcolo.js, pasti.js, giornata.js, obiettivi.js
   ├─ oggi/                         T4  schermata.js, diario.js, oggi.css
   ├─ costruttore/                  T4  schermata.js, regole.js, costruttore.css
   ├─ ricette/                      T4  schermata.js, filtri.js, editor.js, ricette.css
   ├─ spesa/                        T5  schermata.js, genera.js, testo.js, spesa.css
   ├─ progressi/                    T6  schermata.js, grafico.js, progressi.css
   ├─ salute/                       T6  importa.js, medie.js, aggiustamento.js, schermata-importa.js, salute.css
   └─ claude/                       T7  prompt.js, pulsante.js, claude.css
```

### 3.2 Proprietà dei file per tappa

| Tappa (modello) | Può creare/modificare | Note |
|---|---|---|
| T0 (Opus) | `SPEC.md`, `DECISIONI.md` (righe in fondo), `docs/piano-sorgente.md`, `package.json`, `tests/fixtures/**`, `tests/aiuti/**` | fatta |
| T1 (Sonnet) database alimenti | `app/dati/alimenti.json`, `app/dati/reparti.json`, `app/dati/piano.json`, `app/dati/menu.json`, `app/dati/ricette/menu.json`, `app/nutrizione/**`, `tools/controlla-alimenti.mjs`, `tools/controlla-ricette.mjs`, `tests/nutrizione/**`, `tests/dati/**` | parallela a T3 |
| T3 (Sonnet) struttura app | `index.html`, `.nojekyll`, `app/index.html`, `app/manifest.webmanifest`, `app/sw.js`, `app/icone/**`, `app/stile/**`, `app/nucleo/**`, `app/impostazioni/**`, `tools/genera-precache.mjs`, `tools/genera-icone.mjs`, `tests/nucleo/**`; **segnaposto** (solo creazione): `app/oggi/schermata.js`, `app/costruttore/schermata.js`, `app/ricette/schermata.js`, `app/spesa/schermata.js`, `app/progressi/schermata.js`, `app/salute/schermata-importa.js`, `app/claude/pulsante.js` | parallela a T1 |
| T2a (4 × Haiku) ricettario | ciascun sotto-agente SOLO il proprio `app/dati/ricette/<categoria>.json` | parallela a T4, T5, T6 |
| T2b (Sonnet) correzioni | `app/dati/ricette/{primi,legumi,secondi,veloci}.json`, `docs/ricette-correzioni.md` | dopo T2a |
| T4 (Sonnet) Oggi, Costruttore, Ricette | `app/oggi/**`, `app/costruttore/**`, `app/ricette/**` (sostituisce i segnaposto), `tests/oggi/**`, `tests/costruttore/**`, `tests/ricette/**` | parallela a T2a, T5, T6 |
| T5 (Sonnet) Spesa | `app/spesa/**`, `tests/spesa/**` | parallela |
| T6 (Sonnet) Progressi e Salute | `app/progressi/**`, `app/salute/**`, `tests/progressi/**`, `tests/salute/**` | parallela |
| T7 (Haiku) Chiedi a Claude | `app/claude/**`, `tests/claude/**` | dopo T4 e T6 |
| T8 (Opus) verifica | `docs/verifica.md`, `tests/integrazione/**`; correzioni minime di bug in qualunque file di `app/` o `tools/`, una per commit, elencate in `docs/verifica.md` | dopo tutte |
| T9 (Haiku) rilascio | `README.md`, `docs/iphone.md`, rigenerazione della sezione generata di `app/sw.js` (solo con `node tools/genera-precache.mjs`) | ultima |

Nessuna tappa modifica `STATUS.md`. **Nessuna tappa tranne T3 e T9 modifica `app/sw.js`**; il coordinatore lo rigenera dopo ogni unione (`node tools/genera-precache.mjs`), così i branch paralleli non si toccano.

### 3.3 Punti di contatto condivisi (progettati per evitare conflitti)

1. **Registro delle schermate** `app/nucleo/registro.js` (T3, poi immutabile). Elenca GIÀ tutte le schermate con il percorso del modulo; le tappe successive riempiono solo il proprio modulo:

```js
export const SCHERMATE = [
  { id: 'oggi',         titolo: 'Oggi',         icona: 'oggi',        modulo: '../oggi/schermata.js',            tab: true },
  { id: 'costruttore',  titolo: 'Costruttore',  icona: 'costruttore', modulo: '../costruttore/schermata.js',     tab: true },
  { id: 'ricette',      titolo: 'Ricette',      icona: 'ricette',     modulo: '../ricette/schermata.js',         tab: true },
  { id: 'spesa',        titolo: 'Spesa',        icona: 'spesa',       modulo: '../spesa/schermata.js',           tab: true },
  { id: 'progressi',    titolo: 'Progressi',    icona: 'progressi',   modulo: '../progressi/schermata.js',       tab: true },
  { id: 'impostazioni', titolo: 'Impostazioni', icona: 'impostazioni',modulo: '../impostazioni/schermata.js',    tab: false },
  { id: 'importa',      titolo: 'Importa da Salute', icona: 'salute', modulo: '../salute/schermata-importa.js',  tab: false },
];
export const SCHERMATA_PREDEFINITA = 'oggi';
```

2. **Contratto di una schermata** (ogni `schermata.js`):

```js
export const titolo = 'Oggi';
/**
 * @param {HTMLElement} contenitore  elemento vuoto in cui disegnare
 * @param {Contesto} ctx            vedi sotto
 * @param {{schermata:string, parametri:string[]}} rotta
 * @returns {Promise<(() => void) | void>} funzione di smontaggio opzionale
 */
export async function monta(contenitore, ctx, rotta) { … }
```

`Contesto` (creato da `nucleo/main.js`):
```js
{
  catalogo,                 // Catalogo (§4.1); ctx.catalogo è sempre aggiornato (getter)
  store,                    // Store (§5.11)
  naviga(percorso),         // es. naviga('ricette/primi-pasta-zucchine-gamberi') → location.hash = '#/…'
  ui,                       // modulo nucleo/ui.js (§7.4)
  caricaStile(url),         // aggiunge una volta sola <link rel="stylesheet" href=url>
  oggiISO(),                // data locale 'AAAA-MM-GG'
}
```
Ogni schermata carica il proprio CSS con `ctx.caricaStile(new URL('./oggi.css', import.meta.url))`: nessuna tappa tocca `app/index.html`.

3. **Pulsante "Chiedi a Claude"**: l'header (T3) contiene il pulsante; al tocco esegue `const m = await import('../claude/pulsante.js'); m.apri(ctx);`. Il segnaposto di T3 mostra un toast "In arrivo"; T7 sostituisce il file esportando la stessa funzione `apri(ctx)`.

4. **Store dati**: un'unica istanza `store` con chiavi separate; ogni chiave ha una tappa proprietaria che ne scrive lo schema (§4.8). Le altre tappe possono leggerla, e scrivere solo i campi indicati.

5. **Elenco precache**: `app/sw.js` contiene una sezione delimitata

```js
// <elenco-precache> generato da tools/genera-precache.mjs: non modificare a mano
const VERSIONE = 'v-0000000000';
const ELENCO = ['./', './index.html', …];
// </elenco-precache>
```
`node tools/genera-precache.mjs` la riscrive con tutti i file di `app/` (esclusi `sw.js`, file nascosti, `*.md`), ordinati, e `VERSIONE = 'v-' + primi 10 caratteri dello SHA-256 di (percorso + contenuto) di tutti i file`. `--check` esce con codice 1 se la sezione non è aggiornata.

6. **Catalogo**: forma unica (§4.1) prodotta da `nucleo/dati.js` nell'app e da `tests/aiuti/fixture.js#catalogoProva()` nei test.

### 3.4 Moduli puri (testati in Node) e chi li usa

| Modulo | Tappa | Esporta (firme in §5) | Usato da |
|---|---|---|---|
| `nutrizione/calcolo.js` | T1 | `NUTRIENTI`, `zeroNutrienti`, `arrotonda`, `nutrientiVoce`, `sommaNutrienti`, `arrotondaNutrienti`, `calcolaVoci` | tutte |
| `nutrizione/pasti.js` | T1 | `fattoreON`, `vociPasto`, `vociFisso`, `vociDolce`, `SLOT_FISSI` | T4, T5 |
| `nutrizione/giornata.js` | T1 | `SLOT`, `sceltePredefinite`, `componiGiorno` | T4, T5, T7 |
| `nutrizione/obiettivi.js` | T1 | `obiettiviDelGiorno`, `confrontaObiettivi` | T4, T7 |
| `nucleo/store.js` | T3 | `creaStore`, `backendMemoria`, `CHIAVI` | tutte |
| `nucleo/dati.js` | T3 | `FILE_RICETTE`, `creaCatalogo`, `unisciRicetteUtente`, `caricaCatalogo` | main |
| `nucleo/router.js` | T3 | `analizzaRotta` (pura), `naviga` (usa `location`, unica eccezione) | main |
| `nucleo/numeri.js` | T3 | `formattaNumero`, `formattaKcal`, `formattaMacro`, `formattaQuantita` | T4–T7 |
| `nucleo/date.js` | T3 | `oggiISO`, `aggiungiGiorni`, `giornoSettimana`, `lunediDi`, `settimanaISO`, `formattaData`, `GIORNI`, `NOMI_GIORNI` | T4–T7 |
| `costruttore/regole.js` | T4 | `componiPiatto`, `TESTI_AVVISI` | T4 |
| `ricette/filtri.js` | T4 | `normalizza`, `cercaRicette`, `cosaHoInFrigo` | T4 |
| `oggi/diario.js` | T4 | `vistaGiorno`, `conStatoPasto`, `conVociPasto`, `conScelta`, `conExtra` | T4, T7 |
| `spesa/genera.js` | T5 | `generaSpesa`, `pastiDiGiorniInteri` | T5 |
| `spesa/testo.js` | T5 | `testoWhatsApp`, `linkWhatsApp` | T5 |
| `salute/importa.js` | T6 | `importaSalute`, `unisciMisure`, `decodificaFrammento` | T6 |
| `salute/medie.js` | T6 | `medieSettimanali`, `serie` | T6, T7 |
| `salute/aggiustamento.js` | T6 | `suggerisciAggiustamento`, `TESTI_AGGIUSTAMENTO` | T6, T7 |
| `claude/prompt.js` | T7 | `costruisciPrompt`, `linkClaude`, `promptAdattato`, `LIMITE_URL` | T7 |

Regola di dipendenza: i moduli di T1 non importano nulla da `nucleo/` (T1 e T3 sono paralleli). T4–T7 possono importare da `nutrizione/` e `nucleo/`. T5 e T6 non importano da `oggi/`, `costruttore/`, `ricette/` (paralleli a T4). T7 può importare da tutti.

---

## 4. Modello dei dati

Convenzioni: id in `kebab-case` ASCII (`[a-z0-9]+(-[a-z0-9]+)*`); date `AAAA-MM-GG` in ora locale; istanti ISO 8601 con fuso (`2026-11-28T07:12:00+01:00`); grammi a crudo; per le bevande 1 ml = 1 g; numeri con il punto decimale nei JSON.

### 4.1 Catalogo (oggetto in memoria)

```js
Catalogo = {
  alimenti: Map<string, Alimento>,   // da app/dati/alimenti.json
  reparti:  Reparto[],               // da app/dati/reparti.json, ordinati per `ordine`
  piano:    Piano,                   // da app/dati/piano.json
  menu:     Menu,                    // da app/dati/menu.json
  ricette:  Map<string, Ricetta>,    // ricette/*.json + ricette dell'utente (§4.8 'ricette-utente')
}
```

### 4.2 Alimento (`app/dati/alimenti.json`, array)

```json
{
  "id": "petto-pollo",
  "nome": "Petto di pollo",
  "reparto": "macelleria",
  "per100": { "kcal": 100, "proteine": 23.3, "carboidrati": 0, "grassi": 0.8, "fibre": 0 },
  "categoria": "B",
  "gruppoB": "carne-bianca",
  "senzaD": false,
  "unita": null,
  "confezione": null,
  "ml": false,
  "base": false,
  "tag": ["carne-bianca"],
  "fonte": "CREA",
  "nota": ""
}
```
Esempio con peso unitario: `"id": "uovo", …, "unita": {"nome": "uovo", "plurale": "uova", "grammi": 55}`.

| Campo | Tipo | Regola |
|---|---|---|
| `id`, `nome` | string | unici |
| `reparto` | id di `reparti.json` | obbligatorio |
| `per100` | 5 numeri ≥ 0 | kcal, proteine, carboidrati, grassi, fibre per 100 g di parte edibile cruda |
| `categoria` | `A` `B` `C` `D` `E` `X` | tabella di scambio in cui compare; se non compare: natura prevalente; `X` = altro (dolci, bevande, condimenti, spezie, integratori, misti) |
| `gruppoB` | `carne-bianca` `carne-rossa` `pesce-magro` `pesce-grasso` `pesce-scatola` `uova` `latticini` `vegetale` `legumi` o `null` | obbligatorio se `categoria` = B, altrimenti `null` |
| `senzaD` | bool | `true` = alimento già grasso: nel pasto si salta la porzione D |
| `unita` | `{nome, plurale, grammi}` o `null` | peso di un pezzo (es. 1 uovo = 55 g) |
| `confezione` | `{grammi, nome}` o `null` | per stimare quante confezioni comprare |
| `ml` | bool | `true` = si mostra in ml (1 ml = 1 g) |
| `base` | bool | `true` per sale, pepe, spezie, erbe aromatiche, olio, aceto: ignorati dal filtro "cosa ho in frigo" |
| `tag` | string[] | liberi, minuscoli |
| `fonte` | `CREA` `etichetta` `generico` | vedi sotto |
| `nota` | string | facoltativa (es. "valori CREA del merluzzo usati anche per il nasello") |

**Fonti dei valori.**
- `CREA` = "Tabelle di composizione degli alimenti" del CREA – Centro di ricerca Alimenti e Nutrizione (banca dati consultabile su alimentinutrizione.it, revisione 2019), valori per 100 g di parte edibile, alimento crudo. È la fonte predefinita per tutti gli alimenti generici. Se un alimento non c'è, si usa il più simile e lo si scrive in `nota`.
- `etichetta` = prodotti di marca, con i valori sotto (dal brief del progetto). Dove il brief non dà un valore (fibre), si mette 0 e in `nota` "da verificare in etichetta".
- `generico` = alimenti composti senza voce CREA (`verdure-miste`, `soffritto`, `budino-proteico`, `sottiletta-light`): valori calcolati o d'etichetta tipica, spiegati in `nota`.

| id | kcal | P | C | G | Fibre | Note |
|---|---|---|---|---|---|---|
| `muesli-cameo-high-protein` | 420 | 30 | 25 | 19 | 14 | zuccheri 13 g (non usati) |
| `alpro-mandorla-senza-zuccheri` | 13 | 0.5 | 0 | 1.1 | 0 | `ml: true`, confezione 1000 (brick da 1 L) |
| `watt-whey-90-fiordilatte` | 376.67 | 92 | 1.67 | 1.67 | 0 | dal brief: 30 g = 113 kcal, P 27,6, C 0,5, G 0,5 |

**Elenco obbligatorio degli id** (T1 DEVE crearli tutti con questi id, reparto e categoria; può aggiungerne altri fino a un totale di 140–175, utili al ricettario, es. `asparagi`, `porri`, `mais`, `olive`, `prosciutto-cotto`, `feta-light`, `pomodori-pelati`, `ceci-secchi`…):

- **A** (reparto `pasta-riso-cereali` salvo indicazione): `pasta-semola`, `pasta-integrale`, `pasta-uovo`, `gnocchi-patate` (banco-frigo), `riso-bianco`, `riso-basmati`, `riso-integrale`, `farro`, `orzo-perlato`, `bulgur`, `couscous`, `quinoa`, `polenta-farina`, `fiocchi-avena` (colazione-dolci), `pane-integrale` (pane), `pane-comune` (pane), `gallette-riso` (pane), `gallette-mais` (pane), `patate` (ortofrutta), `patate-dolci` (ortofrutta).
- **B** con `gruppoB` (asterisco = `senzaD: true`):
  carne-bianca (macelleria): `petto-pollo`, `fesa-tacchino`, `coscia-pollo`, `macinato-tacchino`;
  carne-rossa (macelleria): `manzo-magro`, `vitello`, `macinato-manzo-5`, `lonza-maiale`; `bresaola` (salumi-formaggi);
  pesce-magro (pescheria): `merluzzo`, `nasello`, `sogliola`, `platessa`, `orata`, `branzino`, `pesce-spada`, `tonno-fresco`, `gamberi`, `calamari`, `seppie`, `polpo`;
  pesce-grasso (pescheria): `alici`, `sardine`, `salmone`*, `sgombro`*;
  pesce-scatola: `tonno-naturale` (conserve-legumi), `sgombro-naturale`* (conserve-legumi), `salmone-affumicato`* (banco-frigo);
  uova (banco-frigo): `uovo`* (unità 55 g), `albume` (unità 30 g);
  latticini (banco-frigo): `mozzarella-light`*, `fiocchi-latte`*, `ricotta-light`*;
  vegetale: `tofu`* (banco-frigo), `tempeh`* (banco-frigo), `edamame`* (surgelati);
  legumi (conserve-legumi, confezione 240 g "lattina (240 g sgocciolati)"): `lenticchie-scatola`, `ceci-scatola`, `borlotti-scatola`, `cannellini-scatola`; `piselli` (surgelati).
- **C** (ortofrutta): `zucchine`, `broccoli`, `cavolfiore`, `cavolo-nero`, `cavolini-bruxelles`, `verza`, `cime-rapa`, `carciofi`, `finocchi`, `cicoria`, `spinaci`, `bietole`, `radicchio`, `carote`, `zucca`, `funghi-champignon`, `lattuga`, `rucola`, `peperoni`, `melanzane`, `fagiolini`, `pomodori`, `pomodorini`, `cetrioli`, `cavolo-rosso`, `cipolla`, `sedano`, `verdure-miste` (generico: media CREA di zucchine, broccoli, spinaci, carote, lattuga, peperoni in parti uguali), `soffritto` (generico: carota, sedano, cipolla in parti uguali); `passata-pomodoro` (conserve-legumi).
- **D**: `olio-evo` (condimenti-spezie, `base: true`), `avocado` (ortofrutta), `noci`, `mandorle`, `nocciole`, `semi-zucca`, `semi-girasole`, `semi-sesamo`, `burro-arachidi` (colazione-dolci), `parmigiano`, `grana-padano` (salumi-formaggi), `pesto` (conserve-legumi).
- **E** (ortofrutta salvo indicazione): `mela` (unità 150), `pera`, `arancia` (unità 170), `mandarini` (unità 75, nome "mandarino"), `kiwi-verde` (unità 80), `kiwi-giallo` (unità 90), `banana` (unità 120 g di polpa), `cachi`, `uva`, `ananas`, `fragole`, `frutti-di-bosco` (surgelati), `melagrana`, `mirtilli`.
- **X**: `muesli-cameo-high-protein` (colazione-dolci, confezione 375), `alpro-mandorla-senza-zuccheri` (bevande-vegetali), `watt-whey-90-fiordilatte` (integratori, confezione 750), `creatina` (integratori, tutti 0), `cacao-amaro`, `pasta-nocciola` (100 % nocciole), `miele`, `savoiardo` (unità 10), `cioccolato-fondente-85`, `caffe-espresso` (colazione-dolci); `yogurt-greco-0` (confezione 500), `skyr`, `budino-proteico` (unità 200 "vasetto", generico: 160 kcal, P 20, C 13, G 2,5 per vasetto → per 100 g 80 / 10 / 6,5 / 1,25 / 0), `sottiletta-light` (unità 20) (banco-frigo); `zucchero`, `sale`, `pepe`, `peperoncino`, `origano`, `rosmarino`, `curcuma`, `zenzero`, `curry`, `paprika`, `cannella`, `basilico`, `prezzemolo`, `aceto`, `salsa-soia`, `capperi` (condimenti-spezie; `base: true` per sale, pepe, peperoncino, origano, rosmarino, curcuma, zenzero, curry, paprika, cannella, basilico, prezzemolo, aceto e olio-evo; `false` per zucchero, salsa-soia, capperi); `aglio`, `limone` (ortofrutta); `pangrattato` (pane); `pizza-margherita` (altro, unità "pizza" con `grammi` = arrotonda(90000 / kcal per 100 g), cioè la pizza intera vale circa 900 kcal come stimato dal piano).

### 4.3 Reparti (`app/dati/reparti.json`)
Array `{id, nome, ordine}` nell'ordine di percorso del supermercato Conad. Identico a `tests/fixtures/reparti-prova.json`: `ortofrutta` Frutta e verdura · `pane` Pane e forno · `macelleria` · `pescheria` · `salumi-formaggi` · `banco-frigo` Banco frigo: latticini, uova, tofu · `pasta-riso-cereali` · `conserve-legumi` Scatolame, legumi e sughi · `colazione-dolci` Colazione, dolci e frutta secca · `bevande-vegetali` Latte e bevande vegetali · `condimenti-spezie` Olio, condimenti e spezie · `surgelati` · `integratori` Integratori e sport · `altro`.

### 4.4 Piano (`app/dati/piano.json`)

Stessa forma di `tests/fixtures/piano-prova.json` (leggilo come esempio completo), con i valori reali di `docs/piano-sorgente.md`:

```json
{
  "versione": 1,
  "obiettivi": {
    "OFF": {"kcal": [2250, 2350], "proteine": [170, 190], "carboidrati": 225, "grassi": 70, "fibreMin": 35},
    "ON":  {"kcal": [2550, 2650], "proteine": [170, 190], "carboidrati": 285, "grassi": 70, "fibreMin": 35}
  },
  "pastiFissi": {
    "colazione":     {"nome": "Colazione", "ora": "09:00", "voci": [{"alimentoId": "muesli-cameo-high-protein", "grammi": 50}, …], "vociON": []},
    "shakeLeggero":  {"nome": "Shake leggero", "ora": "11:30", "voci": […], "vociON": []},
    "shakeClassico": {"nome": "Shake classico", "ora": "17:00", "voci": […, {"alimentoId": "creatina", "grammi": 3.8}], "vociON": [{"alimentoId": "banana", "grammi": 120}]},
    "caffe":         {"nome": "3 caffè (½ bustina di zucchero ciascuno)", "ora": null, "voci": [{"alimentoId": "zucchero", "grammi": 7.5}], "vociON": []}
  },
  "dolci": [ {"id": "crema-proteica", "nome": "Crema proteica", "predefinito": true, "voci": […]}, … 6 dolci di docs/piano-sorgente.md §3 ],
  "tabelle": {
    "A": [ {"alimentoId": "pasta-semola", "off": 85, "on": 115, "legumi": 55}, … una riga per OGNI id della tabella A (riso-bianco, riso-basmati e riso-integrale hanno ciascuno la propria riga) ],
    "B": [ {"alimentoId": "petto-pollo", "grammi": 140, "extra": [], "maxSettimana": null},
           {"alimentoId": "uovo", "grammi": 165, "extra": [{"alimentoId": "albume", "grammi": 60}], "maxSettimana": null},
           {"alimentoId": "bresaola", "grammi": 100, "extra": [], "maxSettimana": 1}, … ],
    "C": {"minimoPasto": 250, "massimi": [{"alimentoId": "zucca", "grammi": 300}, {"alimentoId": "carote", "grammi": 300}]},
    "D": [ {"alimentoId": "olio-evo", "grammi": 10}, … ],
    "E": [ {"alimentoId": "mela", "grammi": 150}, … ]
  },
  "regole": {
    "pranzoCenaKcal": [600, 650],
    "pranzoCenaProteine": [40, 50],
    "paneCenaON": {"alimentoId": "pane-integrale", "grammi": 30},
    "parmigianoPrimo": {"alimentoId": "parmigiano", "grammi": 10},
    "fruttaSeEntrambiSotto": 600,
    "frequenze": {"legumi": 4, "pesce": 3, "pesceGrasso": 2, "carneBianca": 2, "carneRossa": 2, "uova": [1, 2], "latticini": 1, "pizza": 1}
  }
}
```
Dove la tabella B del piano raggruppa più alimenti ("merluzzo o nasello"), c'è una riga per ciascun id con la stessa porzione. Gruppo e `senzaD` NON stanno nella tabella B: si leggono dall'alimento.

### 4.5 Ricetta (`app/dati/ricette/<categoria>.json`, array)

```json
{
  "id": "primi-pasta-zucchine-gamberi",
  "nome": "Pasta zucchine e gamberi",
  "categoria": "primi",
  "pasti": ["pranzo", "cena"],
  "ingredienti": [
    {"alimentoId": "pasta-semola", "grammi": 85, "ruolo": "A"},
    {"alimentoId": "gamberi", "grammi": 200, "ruolo": "B"},
    {"alimentoId": "zucchine", "grammi": 250, "ruolo": "C"},
    {"alimentoId": "olio-evo", "grammi": 10, "ruolo": "D"},
    {"alimentoId": "aglio", "grammi": 0, "ruolo": "extra", "qb": true},
    {"alimentoId": "prezzemolo", "grammi": 0, "ruolo": "extra", "qb": true}
  ],
  "procedimento": "Cuoci la pasta in acqua salata. Intanto salta in padella aglio, zucchine a rondelle e gamberi con l'olio per 5 minuti. Scola la pasta al dente e mantecala nel condimento con il prezzemolo.",
  "tag": ["pasta", "pesce-magro", "veloce", "padella"],
  "cucina": "italiana",
  "tempoMin": 20,
  "fonte": "piano",
  "nota": ""
}
```

| Campo | Regola |
|---|---|
| `id` | `<categoria>-<slug-del-nome>`; unico tra TUTTI i file; per il menù `menu-<giorno>-<pasto>-<opzione>` (pasto `pranzo` o `cena`, opzione `a` o `b`, es. `menu-lun-pranzo-a`), `menu-pizza-pranzo`, `menu-pizza-cena`; ricette dell'utente `utente-<slug>-<4 cifre casuali>` |
| `categoria` | `primi` `legumi` `secondi` `veloci` (ricettario), `menu` (pasti del menù), uguale al nome del file |
| `pasti` | sottoinsieme non vuoto di `["pranzo","cena"]` |
| `ingredienti[].grammi` | grammi OFF a crudo, interi (decimali solo se < 10 g); `0` solo con `qb: true` |
| `ingredienti[].ruolo` | `A` `B` `C` `D` `extra`; il ruolo A va SOLO ad alimenti presenti in `tabelle.A` (serve alla scalatura ON) |
| `ingredienti[].grammiON` | facoltativo: grammi ON a pranzo per un ingrediente A, se diversi dalla regola standard |
| `ingredienti[].qb` | facoltativo, `true` = quanto basta (escluso dai calcoli e dalla spesa in grammi) |
| `procedimento` | 2–4 frasi, ognuna chiusa da `.` `!` o `?` |
| `tag` | dal vocabolario sotto (almeno 2) |
| `cucina` | `italiana` `mediterranea` `greca` `mediorientale` `asiatica` `indiana` `messicana` `altra` |
| `tempoMin` | intero, minuti di preparazione+cottura |
| `fonte` | `piano` (dal documento sorgente), `generata` (T2a), `utente` (creata nell'app) |

**Regola di scalatura ON** (uguale per tutte le ricette, mostrata nel dettaglio): a pranzo ogni ingrediente A passa da `g` a `grammiON` se presente, altrimenti a `arrotonda(g × on/off)` della sua riga in `tabelle.A`; a cena si aggiungono 30 g di `pane-integrale` (§5.2).

**Vocabolario dei tag**: gruppi B (`carne-bianca`, `carne-rossa`, `pesce-magro`, `pesce-grasso`, `pesce-scatola`, `uova`, `latticini`, `vegetale`, `legumi`); carboidrato (`pasta`, `riso`, `cereali`, `pane`, `patate`, `gnocchi`); preparazione (`veloce` = ≤ 20 min, `forno`, `padella`, `griglia`, `umido`, `zuppa`, `insalata`, `piatto-freddo`, `da-portare`, `piccante`); stagione (`inverno`, `estate`).

**Categorie del ricettario (Tappa 2a: 30 ricette per file, 120 in totale)**:

| Categoria (file) | Definizione | B ammesse per le ricette nuove | A ammesse | Ricette del documento da includere |
|---|---|---|---|---|
| `primi` | Primi completi: pasta, riso, cereali o gnocchi con proteina e verdure nel piatto | tutti i gruppi tranne `legumi` | pasta-*, riso-*, farro, orzo-perlato, bulgur, couscous, quinoa, gnocchi-patate, polenta-farina | n. 1–9 |
| `legumi` | Piatti unici con legumi: 220 g di legumi (o legumi + poca carne), A dalla colonna "con legumi", parmigiano 10 g, 1 porzione D | `legumi` (± una seconda B piccola) | qualsiasi riga di `tabelle.A` alla grammatura "con legumi" | n. 10–13 |
| `secondi` | Secondi con contorno: carne o pesce fresco + verdure + pane, patate o cereale a parte | `carne-bianca`, `carne-rossa`, `pesce-magro`, `pesce-grasso` | patate, patate-dolci, pane-*, couscous, quinoa, farro, polenta-farina, riso-* | n. 14–22 |
| `veloci` | Uova, latticini, proteine vegetali e piatti veloci (≤ 20 min: frittate, panini, toast, insalatone, bowl) | `uova`, `latticini`, `vegetale`, `pesce-scatola`, bresaola | qualsiasi | n. 23–27 |

Le ricette del documento (`fonte: "piano"`) restano nella loro categoria anche se non rispettano la colonna "B ammesse". In ogni file almeno 20 ricette su 30 hanno `cucina: "italiana"`; nessun nome ripetuto in tutto il ricettario.

### 4.6 Menù (`app/dati/menu.json`)

```json
{
  "versione": 1,
  "giorni": [
    {"giorno": "lun", "nome": "Lunedì", "tema": "legumi e pesce",
     "pranzo": ["menu-lun-pranzo-a", "menu-lun-pranzo-b"],
     "cena":   ["menu-lun-cena-a", "menu-lun-cena-b"]},
    … 7 giorni nell'ordine lun mar mer gio ven sab dom
  ],
  "pizza": {"pranzo": "menu-pizza-pranzo", "cena": "menu-pizza-cena", "dolciAmmessi": ["crema-proteica"]}
}
```
Le 30 ricette del menù stanno in `app/dati/ricette/menu.json` (categoria `menu`, `fonte: "piano"`), trascritte da `docs/piano-sorgente.md` §4 con gli stessi ingredienti, grammi e ruoli. `menu-pizza-cena` ha un solo ingrediente: `pizza-margherita` con `grammi` = peso dell'unità e `ruolo: "extra"`.

### 4.7 Formato dell'import da Salute

Testo JSON prodotto dal Comando rapido (§8), negli appunti o nel frammento `#/importa/<encodeURIComponent(testo)>`:

```json
{
  "formato": "mazzini-salute",
  "versione": 1,
  "generatoIl": "2026-11-29T22:30:00+01:00",
  "campioni": [
    {"tipo": "peso", "valore": "70,4", "unita": "kg", "inizio": "2026-11-28T07:12:00+01:00", "fine": "2026-11-28T07:12:00+01:00", "fonte": "Scale Up"},
    {"tipo": "sonno", "valore": "Core", "inizio": "2026-11-28T23:30:00+01:00", "fine": "2026-11-29T01:30:00+01:00", "fonte": "Fitbit"}
  ]
}
```
`tipo` ∈ `peso` (kg o lb), `massaGrassa` (% o frazione ≤ 1), `passi` (conteggio), `energiaAttiva`, `energiaRiposo` (kcal o kJ), `sonno` (`valore` = fase). `valore` può essere numero o stringa con virgola decimale. È accettato anche un array di campioni senza involucro. Esempio completo: `tests/fixtures/salute-prova.json`.

### 4.8 Dati sul dispositivo (store, chiavi `md1:<chiave>`)

| Chiave | Proprietario | Forma e valore iniziale |
|---|---|---|
| `profilo` | T3 | `{"nome": "Daniele", "altezzaCm": null, "annoNascita": null, "note": ""}` — tutti facoltativi, inseriti solo dall'utente |
| `impostazioni` | T3 (T6 scrive `aggiustamentoKcal`, `storicoAggiustamenti`) | `{"tema": "auto", "dataInizioPiano": null, "aggiustamentoKcal": 0, "storicoAggiustamenti": [], "fontiAttivita": ["fitbit", "google"], "schemaClaude": "claude"}`; `tema` ∈ `auto` `chiaro` `scuro`; `schemaClaude` ∈ `claude` `https`; `storicoAggiustamenti[]` = `{"data", "codice", "deltaKcal"}` (superato: dal 30/11/2026 l'app segue l'aspetto di sistema, vedi DECISIONI.md) |
| `diario` | T4 | oggetto `{ "AAAA-MM-GG": Giorno }`, vedi sotto |
| `ricette-utente` | T4 (letta da T3 in `nucleo/dati.js`) | `{"aggiunte": [Ricetta], "modificate": {"<id>": Ricetta}, "nascoste": ["<id>"]}` |
| `persone` | T5 | `[{"id": "daniele", "nome": "Daniele", "principale": true}, {"id": "papa", "nome": "Papà", "principale": false}]` — esattamente una principale |
| `spesa` | T5 | vedi sotto |
| `dispensa` | T5 (letta da T4 per prefiltrare "cosa ho in frigo") | `[{"alimentoId": "olio-evo", "grammi": 500}]` |
| `misure` | T6 | `{"giorni": {"AAAA-MM-GG": Misura}}`, vedi sotto |
| `salute-log` | T6 | ultimi 20 import: `[{"il": "<istante>", "giorni": 3, "scartati": 0, "origine": "appunti"}]`; `origine` ∈ `appunti` `frammento` `testo` |

**Giorno del diario**
```json
{
  "tipo": "ON",
  "pizza": false,
  "scelte": {"pranzo": "menu-lun-pranzo-a", "cena": "menu-lun-cena-b", "dolce": "crema-proteica"},
  "pasti": {
    "colazione": {"stato": "mangiato"},
    "pranzo": {"stato": "mangiato", "voci": [{"alimentoId": "pasta-semola", "grammi": 100, "ruolo": "A"}, …], "origine": "manuale"},
    "cena": {"stato": "saltato"}
  },
  "extra": [{"id": "x1", "nome": "Spuntino", "voci": [{"alimentoId": "banana", "grammi": 120}]}],
  "note": ""
}
```
Campi mancanti = valori predefiniti (`tipo: "OFF"`, `pizza: false`, scelte da `sceltePredefinite`, ogni pasto `stato: "previsto"` con le voci del piano). `scelte.dolce: null` = nessun dolce. `pasti[slot].voci`, se presente, sostituisce le voci previste di quello slot (grammi diversi, alimenti cambiati). Cambiando una scelta (`pranzo`/`cena`/`pizza`/`tipo`) si cancellano le `voci` modificate degli slot interessati. `origine` ∈ `piano` `costruttore` `ricetta` `manuale`.

**Misura (un giorno)**
```json
{"peso": 70.4, "pesoTs": "2026-11-28T07:12:00+01:00", "pesoFonte": "Scale Up",
 "massaGrassa": 21.5, "massaGrassaTs": "2026-11-28T07:12:00+01:00",
 "vita": 80.5, "passi": 5200, "energiaAttiva": 550, "energiaRiposo": 1750, "sonnoMin": 435,
 "forza": "su", "nota": ""}
```
Tutti i campi facoltativi. `forza` ∈ `su` `stabile` `giu` (inserita a mano, di solito il lunedì). Calorie bruciate = `energiaAttiva + energiaRiposo` (se manca `energiaRiposo` si mostra solo l'attiva, etichettata "attive"). Un inserimento manuale del peso usa `pesoFonte: "manuale"` e `pesoTs` = istante dell'inserimento.

**Spesa**
```json
{
  "selezione": {
    "pasti": [{"giorno": "lun", "pasto": "pranzo", "ricettaId": "menu-lun-pranzo-a"}],
    "tipi": {"lun": "ON"},
    "persone": ["daniele", "papa"],
    "includiFissi": true,
    "includiDolce": false,
    "dolceId": "crema-proteica"
  },
  "spuntati": ["pasta-semola", "m-1"],
  "vociManuali": [{"id": "m-1", "testo": "Detersivo piatti", "reparto": "altro"}]
}
```
`giorno` ∈ `lun mar mer gio ven sab dom`; `tipi[giorno]` mancante = `OFF`. `spuntati` contiene id di alimenti e id di voci manuali.

### 4.9 Backup
File `mazzini-diet-backup-AAAA-MM-GG.json`:
```json
{"formato": "mazzini-diet-backup", "versione": 1, "esportatoIl": "2026-11-29T21:00:00.000Z",
 "dati": {"profilo": {…}, "impostazioni": {…}, "diario": {…}, "misure": {…}, "persone": […], "spesa": {…}, "dispensa": […], "ricette-utente": {…}, "salute-log": […]}}
```
L'import valida `formato` e `versione`, chiede conferma e SOSTITUISCE tutte le chiavi presenti in `dati` (chiavi sconosciute ignorate).

---

## 5. Algoritmi e contratti

Tutte le funzioni sono pure (nessun effetto collaterale, input non modificati) salvo dove indicato. I test di §10 verificano le firme e i risultati.

### 5.0 Arrotondamento (regole fisse)
- `arrotonda(x, d = 0)` = `Math.round(x * 10**d) / 10**d`, con `-0` normalizzato a `0`.
- Nei calcoli si usano SEMPRE i valori non arrotondati; si arrotonda solo per mostrare o confrontare. I totali si ottengono sommando valori non arrotondati.
- `arrotondaNutrienti(n)`: kcal intere; proteine, carboidrati, grassi, fibre a 0,1 g.
- Grammi scalati ON: interi (`arrotonda(g × fattore, 0)`), calcolati PRIMA dei nutrienti (sono i grammi che si pesano).
- Spesa: grammi interi; se il valore è < 10 g, a 0,1 g. Pezzi e confezioni: per eccesso (`Math.ceil(x - 1e-9)`).
- Peso corporeo a 0,01 kg; massa grassa a 0,1 %; vita a 0,1 cm; passi, kcal bruciate e minuti di sonno interi.
- Formattazione italiana (`nucleo/numeri.js`): separatore delle migliaia `.` SEMPRE da 1.000 in su (attenzione: `Intl.NumberFormat('it-IT')` NON raggruppa i numeri di 4 cifre, quindi si implementa a mano), decimale `,`. `formattaNumero(2475) = "2.475"`, `formattaNumero(49.8, 1) = "49,8"`, `formattaNumero(1234567.891, 2) = "1.234.567,89"`, `formattaNumero(-1500) = "-1.500"`, `formattaMacro(50) = "50"`, `formattaMacro(49.84) = "49,8"`, `formattaKcal(2475.4) = "2.475 kcal"`, `formattaQuantita(3.8) = "3,8 g"`, `formattaQuantita(200, {ml: true}) = "200 ml"`, `formattaQuantita(115) = "115 g"`.

### 5.1 Calcolo dei macro (`nutrizione/calcolo.js`, T1)
```
NUTRIENTI = ['kcal','proteine','carboidrati','grassi','fibre']
zeroNutrienti() → {kcal:0, proteine:0, carboidrati:0, grassi:0, fibre:0}
nutrientiVoce(alimenti: Map, voce: {alimentoId, grammi, qb?}) → Nutrienti
  se voce.qb → zeroNutrienti()
  a = alimenti.get(voce.alimentoId); se assente → throw Error('Alimento sconosciuto: ' + id)
  per ogni k: a.per100[k] * voce.grammi / 100
sommaNutrienti(lista: Nutrienti[]) → Nutrienti                        (somma campo per campo)
arrotondaNutrienti(n) → Nutrienti                                    (§5.0)
calcolaVoci(alimenti, voci) → VoceCalcolata[]
  VoceCalcolata = {...voce, nome: a.nome, nutrienti: nutrientiVoce(alimenti, voce)}
```

### 5.2 Scalatura ON e composizione (`nutrizione/pasti.js`, `nutrizione/giornata.js`, T1)
```
SLOT = ['colazione','shakeLeggero','pranzo','shakeClassico','cena','dolce','caffe']
SLOT_FISSI = ['colazione','shakeLeggero','shakeClassico','caffe']

fattoreON(piano, alimentoId) → riga = piano.tabelle.A con quell'alimentoId; riga ? riga.on / riga.off : 1

vociPasto(catalogo, ricettaId, {tipo, pasto, senzaPaneON = false}) → Voce[]
  r = catalogo.ricette.get(ricettaId) (assente → throw)
  per ogni ingrediente i:
    g = i.grammi
    se tipo='ON' e pasto='pranzo' e i.ruolo='A' e non i.qb:
       g = i.grammiON se definito, altrimenti arrotonda(i.grammi * fattoreON(piano, i.alimentoId), 0)
    → {alimentoId, grammi: g, ruolo: i.ruolo, qb: !!i.qb, aggiuntaON: false}
  se tipo='ON' e pasto='cena' e non senzaPaneON:
    aggiungi {piano.regole.paneCenaON..., ruolo:'A', qb:false, aggiuntaON:true}

vociFisso(catalogo, slot, tipo) → voci di piano.pastiFissi[slot].voci (ruolo 'fisso', aggiuntaON false)
                                   + se tipo='ON' quelle di .vociON (ruolo 'fisso', aggiuntaON true)
vociDolce(catalogo, dolceId) → voci del dolce (ruolo 'dolce'); dolce assente → throw

sceltePredefinite(catalogo, giorno) → {pranzo: menu.giorni[giorno].pranzo[0], cena: ….cena[0],
                                        dolce: id del dolce con predefinito=true}

componiGiorno(catalogo, {giorno, tipo, pranzoId, cenaId, dolceId, pizza = false}) → GiornoComposto
  pasti in ordine SLOT:
    colazione, shakeLeggero                         ← vociFisso
    pranzo  ← vociPasto(pizza ? menu.pizza.pranzo : pranzoId, {tipo, pasto:'pranzo'})   (omesso se id null)
    shakeClassico                                   ← vociFisso (banana se ON)
    cena    ← vociPasto(pizza ? menu.pizza.cena : cenaId, {tipo, pasto:'cena', senzaPaneON: pizza}) (omesso se null)
    dolce   ← vociDolce(dolceId)                     (omesso se dolceId null)
    caffe                                           ← vociFisso
  PastoComposto = {slot, nome, ricettaId?, dolceId?, voci: VoceCalcolata[], totali: somma}
     nome: per fissi piano.pastiFissi[slot].nome; per pranzo/cena il nome della ricetta; per dolce il nome del dolce
  GiornoComposto = {giorno, tipo, pizza, pasti, totali: somma dei totali dei pasti}
```
Il motore non controlla le regole del giorno pizza sul dolce: è l'interfaccia (Oggi) a proporre solo `menu.pizza.dolciAmmessi` o "nessuno".

### 5.3 Obiettivi (`nutrizione/obiettivi.js`, T1)
```
obiettiviDelGiorno(piano, tipo, aggiustamentoKcal = 0) →
  {kcal: [min+agg, max+agg], proteine: [min,max], carboidrati, grassi, fibreMin}   (copia, piano non modificato)
confrontaObiettivi(totali, ob) → {kcal, proteine, carboidrati, grassi, fibre} con valori 'sotto'|'ok'|'sopra'
  t = arrotondaNutrienti(totali)
  kcal, proteine: t < min → 'sotto'; t > max → 'sopra'; altrimenti 'ok'
  carboidrati, grassi ("circa"): intervallo [arrotonda(x*0.9,1), arrotonda(x*1.1,1)] come sopra
  fibre: t.fibre >= fibreMin → 'ok' altrimenti 'sotto'
```

### 5.4 Costruttore di piatti (`costruttore/regole.js`, T4)
```
componiPiatto(catalogo, {a, b, c = [], d, tipo = 'OFF', pasto = 'pranzo', parmigiano = false})
  → {voci: VoceCalcolata[], totali, avvisi: string[]}
  bEntry = tabelle.B[alimentoId = b]; bAlim = alimenti.get(b); legumi = bAlim.gruppoB = 'legumi'
  A: riga = tabelle.A[a]
     legumi:  g = (tipo ON e pasto pranzo) ? arrotonda(riga.legumi*riga.on/riga.off, 0) : riga.legumi
     altrimenti: g = (tipo ON e pasto pranzo) ? riga.on : riga.off
     → voce ruolo 'A'
  B: voce {b, bEntry.grammi, 'B'} + bEntry.extra (ruolo 'B'); se bEntry.maxSettimana → avviso 'max-settimana'
  C: voci c (ruolo 'C'); somma < tabelle.C.minimoPasto → 'c-sotto-minimo';
     una voce oltre il suo massimo in tabelle.C.massimi → 'c-sopra-massimo'
  D: se d: se bAlim.senzaD → avviso 'senza-d' e NESSUNA voce D; altrimenti voce {d, tabelle.D[d].grammi, 'D'}
     se !d e legumi → avviso 'manca-d'
  parmigiano: se legumi o parmigiano=true → voce regole.parmigianoPrimo (ruolo 'extra')
  cena ON: voce regole.paneCenaON (ruolo 'A', aggiuntaON true)
  kcal arrotondate < pranzoCenaKcal[0] → 'kcal-sotto'; > [1] → 'kcal-sopra'
  ordine delle voci: A, B, extra di B, C…, D, parmigiano, pane ON; ordine degli avvisi: come elencati qui
TESTI_AVVISI = {'senza-d': 'Proteina già grassa: niente porzione D (max 5 g di olio per cuocere).', 'manca-d': …, …}
```

### 5.5 Spesa (`spesa/genera.js`, T5)
```
generaSpesa(catalogo, richiesta) → {reparti: [{id, nome, voci: VoceSpesa[]}], totaleVoci}
richiesta = {pasti:[{giorno, pasto, ricettaId}], tipi:{giorno:'ON'|'OFF'}, persone:[{id,nome,principale}],
             includiFissi, includiDolce, dolceId, dispensa:[{alimentoId, grammi}]}
  acc: Map alimentoId → {lordo: 0, soloQb: true}
  aggiungi(voce, molt): se voce.qb → registra l'alimento (soloQb resta) ; altrimenti lordo += grammi*molt, soloQb=false
  n = persone.length                                     (tutte le persone mangiano pranzi e cene, stesse grammature)
  per ogni sel di pasti: tipo = tipi[sel.giorno] ?? 'OFF'
      per ogni voce di vociPasto(catalogo, sel.ricettaId, {tipo, pasto: sel.pasto}): aggiungi(voce, n)
  se esiste una persona principale:                      (pasti fissi e dolce SOLO per lei, molt 1)
      giorni = giorni distinti presenti in pasti, in ordine lun→dom
      per ogni giorno g (tipo = tipi[g] ?? 'OFF'):
         se includiFissi: per slot di SLOT_FISSI: aggiungi(vociFisso(catalogo, slot, tipo), 1)
         se includiDolce e dolceId: aggiungi(vociDolce(catalogo, dolceId), 1)
  per ogni alimento in acc:
     soloQb → VoceSpesa {qb:true, grammi:null, grammiLordi:null, grammiDispensa:null, unita:null, confezioni:null,
                         inDispensa: l'alimento è nella dispensa}
     altrimenti disp = dispensa[id] ?? 0; netto = max(0, lordo - disp)
        grammi = netto < 10 ? arrotonda(netto,1) : arrotonda(netto,0); grammiLordi idem su lordo; grammiDispensa = disp
        unita = alimento.unita e netto>0 ? {n: ceil(netto/unita.grammi), nome: n=1 ? unita.nome : unita.plurale} : null
        confezioni = alimento.confezione e netto>0 ? {n: ceil(netto/confezione.grammi), nome: confezione.nome} : null
        inDispensa = netto = 0
     VoceSpesa = {alimentoId, nome, reparto, qb, grammiLordi, grammiDispensa, grammi, unita, confezioni, inDispensa}
  raggruppa per reparto nell'ordine di catalogo.reparti; dentro il reparto ordina per nome (localeCompare 'it');
  ometti i reparti vuoti; totaleVoci = numero di VoceSpesa
pastiDiGiorniInteri(catalogo, giorni: string[], opzione = 0) → [{giorno, pasto, ricettaId}]
  per ogni giorno: pranzo = menu.giorni[g].pranzo[opzione], cena = menu.giorni[g].cena[opzione]
```
"Giorno intero" nell'interfaccia = pranzo + cena del giorno (opzione A, modificabile in B per ciascun pasto) + pasti fissi (se attivi) + dolce (se attivo). Le voci manuali e le spunte non entrano in `generaSpesa`: le gestisce la schermata.

`testoWhatsApp(lista, {titolo, vociManuali = []}) → string`:
```
*Spesa Mazzini Diet* – <titolo>
                                       (riga vuota)
*Frutta e verdura*
- Banana 240 g (2 banane)
- Aglio q.b.
- Pasta di semola 240 g (1 × pacco da 500 g)  ← tra parentesi: unità se presente ("2 banane"), altrimenti confezioni
                                                  ("<n> × <nome confezione>"), altrimenti niente
                                       (riga vuota tra reparti)
*Da aggiungere*
- Detersivo piatti
```
Esclude le voci `inDispensa`; grammi con `formattaQuantita` (ml se `alimento.ml`). `linkWhatsApp(testo) = 'https://wa.me/?text=' + encodeURIComponent(testo)`. La schermata usa `navigator.share({text})` se disponibile, altrimenti apre il link.

### 5.6 Ricerca e "cosa ho in frigo" (`ricette/filtri.js`, T4)
```
normalizza(s) → minuscolo, senza accenti (NFD + rimozione segni diacritici), spazi singoli
cercaRicette(ricette: Ricetta[], {testo='', categoria=null, pasto=null, tag=[], cucina=null, kcalMax=null}, catalogo?)
  → Ricetta[] filtrate: testo cercato in nome + nomi degli ingredienti + tag (tutte le parole devono comparire);
    tag: tutti presenti; kcalMax (richiede catalogo): kcal OFF arrotondate ≤ kcalMax; ordinate per nome ('it')
cosaHoInFrigo(catalogo, disponibili: string[], {maxMancanti = 0, ricette = tutte quelle del catalogo})
  → [{ricettaId, mancanti: string[]}]
  per ogni ricetta: ids = alimentoId distinti degli ingredienti, ESCLUSI quelli con alimento.base = true
                    (sale, pepe, spezie, erbe, olio, aceto); gli ingredienti qb non base contano
     mancanti = ids non in disponibili (nell'ordine degli ingredienti); tieni se mancanti.length ≤ maxMancanti
  ordina per numero di mancanti crescente, poi per nome ('it')
```

### 5.7 Import da Salute (`salute/importa.js`, T6)
```
importaSalute(testo, {fontiAttivita = ['fitbit','google']}) → {giorni: {data: MisuraImportata}, scartati}
  dati = JSON.parse(testo senza BOM e spazi); campioni = Array.isArray(dati) ? dati : dati.campioni
  (JSON non valido o senza campioni → throw Error con messaggio leggibile)
  per ogni campione c (indice i):
    scarta (scartati++) se tipo sconosciuto o inizio/fine non iniziano con AAAA-MM-GGThh:mm
    daFonte(c) = fontiAttivita.some(f => c.fonte.toLowerCase().includes(f.toLowerCase()))
    sonno: solo daFonte; ignora fasi che contengono letto|bed|sveglio|awake (maiuscole indifferenti);
           giorno = primi 10 caratteri di c.fine; raccogli l'intervallo [Date.parse(inizio), Date.parse(fine)]
    altri: v = numero (stringa: virgola → punto); non finito → scartato
           giorno = primi 10 caratteri di c.inizio (ora locale del telefono)
      peso, massaGrassa (QUALSIASI fonte): peso in lb → × 0,45359237; massaGrassa ≤ 1 → × 100
           tieni per giorno il campione con Date.parse(inizio) maggiore (a parità vince l'ultimo nell'elenco)
      passi, energiaAttiva, energiaRiposo: SOLO daFonte; energia in kJ → ÷ 4,184; somma per giorno
  sonno: per giorno unisci gli intervalli sovrapposti, somma le durate, minuti = Math.round(ms/60000)
  MisuraImportata (solo campi presenti): peso (0,01) + pesoTs (stringa inizio) + pesoFonte, massaGrassa (0,1)
     + massaGrassaTs, passi, energiaAttiva, energiaRiposo (interi), sonnoMin; giorni in ordine di data
unisciMisure(esistenti, importate) → nuove misure {giorni}   (copia profonda, input non modificati)
  peso: sostituisce se manca, se manca pesoTs, o se Date.parse(imp.pesoTs) ≥ Date.parse(esistente.pesoTs); idem massaGrassa
  passi, energiaAttiva, energiaRiposo, sonnoMin: max(esistente, importato)   (un giorno parziale non abbassa un valore completo)
  gli altri campi esistenti (vita, forza, nota) restano
decodificaFrammento(payload) → decodeURIComponent(payload)
```
Regole dei doppioni (dal brief): peso = ultima misura del giorno da qualunque bilancia; passi e calorie bruciate solo dalla fonte Fitbit/Google Health; il sonno segue la stessa fonte. La vita si inserisce a mano.

### 5.8 Medie settimanali e aggiustamento (`salute/medie.js`, `salute/aggiustamento.js`, T6)
```
settimanaISO(data) (nucleo/date.js) → {anno, settimana, chiave:'AAAA-Www', inizio: data del lunedì}
   settimana ISO 8601: lunedì–domenica; la settimana 1 contiene il primo giovedì dell'anno
medieSettimanali(misure, campo) → [{settimana, inizio, media, n}] in ordine di data, solo settimane con valori
serie(misure, campo, {da, a}) → [{data, valore}] in ordine di data, solo giorni con valore

suggerisciAggiustamento(misure, {oggi, dataInizioPiano = null, forza = null}) →
     {codice, deltaKcal, pesoSettimanale, deltaVita, medie, forza}
  lun = lunedì della settimana di oggi; W1, W2, W3 = lunedì delle 3 settimane complete precedenti (lun-21, -14, -7)
  se dataInizioPiano e dataInizioPiano > W1 → 'dati-insufficienti'
  per ogni W: pesi dei 7 giorni; meno di 2 → 'dati-insufficienti'; m1, m2, m3 = medie
  d = (m3 - m1) / 2                                              (kg a settimana, negativo = calo)
  vita: misure con vita tra W1 e la domenica di W3, in ordine; ≥ 2 → dv = ultima - prima, altrimenti null
  forza: parametro, altrimenti l'ultimo valore 'forza' nella finestra, altrimenti null
  peso: d < -0,5 'veloce'; d < -0,1 'lento'; d ≤ 0,1 'stabile'; altrimenti 'salita'
  vita: dv null 'sconosciuta'; dv ≤ -0,5 'calo'; dv < 0,5 'ferma'; altrimenti 'salita'
  codice (primo che vale):
    forza = 'giu' oppure peso 'veloce'      → 'aumenta'                 (+150)
    peso 'salita'                           → 'ricontrolla-poi-riduci'  (-150)
    peso 'lento':  vita 'calo' → 'perfetto' (0); altrimenti 'continua' (0)
    peso 'stabile': vita 'calo' → 'ricomposizione' (0); vita 'sconosciuta' → 'dati-insufficienti' (0); altrimenti 'riduci' (-150)
  pesoSettimanale = arrotonda(d, 2); deltaVita = arrotonda(dv, 1) o null; medie = [m1,m2,m3] a 0,01
  con 'dati-insufficienti' per mancanza di pesi o di settimane: pesoSettimanale, deltaVita, medie, forza = null
```
| codice | `TESTI_AGGIUSTAMENTO[codice].titolo` | dettaglio mostrato |
|---|---|---|
| `perfetto` | Perfetto: non cambiare nulla | Peso giù di 0,1–0,4 kg a settimana e vita in calo. |
| `ricomposizione` | Ricomposizione in corso: non cambiare nulla | Peso stabile e vita in calo. |
| `aumenta` | Aggiungi circa 150 kcal | +20 g di pasta o riso a pranzo, tutti i giorni. |
| `riduci` | Togli circa 150 kcal | Niente pane a cena nei giorni OFF, oppure +2.000 passi al giorno. |
| `ricontrolla-poi-riduci` | Ricontrolla le porzioni, poi togli circa 150 kcal | Pesa tutto con la bilancia per 3 giorni prima di cambiare. |
| `continua` | Continua così e ricontrolla tra una settimana | Peso in calo lento ma vita non in calo. |
| `dati-insufficienti` | Dati insufficienti | Servono 3 settimane complete di piano, almeno 2 pesate a settimana e 2 misure della vita. |

"Applica" (Progressi) somma `deltaKcal` a `impostazioni.aggiustamentoKcal` e registra `{data, codice, deltaKcal}` in `storicoAggiustamenti`; gli obiettivi kcal di Oggi si spostano di conseguenza (§5.3).

### 5.9 Prompt per Claude (`claude/prompt.js`, T7)
```
LIMITE_URL = 14000
costruisciPrompt(dati, {livello = 3}) → string        dati = DatiPrompt (esempio: attesi.json → casi.C10_datiPrompt)
DatiPrompt = {profilo:{nome, altezzaCm?, annoNascita?, note?}, data, tipo, pasti:[{slot, nome, stato, totali, voci:[{nome, grammi}]}],
              totaliMangiato, totaliPrevisto, obiettivi, misure:{peso:[{data,valore}], vita:[…], passi:[…], sonnoMin:[…],
              massaGrassa:[…], mediaPesoSettimana}, suggerimento:{codice,titolo}|null, domanda}
linkClaude(testo, {schema = 'claude'}) → (schema='claude' ? 'claude://claude.ai/new?q=' : 'https://claude.ai/new?q=') + encodeURIComponent(testo)
promptAdattato(dati, {limite = LIMITE_URL, schema = 'claude'}) → {testo, url, livello, troncato}
  per livello da 3 a 0: testo = costruisciPrompt(dati, {livello}); se linkClaude(testo, {schema:'claude'}).length ≤ limite → fine
  se anche il livello 0 supera il limite: accorcia la domanda (togliendo caratteri dalla fine e aggiungendo '…')
  finché ci sta; troncato = true. url = linkClaude(testo, {schema}).
```
Testo (righe esatte; numeri con `nucleo/numeri.js`, date con `formattaData`):
```
Ciao Claude! Uso l'app Mazzini Diet per seguire il mio piano alimentare (ricomposizione corporea). Ecco il riepilogo; rispondi in italiano.

== GIORNATA ==
Data: lunedì 30 novembre 2026 · giorno ON
Obiettivi: 2.550–2.650 kcal · proteine 170–190 g · carboidrati ~285 g · grassi ~70 g · fibre ≥ 35 g

== PASTI ==
[mangiato] Colazione: 366 kcal · P 18,3 · C 40,5 · G 12,6 · Fibre 11,9
  Muesli Cameo High Protein 50 g, Alpro Mandorla senza zuccheri 200 g, …      ← solo livello 3
… (un blocco per pasto; stato tra [mangiato] [previsto] [saltato])
Totale mangiato: 2.475 kcal · P 201,3 · C 259,4 · G 68,7 · Fibre 38,7
Totale previsto a fine giornata: …
Rispetto agli obiettivi (previsto): kcal sotto · proteine sopra · carboidrati ok · grassi ok · fibre ok

== ULTIMI DATI ==                                  ← livelli 3 e 2: ultimi 7 valori per serie; livello 1: solo l'ultimo; livello 0: sezione assente
Peso: 28/11 70,4 kg · 29/11 71 kg (media settimana 70,7 kg)
Massa grassa: 28/11 21,5 %
Vita: 23/11 80,2 cm
Passi: 28/11 5.200 · 29/11 6.300
Sonno: 29/11 7 h 15 min
Suggerimento dell'app: Perfetto: non cambiare nulla

== PROFILO ==                                      ← solo campi compilati; assente se c'è solo il nome
Altezza: … cm · Anno di nascita: … · Note: …

== DOMANDA ==
<domanda, oppure "Dimmi se la giornata va bene e cosa posso migliorare.">
```
Livelli: 3 = tutto; 2 = senza righe degli ingredienti; 1 = come 2 ma ultimi dati con un solo valore per serie; 0 = solo GIORNATA, righe dei totali, confronto e DOMANDA. Una serie senza valori non produce la riga. La prima riga usa il nome del profilo: "Ciao Claude! Sono <nome> e uso l'app…" se il nome non è vuoto.

Apertura (`claude/pulsante.js`): foglio con area di testo "Domanda", anteprima del numero di caratteri, pulsante "Apri in Claude" → `location.href = url` (schema `claude`); se dopo 1,5 s la pagina è ancora visibile (`document.visibilityState === 'visible'`) mostra i pulsanti "Apri claude.ai nel browser" (stesso testo con schema `https`) e "Copia testo". Nessuna chiamata di rete.

### 5.10 Vista del giorno (`oggi/diario.js`, T4)
```
vistaGiorno(catalogo, diario, dataISO, {aggiustamentoKcal = 0}) → VistaGiorno
  giorno = giornoSettimana(dataISO); rec = diario[dataISO] ?? {}
  tipo = rec.tipo ?? 'OFF'; pizza = !!rec.pizza; scelte = {...sceltePredefinite(catalogo, giorno), ...rec.scelte}
  comp = componiGiorno(catalogo, {giorno, tipo, pranzoId: scelte.pranzo, cenaId: scelte.cena, dolceId: scelte.dolce, pizza})
  per ogni p di comp.pasti: o = rec.pasti?.[p.slot] ?? {}
     voci = o.voci ? calcolaVoci(alimenti, o.voci) : p.voci          (ruolo mancante → 'extra')
     → {slot, nome, ricettaId, stato: o.stato ?? 'previsto', modificato: !!o.voci, voci, totali: somma(voci), totaliPiano: p.totali}
  extra = rec.extra → {id, nome, voci calcolate, totali}                (contano come mangiati)
  totali.mangiato   = Σ pasti con stato 'mangiato' + Σ extra
  totali.proiezione = Σ pasti con stato ≠ 'saltato' + Σ extra
  totali.piano      = comp.totali
  obiettivi = obiettiviDelGiorno(piano, tipo, aggiustamentoKcal); confronto = confrontaObiettivi(totali.proiezione, obiettivi)
  suggerisciFrutta = pranzo e cena presenti, nessuno dei due saltato, ed entrambi con kcal arrotondate < regole.fruttaSeEntrambiSotto
  → {data, giorno, tipo, pizza, scelte, pasti, extra, totali, obiettivi, confronto, suggerisciFrutta}
conStatoPasto(diario, data, slot, stato) → nuovo diario      (funzioni "con…": restituiscono un nuovo oggetto, non mutano)
conVociPasto(diario, data, slot, voci, origine) → nuovo diario
conScelta(diario, data, {tipo?, pizza?, pranzo?, cena?, dolce?}) → nuovo diario (cancella le voci modificate degli slot interessati)
conExtra(diario, data, extra) → nuovo diario
```

### 5.11 Store (`nucleo/store.js`, T3)
```
CHIAVI = ['profilo','impostazioni','diario','misure','persone','spesa','dispensa','ricette-utente','salute-log']
creaStore({backend = globalThis.localStorage, prefisso = 'md1:'} = {}) → Store
  leggi(chiave, predefinito)        → copia (JSON.parse) del valore, oppure structuredClone(predefinito)
  scrivi(chiave, valore)            → JSON.stringify nel backend; avvisa gli ascoltatori; errore di quota → throw Error('Spazio esaurito…')
  aggiorna(chiave, fn, predefinito) → v = fn(leggi(chiave, predefinito)); scrivi(chiave, v); return v
  rimuovi(chiave); chiavi() → chiavi presenti senza prefisso
  ascolta(chiave | '*', callback(valore, chiave)) → funzione per annullare
  esporta(ora = new Date()) → Backup (§4.9) con tutte le CHIAVI presenti
  importa(backup) → {chiavi: [...]}   (formato o versione errati → throw; sostituisce le chiavi presenti in dati)
backendMemoria() → oggetto con getItem, setItem, removeItem, key(i), length, clear (per i test)
```
I valori predefiniti di ogni chiave stanno in §4.8; ogni tappa proprietaria li esporta come costante nel proprio modulo (es. `PERSONE_PREDEFINITE` in `spesa/genera.js`).

### 5.12 Dati e router (`nucleo/dati.js`, `nucleo/router.js`, T3)
```
FILE_RICETTE = ['ricette/menu.json','ricette/primi.json','ricette/legumi.json','ricette/secondi.json','ricette/veloci.json']
unisciRicetteUtente(base: Ricetta[], ru = {aggiunte:[], modificate:{}, nascoste:[]}) → Ricetta[]
   base con le modificate sostituite per id, senza le nascoste, più le aggiunte (ordine: base poi aggiunte)
creaCatalogo({alimenti, reparti, piano, menu, ricette}, ricetteUtente) → Catalogo (Map per alimenti e ricette; reparti ordinati)
caricaCatalogo({fetchFn = fetch, base, ricetteUtente}) → Promise<Catalogo>
   alimenti, reparti, piano, menu obbligatori (errore → schermata "Dati mancanti"); ogni file di FILE_RICETTE mancante (404) → []
analizzaRotta(hash) → {schermata, parametri}
   '' | '#' | '#/' → {schermata: 'oggi', parametri: []}
   '#/ricette/primi-x' → {schermata: 'ricette', parametri: ['primi-x']}
   '#/importa/%7B%22a%22%7D' → {schermata: 'importa', parametri: ['%7B%22a%22%7D']}   (parametri NON decodificati)
   schermata sconosciuta → {schermata: 'oggi', parametri: []}
```

---

## 6. Schermate e flussi

Struttura comune: header fisso (titolo, a destra pulsante "Chiedi a Claude" e ingranaggio Impostazioni) · contenuto scorrevole · tab bar in basso con 5 voci (Oggi, Costruttore, Ricette, Spesa, Progressi), rispettando `env(safe-area-inset-*)`.

### 6.1 Oggi (`#/oggi`, `#/oggi/AAAA-MM-GG`) — T4
```
┌──────────────────────────────────────────┐
│ Oggi                          [✦] [⚙]    │
├──────────────────────────────────────────┤
│  ‹  lunedì 30 novembre  ›    [ OFF | ON ]│
│  ☐ Stasera pizza                          │
│ ┌──────────────────────────────────────┐ │
│ │ 1.760 / 2.550–2.650 kcal   proiezione │ │
│ │ P ███████████░░ 154,9 / 170–190 g     │ │
│ │ C ████████░░░░░ 177,5 / ~285 g        │ │
│ │ G ███████░░░░░░  46,7 / ~70 g         │ │
│ │ Fibre ███████░░  26,7 / ≥35 g         │ │
│ │ Mangiato finora: 1.275 kcal           │ │
│ └──────────────────────────────────────┘ │
│ ┌ Colazione · 09:00 ───────── 366 kcal ┐ │
│ │ P 18,3 · C 40,5 · G 12,6   [✓ Mangiato]│ │
│ │ ▸ 5 alimenti                           │ │
│ └────────────────────────────────────────┘│
│ ┌ Pranzo · Pasta e lenticchie  [A|B|…] ┐ │
│ │ 673 kcal · P 54  ✎ modificato         │ │
│ │ [✓ Mangiato] [Salta] [Modifica grammi]│ │
│ └────────────────────────────────────────┘│
│  … shake, cena, dolce [scegli], caffè     │
│ ⓘ Pranzo e cena sotto 600 kcal:           │
│   aggiungi 1 frutto (tabella E)  [+]      │
│ [+ Aggiungi alimento extra]               │
├──────────────────────────────────────────┤
│ Oggi  Costruttore  Ricette  Spesa  Progr. │
└──────────────────────────────────────────┘
```
Flussi: cambio ON/OFF e pizza → `conScelta`; A|B|… → scelta tra le 2 opzioni del menù o "Scegli ricetta…" (elenco ricette con `pasti` compatibile); "Modifica grammi" → foglio con un campo grammi (±5 g) per voce, aggiunta/rimozione di alimenti (ricerca), salva con `conVociPasto(…, 'manuale')`; "Mangiato" ↔ "Previsto"; dolce: elenco `piano.dolci` + "nessuno" (con pizza: solo `menu.pizza.dolciAmmessi` + "nessuno"); "+ frutto" aggiunge un extra con la porzione E scelta. Ogni pasto mostra in dettaglio le voci con grammi (ml per `ml: true`), unità ("≈ 3 uova") e kcal. La barra usa il colore di stato: sotto = `--md-attenzione`, ok = `--md-ok`, sopra = `--md-errore`.

### 6.2 Costruttore (`#/costruttore`) — T4
```
│ [ Pranzo | Cena ]   [ OFF | ON ]          │
│ A  Carboidrato   [Pasta di semola    ▾] 85 g │
│ B  Proteina      [Petto di pollo     ▾] 140 g│  (raggruppate per gruppo B; "senza D" in etichetta)
│ C  Verdure       [Zucchine ▾][250 g][–]  [+] │
│ D  Grasso        [Olio EVO           ▾] 10 g │  (disattivato con B senza D)
│ ☑ Parmigiano sul primo (10 g)                │
│ ┌ 609 kcal  (600–650) ✓                    ┐ │
│ │ P 49,8 (40–50) · C 65,2 · G 15,5 · F 5,2  │ │
│ │ ⚠ avvisi …                                 │ │
│ └────────────────────────────────────────────┘│
│ [Usa a pranzo oggi] [Usa a cena oggi] [Salva come ricetta] │
```
Grammi di A, B, D presi dalle tabelle (non modificabili qui); C libero (passo 10 g). Ogni modifica ricalcola subito con `componiPiatto`. "Usa a … oggi" → `conVociPasto(diario, oggi, slot, voci, 'costruttore')`. "Salva come ricetta" → editor ricetta precompilato.

### 6.3 Ricette (`#/ricette`, `#/ricette/<id>`, `#/ricette/nuova`, `#/ricette/<id>/modifica`) — T4
```
│ 🔍 [cerca ricette o ingredienti        ]  │
│ (Tutte)(Primi)(Legumi)(Secondi)(Veloci)(Menù) │
│ (Pranzo)(Cena) (tag ▾) (cucina ▾)  [❄ Cosa ho in frigo] │
│ ┌ Pasta zucchine e gamberi       600 kcal ┐ │
│ │ P 48 · 20 min · pasta · pesce-magro     │ │
│ └──────────────────────────────────────────┘ │
│ …                                  [+ Nuova] │
```
"Cosa ho in frigo": foglio con ricerca e spunte degli alimenti disponibili (precompilate con la `dispensa`), interruttore "anche con 1 ingrediente mancante"; i risultati mostrano "manca: …". Dettaglio: nome, kcal e macro OFF; tabella ingredienti con colonne "OFF" e "Pranzo ON" (+ riga "Cena ON: +30 g pane integrale"); kcal ON pranzo e ON cena; procedimento; tag; pulsanti "Usa oggi a pranzo/cena" (`conScelta`), "Modifica", "Duplica", "Nascondi" (base) o "Elimina" (utente). Editor: nome, categoria, pasti, ingredienti (ricerca alimento, grammi, ruolo proposto dalla categoria dell'alimento: A/B/C/D → stesso ruolo, E/X → extra; spunta q.b.), procedimento, tag, cucina, tempo; macro in tempo reale; salva in `ricette-utente` (una ricetta base modificata va in `modificate` con lo stesso id).

### 6.4 Spesa (`#/spesa`) — T5
```
│ [ Seleziona | Lista | Dispensa | Persone ] │
│ Seleziona:                                 │
│  Lun [OFF|ON] [Giorno intero] Pranzo [A][B] Cena [A][B] │
│  Mar …                                     │
│  ☑ Pasti fissi di Daniele (colazione, shake, caffè)     │
│  ☐ Dolce  [Crema proteica ▾]               │
│  Persone: ☑ Daniele ☑ Papà ☐ …             │
│  [Genera lista]                            │
│ Lista:                                     │
│  FRUTTA E VERDURA                          │
│  ☐ Banana            240 g (2 banane)      │
│  ☐ Aglio             q.b.                  │
│  ☑ Zucchine  ̶1̶.̶6̶0̶0̶ ̶g̶                       │
│  ⌂ Olio EVO  già in dispensa               │
│  [+ voce a mano]   [Condividi su WhatsApp] │
```
"Giorno intero" seleziona pranzo e cena (opzione A, cambiabile in B) di quel giorno; i singoli pulsanti A/B selezionano un pasto. Le voci in dispensa compaiono in fondo al reparto, attenuate, con "già in dispensa" (o i grammi lordi barrati e i netti). Dispensa: elenco alimento + grammi, aggiunta con ricerca. Persone: aggiungi, rinomina, rimuovi (non la principale), scegli la principale. La selezione e le spunte persistono nella chiave `spesa`.

### 6.5 Progressi (`#/progressi`) — T6
```
│ [4 sett.] [12 sett.] [Tutto]   [Importa da Salute] │
│ ┌ Peso (kg) ─ punti giornalieri + linea media sett. ┐ │
│ ┌ Vita (cm) ┐ ┌ Massa grassa (%) ┐                 │
│ ┌ Passi (barre) ┐ ┌ Sonno (h) ┐ ┌ Calorie bruciate ┐│
│ Settimana | Peso medio | Δ | Vita | Passi medi | Sonno medio │
│ ┌ Suggerimento ───────────────────────────────┐ │
│ │ Perfetto: non cambiare nulla                  │ │
│ │ −0,25 kg/sett · vita −0,8 cm                  │ │
│ │ Forza: [su|stabile|giù]   [Applica −150 kcal] │ │
│ └───────────────────────────────────────────────┘ │
│ [+ Inserisci misura]  (data, peso, vita, massa grassa, forza, nota) │
```
I grafici SVG mostrano asse dei valori con 3–5 tacche, date sull'asse orizzontale, punto più recente evidenziato, nessun grafico se la serie ha meno di 2 punti (al suo posto "Servono almeno 2 misure"). "Applica" è visibile solo per `deltaKcal ≠ 0`.

### 6.6 Impostazioni (`#/impostazioni`) — T3
Profilo (nome, altezza, anno di nascita, note: facoltativi, con la scritta "restano solo su questo iPhone"); tema (Automatico/Chiaro/Scuro) (superato: dal 30/11/2026 l'app segue l'aspetto di sistema, vedi DECISIONI.md); data di inizio del piano; aggiustamento kcal attuale (con azzeramento); fonti attività (testo separato da virgole, predefinito "fitbit, google"); apertura di Claude (app `claude://` o sito); Backup: "Esporta" (`navigator.share({files})` se disponibile, altrimenti download), "Importa" (selettore file, conferma); "Cancella tutti i dati" (doppia conferma); versione dell'app (`VERSIONE` letta dal service worker via `postMessage` oppure "sviluppo").

### 6.7 Importa da Salute (`#/importa`, `#/importa/<payload>`) — T6
1. Con payload nel frammento: decodifica, poi `history.replaceState(null, '', '#/importa')` (il dato sparisce dalla cronologia). Se `navigator.standalone !== true` mostra l'avviso: "Sei in Safari: i dati salvati qui NON compaiono nell'app installata sulla Home. Usa il metodo degli appunti oppure tocca 'Copia per l'app'".
2. Senza payload: pulsante "Incolla dagli appunti" (`navigator.clipboard.readText()` al tocco) e, in alternativa, area di testo per incollare a mano.
3. Anteprima: per giorno peso, massa grassa, passi, calorie bruciate, sonno; campioni scartati. Pulsante "Importa" → `unisciMisure` → store `misure` + voce in `salute-log` → toast "Importati N giorni" → `#/progressi`.

### 6.8 Chiedi a Claude (foglio dal pulsante ✦) — T7
Foglio con: riepilogo breve (data, kcal), area "La tua domanda", contatore "N / 14.000 caratteri", pulsanti "Apri in Claude", "Copia testo". Dati: `vistaGiorno` di oggi (pasti con stato e voci), `misure` (ultimi 7 valori per serie, media della settimana in corso), `suggerisciAggiustamento`, `profilo`.

---

## 7. Design system "tech"

### 7.1 Token (`app/stile/token.css`)
Tema scuro come base dell'identità; chiaro equivalente. `:root` = chiaro; `@media (prefers-color-scheme: dark)` su `:root:not([data-tema="chiaro"])` e `:root[data-tema="scuro"]` = scuro. `<meta name="theme-color">` aggiornato dal tema. (superato: dal 30/11/2026 l'app segue l'aspetto di sistema, vedi DECISIONI.md; il selettore `data-tema` non esiste più)

| Token | Scuro | Chiaro | Uso |
|---|---|---|---|
| `--md-sfondo` | `#0A0E14` | `#F4F6FA` | pagina |
| `--md-superficie` | `#111823` | `#FFFFFF` | card |
| `--md-superficie-2` | `#17212F` | `#EDF1F7` | campi, card annidate |
| `--md-bordo` | `#243244` | `#D5DCE6` | bordi 1 px |
| `--md-testo` | `#E6EDF5` | `#0E1726` | testo principale |
| `--md-testo-2` | `#8A9BB0` | `#55657A` | testo secondario |
| `--md-accento` | `#22D3EE` | `#0E7490` | azioni, focus, kcal |
| `--md-su-accento` | `#04212A` | `#FFFFFF` | testo sopra l'accento |
| `--md-on` | `#A3E635` | `#4D7C0F` | badge giorno ON |
| `--md-off` | `#A78BFA` | `#6D28D9` | badge giorno OFF |
| `--md-ok` | `#34D399` | `#047857` | obiettivo rispettato |
| `--md-attenzione` | `#FBBF24` | `#B45309` | sotto obiettivo, avvisi |
| `--md-errore` | `#F87171` | `#B91C1C` | sopra obiettivo, errori |
| `--md-p` / `--md-c` / `--md-g` / `--md-fibre` | `#38BDF8` / `#FBBF24` / `#F472B6` / `#A3E635` | `#0369A1` / `#B45309` / `#BE185D` / `#4D7C0F` | macro |

Altri: `--md-raggio: 14px`, `--md-raggio-s: 8px`, spaziatura `--md-s1…s6` = 4, 8, 12, 16, 24, 32 px; `--md-ombra: 0 1px 0 rgb(255 255 255 / .04) inset, 0 8px 24px rgb(0 0 0 / .25)` (chiaro: `0 4px 16px rgb(15 23 42 / .08)`); `--md-bagliore: 0 0 0 1px var(--md-accento), 0 0 18px color-mix(in srgb, var(--md-accento) 35%, transparent)`.

### 7.2 Tipografia
- `--md-font: -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, "Segoe UI", Roboto, sans-serif` (nessun font scaricato: funziona offline).
- `--md-font-num: ui-monospace, "SF Mono", Menlo, Consolas, monospace` con `font-variant-numeric: tabular-nums` per tutti i numeri (`.md-num`).
- Scala: 12 (etichette maiuscole, `letter-spacing: .08em`), 14 (secondario), 16 (corpo, minimo per i campi: evita lo zoom di iOS), 20 (titoli card), 28 (titolo schermata), 40 (kcal principale).

### 7.3 Componenti (`app/stile/componenti.css`, prefisso `md-`)
`md-card` (superficie, bordo, raggio, padding 16) · `md-card--attiva` (bordo accento + bagliore) · `md-btn` (altezza ≥ 44 px), varianti `--primario` (accento pieno), `--secondario` (bordo), `--fantasma`, `--pericolo` · `md-seg` (controllo segmentato, es. OFF|ON; l'opzione ON usa `--md-on`, OFF `--md-off`) · `md-chip` (filtri e tag; `--attivo`) · `md-campo` (input, select, textarea su `--md-superficie-2`) · `md-grammi` (campo numerico con − e + da 44 px) · `md-barra` (barra macro: traccia, riempimento colore macro, banda dell'intervallo obiettivo tratteggiata, valore a destra) · `md-anello` (kcal: SVG circolare) · `md-lista` / `md-voce` (righe con spunta `md-spunta`) · `md-foglio` (pannello dal basso con maniglia, chiusura con trascinamento o ✕, `role="dialog"`) · `md-toast` (in basso sopra la tab bar, 3 s) · `md-vuoto` (stato vuoto con icona e azione) · `md-avviso` (`--info`, `--attenzione`, `--errore`) · `md-tabbar` · `md-header` · `md-badge` (`--on`, `--off`).

**Stati**: premuto = `transform: scale(.98)` + superficie più chiara; focus = `outline: 2px solid var(--md-accento); outline-offset: 2px` solo con `:focus-visible`; disattivato = opacità .4 e `pointer-events: none`; selezionato = sfondo accento al 15 % + bordo accento; caricamento = scheletro con gradiente animato (rispetta `prefers-reduced-motion`); errore = bordo `--md-errore` + messaggio sotto il campo. Contrasto testo ≥ 4,5:1 in entrambi i temi.

### 7.4 Aiuti UI (`app/nucleo/ui.js`, T3)
```
h(tag, attributi = {}, ...figli) → HTMLElement         (attributi: class, on<Evento>: funzione, dataset, aria-*)
icona(nome) → SVGElement                               (da nucleo/icone.js: oggi, costruttore, ricette, spesa, progressi,
                                                         impostazioni, claude, salute, aggiungi, elimina, modifica, condividi,
                                                         spunta, cerca, filtro, frigo, indietro, avanti, chiudi, info)
toast(messaggio, {tipo = 'info'})
apriFoglio({titolo, contenuto: HTMLElement}) → {chiudi()}
conferma(messaggio, {ok = 'Conferma', annulla = 'Annulla'}) → Promise<boolean>
segmentato({opzioni: [{valore, etichetta}], valore, onCambio}) → HTMLElement
campoGrammi({valore, passo = 5, min = 0, ml = false, onCambio}) → HTMLElement
barraMacro({etichetta, valore, min, max, colore, unita = 'g'}) → HTMLElement   (max null = solo minimo, es. fibre)
selettoreAlimento({catalogo, filtro?: (a) => bool, onScelta}) → HTMLElement   (ricerca con normalizzazione degli accenti)
vuoto({icona, testo, azione?: {etichetta, onClick}}) → HTMLElement
```

### 7.5 PWA (T3)
`app/index.html`: `lang="it"`, `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`, `apple-mobile-web-app-capable=yes`, `apple-mobile-web-app-status-bar-style=black-translucent`, `apple-mobile-web-app-title=Mazzini`, `<link rel="apple-touch-icon" href="icone/icona-180.png">`, `<link rel="manifest" href="manifest.webmanifest">`. Manifest: `name` "Mazzini Diet", `short_name` "Mazzini", `lang` "it", `start_url` "./#/oggi", `scope` "./", `display` "standalone", `background_color` e `theme_color` "#0A0E14", icone 192, 512 e 512 `purpose: "maskable"`. Icona: quadrato `#0A0E14`, monogramma "M" geometrico in `#22D3EE` con un piccolo arco lime (`#A3E635`), generata da `tools/genera-icone.mjs`. Service worker: `install` → `caches.open('md-' + VERSIONE)` e `addAll(ELENCO.map(u => new Request(u, {cache: 'reload'})))`; `activate` → elimina le altre cache `md-*`; `fetch` (solo GET della stessa origine) → cache, poi rete; navigazioni → `./index.html` dalla cache. Nuova versione in attesa → toast "Nuova versione disponibile · Aggiorna" → `postMessage({tipo: 'salta-attesa'})` → `skipWaiting()` → ricarica.

---

## 8. Comando rapido iOS "Mazzini Salute" e automazione giornaliera

> **Nota (dopo il rilascio):** i nomi delle azioni e dei percorsi iOS sono stati verificati sulla guida Apple in italiano e corretti in `docs/iphone.md` §4 (es. "Ripeti con ogni", "Ripeti elemento", "Aggiungi alla variabile", "Crea automazione personale", permessi da app Salute → profilo → Privacy → App). In caso di differenze vale `docs/iphone.md`.

Prerequisiti: Fitbit sincronizzato con Apple Salute (tramite Google Health), bilance Fitdays e Scale Up che scrivono peso e grasso in Salute; app Mazzini Diet installata sulla Home.

**A. Creare il comando** (app Comandi → scheda Comandi → `+` → nome "Mazzini Salute").
1. Ripeti i passi 2–4 per ciascuna riga di questa tabella (6 blocchi):

| Tipo in Salute | `tipo` nel JSON |
|---|---|
| Peso | `peso` |
| Percentuale di grasso corporeo | `massaGrassa` |
| Passi | `passi` |
| Energia attiva | `energiaAttiva` |
| Energia a riposo | `energiaRiposo` |
| Analisi del sonno | `sonno` |

2. Azione **Trova campioni di Salute**: "Tipo" = (riga della tabella); aggiungi filtro "Data di inizio" "è negli ultimi" `3` "giorni"; Ordina per "Data di inizio", "Dal meno recente"; Limite disattivato.
3. Azione **Ripeti con ognuno** (sui campioni trovati); dentro il ciclo un'azione **Testo** con questo contenuto, dove `[…]` sono variabili inserite toccando "Elemento ripetuto" e scegliendone la proprietà:
   ```
   {"tipo":"peso","valore":"[Valore]","unita":"[Unità]","inizio":"[Data di inizio]","fine":"[Data di fine]","fonte":"[Origine]"}
   ```
   Per le due date tocca la variabile → Formato data "ISO 8601", "Includi ora" attivo. La proprietà "Origine" può chiamarsi "Sorgente" secondo la versione di iOS. Cambia `"peso"` con il `tipo` della riga.
4. Sempre nel ciclo: **Aggiungi a variabile** → nome `Campioni`. Chiudi il ciclo.
5. Dopo i 6 blocchi: **Combina testo** (`Campioni`, separatore Personalizzato `,`).
6. **Testo**: `{"formato":"mazzini-salute","versione":1,"generatoIl":"[Data attuale ISO 8601]","campioni":[` + `[Testo combinato]` + `]}`.
7. **Copia negli appunti** (Testo del passo 6).
8. **Mostra notifica**: "Dati Salute copiati. Apri Mazzini Diet → Progressi → Importa da Salute → Incolla."
9. Al primo avvio iOS chiede il permesso di leggere ogni tipo di dato Salute: consenti tutto.
10. (Facoltativo, solo per usare l'app in Safari) **Codifica URL** del testo del passo 6, poi **Apri URL** `https://trovatodaniele95-bit.github.io/MAZZINI-DIET/app/#/importa/[Testo codificato]`. Si apre in Safari, che ha dati separati dall'app installata. Mai usare `?` (parametri di query): il frammento `#` non viene inviato a GitHub.

Primo import dello storico: duplica il comando, imposta "negli ultimi 60 giorni" ed eseguilo una volta.

**B. Automazione giornaliera** (Comandi → Automazione → `+` → Automazione personale):
1. "Ora del giorno" → 21:30 → Ogni giorno → "Esegui immediatamente" (disattiva "Notifica quando eseguita" se vuoi).
2. Azione: **Esegui comando** → "Mazzini Salute".
3. Apri l'app quando vuoi: Progressi → Importa da Salute → Incolla. L'import è idempotente: rifarlo non crea doppioni.

Alternativa più comoda: automazione "App" → "Fitdays" (o "Scale Up") → "Viene chiusa" → Esegui comando "Mazzini Salute", così il peso appena misurato è già negli appunti. Nota: con iPhone bloccato i dati di Salute non sono leggibili e il comando fallisce; scegli un orario in cui di solito usi il telefono, oppure eseguilo a mano dal widget Comandi.

---

## 9. Tappe: criteri di accettazione e prompt

Ordine: **T1 ∥ T3** → unione → **T2a ∥ T4 ∥ T5 ∥ T6** → unione → **T2b** e **T7** → unione → **T8** → **T9**. Dopo ogni unione il coordinatore esegue `npm test`, `node tools/genera-precache.mjs` e committa.

### T1 — Database alimenti, piano, motore nutrizionale (Sonnet)
Criteri di accettazione:
- `app/dati/alimenti.json`: 140–175 alimenti, tutti gli id dell'elenco obbligatorio di §4.2 con reparto, categoria, `gruppoB`, `senzaD`, `unita`, `confezione`, `base` indicati; valori dei 3 prodotti di marca esattamente come §4.2; ogni alimento ha `fonte`.
- `app/dati/reparti.json` identico nei contenuti a `tests/fixtures/reparti-prova.json`.
- `app/dati/piano.json` conforme a §4.4 con i valori di `docs/piano-sorgente.md` §1–3 e §5 (tutte le righe delle tabelle A, B, D, E; 6 dolci).
- `app/dati/menu.json` + `app/dati/ricette/menu.json`: 7 giorni × 4 pasti + 2 pasti pizza = 30 ricette, ingredienti/grammi/ruoli come `docs/piano-sorgente.md` §4, procedimento di 2–4 frasi, tag e cucina.
- `app/nutrizione/{calcolo,pasti,giornata,obiettivi}.js` con le firme di §5.1–5.3; test in `tests/nutrizione/` che usano `tests/aiuti/fixture.js` e verificano C1, C2, C3, C3b, C3c di `attesi.json` (uguaglianza esatta dopo `arrotondaNutrienti`).
- `node tools/controlla-alimenti.mjs` esce con 0. Controlla: schema e tipi; id unici e kebab-case; reparti e categorie validi; `gruppoB` presente se e solo se categoria B; somma P+C+G+fibre ≤ 105 g; coerenza energetica |kcal − (4P + 4C + 9G + 2·fibre)| ≤ max(20, 15 % di kcal) salvo alimenti con `nota` che inizia con "energia:" (giustificazione); tutti gli id citati da `piano.json` e `ricette/*.json` esistono; numero di alimenti 140–175.
- `node tools/controlla-ricette.mjs [file…]` (senza argomenti: tutti i file di `FILE_RICETTE` presenti): stampa per ogni ricetta id, kcal, P, C, G, fibre OFF e l'esito; errori strutturali (id duplicato in qualunque file, nome duplicato, categoria diversa dal file, alimento sconosciuto, ruolo non valido, ruolo A su alimento senza riga in `tabelle.A`, `grammi` 0 senza `qb`, procedimento non di 2–4 frasi, tag fuori vocabolario o meno di 2, `cucina` non valida, `pasti` vuoto, nessun ingrediente B) → codice di uscita 1. Ricette "fuori misura" (kcal OFF < 550 o > 700, oppure proteine < 30 g) → elencate con la causa; codice 1 solo con `--rigoroso`; per la categoria `menu` sono solo informative. Opzione `--json` per un'uscita leggibile da programma. Conteggio di ricette italiane per file (avviso se < 20 su 30).
- Test in `tests/dati/` che eseguono i due script sui dati reali (esito 0, senza `--rigoroso`).
- `npm test` verde; nessun file fuori perimetro toccato.

Prompt:
```
Sei il sotto-agente della Tappa 1 del progetto "Mazzini Diet" (PWA, repository git nella cartella corrente).
Leggi per intero SPEC.md, in particolare §0 (regole comuni, obbligatorie), §3 (confini), §4.1–4.6, §5.0–5.3,
§9 "T1" (criteri di accettazione) e §10; poi docs/piano-sorgente.md, tests/fixtures/*.json e tests/aiuti/fixture.js.
Lavora sul branch tappa-1-alimenti creato da origin/claude/peaceful-albattani-21wg97.
Compiti:
1. Crea app/dati/alimenti.json (140–175 alimenti) con TUTTI gli id dell'elenco obbligatorio di SPEC §4.2.
   Valori per 100 g di parte edibile cruda dalle "Tabelle di composizione degli alimenti" del CREA
   (alimentinutrizione.it); se il sito non è raggiungibile usa i valori CREA che conosci e scrivilo in "nota";
   i 3 prodotti di marca con i valori esatti di §4.2; alimenti composti come indicato ("generico").
2. Crea app/dati/reparti.json, app/dati/piano.json (§4.4), app/dati/menu.json e app/dati/ricette/menu.json (§4.6)
   trascrivendo fedelmente docs/piano-sorgente.md (grammi e ruoli; i 6 dolci; tutte le righe delle tabelle).
3. Implementa app/nutrizione/calcolo.js, pasti.js, giornata.js, obiettivi.js con le firme e gli algoritmi
   di SPEC §5.0–5.3 (moduli puri, nessun import da app/nucleo/).
4. Scrivi tools/controlla-alimenti.mjs e tools/controlla-ricette.mjs come da §9 T1.
5. Test con node:test in tests/nutrizione/ (casi C1, C2, C3, C3b, C3c di tests/fixtures/attesi.json, letti con
   tests/aiuti/fixture.js) e in tests/dati/ (i due script sui dati reali escono con 0).
Tocca SOLO i file assegnati a T1 in SPEC §3.2. Non modificare tests/fixtures/ né tests/aiuti/.
Esegui npm test finché è verde; commit piccoli in italiano con prefisso "Tappa 1:"; poi git push -u origin tappa-1-alimenti.
Non creare pull request. Alla fine rispondi con un rapporto di massimo 15 righe: cosa hai fatto, file toccati,
test superati (numero), elenco delle ricette del menù fuori 550–700 kcal secondo controlla-ricette, problemi aperti.
```

### T3 — Struttura app: PWA, design system, navigazione, store (Sonnet)
Criteri di accettazione:
- Tutti i file di T3 in §3.1; `app/index.html` carica `stile/token.css`, `stile/base.css`, `stile/componenti.css` e `nucleo/main.js` (modulo).
- Servendo la radice con `python3 -m http.server 8000`, `http://localhost:8000/` reindirizza a `/app/`; tutte le 7 rotte del registro si aprono senza errori in console; le schermate segnaposto mostrano titolo e "In costruzione"; tab bar e header funzionano; il tema segue il sistema e l'impostazione manuale. (superato: dal 30/11/2026 l'app segue l'aspetto di sistema, vedi DECISIONI.md; non c'è più l'impostazione manuale)
- `app/manifest.webmanifest` valido con i campi di §7.5; icone PNG con le dimensioni esatte (test che legge larghezza/altezza dall'intestazione PNG).
- `node tools/genera-precache.mjs` scrive la sezione delimitata di `app/sw.js`; `--check` esce con 0 subito dopo; test che lo verifica e che controlla che ogni file in `ELENCO` esista.
- `nucleo/store.js`, `dati.js`, `router.js` (`analizzaRotta`), `numeri.js`, `date.js` con le firme di §5.0, §5.11, §5.12, §3.4; test in `tests/nucleo/`: store con `backendMemoria` (leggi/scrivi/aggiorna/ascolta/esporta/importa con andata e ritorno), `unisciRicetteUtente`, `creaCatalogo`, `caricaCatalogo` con `fetchFn` finto (ricette 404 → elenco vuoto), `analizzaRotta` (esempi di §5.12), `formattaNumero`/`formattaMacro`/`formattaKcal`/`formattaQuantita` (esempi di §5.0), `settimanaISO` uguale a `attesi.json → C8_settimanaISO`, `giornoSettimana('2026-11-30') = 'lun'`.
- Impostazioni (§6.6) funzionanti, compreso backup esporta/importa.
- Design system (§7) completo in `app/stile/` e `nucleo/ui.js`, con una schermata nascosta `#/impostazioni` sezione "Componenti" che mostra tutti i componenti nei loro stati (serve alle tappe successive come riferimento).
- `npm test` verde.

Prompt:
```
Sei il sotto-agente della Tappa 3 del progetto "Mazzini Diet" (PWA per iPhone, repository git nella cartella corrente).
Leggi per intero SPEC.md, in particolare §0 (regole comuni, obbligatorie), §2, §3 (struttura, confini e punti di
contatto), §4.8–4.9, §5.0, §5.11, §5.12, §6 (struttura comune e §6.6), §7 (design system e PWA), §9 "T3" e §10.
Lavora sul branch tappa-3-struttura creato da origin/claude/peaceful-albattani-21wg97.
Compiti:
1. Crea index.html di radice (reindirizza a ./app/), .nojekyll, app/index.html, app/manifest.webmanifest,
   app/sw.js con la sezione <elenco-precache> e tools/genera-precache.mjs (anche --check), app/icone/ generate da
   tools/genera-icone.mjs (PNG scritti con node:zlib, nessuna dipendenza).
2. Crea app/stile/token.css, base.css, componenti.css e app/nucleo/ (main.js, registro.js esattamente come §3.3,
   router.js, store.js, dati.js, ui.js, icone.js, numeri.js, date.js) con le firme di SPEC §3.4, §5.0, §5.11, §5.12, §7.4.
3. Crea app/impostazioni/schermata.js (§6.6, con backup) e i segnaposto delle altre schermate e di
   app/claude/pulsante.js (export async function apri(ctx) che mostra un toast "In arrivo").
4. Test in tests/nucleo/ come da criteri §9 T3 (usa tests/fixtures/attesi.json per settimanaISO).
Le funzioni di nucleo/ indicate come pure non devono usare DOM o localStorage. Nessuna dipendenza esterna, nessun font
remoto. Tocca SOLO i file assegnati a T3 in SPEC §3.2; dei segnaposto crea solo il file minimo.
Prova l'app con: python3 -m http.server 8000 (dalla radice) e http://localhost:8000/app/.
Esegui npm test finché è verde; commit in italiano con prefisso "Tappa 3:"; poi git push -u origin tappa-3-struttura.
Non creare pull request. Alla fine rispondi con un rapporto di massimo 15 righe: cosa hai fatto, file toccati,
test superati (numero), problemi aperti.
```

### T2a — Ricettario (4 sotto-agenti Haiku in parallelo)
Parametri: `primi` (branch `tappa-2a-primi`, ricette del documento n. 1–9), `legumi` (`tappa-2a-legumi`, n. 10–13), `secondi` (`tappa-2a-secondi`, n. 14–22), `veloci` (`tappa-2a-veloci`, n. 23–27).

Criteri di accettazione (per ciascun file):
- `app/dati/ricette/<categoria>.json` con esattamente 30 ricette conformi a §4.5, di cui le ricette del documento della categoria (`fonte: "piano"`, ingredienti e grammi come `docs/piano-sorgente.md` §6) e le altre `fonte: "generata"`.
- Solo id di `app/dati/alimenti.json`; ≥ 20 ricette `cucina: "italiana"`; nessun nome uguale a ricette di altri file o del menù; ricette nuove costruite con la regola A+B+C+D usando le grammature di `piano.json` (A OFF o "con legumi", B porzione, C ≥ 250 g, D porzione o nessuna se `senzaD`; parmigiano 10 g sui primi se serve).
- `node tools/controlla-ricette.mjs app/dati/ricette/<categoria>.json` esce con 0 (nessun errore strutturale).
- Ricette fuori misura ammesse ma elencate nel rapporto (le corregge T2b).

Prompt (sostituisci `{CATEGORIA}`, `{BRANCH}`, `{NUMERI}` con una riga dei parametri):
```
Sei un sotto-agente della Tappa 2a del progetto "Mazzini Diet" (repository git nella cartella corrente).
Scrivi 30 ricette della categoria "{CATEGORIA}" nel file app/dati/ricette/{CATEGORIA}.json e NESSUN altro file.
Leggi prima: SPEC.md §0 (regole comuni), §4.2 (alimenti), §4.5 (schema ricetta, vocabolario tag, tabella delle
categorie: rispetta la riga "{CATEGORIA}"), §9 "T2a"; poi docs/piano-sorgente.md §5 e §6, app/dati/piano.json
(tabelle A, B, C, D) e app/dati/alimenti.json (usa SOLO questi id; non inventarne).
Lavora sul branch {BRANCH} creato da origin/claude/peaceful-albattani-21wg97.
Regole:
- Includi le ricette del documento n. {NUMERI} (docs/piano-sorgente.md §6) con gli stessi ingredienti e grammi,
  "fonte": "piano"; le altre fino a 30 sono nuove, "fonte": "generata", varie, almeno 20 su 30 di cucina italiana.
- Ricette nuove: 1 A alla grammatura OFF della tabella A (o colonna "con legumi" per i legumi) + 1 B alla porzione della
  tabella B + verdure C per almeno 250 g + 1 D alla porzione della tabella D (niente D se l'alimento B ha senzaD: true;
  al massimo 5 g di olio per cuocere); 10 g di parmigiano (ruolo "extra") sui primi; spezie ed erbe con "qb": true.
- id "{CATEGORIA}-<slug>", procedimento di 2–4 frasi, almeno 2 tag dal vocabolario, campo "cucina" e "tempoMin".
- NON scrivere kcal o macro nel file: li calcola lo script.
Verifica con: node tools/controlla-ricette.mjs app/dati/ricette/{CATEGORIA}.json
Correggi tutti gli errori strutturali. Per le ricette "fuori misura" (kcal < 550 o > 700, proteine < 30 g) puoi fare
un solo tentativo di correzione cambiando i grammi secondo le tabelle; quelle che restano fuori lasciale: le correggerà
la Tappa 2b. Esegui npm test (deve restare verde). Commit in italiano con prefisso "Tappa 2a ({CATEGORIA}):";
poi git push -u origin {BRANCH}. Non creare pull request. Rapporto finale di massimo 15 righe: numero di ricette,
quante italiane, file toccati, esito dello script, elenco delle ricette ancora fuori misura con kcal e proteine,
problemi aperti.
```

### T2b — Correzione delle ricette segnalate (Sonnet)
Criteri: `node tools/controlla-ricette.mjs --rigoroso app/dati/ricette/primi.json app/dati/ricette/legumi.json app/dati/ricette/secondi.json app/dati/ricette/veloci.json` esce con 0; ogni correzione registrata in `docs/ricette-correzioni.md` (tabella: id, prima kcal/P, dopo kcal/P, cosa è cambiato); ricette `fonte: "piano"` corrette solo nei grammi (piatto invariato, nota in `nota`); ancora 30 ricette per file, ≥ 20 italiane per file, nessun nome duplicato; `npm test` verde.

Prompt:
```
Sei il sotto-agente della Tappa 2b del progetto "Mazzini Diet" (repository git nella cartella corrente).
Leggi SPEC.md §0, §4.4, §4.5, §5.0–5.2 e §9 "T2b". Lavora sul branch tappa-2b-correzioni creato da
origin/claude/peaceful-albattani-21wg97 (contiene già le 120 ricette della Tappa 2a).
Esegui prima node tools/controlla-ricette.mjs (senza opzioni) e correggi gli errori strutturali nati dall'unione dei
4 file (es. nomi duplicati tra file: rinomina la ricetta più recente). Poi esegui:
node tools/controlla-ricette.mjs --rigoroso app/dati/ricette/primi.json app/dati/ricette/legumi.json
app/dati/ricette/secondi.json app/dati/ricette/veloci.json
Correggi ogni ricetta segnalata (kcal OFF fuori 550–700 o proteine < 30 g) finché lo script esce con 0:
cambia i grammi seguendo le tabelle di app/dati/piano.json (porzioni A, B, D; più proteina magra o albume se mancano
proteine; meno olio, formaggio o carboidrato se le kcal sono alte), oppure sostituisci un ingrediente con uno equivalente
di app/dati/alimenti.json. Le ricette con "fonte": "piano" si correggono solo nei grammi, annotando in "nota".
Non toccare app/dati/ricette/menu.json né altri file. Registra ogni correzione in docs/ricette-correzioni.md
(id, kcal e proteine prima e dopo, modifica). Esegui npm test (verde). Commit in italiano con prefisso "Tappa 2b:";
git push -u origin tappa-2b-correzioni. Niente pull request. Rapporto finale di massimo 15 righe: ricette corrette
(numero), file toccati, esito dello script con --rigoroso, test superati, problemi aperti.
```

### T4 — Schermate Oggi, Costruttore, Ricette (Sonnet)
Criteri:
- `oggi/diario.js`, `costruttore/regole.js`, `ricette/filtri.js` con le firme di §5.4, §5.6, §5.10; test in `tests/oggi/`, `tests/costruttore/`, `tests/ricette/` che verificano C6, C9, C11 e C3 (via `vistaGiorno` con diario vuoto sul giorno e le scelte di C3) con le fixture; test di `cercaRicette` (accenti: "gnocchi" e "GNÒCCHI" trovano la stessa ricetta; più parole in AND; filtri combinati) e delle funzioni `con…` (input non mutati).
- Schermate come §6.1–6.3 e flussi descritti, funzionanti con i dati reali; CSS con prefissi `oggi-`, `cos-`, `ric-` e componenti `md-`; nessuna modifica fuori da `app/oggi/`, `app/costruttore/`, `app/ricette/` e relativi test.
- Ricette dell'utente salvate in `ricette-utente` e visibili subito (il catalogo si aggiorna da solo, §3.3); grammi mostrati in ml per gli alimenti `ml: true`.
- `npm test` verde.

Prompt:
```
Sei il sotto-agente della Tappa 4 del progetto "Mazzini Diet" (PWA, repository git nella cartella corrente).
Leggi per intero SPEC.md: §0 (regole comuni), §3 (confini, registro schermate, contratto monta(), contesto ctx),
§4 (dati, in particolare §4.5 e §4.8 diario e ricette-utente), §5.0–5.6 e §5.10, §6.1–6.3, §7, §9 "T4", §10.
Usa i moduli già presenti: app/nutrizione/ (Tappa 1) e app/nucleo/ (Tappa 3, in particolare ui.js, numeri.js, date.js);
guarda la sezione "Componenti" di #/impostazioni per lo stile.
Lavora sul branch tappa-4-schermate creato da origin/claude/peaceful-albattani-21wg97.
Compiti: implementa app/oggi/ (schermata.js, diario.js, oggi.css), app/costruttore/ (schermata.js, regole.js,
costruttore.css), app/ricette/ (schermata.js, filtri.js, editor.js, ricette.css) sostituendo i segnaposto; moduli puri
diario.js, regole.js, filtri.js con le firme di SPEC §5.4, §5.6, §5.10; test in tests/oggi/, tests/costruttore/,
tests/ricette/ con le fixture (tests/aiuti/fixture.js: casi C3, C6, C9, C11).
Tocca SOLO questi file. Non modificare app/index.html, app/nucleo/, app/sw.js né altre cartelle.
Prova con python3 -m http.server 8000 dalla radice → http://localhost:8000/app/.
Esegui npm test finché è verde; commit in italiano con prefisso "Tappa 4:"; git push -u origin tappa-4-schermate.
Niente pull request. Rapporto finale di massimo 15 righe: cosa hai fatto, file toccati, test superati, problemi aperti.
```

### T5 — Spesa (Sonnet)
Criteri:
- `spesa/genera.js` (`generaSpesa`, `pastiDiGiorniInteri`, `PERSONE_PREDEFINITE`) e `spesa/testo.js` con le firme di §5.5; test in `tests/spesa/`: C4, C5, C5b uguali in profondità a `attesi.json`; `testoWhatsApp` sul risultato di C4 contiene le righe `*Spesa Mazzini Diet* – …`, `*Frutta e verdura*`, `- Banana 240 g (2 banane)`, `- Pasta di semola 240 g (1 × pacco da 500 g)`, `- Alpro Mandorla senza zuccheri 2.040 ml (3 × brick da 1 L)`, non contiene "Sale iodato"; `linkWhatsApp` codifica correttamente.
- Schermata §6.4 con le 4 sezioni; persistenza in `spesa`, `dispensa`, `persone`; spunte e voci a mano; condivisione con `navigator.share` o `wa.me`.
- `npm test` verde; nessun file fuori perimetro.

Prompt:
```
Sei il sotto-agente della Tappa 5 del progetto "Mazzini Diet" (PWA, repository git nella cartella corrente).
Leggi per intero SPEC.md: §0 (regole comuni), §3 (confini, contratto delle schermate), §4 (in particolare §4.2, §4.3,
§4.6, §4.8 persone/spesa/dispensa), §5.0, §5.2, §5.5, §6.4, §7, §9 "T5", §10.
Usa app/nutrizione/ (vociPasto, vociFisso, vociDolce) e app/nucleo/ (ui.js, numeri.js); NON importare da app/oggi/,
app/costruttore/, app/ricette/.
Lavora sul branch tappa-5-spesa creato da origin/claude/peaceful-albattani-21wg97.
Compiti: implementa app/spesa/genera.js e app/spesa/testo.js (moduli puri, SPEC §5.5), app/spesa/schermata.js e
app/spesa/spesa.css (SPEC §6.4) sostituendo il segnaposto; test in tests/spesa/ (casi C4, C5, C5b di
tests/fixtures/attesi.json via tests/aiuti/fixture.js, più i test del testo WhatsApp elencati in §9 T5).
Tocca SOLO app/spesa/ e tests/spesa/. Esegui npm test finché è verde; commit in italiano con prefisso "Tappa 5:";
git push -u origin tappa-5-spesa. Niente pull request. Rapporto finale di massimo 15 righe: cosa hai fatto,
file toccati, test superati, problemi aperti.
```

### T6 — Progressi e import da Salute (Sonnet)
Criteri:
- `salute/importa.js`, `salute/medie.js`, `salute/aggiustamento.js` con le firme di §5.7–5.8; test in `tests/salute/`: C7 (testo di `salute-prova.json`), C7b, C8_medieSettimanali, C8_aggiustamento (tutti i 10 scenari: `codice`, `deltaKcal`, `pesoSettimanale`, `deltaVita`, `medie`, `forza`), JSON non valido → errore leggibile, array di campioni senza involucro accettato.
- `progressi/grafico.js` (SVG) con almeno linea con punti e barre; test in `tests/progressi/` della funzione pura che calcola scala e tacche (es. `scalaAsse(min, max, nTacche)`).
- Schermate §6.5 e §6.7: inserimento manuale (vita, peso, massa grassa, forza), periodi, tabella settimanale, suggerimento con "Applica" (scrive `impostazioni.aggiustamentoKcal` e `storicoAggiustamenti`), import da appunti/testo/frammento con anteprima e avviso Safari.
- `npm test` verde; nessun file fuori perimetro.

Prompt:
```
Sei il sotto-agente della Tappa 6 del progetto "Mazzini Diet" (PWA, repository git nella cartella corrente).
Leggi per intero SPEC.md: §0 (regole comuni), §2 (limite iOS sugli spazi dati), §3, §4.7, §4.8 (misure, impostazioni,
salute-log), §5.0, §5.7, §5.8, §6.5, §6.7, §7, §8, §9 "T6", §10.
Usa app/nucleo/ (ui.js, numeri.js, date.js con settimanaISO); NON importare da app/oggi/, app/costruttore/, app/ricette/.
Lavora sul branch tappa-6-progressi creato da origin/claude/peaceful-albattani-21wg97.
Compiti: implementa app/salute/importa.js, medie.js, aggiustamento.js (puri), app/salute/schermata-importa.js e
salute.css, app/progressi/schermata.js, grafico.js (SVG a mano, nessuna libreria), progressi.css, sostituendo i
segnaposto; test in tests/salute/ e tests/progressi/ (casi C7, C7b, C8 di tests/fixtures/attesi.json; il testo da
importare è tests/fixtures/salute-prova.json letto con testoFixture).
Tocca SOLO app/salute/, app/progressi/, tests/salute/, tests/progressi/. Esegui npm test finché è verde; commit in
italiano con prefisso "Tappa 6:"; git push -u origin tappa-6-progressi. Niente pull request. Rapporto finale di
massimo 15 righe: cosa hai fatto, file toccati, test superati, problemi aperti.
```

### T7 — Pulsante "Chiedi a Claude" (Haiku)
Criteri:
- `claude/prompt.js` con `costruisciPrompt`, `linkClaude`, `promptAdattato`, `LIMITE_URL` (§5.9); test in `tests/claude/` con `attesi.json → C10_datiPrompt`: il testo contiene "== GIORNATA ==", "giorno ON", "Totale mangiato: 2.475 kcal", "Peso: 28/11 70,4 kg", la domanda; `linkClaude` inizia con `claude://claude.ai/new?q=` e `decodeURIComponent` della parte dopo `q=` restituisce il testo; schema `https` inizia con `https://claude.ai/new?q=`; con una domanda di 20.000 caratteri `promptAdattato` restituisce `url.length ≤ 14000` e `troncato: true`; senza misure non compare la sezione ULTIMI DATI vuota; il livello scende (3 → 2 …) prima di troncare.
- `claude/pulsante.js` esporta `apri(ctx)` e implementa §6.8 e l'apertura con ripiego di §5.9; dati raccolti con `vistaGiorno` (da `app/oggi/diario.js`), `serie`/`medieSettimanali` e `suggerisciAggiustamento` (da `app/salute/`).
- `npm test` verde; nessun file fuori perimetro.

Prompt:
```
Sei il sotto-agente della Tappa 7 del progetto "Mazzini Diet" (PWA, repository git nella cartella corrente).
Leggi SPEC.md: §0 (regole comuni), §3.3 punto 3 (pulsante Chiedi a Claude), §4.8, §5.0, §5.8, §5.9, §5.10, §6.8,
§9 "T7"; guarda app/oggi/diario.js (vistaGiorno), app/salute/medie.js e app/salute/aggiustamento.js, app/nucleo/ui.js,
numeri.js e date.js.
Lavora sul branch tappa-7-claude creato da origin/claude/peaceful-albattani-21wg97.
Compiti: implementa app/claude/prompt.js (puro, testo ESATTO di SPEC §5.9, livelli 3→0, limite 14.000 caratteri sull'URL),
app/claude/pulsante.js (export async function apri(ctx): foglio con domanda, contatore, "Apri in Claude" con
claude://claude.ai/new?q= e ripiego https://claude.ai/new?q=, "Copia testo"), app/claude/claude.css.
Nessuna API, nessuna chiamata di rete. Test in tests/claude/ come da §9 T7 usando tests/aiuti/fixture.js
(attesi().C10_datiPrompt). Tocca SOLO app/claude/ e tests/claude/.
Esegui npm test finché è verde; commit in italiano con prefisso "Tappa 7:"; git push -u origin tappa-7-claude.
Niente pull request. Rapporto finale di massimo 15 righe: cosa hai fatto, file toccati, test superati, problemi aperti.
```

### T8 — Verifica indipendente (Opus)
Criteri:
- `docs/verifica.md` con: esito di `npm test`, `node tools/controlla-alimenti.mjs`, `node tools/controlla-ricette.mjs --rigoroso` (sui 4 file del ricettario), `node tools/genera-precache.mjs --check`, `node tests/fixtures/calcola-attesi.mjs --check`; tabella dei criteri di accettazione di ogni tappa (rispettato/non rispettato, con prova); controllo privacy (ricerca nel repository di numeri e parole che indicano dati corporei o sanitari, email, telefoni; esito); confronto dei totali giornalieri calcolati dall'app per i 7 giorni del menù (opzioni A e B, ON e OFF, crema proteica) con la tabella del documento in `docs/piano-sorgente.md` §4 (scarti oltre il 5 % elencati, non sono errori dell'app ma informazioni per l'utente); conteggio ricette (≥ 120 di ricettario + 30 menù; ≥ 2/3 italiane); verifica dei confini (nessuna tappa ha toccato file non suoi: `git log --stat`); prova manuale nel browser di ogni flusso di §6 con l'elenco dei problemi.
- Test di integrazione in `tests/integrazione/` che caricano i dati REALI di `app/dati/` (con `fs`) e verificano: ogni ricetta e ogni giorno del menù si compongono senza errori in ON e OFF; `generaSpesa` di una settimana intera per 2 persone non produce voci con grammi negativi o NaN; il prompt di una giornata reale sta sotto 14.000 caratteri.
- Correzioni minime solo per bug evidenti, una per commit, elencate in `docs/verifica.md`; `npm test` verde alla fine.

Prompt:
```
Sei il verificatore indipendente (Tappa 8) del progetto "Mazzini Diet" (repository git nella cartella corrente).
Non hai scritto tu il codice: controlla tutto in modo critico rispetto a SPEC.md (leggilo per intero) e a
docs/piano-sorgente.md. Lavora sul branch tappa-8-verifica creato da origin/claude/peaceful-albattani-21wg97.
Esegui i controlli elencati in SPEC §9 "T8" e scrivi docs/verifica.md (sezioni: Esito comandi, Criteri per tappa,
Privacy, Confronto con il documento, Ricette, Confini, Prova manuale, Correzioni fatte, Problemi aperti).
Aggiungi tests/integrazione/ come da criteri. Puoi correggere bug evidenti in app/ o tools/ con modifiche minime,
un commit per correzione con prefisso "Tappa 8:", ciascuna citata in docs/verifica.md; non riscrivere moduli,
non cambiare le fixture, non cambiare SPEC.md (segnala le discrepanze). Per la prova manuale servi la radice con
python3 -m http.server 8000 e apri http://localhost:8000/app/.
npm test deve essere verde alla fine. git push -u origin tappa-8-verifica. Niente pull request.
Rapporto finale di massimo 15 righe: esito complessivo (pronto / non pronto), criteri non rispettati, correzioni fatte,
file toccati, test superati, problemi aperti in ordine di gravità.
```

### T9 — Rilascio, istruzioni iPhone, Comando rapido, backup (Haiku)
Criteri:
- `README.md`: cos'è l'app, link all'app pubblicata, come provarla in locale, come eseguire i test, struttura in breve (rimando a SPEC.md), privacy (dati solo sul dispositivo).
- `docs/iphone.md`: installazione da Safari (Condividi → Aggiungi alla schermata Home), primo avvio, uso offline, Comando rapido e automazione (testo di SPEC §8, adattato come guida passo passo), backup (esporta su File/iCloud Drive ogni settimana, importa su un nuovo iPhone), aggiornamenti (toast "Nuova versione"), risoluzione problemi (appunti vuoti, permessi Salute, Safari vs app installata).
- `node tools/genera-precache.mjs` eseguito e `--check` a 0; `npm test` verde.
- Istruzioni per il coordinatore in fondo a `docs/iphone.md` (sezione "Pubblicazione"): unire su `main`; GitHub → Settings → Pages → "Deploy from a branch" → `main` / `(root)`; URL atteso `https://trovatodaniele95-bit.github.io/MAZZINI-DIET/app/`; verifica che `https://…/MAZZINI-DIET/app/manifest.webmanifest` risponda.

Prompt:
```
Sei il sotto-agente della Tappa 9 (rilascio) del progetto "Mazzini Diet" (repository git nella cartella corrente).
Leggi SPEC.md §0, §1, §2, §3.2, §4.9, §6.6, §6.7, §8 e §9 "T9", e docs/verifica.md (Tappa 8).
Lavora sul branch tappa-9-rilascio creato da origin/claude/peaceful-albattani-21wg97.
Compiti: scrivi README.md e docs/iphone.md come da criteri §9 T9, in italiano semplice per un utente non tecnico
(passi numerati, nomi esatti delle voci di iOS come in SPEC §8); esegui node tools/genera-precache.mjs e committa la
sezione aggiornata di app/sw.js; verifica node tools/genera-precache.mjs --check e npm test.
Non modificare altri file. Commit in italiano con prefisso "Tappa 9:"; git push -u origin tappa-9-rilascio.
Niente pull request. Rapporto finale di massimo 15 righe: cosa hai fatto, file toccati, test superati,
passi che restano al coordinatore (unione su main, attivazione di GitHub Pages), problemi aperti.
```

---

## 10. Casi di prova numerici

Dati di prova (inventati, NON valori CREA): `tests/fixtures/alimenti-prova.json` (30 alimenti con valori per 100 g scritti esplicitamente; i 3 prodotti di marca con i valori del brief), `reparti-prova.json`, `piano-prova.json`, `ricette-prova.json` (8 ricette), `menu-prova.json`, `salute-prova.json`, `misure-esistenti-prova.json`. Risultati attesi in `tests/fixtures/attesi.json`, prodotti ESEGUENDO l'implementazione di riferimento `node tests/fixtures/calcola-attesi.mjs` (lo script segnala anche i valori che cadrebbero esattamente su una soglia di arrotondamento: le fixture sono scelte in modo che non ce ne siano). `tests/aiuti/attesi.test.js` verifica che `attesi.json` sia aggiornato. I test delle tappe confrontano con `assert.deepStrictEqual` i risultati dei propri moduli (dopo `arrotondaNutrienti` dove indicato) con `attesi()` di `tests/aiuti/fixture.js`.

Regole di arrotondamento: §5.0.

Valori principali (estratto di `attesi.json`; in caso di differenza vale il file):

**C1 – Ricetta OFF** `prova-pasta-pollo` (pasta 85, pollo 140, zucchine 250, olio 10, parmigiano 10, aglio q.b.): **609 kcal · P 49,8 · C 65,2 · G 15,5 · Fibre 5,2**.

**C2 – Scalatura ON**
| Ricetta, tipo, pasto | A dopo la scalatura | kcal · P · C · G · Fibre |
|---|---|---|
| prova-pasta-pollo, ON, pranzo | pasta 85 → 115 | 715 · 53,5 · 87,0 · 15,9 · 6,0 |
| prova-ceci-pasta (legumi), ON, pranzo | pasta 55 → 74 (55 × 115/85 = 74,4) | 725 · 36,9 · 94,6 · 20,7 · 20,7 |
| prova-salmone-patate, ON, pranzo | patate 380 → 510 | 787 · 48,4 · 100,1 · 21,7 · 13,9 |
| prova-salmone-patate, ON, cena | patate 380 invariate + pane integrale 30 | 751 · 48,3 · 89,6 · 22,3 · 13,7 |
| prova-merluzzo-pane, OFF, cena | invariato | 551 · 45,0 · 57,1 · 13,9 · 11,7 |

**C3 – Totali di una giornata ON** (lun, pranzo `prova-pasta-pollo`, cena `prova-salmone-patate`, dolce crema proteica)
| Pasto | kcal | P | C | G | Fibre |
|---|---|---|---|---|---|
| Colazione | 366 | 18,3 | 40,5 | 12,6 | 11,9 |
| Shake leggero | 157 | 29,6 | 1,1 | 4,0 | 1,4 |
| Pranzo (pasta 115 g) | 715 | 53,5 | 87,0 | 15,9 | 6,0 |
| Shake classico + banana 120 g | 285 | 32,3 | 19,9 | 9,1 | 4,0 |
| Cena (+30 g pane) | 751 | 48,3 | 89,6 | 22,3 | 13,7 |
| Dolce | 171 | 19,3 | 13,9 | 4,8 | 1,8 |
| Caffè (zucchero 7,5 g) | 29 | 0,0 | 7,5 | 0,0 | 0,0 |
| **Totale** | **2.475** | **201,3** | **259,4** | **68,7** | **38,7** |

Confronto con obiettivi ON: kcal sotto · proteine sopra · carboidrati ok · grassi ok · fibre ok (identico con aggiustamento +150, caso C3b: obiettivo 2.700–2.800).
**C3c – Giornata OFF con pizza** (mar, nessun dolce): pranzo leggero 417 kcal · cena pizza 330 g 894 kcal · totale **2.070 kcal · P 157,5 · C 199,5 · G 67,6 · Fibre 29,4**.

**C4 – Spesa di 3 giorni interi per 2 persone** (Daniele principale + Papà; lun ON: pasta-pollo + salmone-patate; mar OFF: ceci-pasta + merluzzo-pane; mer ON: riso-pollo + frittata; pasti fissi e crema proteica attivi; dispensa: olio 20 g, pasta 100 g, sale 500 g)
| Reparto | Voci (grammi netti; tra parentesi pezzi o confezioni) |
|---|---|
| Frutta e verdura | Aglio q.b. · Banana 240 (2 banane) · Kiwi giallo 270 (3) · Kiwi verde 240 (3) · Mirtilli 180 · Patate 760 · Spinaci 1.500 · Zucchine 1.600 |
| Pane e forno | Pane integrale 590 |
| Macelleria | Petto di pollo 560 |
| Pescheria | Merluzzo 360 · Salmone 320 |
| Salumi e formaggi | Parmigiano Reggiano 40 |
| Banco frigo | Albume 120 (4 albumi) · Uovo 330 (6 uova) · Yogurt greco 0% 510 (2 × vasetto da 500 g) |
| Pasta, riso e cereali | Pasta di semola 340 − 100 = 240 (1 × pacco da 500 g) · Riso basmati 230 |
| Scatolame, legumi e sughi | Ceci 440 (2 lattine) |
| Colazione, dolci e frutta secca | Cacao amaro 45 · Miele 24 · Muesli Cameo 150 (1 confezione) · Pasta di nocciola 33 |
| Latte e bevande vegetali | Alpro Mandorla 2.040 ml (3 × brick da 1 L) |
| Olio, condimenti e spezie | Olio EVO 80 − 20 = 60 · Sale q.b. (in dispensa) · Zucchero 23 (22,5 arrotondato) |
| Integratori e sport | Creatina 11 (11,4) · Watt Whey 180 (1 busta) |

Verifiche a mano: pasta = 2 × 115 (lun pranzo ON) + 2 × 55 (mar legumi OFF) = 340; pane integrale = 2 × 30 (lun cena ON) + 2 × 125 (mar) + 2 × (110 + 30) (mer cena ON) = 590; banana = 120 × 2 giorni ON, solo Daniele.

**C5 – Un pranzo singolo per 3 persone** (lun pranzo `prova-pasta-pollo` OFF, pasti fissi e dolce disattivati): Aglio q.b. · Zucchine 750 · Petto di pollo 420 · Parmigiano 30 · Pasta di semola 255 (1 pacco) · Olio EVO 30. **C5b**: lo stesso con i pasti fissi attivi aggiunge una sola volta (solo Daniele, giorno OFF) colazione, shake e caffè: Kiwi giallo 90, Kiwi verde 80, Mirtilli 60, Cacao 10, Muesli 50, Pasta di nocciola 6, Alpro 680 ml, Zucchero 7,5, Creatina 3,8, Watt Whey 60; nessuna banana.

**C6 – Costruttore** (6 casi): pasta+pollo+zucchine 250+olio, pranzo OFF con parmigiano = 609 kcal, nessun avviso; stesso piatto pranzo ON = pasta 115 g, 715 kcal, avviso `kcal-sopra`; legumi pranzo OFF = pasta 55 g + ceci 220 + parmigiano 10 automatico, 658 kcal; legumi ON senza D = pasta 74 g, avviso `manca-d`; salmone cena ON con olio scelto = olio escluso, +30 g pane, avvisi `c-sotto-minimo`, `senza-d`, `kcal-sopra`; uova cena OFF = uovo 165 + albume 60, 570 kcal, avviso `kcal-sotto`.

**C7 – Import da Salute** (`salute-prova.json`, fonti attività "fitbit", "google"):
| Giorno | Peso (fonte) | Massa grassa | Passi | Energia attiva | Energia a riposo | Sonno |
|---|---|---|---|---|---|---|
| 2026-11-27 | 69,99 (154,3 lb, Fitdays) | – | – | – | – | – |
| 2026-11-28 | 70,4 (Scale Up 07:12, più recente di Fitdays 07:10) | 21,5 | 5.200 (iPhone 9.000 ignorato) | 550 (iPhone ignorato) | 1.750 | – |
| 2026-11-29 | 71 (Fitdays 21:00, più recente di Scale Up 07:05) | – | 6.300 (Google Health) | 500 (2.092 kJ) | – | 435 min (fasi unite: 23:30–03:00 e 03:15–07:00; "Sveglio" e "In letto" esclusi; iPhone ignorato) |

Campioni scartati: 2 (tipo `frequenzaCardiaca`, data "ieri mattina"). **C7b**: unito a `misure-esistenti-prova.json`, il 28/11 prende il peso 70,4 (più recente del manuale delle 06:00), conserva vita 80,5 e passi 6.000 (massimo tra 6.000 e 5.200).

**C8 – Settimane e aggiustamento** (oggi = lunedì 2026-11-30; settimane complete W46 9–15/11, W47 16–22/11, W48 23–29/11; pesi il lun, mer, ven):
| Scenario | Medie W46/W47/W48 | Δ peso/sett | Δ vita | Codice | Δ kcal |
|---|---|---|---|---|---|
| perfetto | 70,00 / 69,75 / 69,50 | −0,25 | −0,8 | perfetto | 0 |
| ricomposizione | 70,03 / 70,03 / 70,10 | +0,03 | −0,8 | ricomposizione | 0 |
| aumenta-peso-veloce | 70,00 / 69,30 / 68,60 | −0,70 | −0,8 | aumenta | +150 |
| aumenta-forza-giu | come perfetto, forza "giu" il 27/11 | −0,25 | −0,8 | aumenta | +150 |
| riduci | 70,03 / 70,03 / 70,10 | +0,03 | +0,1 | riduci | −150 |
| ricontrolla | 70,00 / 70,30 / 70,60 | +0,30 | +0,1 | ricontrolla-poi-riduci | −150 |
| continua | 70,00 / 69,75 / 69,50 | −0,25 | +0,1 | continua | 0 |
| insufficienti-pesi | W47 con 1 sola pesata | – | – | dati-insufficienti | 0 |
| insufficienti-inizio | dataInizioPiano 2026-11-12 (> W46) | – | – | dati-insufficienti | 0 |
| stabile-senza-vita | stabile, nessuna vita | +0,03 | – | dati-insufficienti | 0 |

`medieSettimanali` restituisce la media non arrotondata: i test la confrontano dopo `arrotonda(media, 2)`; `suggerisciAggiustamento` restituisce già i valori arrotondati.

`settimanaISO`: 2026-11-23 e 2026-11-29 → 2026-W48 (inizio 23/11); 2026-11-30 → 2026-W49; 2026-01-01 → 2026-W01 (inizio 2025-12-29); 2027-01-03 → 2026-W53.

**C9 – Cosa ho in frigo** (disponibili: pasta, pollo, zucchine, parmigiano, aglio, ceci, spinaci, merluzzo; olio e sale ignorati perché `base`): con 0 mancanti → `prova-ceci-pasta`, `prova-pasta-pollo`; con al massimo 1 → in più `prova-merluzzo-pane` (manca pane integrale) e `prova-riso-pollo` (manca riso basmati).

**C10 – Dati per il prompt di Claude**: oggetto `DatiPrompt` completo costruito dalla giornata C3 (tutti i pasti mangiati) con misure di esempio e domanda; usato dai test di T7 (§9 T7).

**C11 – Vista del giorno**: (a) 2026-11-30 (lunedì) ON con colazione e shake leggero mangiati, pranzo mangiato con grammi modificati (pasta 100, pollo 150 → 673 kcal), cena saltata, extra banana 120 g (79 kcal): mangiato **1.275 kcal · P 103,3**, proiezione **1.760 kcal · P 154,9**, piano 2.475 kcal; suggerimento frutta: no. (b) 2026-12-02 (mercoledì) senza diario, aggiustamento −150: scelte predefinite riso-pollo + frittata + crema proteica, proiezione **2.068 kcal · P 184,7**, obiettivo kcal 2.100–2.200 (sotto), suggerimento frutta: sì (pranzo 568 e cena 571 kcal, entrambi < 600).

---

## 11. Decisioni di progetto

1. **App in `app/`, Pages dalla radice di `main`** con `index.html` di reindirizzamento: Pages accetta solo `/` o `/docs`; l'app isolata in `app/` limita scope del service worker e precache ai soli file dell'app.
2. **Dati statici in JSON, dati personali in `localStorage`** (prefisso `md1:`) dietro `store`: semplicità, testabilità in Node, nessuna dipendenza; si chiede l'archiviazione persistente.
3. **Import da Salute principale via appunti**, frammento `#` solo alternativo: su iOS i link dei Comandi si aprono in Safari, che ha uno spazio dati separato dall'app installata.
4. **Registro delle schermate completo fin dalla Tappa 3 e segnaposto per ogni schermata**: le tappe parallele riempiono solo la propria cartella; nessun file condiviso da modificare.
5. **CSS per schermata caricato con `ctx.caricaStile`**: nessuna tappa tocca `index.html`.
6. **Elenco di precache in una sezione generata di `sw.js`**, rigenerata solo dal coordinatore e dalle Tappe 3 e 9: i branch paralleli non lo toccano, il `--check` scopre i ritardi.
7. **Motore nutrizionale nella Tappa 1** (insieme al database): serve a T2a (script di controllo), T4, T5 e T7; T1 non dipende da `nucleo/` perché è parallela a T3.
8. **Menù settimanale come 30 ricette di categoria `menu`** + `menu.json` con i riferimenti: un solo modello dati per pasti del menù, ricettario e ricette dell'utente; creato da T1 che conosce gli id.
9. **Quattro categorie del ricettario = le quattro sezioni del documento** (`primi`, `legumi`, `secondi`, `veloci`), con gruppi B ammessi distinti per le ricette nuove: niente sovrapposizioni tra i sotto-agenti, le 27 ricette del documento hanno già una collocazione.
10. **Ruolo per ingrediente (A/B/C/D/extra)** nelle ricette: rende automatica la scalatura ON (solo gli A a pranzo, rapporto ON/OFF della tabella A) e il +30 g di pane a cena.
11. **Grammi ON interi calcolati prima dei nutrienti**: sono i grammi che si pesano; risultati riproducibili.
12. **Regole di arrotondamento fisse** (§5.0) e somme sempre su valori non arrotondati; le fixture evitano valori sulla soglia.
13. **Fixture inventate e risultati da script di riferimento** (`tests/fixtures/calcola-attesi.mjs`): i casi di prova non dipendono dai valori CREA che T1 inserirà.
14. **1 ml = 1 g per le bevande vegetali**; Alpro mostrata in ml.
15. **1 banana = 120 g di polpa** (shake classico ON); la porzione E della banana resta 90 g. **Mezza bustina di zucchero = 2,5 g** (3 caffè = 7,5 g, coerente con "circa 30 kcal" del piano).
16. **Fibre mancanti nei valori di marca = 0, da verificare in etichetta**: nessun numero inventato.
17. **Pizza come alimento `pizza-margherita` con unità da circa 900 kcal** (stima del piano), così anche la pizza è calcolata dal database; la pizza non entra nella spesa.
18. **Pasti fissi e dolce in spesa una volta per ciascun giorno selezionato e solo per la persona principale**; le altre persone moltiplicano pranzi e cene con le stesse grammature; con la sola selezione di un pasto i fissi si aggiungono per quel giorno se l'interruttore è attivo (predefinito: attivo); dolce predefinito: disattivato.
19. **Dispensa sottratta a vista, senza consumarla**: la dispensa è "ciò che è in casa ora" e si modifica a mano.
20. **Spezie, erbe, sale, olio, aceto marcati `base`**: esclusi da "cosa ho in frigo"; gli ingredienti q.b. compaiono in spesa senza grammi.
21. **Soglie dell'aggiustamento**: calo veloce < −0,5 kg/sett; lento tra −0,5 e −0,1 (la fascia 0,4–0,5 del piano è assegnata a "lento"); stabile ±0,1; vita "in calo" se scende di almeno 0,5 cm nelle 3 settimane; servono 2 pesate per settimana; casi non coperti dal piano → `continua` o `dati-insufficienti`. L'aggiustamento sposta solo l'obiettivo kcal.
22. **Forza inserita a mano** (su/stabile/giù): non esiste in Salute.
23. **Doppioni Salute**: sonno con la stessa fonte di passi e calorie (Fitbit/Google, configurabile); fasi sovrapposte unite; somme giornaliere unite col massimo per non abbassare un giorno completo con un import parziale.
24. **Prompt per Claude a livelli** (3 → 0) con limite misurato sull'URL codificato (14.000 caratteri), domanda troncata solo come ultima risorsa.
25. **Formattazione dei numeri scritta a mano**: `Intl` in italiano non mette il separatore nelle migliaia a 4 cifre.
26. **Nessun font scaricato, icone SVG in linea, icone PNG generate da script Node**: tutto offline, nessuna dipendenza.
27. **Service worker disattivato su `localhost`**: lo sviluppo non soffre di cache vecchie.
