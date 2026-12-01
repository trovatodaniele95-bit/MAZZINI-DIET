# Diet

Diet è una piccola app (PWA) per seguire il piano alimentare: cosa mangiare oggi, come comporre i piatti, la lista della spesa, le ricette e l'andamento di peso, vita, passi e sonno. Funziona su iPhone come un'app installata sulla Home e anche senza connessione, una volta aperta.

## Usare l'app

- App pubblicata: https://trovatodaniele95-bit.github.io/MAZZINI-DIET/app/
- Per l'installazione su iPhone e per il Comando rapido Salute, vedi [docs/iphone.md](docs/iphone.md).

## Funzioni principali

- **Benvenuto (primo avvio).** Al primo avvio compaiono tre schermate brevi: cosa sono i giorni OFF e ON, la data di inizio del piano e il fatto che i dati restano sul telefono. Si può saltare con il pulsante **Salta**. Non compare più dopo la prima volta.
- **Aspetto.** L'app segue il chiaro o lo scuro di iPhone (Impostazioni di iPhone → Schermo e luminosità). Non c'è un selettore del tema nell'app.
- **Navigazione.** La barra in basso ha icone piene per la scheda aperta. Indietro è sempre in alto a sinistra e si può tornare indietro anche scorrendo dal bordo sinistro. Ogni scheda ricorda dove eri.
- **Spesa.** Le voci sono tre: **Pasti**, **Lista** e **Dispensa**. **Condivisione e storico** e **Ospiti su più pasti** stanno nel menu **…**. In ogni pasto scelto in **Pasti** c'è **Aggiungi persona**: poi si regola il numero di ospiti con **−** e **+** (da 0 a 12). Ogni ospite mangia una porzione come la tua, la lista mostra "di cui per ospiti" e le tue quantità non cambiano. **Ospiti su più pasti** applica lo stesso numero a una serie di pasti spuntati. Il **Dolce** si sceglie giorno per giorno: nella card di ogni giorno tocca **Dolce**, scegli tra i 14 dolci (con le kcal) e regola le persone con **−** e **+** (1 = solo tu), anche per un solo giorno. In **Lista**, **Aggiungi alla lista** permette una voce a mano di solo testo oppure **Scegli dal database**: un alimento del database o dei tuoi alimenti, in grammi (o in pezzi se l'alimento li prevede), anche fuori dalla dieta; sta nel reparto del suo alimento, si spunta, si modifica, si elimina (con Annulla), può essere sempre nella lista e entra nel testo per WhatsApp e nel pacchetto di condivisione. **Chiudi spesa** mostra le voci spuntate con un alimento, ciascuna con l'interruttore **Metti in dispensa** e i grammi modificabili: alla conferma si sommano alla dispensa, poi la spesa viene archiviata (un solo Annulla).
- **Costruttore libero (scheda Piatto → Libero).** Accanto a "Secondo il piano" c'è la modalità **Libero**: aggiungi qualsiasi alimento del database o tuo con i grammi che vuoi, anche partendo da una ricetta, e vedi subito kcal e macro. Gli avvisi del piano e il confronto con l'obiettivo del pasto restano visibili ma non bloccano. **Salva come piatto mio** lo conserva (si modifica o si elimina, con Annulla); **Aggiungi a un pasto** lo mette nel diario di oggi o di un altro giorno della settimana con i valori reali.
- **Oggi, foglio "Altro".** Contiene **Copia da…** e **Fuori casa**.
- **Avvisi.** Restano sullo schermo almeno 5 secondi e si fermano quando li tocchi.
- **Testo grande.** Il testo grande di iPhone è supportato fino al limite dell'app.
- **Oggi.** È la schermata di ogni giorno: pasti, porzioni, extra e calorie. Dalla testata si apre la vista **Settimana**.
- **Settimana (Oggi → Settimana).** Mostra sette giorni insieme: per ogni giorno si vede se è ON o OFF, pranzo e cena, pizza e dolce (14 opzioni con le kcal, oppure nessun dolce; nei giorni pizza solo quelli ammessi). Anche in Oggi il dolce si sceglie per quel giorno; i giorni non scelti restano al dolce predefinito. Si cambia settimana con le frecce e compare un riepilogo con gli avvisi sul piano. Da qui si prepara anche la spesa della settimana.
- **Da fare oggi.** Una card in Oggi con i promemoria del giorno (per esempio misure, backup, spesa). Ogni voce si può rimandare; nessuna notifica viene inviata.
- **Acqua.** Un contatore in Oggi con i pulsanti +250 ml e +500 ml, e −250 ml quando c'è acqua registrata. L'obiettivo è 2,5 litri nei giorni OFF e 3 litri nei giorni ON.
- **Spesa dalla settimana (Spesa → Genera → Dalla settimana).** La lista della spesa si costruisce dai pasti già pianificati nella settimana, senza doverli scegliere uno per uno.
- **Condivisione con il papà (Spesa → Condividi con il papà).** Si invia la settimana (pasti scelti con gli ospiti, voci a mano e piano) con un link, con un file oppure con il foglio di condivisione. Il pacchetto non contiene peso, misure, diario, profilo, acqua né allenamenti. Chi lo riceve vede un'anteprima prima di importarlo.
- **Cucina per 2 (e per più persone).** Quando almeno un pasto scelto nella Spesa ha ospiti, compare il pulsante **Cucina per N**, sia nella scheda di una ricetta sia in Oggi. Mostra i grammi totali da pesare in pentola per il pasto scelto.
- **Alimenti miei (Impostazioni → I miei alimenti).** Si aggiungono alimenti propri, si possono modificare o eliminare. Compaiono nel catalogo come gli altri alimenti. L'eliminazione si può annullare subito.
- **Promemoria sul Calendario (Progressi o Impostazioni).** Crea un file `.ics` con tre promemoria ricorrenti: pesata ogni mattina, misura della vita il lunedì, backup il primo del mese. Ogni evento ha un avviso. Il file si crea sul telefono e nessun dato viene inviato. Lo stesso pulsante è anche in Impostazioni → Piano e attività.
- **Fuori piano e ricalcolo dei pasti (Oggi).** In ogni pasto "Aggiungi fuori piano" aggiunge un alimento (del database o tuo, con i grammi), una ricetta o una voce rapida con nome, kcal e macro: si somma al pasto e ai totali, si modifica e si elimina (con Annulla). Se un pasto supera il suo obiettivo compare "Ricalcola il pasto successivo" o "precedente" (solo pranzo e cena non ancora mangiati): l'anteprima mostra cosa cambia, poi "Applica". Il codice riduce prima i grassi e poi i carboidrati a passi di 5 g; le proteine non scendono sotto l'80% del piano, le verdure non si toccano; se non basta lo dice. Se dopo il ricalcolo resta un residuo grande, l'anteprima offre "Recupera il resto": anche sugli altri pasti di oggi, domani o nei prossimi 2 giorni (metà per giorno); un giorno futuro non scende sotto l'85% dell'obiettivo kcal, un solo Annulla annulla tutto e i pasti dei giorni futuri mostrano "↻ ricalcolato · recupero di lunedì" e si ripristinano uno a uno.
- **Caffè uno alla volta (Oggi).** La card dei caffè è la prima dell'elenco dei pasti, sotto il riepilogo: mostra "N di 3 bevuti" con tre pallini, "+1 caffè" ne segna uno (con l'ora) e "−" toglie l'ultimo (con Annulla). I caffè non ancora bevuti restano da bere e contano nella proiezione del giorno; quando i bevuti arrivano a 3 il pasto risulta mangiato da solo. Si possono aggiungere caffè oltre i 3 del piano (stessa dose, calcolata dal piano): l'eccesso entra nel ricalcolo dei pasti come ogni sgarro. I dati vecchi con il caffè "mangiato" valgono 3 bevuti.
- **Import degli allenamenti (Progressi → Importa da Salute).** Il Comando rapido Salute copia anche gli allenamenti degli ultimi giorni. L'anteprima li mostra con il tipo e i minuti. Se un giorno è OFF ma c'è un allenamento oggi o ieri, Oggi suggerisce di segnarlo come ON.

