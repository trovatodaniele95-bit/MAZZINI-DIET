# Diet su iPhone

Questa guida spiega come installare l'app sull'iPhone, come collegarla ai dati di Salute con il Comando rapido, come fare il backup e cosa fare se qualcosa non va.

## 1. Installare l'app

Serve Safari (non Chrome o altri browser: su iPhone installano solo da Safari).

1. Apri Safari e vai su https://trovatodaniele95-bit.github.io/MAZZINI-DIET/app/
2. Tocca il pulsante **Condividi** (il quadrato con la freccia verso l'alto, in basso).
3. Scorri e tocca **Aggiungi alla schermata Home**.
4. Lascia il nome "Diet" e tocca **Aggiungi** in alto a destra.
5. Chiudi Safari e apri **Diet** dalla Home: si apre a schermo intero, come un'app.

### Se hai già l'app con il vecchio nome ("Mazzini")

Dal 30/11/2026 l'app si chiama **Diet** e ha una nuova icona. Sulla Home il nome e l'icona restano quelli vecchi finché non la reinstalli:

1. Apri l'app → **Impostazioni** → **Backup** → **Esporta** e salva il file in **File**.
2. Tieni premuta l'icona sulla Home → **Rimuovi app** → **Elimina app**.
3. In Safari riapri l'indirizzo del punto 1 e ripeti **Condividi** → **Aggiungi alla schermata Home**: il nome proposto ora è "Diet".
4. Apri la nuova app. Se i tuoi dati ci sono già (l'indirizzo non è cambiato, quindi di solito restano), non fare altro. Solo se l'app è vuota, vai in **Impostazioni** → **Backup** → **Importa** e scegli il file salvato: i backup vecchi si importano senza problemi.

Il Comando rapido "Mazzini Salute", se l'hai già creato, continua a funzionare: il nome è solo un'etichetta e puoi lasciarlo com'è.

## 2. Primo avvio

- Al primo avvio compare la schermata **Benvenuto** (tre passi: giorni OFF e ON, data di inizio del piano, dati sul telefono). Puoi completarla o toccare **Salta**. Poi si apre la scheda **Oggi**. Il piano è già caricato; non serve creare nulla.
- L'aspetto (chiaro o scuro) segue quello dell'iPhone: si cambia da **Impostazioni di iPhone → Schermo e luminosità**. Nell'app non c'è un selettore del tema.
- Controlla il **Profilo** nelle stesse Impostazioni: nome, altezza e anno di nascita restano solo su questo iPhone.
- In **Piano e attività** imposta la data di inizio del piano.

Le schede in basso sono cinque: **Oggi**, **Settimana** (icona di un calendario), **Ricette**, **Spesa**, **Progressi**. La scheda aperta ha l'icona piena ed etichetta in grassetto.

Il **Costruttore** non è più una scheda: lo apri da **Ricette** → **Componi un piatto** (il piatto si usa oggi) oppure da un pasto della **Settimana** → **Componi un piatto** (il piatto va in quel giorno e pasto e, salvato, torni alla Settimana). Puoi scegliere **Libero** al posto di "Secondo il piano": aggiungi qualsiasi alimento con i grammi che vuoi (per esempio un pasto fuori casa), controlli kcal, macro e avvisi senza che nulla ti blocchi, lo salvi come **piatto mio** e con **Aggiungi a un pasto** lo registri nel diario di oggi o di un altro giorno.

Per tornare indietro usa la freccia in alto a sinistra, oppure scorri dal bordo sinistro dello schermo. Il testo grande di iPhone è supportato fino al limite dell'app.

## 3. Uso offline

Dopo il primo avvio con connessione, l'app si salva sull'iPhone e si apre anche senza rete. Tutti i dati si registrano sul dispositivo, quindi funzionano senza connessione.

## 3 bis. Scontrino in dispensa

In **Spesa → Lista** tocca **Aggiungi scontrino** (si trova anche in **Chiudi spesa**). Hai due strade:

- **Fotografa lo scontrino.** La prima volta l'app scarica il lettore di testo (circa 6 MB, serve la rete); poi resta sul telefono e funziona anche offline. La foto non viene salvata né inviata.
- **Incolla il testo.** Apri la foto dello scontrino nell'app **Foto**, tieni premuto sul testo finché compare **Testo attivo**, scegli **Seleziona tutto** e **Copia**; poi in Diet tocca nel campo e scegli **Incolla**, quindi **Leggi il testo**. È la strada da usare se il lettore non si scarica o la foto non viene letta bene.

Nel foglio **Controlla lo scontrino** ogni riga mostra l'alimento proposto e la quantità: cambia l'alimento toccandolo, correggi pezzi e grammi, spegni **Metti in dispensa** oppure scegli **Non è cibo: ignora**. Le righe evidenziate vanno completate prima di **Conferma**. L'app ricorda le tue risposte: la prossima volta che la stessa riga compare in uno scontrino è già pronta. Puoi rivederle in **… → Scontrini: cosa ho imparato**. Dopo la conferma un solo **Annulla** riporta tutto com'era.

## 4. Comando rapido "Diet Salute" (Salute → Diet)

Il Comando legge da Salute peso, percentuale di grasso, passi, energia attiva e a riposo, sonno e allenamenti degli ultimi giorni, e li copia negli appunti in un formato che l'app capisce. Poi tu li incolli in Diet. Prerequisito: Fitbit sincronizzato con Salute (tramite Google Health), e le bilance che scrivono in Salute.

### A. Creare il comando

Apri l'app **Comandi** → scheda **Comandi** → tocca **+** → dai il nome **Diet Salute**.

1. Per ciascuna delle sette voci qui sotto, aggiungi un blocco (passi 2–4):

   | Tipo in Salute | Valore da scrivere nel testo (`tipo`) |
   |---|---|
   | Peso | `peso` |
   | Percentuale di grasso corporeo | `massaGrassa` |
   | Passi | `passi` |
   | Energia attiva | `energiaAttiva` |
   | Energia a riposo | `energiaRiposo` |
   | Analisi del sonno | `sonno` |
| Allenamenti | `allenamento` |

2. Aggiungi l'azione **Trova campioni di Salute**:
   - "Tipo": scegli la voce della tabella;
   - aggiungi il filtro "Data di inizio" → "è negli ultimi" → `3` → "giorni";
   - "Ordina per": "Data di inizio", "Dal meno recente";
   - "Limite": disattivato.
3. Aggiungi l'azione **Ripeti con ogni** sui campioni trovati (l'azione ha due marcatori: "Ripeti con ogni" e "Interrompi ripetizione"). Dentro il ciclo, aggiungi un'azione **Testo** con questo contenuto. I valori tra `[…]` si inseriscono toccando la variabile **Elemento ripetizione** (la variabile speciale del ciclo) e scegliendo la proprietà corrispondente:
   ```
   {"tipo":"peso","valore":"[Valore]","unita":"[Unità]","inizio":"[Data di inizio]","fine":"[Data di fine]","fonte":"[Origine]"}
   ```
   Sostituisci `"peso"` con il valore `tipo` della riga. Per le due date, tocca la variabile → "Formato data" → **ISO 8601** → attiva **Includi ora**. Se le date compaiono nel formato breve italiano (per esempio `28/11/26, 07:12`) l'app le legge lo stesso, ma ISO 8601 è più sicuro. La proprietà "Origine" può chiamarsi "Sorgente" a seconda della versione di iOS. Se "Valore" è seguito dall'unità (per esempio `82,4 kg`) l'app la riconosce comunque.
   Per gli **allenamenti** (tipo `allenamento`) il testo del ciclo è diverso: "Valore" è il nome dell'allenamento (corsa, tennis, palestra…) e la durata si ricava dalle due date; se il tuo iOS espone la proprietà "Durata", puoi aggiungerla:
   ```
   {"tipo":"allenamento","valore":"[Tipo di allenamento]","durata":"[Durata]","inizio":"[Data di inizio]","fine":"[Data di fine]","fonte":"[Origine]"}
   ```
   L'app riconosce i nomi di Salute (per esempio `Running`, `Traditional Strength Training`) e li traduce in italiano; i minuti dello stesso giorno si sommano (allenamenti sovrapposti contano una volta) e finiscono nella chiave `allenamenti` dell'app, da cui Oggi potrà suggerire il giorno ON. Se la voce "Allenamenti" non compare nell'azione **Trova campioni di Salute**, usa l'azione **Trova allenamenti** (se presente) con lo stesso filtro sulla data, oppure salta questo blocco: l'import resta valido senza allenamenti.
   Nota: i nomi delle azioni **Ripeti con ogni**, **Aggiungi alla variabile**, **Combina testo**, **Formatta data**, "Formato data → ISO 8601" e della variabile "Elemento ripetizione" sono controllati sulla guida Apple di Comandi Rapidi (iOS 26). I nomi di **Trova campioni di Salute** e delle sue proprietà (Tipo, Data di inizio, Valore, Unità, Origine) non compaiono nella guida e vanno verificati sull'iPhone: se differiscono, scegli la voce più simile.
4. Sempre dentro il ciclo, aggiungi **Aggiungi alla variabile** con nome `Campioni`. Chiudi il ciclo.
5. Dopo i sei blocchi, aggiungi **Combina testo**: elementi `Campioni`, separatore "Personalizzato" con una virgola `,`.
6. Aggiungi un'azione **Testo** con questo contenuto, dove `[Testo combinato]` è il risultato del passo 5 e `[Data attuale]` è la variabile "Data attuale" in formato ISO 8601:
   ```
   {"formato":"mazzini-salute","versione":1,"generatoIl":"[Data attuale]","campioni":[[Testo combinato]]}
   ```
7. Aggiungi **Copia negli appunti** (testo del passo 6).
8. Aggiungi **Mostra notifica**: "Dati Salute copiati. Apri Diet → Progressi → Importa da Salute → Incolla."
9. Al primo avvio iOS chiede il permesso di leggere i dati di Salute: consenti tutto e scegli **Consenti sempre** quando Comandi chiede l'accesso ai dati, così l'automazione non si ferma.
10. Se il comando si ferma con un avviso sulla quantità di dati (soprattutto con "negli ultimi 60 giorni"), vai in **Impostazioni** → **Comandi Rapidi** → **Avanzate** e attiva **Consenti condivisione di grandi quantità di dati**.

Facoltativo, solo se usi l'app in Safari: dopo il passo 6 aggiungi **Codifica URL** del testo e **Apri URL** con `https://trovatodaniele95-bit.github.io/MAZZINI-DIET/app/#/importa/[Testo codificato]`. Nell'indirizzo non usare `?`: la parte dopo `#` non viene inviata al server di GitHub, mentre i parametri con `?` sì.

Per il primo import dello storico: duplica il comando, imposta "negli ultimi 60 giorni" e lancialo una volta.

### B. Lanciarlo ogni giorno (automazione)

Apri **Comandi** → scheda **Automazione** → **+** (in alto a destra) → **Crea automazione personale**.

1. Scegli **Ora del giorno** → `21:30` → Ripetizione **Giornaliera** → **Avanti**.
2. Aggiungi l'azione **Esegui comando rapido** → **Diet Salute** → **Avanti**.
3. Disattiva **Chiedi prima di eseguire** e tocca **Non chiedere** per confermare, poi **Fine**. Senza questo passaggio iOS mostra solo una notifica da toccare.

Alternativa più comoda: automazione personale **App** → **Scegli** → **Fitdays** (o **Scale Up**) → **Viene chiusa** → **Esegui comando rapido** "Diet Salute" (anche qui "Chiedi prima di eseguire" disattivato). Così il peso appena misurato è già negli appunti. Attenzione: con l'iPhone bloccato i dati di Salute non si leggono e il comando fallisce. Scegli un orario in cui di solito usi il telefono, oppure lancialo a mano dalla scheda Comandi.

### C. Importare in Diet

1. Apri **Diet** → **Progressi** → **Importa da Salute**.
2. Tocca **Incolla dagli appunti** (oppure incolla a mano nel riquadro).
3. Controlla l'anteprima (giorni, peso, massa grassa, passi, calorie, sonno ed eventuali allenamenti) e tocca **Importa**.

L'import è idempotente: rifarlo non crea doppioni.

## 5. Backup

Il backup è l'unica copia dei dati se cambi iPhone o cancelli l'app. Fallo una volta a settimana.

**Esportare**

1. In Diet tocca l'ingranaggio in alto a destra → **Impostazioni**.
2. Nella sezione **Backup** tocca **Esporta**.
3. Nel foglio di condivisione scegli **Salva su File** e poi **iCloud Drive** (o **Sul mio iPhone**).
4. Il file si chiama `diet-AAAA-MM-GG.json`.

**Importare su un nuovo iPhone**

1. Installa l'app come nel punto 1.
2. Apri **Impostazioni** → **Backup** → **Importa**.
3. Scegli il file dalla app **File**.
4. Leggi l'avviso e tocca **Importa**. Attenzione: l'import **sostituisce** i dati presenti sull'iPhone con quelli del backup.

## 6. Aggiornamenti

Quando esce una nuova versione compare un avviso **"Nuova versione disponibile"**. Tocca **Aggiorna** per usarla subito. Se non compare, chiudi e riapri l'app.

## 7. Risoluzione problemi

- **Dopo "Copia negli appunti" non trovo nulla da incollare.** Il comando forse non è partito, o l'iPhone era bloccato. Lancia "Diet Salute" a mano dalla scheda Comandi con lo schermo sbloccato, poi riprova.
- **Il comando dice che non ci sono dati o si ferma.** Apri l'app **Salute** → **Riepilogo** → tocca la tua immagine o le iniziali → sotto **Privacy** tocca **App** → **Comandi Rapidi** e attiva la lettura delle voci che servono (peso, grasso, passi, energia, sonno). Nel comando, toccando **i** → **Privacy**, controlla che l'accesso non sia stato negato.
- **Non compare il peso appena misurato.** La bilancia deve aver scritto in Salute; apri Salute e controlla che la misura ci sia. Poi rilancia il comando.
- **I dati dell'app installata sulla Home non ci sono dopo aver usato Safari.** Safari e l'app installata hanno spazi di memoria separati. Usa sempre gli appunti dall'app installata, oppure la versione di Safari solo per la consultazione.
- **Ho cancellato i dati di Safari o disinstallato l'app.** I dati si perdono se non hai un backup: importa l'ultimo file esportato (punto 5).
- **La pagina non si carica.** Controlla la connessione e riprova. Per la prima apertura serve la rete.

## 8. Funzioni nuove: passi pratici

Le funzioni sono descritte nel [README](../README.md#funzioni-principali). Qui solo i passi sull'iPhone.

**Settimana.** Tocca **Settimana** nella barra: vedi i prossimi 14 giorni, oggi in cima. In ogni giorno: **OFF/ON**, **Pizza**, **Pranzo**, **Cena** (tocca la riga per scegliere tra le ricette adatte, con le kcal; **Componi un piatto** apre il Costruttore), **Dolce** (14 opzioni con le kcal, oppure **Nessun dolce**; nei giorni pizza solo i dolci ammessi) e **Fuori casa** (pranzo e/o cena: quel pasto non entra nella spesa). Con **− 0 ospiti +** sotto pranzo, cena e dolce segni gli ospiti che già conosci (da 0 a 12). In alto **Copia dal giorno…** (scegli il giorno di partenza e quello di arrivo) e **Ripeti la settimana scorsa** (i prossimi 7 giorni prendono le scelte degli stessi giorni di sette giorni fa); entrambi hanno **Annulla**. I giorni passati non si modificano.

**Promemoria sul Calendario.**
1. Apri **Progressi** → **Promemoria sul Calendario** → **Aggiungi promemoria al Calendario**.
2. Se si apre il foglio di condivisione, scegli **Calendario**.
3. Se il foglio non si apre, il file `promemoria-diet.ics` viene scaricato: apri l'app **File**, tocca il file e scegli di aggiungerlo a **Calendario** (su iPhone compare di solito un pulsante per aggiungere tutti gli eventi).

Gli eventi sono: pesata ogni giorno alle 7:30, misura della vita ogni lunedì alle 7:40, backup il primo del mese alle 20:00. Ogni evento ha un avviso. I nomi dei pulsanti dipendono dalla versione di iOS: se non corrispondono, cerca la voce più simile.

**Ospiti a pranzo o a cena.** Si programmano nella **Settimana**: sotto pranzo, cena o dolce del giorno usa il contatore **− N ospiti +** (da 0 a 12). In **Spesa** → **Pasti** li vedi come riepilogo ("Ospiti: N porzioni in più") con il collegamento **Modifica nella Settimana**. Ogni ospite mangia una porzione uguale alla tua e la **Lista** indica "di cui per ospiti" per ogni ingrediente.

**Spesa dal piano.** In **Spesa** → **Pasti** scegli solo i **giorni**: **Prossimi 3 giorni**, **Fino a domenica**, **Tutta la settimana** oppure tocca i singoli giorni tra i prossimi 14. Pasti, dolci, tipo ON/OFF e ospiti arrivano dalla Settimana. Ogni pasto e ogni dolce ha un interruttore: spegnilo per toglierlo dalla lista (nel piano resta). La **Lista** somma tutto. Se avevi una selezione fatta col modo di prima, alla prima apertura viene convertita in giorni (le tue ricette, i dolci e gli ospiti passano nel piano).

**Prodotti dal database nella Lista.** In **Spesa** → **Lista** tocca **Aggiungi alla lista**: scrivi una voce a mano, oppure tocca **Scegli dal database**, cerca l'alimento (anche tra i tuoi), scegli i grammi (o i pezzi, se l'alimento li ha) e tocca **Aggiungi**. Il prodotto compare nel reparto giusto: lo spunti, lo modifichi con la matita, lo elimini con il cestino (compare **Annulla**). Con **Sempre nella lista** torna a ogni nuova lista. Entra anche nel testo per WhatsApp e nel pacchetto per il papà.

**Chiudi spesa e dispensa.** In **Lista** spunta quello che hai comprato e tocca **Chiudi spesa**: il foglio elenca le voci spuntate con un alimento, ciascuna con l'interruttore **Metti in dispensa** (acceso) e i grammi, che puoi cambiare. Toccando **Chiudi e archivia** i grammi si sommano alla dispensa (se l'alimento c'è già, si aggiungono) e la spesa va nello storico. **Annulla** rimette tutto com'era. Le voci a mano di solo testo non vanno in dispensa.

**Spesa da condividere con il papà.**
1. Apri **Spesa** e scorri fino a **Condividi con il papà**.
2. **Invia la settimana**: si apre il foglio di condivisione (per esempio WhatsApp o Messaggi) con un link. Se il foglio non è disponibile, il link viene copiato negli appunti.
3. **Invia come file**: si condivide un file `settimana-diet.json`, oppure viene scaricato nell'app **File**.
4. Chi riceve apre **Spesa** → **Condividi con il papà** → **Importa**, incolla il link o il codice (oppure tocca **Oppure scegli un file**), tocca **Mostra anteprima** e poi **Importa**. Prima di importare vede cosa cambia.

**Cucina per N.** Se almeno un pasto dei giorni scelti nella Spesa ha ospiti programmati, nella scheda di una ricetta e in **Oggi** compare il pulsante **Cucina per N**. Toccalo per avere i grammi da pesare in pentola.

**Alimenti miei.** **Impostazioni** → scorri fino a **I miei alimenti** → aggiungi, modifica o elimina. Dopo un'eliminazione puoi annullare dal messaggio che compare.

**Oggi è solo del giorno.** Per programmare i giorni dopo usa **Programma i prossimi giorni** (porta alla Settimana). Restano **Fuori casa** e, nei giorni ON, **Cena ON**. Un pasto segnato fuori casa nella Settimana si vede come **Fuori casa**: tocca **Cosa hai mangiato** per aggiungere le kcal; **Mangio a casa** lo rimette come ricetta.

**Ospiti dell'ultimo momento.** Su pranzo e cena di oggi tocca **+** nella riga **Ospiti**. Se in dispensa non c'è abbastanza per tutti compare "Per 3 persone mancano: …": **Lista per questo pasto** mostra solo ciò che manca, con **Condividi** e **Aggiungi alla lista della spesa**.

**Scarico automatico.** Quando tocchi **Mangiato** la dispensa scala gli ingredienti. Con ospiti ti chiede "Hai cucinato per N persone?" (contatore già impostato, poi **Conferma**); senza ospiti, nel messaggio **Segnato come mangiato** puoi toccare **Ho cucinato per più persone**. **Annulla** rimette tutto in dispensa. Il pulsante "Scarica quanto ho mangiato" della Dispensa non scala due volte ciò che è già stato scaricato.

**Acqua.** In **Oggi** tocca **+250 ml** o **+500 ml** ogni volta che bevi. Il **−250** serve a correggere un errore.

**Caffè.** In **Oggi** la card **Caffè** è la prima dei pasti, subito sotto il riepilogo. Tocca **+1 caffè** ogni volta che ne bevi uno (l'ora si segna da sola): vedi "1 di 3 bevuti" e i pallini che si riempiono; gli altri restano da bere. Il **−** toglie l'ultimo (oppure **Annulla** dal messaggio). Dopo il terzo il pasto risulta mangiato; se ne bevi altri puoi continuare a toccare **+1 caffè**: i caffè oltre i 3 contano come eccesso e, se serve, compare l'avviso per ricalcolare i pasti successivi o precedenti. **Non ne bevo altri** segna come saltati i caffè rimasti.

**Fuori piano e ricalcolo.** In **Oggi**, nel pasto, tocca **Aggiungi fuori piano** e scegli **Alimento** (anche tra i tuoi), **Ricetta** oppure **Voce rapida** (nome, kcal e, se vuoi, macro). La voce resta nel pasto con l'etichetta "fuori piano"; con la matita la modifichi, con il cestino la elimini (puoi annullare). Se il pasto supera l'obiettivo compare un avviso: **Ricalcola il pasto successivo** o **precedente**. Vedi l'anteprima (prima → dopo e totali del giorno) e tocca **Applica**; **Annulla** dal messaggio rimette tutto come prima. Se dopo il ricalcolo restano molte kcal, nell'anteprima compare **Recupera il resto**: scegli **Anche sugli altri pasti di oggi**, **Domani** o **Nei prossimi 2 giorni** e vedi, giorno per giorno, cosa cambia e i totali rispetto all'obiettivo (un giorno futuro non scende sotto l'85% delle kcal; se non basta, lo dice). **Applica** scrive tutto insieme e un solo **Annulla** annulla tutto. Aprendo un giorno successivo i pasti ricalcolati mostrano "↻ ricalcolato · recupero di lunedì" e con **Ripristina** torni al piano per quel pasto.

**Allenamenti.** Dopo il Comando rapido (sezione 4), in **Progressi** → **Importa da Salute** → **Incolla dagli appunti** → **Importa**, gli allenamenti compaiono nell'anteprima con tipo e minuti. Se il giorno è ancora OFF, **Oggi** ti propone di segnarlo come ON.

## Pubblicazione (per il coordinatore)

- GitHub Pages è già attivo: branch `main`, cartella radice. L'app è all'indirizzo https://trovatodaniele95-bit.github.io/MAZZINI-DIET/app/
- Per verificare che la pubblicazione risponde, apri https://trovatodaniele95-bit.github.io/MAZZINI-DIET/app/manifest.webmanifest: deve mostrare il file JSON dell'app ("Diet").
- Dopo ogni unione su `main`, verifica che la versione nella cache offline sia aggiornata: `node tools/genera-precache.mjs --check` deve dare esito 0.

## Da controllare al primo uso

- **Esporta / Importa backup su iPhone**: il flusso è provato in un browser di prova (vedi `docs/verifica.md`, "Prove browser aggiuntive"), ma il foglio di condivisione di iOS non si apre fuori da iOS. Provali una volta su iPhone con un file di prova prima di fidarti del backup.
- **Valori nutrizionali degli alimenti**: i valori per 100 g sono stati inseriti a memoria dalle tabelle CREA e non sono stati verificati alla fonte. Confrontali con le etichette dei prodotti che usi davvero (muesli, whey, yogurt, pasta di nocciole e altri prodotti di marca). Le correzioni si fanno in `app/dati/alimenti.json`.