## Privacy

I dati vivono solo sul dispositivo in cui usi l'app (nel suo spazio di memoria del browser). Non ci sono account, server o invii automatici: nessun dato viene mandato a GitHub o ad altri. Per tenerli al sicuro, esporta un backup ogni tanto (Impostazioni → Esporta).

Il repository è pubblico e contiene solo codice, ricette, il piano generico e dati di prova inventati. Non contiene dati personali, misure o informazioni sanitarie.

## Provarla in locale

Non serve nessuna installazione né passaggio di build: l'app è fatta di file HTML, CSS e JavaScript.

1. Scarica il repository e apri il terminale nella sua cartella.
2. Avvia un piccolo server locale, per esempio con Python:
   ```
   python3 -m http.server 8000
   ```
3. Apri nel browser http://localhost:8000/app/

Servono Node.js 22 o successivo per i test.

## Eseguire i test

```
npm test
```

I test usano solo `node:test` e non richiedono dipendenze. Per rigenerare la lista di file della cache offline (sezione generata di `app/sw.js`) dopo ogni modifica ai file di `app/`:

```
node tools/genera-precache.mjs
node tools/genera-precache.mjs --check
```

## Struttura in breve

- `app/` — l'app: pagina, stili, moduli per ogni schermata e dati (`app/dati/`: alimenti, piano, menù, ricette).
- `tools/` — strumenti di servizio (controllo di alimenti e ricette, icone, cache offline).
- `tests/` — test automatici.
- `docs/` — guida per iPhone, verifica e note sulle correzioni.
- `SPEC.md` — specifica completa del progetto (per chi sviluppa).
- `STATUS.md`, `DECISIONI.md` — stato delle tappe e scelte di progetto.
