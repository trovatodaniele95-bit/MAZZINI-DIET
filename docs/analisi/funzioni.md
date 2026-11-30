# Analisi delle funzioni di Mazzini Diet

Data: 2026-11-30. Ramo analizzato: `claude/peaceful-albattani-21wg97` (app v-fa140da497, 272 test verdi secondo STATUS.md).
Metodo: lettura del codice di `app/`, confronto con `docs/piano-sorgente.md` e `docs/valori-alimenti.md`, misure con script che importano i moduli reali (`tests/integrazione/aiuti.js`, `componiGiorno`, `arrotondaNutrienti`). Nessun file dell'app è stato modificato. Gli script di misura sono nel scratchpad della sessione e non fanno parte del repository.

Scenario d'uso di riferimento: ricomposizione corporea, palestra/corsa/tennis, pasti a casa con il papà, spesa al Conad, tutto pesato a crudo, solo iPhone.

---

## 1. Sintesi

L'app è solida sul calcolo (macro dal database, ON/OFF, pasti fissi, dolci, extra, spesa con dispensa e persone, import da Salute tollerante, suggerimento di aggiustamento, prompt per Claude). Le lacune stanno in tre punti.

1. **Il piano è mostrato più che fatto rispettare.** Delle regole settimanali del piano (legumi 4, pesce 3 di cui 2 grasso, carne bianca 2, carne rossa 2, uova 1–2, latticini 1, pizza 1) l'app conserva i numeri in `piano.json` (`regole.frequenze`) ma nessun codice li legge. Un solo controllo esiste: l'avviso "massimo una volta a settimana" nel Costruttore (`maxSettimana`), che non guarda cosa è già stato mangiato in settimana (`app/costruttore/regole.js`).
2. **Il menù, così com'è, sta sotto gli obiettivi, soprattutto nei giorni ON.** Misurato sulle 112 combinazioni (7 giorni × OFF/ON × A/B a pranzo × A/B a cena, crema proteica): OFF media 2.250 kcal (14 su 28 sotto il minimo di 2.250, 13 dentro, 1 sopra); ON media 2.504 kcal contro 2.550–2.650 (24 su 28 sotto il minimo, 4 dentro, 0 sopra). L'app non lo segnala in anticipo e non propone come chiudere il divario.
3. **Il suggerimento di aggiustamento cambia solo il numero, non le porzioni.** `aggiustamentoKcal` sposta l'intervallo obiettivo (`obiettivi.js`) ma non entra in `vociPasto` né in `generaSpesa`. Applicando +150 kcal, le giornate ON sotto il minimo passano da 24 a 28 su 28 (mediana del deficit 203 kcal) e le OFF da 14 a 28 su 28 (mediana 154 kcal): l'app dice "mangia di più" senza dire cosa.

Altre lacune per l'uso quotidiano: nessuna pianificazione della settimana (la scelta A/B è giorno per giorno e la Spesa parte da una selezione separata), nessun pasto fuori casa o alimento libero, nessun preferito/ultimi usati, nessuna statistica dei macro né aderenza, nessun promemoria, nessuna idratazione, nessun legame tra allenamento e giorno ON. Sul fronte tecnico il rischio principale è la perdita dei dati: tutto è in `localStorage` con backup solo manuale e nessuna migrazione di schema.

Le proposte sono 26 (F1–F26): 10 di valore alto, 12 medio, 4 basso. In fondo: le 10 con miglior rapporto valore/sforzo e una roadmap in 3 fasi.

---

## 2. Copertura del piano (domanda 1)

Legenda: **Applicato** = il codice calcola o impone; **Mostrato** = visibile ma non controllato; **Manca**.

| Regola del piano | Stato | Dove / commento |
|---|---|---|
| Obiettivi OFF/ON (kcal, proteine, C, G, fibre) | Applicato | `obiettivi.js`, confronto sotto/ok/sopra; carboidrati e grassi con tolleranza ±10 % |
| Giorno ON: carboidrato del pranzo dalla colonna ON | Applicato | `pasti.js` `fattoreON`; `grammiON` per ricetta |
| ON: +1 banana nello shake classico | Applicato | `piano.json` `vociON` |
| ON: +30 g pane integrale a cena | Applicato | `vociPasto`; escluso nel giorno pizza (`senzaPaneON`) |
| Legumi: A dalla colonna "con legumi", parmigiano 10 g, una D, niente altra B | Applicato nel Costruttore | `componiPiatto`; i piatti del menù sono già scritti così |
| "Senza D" per proteine già grasse | Applicato come avviso | avviso `senza-d` nel Costruttore; nessun controllo sui piatti del ricettario o sugli extra |
| Verdure almeno 250 g, zucca/carote max 300 g | Applicato come avviso | solo nel Costruttore |
| Pranzo/cena 600–650 kcal e 40–50 g P | Applicato come avviso | solo nel Costruttore. I piatti del menù reali sono molto fuori da 600–650: pranzo OFF 593–676 (media 636), pranzo ON 678–766 (730), cena OFF 613–742 (690), cena ON 681–810 (757); non c'è alcun indicatore sul piatto in `Oggi` |
| Regola del frutto E se pranzo e cena < 600 kcal | Applicato | `suggerisciFrutta` in `diario.js`, scheda "Frutto" con tabella E. Con il menù di base non scatta mai (0 combinazioni su 56 con pranzo e cena sotto 600): si attiva solo con piatti modificati o pasti saltati. Corretto, ma di fatto raro |
| Pizza 1 volta a settimana, al posto della cena di qualunque giorno | Mostrato | interruttore `pizza` per giorno; nessun controllo "una a settimana" né avviso sulla seconda pizza |
| Dolce nel giorno pizza: solo crema proteica o niente | Applicato | `menu.pizza.dolciAmmessi` |
| Seconda pizza: niente dolce quella sera | Manca | richiede il conteggio settimanale |
| Frequenze settimanali (legumi 4, pesce 3 di cui 2 grasso, carne bianca 2, rossa 2, uova 1–2, latticini 1) | Manca | dati in `piano.json`, mai letti. Nota di misura: con tutte le opzioni A il menù dà legumi 4, carne bianca 2, carne rossa 2, uova 1, latticini 1 ma pesce in 5 pasti (magro 2, grasso 1, in scatola 2); con tutte B legumi 3 e pesce in 5 pasti. Le frequenze dipendono quindi dalle scelte A/B e dagli scambi: servirebbe un contatore |
| Massimo 1 volta a settimana (bresaola, salmone affumicato) | Mostrato | avviso nel Costruttore, senza memoria della settimana; nessun controllo su ricette del ricettario o su extra |
| Pane a cena nei giorni ON | Applicato | vedi sopra |
| Dolci alternativi (6) a rotazione | Applicato | selettore del dolce per giorno; nessuna rotazione né "non ripetere" |
| Dolce "vero" 1–2 volte a settimana | Mostrato | si registra come extra; nessun conteggio |
| Spritz fino a 2 a settimana, poi si toglie dolce o pane | Manca | nemmeno un preset "spritz" tra gli extra |
| Caffè (3 con ½ bustina di zucchero) | Applicato | slot fisso `caffe`, 7,5 g di zucchero |
| Spezie, erbe, limone, aceto, senape, sale | Applicato come q.b. | grammi 0 |
| Acqua 2,5–3 litri | Manca | nessun contatore (F15) |
| Tutto pesato a crudo, legumi sgocciolati | Applicato | grammi a crudo ovunque; nessuna nota in app sul fattore di cottura per chi pesa a cotto |
| Regole di aggiustamento dopo 3 settimane (tabella §7) | Applicato | `suggerisciAggiustamento`; forza inserita a mano |
| Aggiustamento "+20 g di pasta a pranzo / niente pane a cena OFF" | Mostrato | solo testo; non modifica le porzioni (vedi F2) |
| Ogni 8–12 settimane 1–2 settimane di mantenimento (+300 kcal) | Manca | nessun promemoria né modalità (F20) |
| Misure: peso 3–4 volte a settimana, vita ogni lunedì, passi, sonno, forza | Applicato / parziale | inserimento e import; nessun avviso se mancano (F11) |

Giudizio: i **calcoli** del piano sono completi; i **vincoli** del piano (frequenze, limiti, pizza, spritz) sono assenti perché richiedono memoria della settimana. La causa è strutturale: il diario registra per giorno ma nessun modulo aggrega la settimana. Basta un modulo puro `settimana.js` (F1) per coprire tutte le righe "Manca" e "Mostrato" qui sopra.

---

## 3. Coerenza calorica (domanda 2)

Misura eseguita con il codice reale: menù di base, crema proteica come dolce, nessun extra, tutti i pasti previsti. Obiettivi da `docs/valori-alimenti.md`/`piano.json`.

| | OFF (2.250–2.350) | ON (2.550–2.650) |
|---|---|---|
| Media kcal delle 28 combinazioni | 2.250 | 2.504 |
| Minimo – massimo | 2.167 – 2.359 | 2.424 – 2.613 |
| Sotto il minimo / dentro / sopra | 14 / 13 / 1 | 24 / 4 / 0 |
| Distanza media dal centro dell'intervallo | −50 kcal | −96 kcal |
| Proteine medie (obiettivo 170–190) | 181 (19 su 28 nell'intervallo, 4 sotto 170) | 189 (12 su 28 nell'intervallo, 2 sotto 170) |
| Carboidrati / grassi medi (obiettivi ~225/~70 e ~285/~70) | 220 / 68 | 275 / 70 |
| Fibre ≥ 35 g | 23 su 28 | 27 su 28 |
| Giornata pizza (lunedì, crema proteica) | 2.264 kcal, P 176, fibre 29,7 | 2.405 kcal, P 179, fibre 33,3 |

Con un aggiustamento di +150 kcal applicato dall'app (solo sull'obiettivo): OFF 28 su 28 sotto il minimo (mediana del deficit 154 kcal, massimo 233); ON 28 su 28 sotto (mediana 203, massimo 276).

Osservazioni.
- Pasti fissi e dolce valgono 914 kcal (OFF) e 1.005 kcal (ON, con la banana): il resto è pranzo e cena. I giorni ON più scarsi sono martedì A/A (2.424) e lunedì A/A (2.442).
- Il divario ON ha una causa leggibile: il pranzo ON cresce (colonna ON) ma la cena ON aggiunge solo 30 g di pane (circa 67 kcal) contro i circa 105 kcal di carboidrato in più della tabella A (da 300 a 405 kcal per porzione). È una scelta del piano originale (è già documentata nello scarto medio di −90 kcal/giorno di `docs/verifica.md`), non un errore dell'app. Qui si propone solo che l'app **aiuti a colmare**, senza cambiare il piano.
- Le proteine sono nell'intervallo in circa metà delle combinazioni; il resto è sopra (OFF e ON) più che sotto. Il segnale utile per l'utente è "sotto 170" (6 combinazioni su 56), non un avviso su ogni scarto.
- La giornata pizza con la crema proteica cade nei 2.290 kcal dichiarati dal documento (misurato 2.264) ma ha fibre sotto 35 g: la schermata mostra già "sotto", ma non suggerisce rimedi.

Come l'app potrebbe aiutare (senza toccare il piano): F2 (aggiunta che chiude il divario), F3 (porzioni ON proposte per la cena), F24 (aggiustamento applicato alle porzioni).

---

## 4. Funzioni mancanti o deboli e proposte

Valore: alto/medio/basso per l'uso quotidiano dell'utente descritto. Sforzo: S (≤ 1 giorno), M (2–4 giorni), L (> 4 giorni). I file indicati sono quelli esistenti da toccare; i nuovi moduli seguono la convenzione "modulo puro + schermata" già usata (`app/<area>/...`), senza build né dipendenze.

### Gruppo A — Rispetto del piano

**F1 — Contatore settimanale delle frequenze e dei limiti**
- Problema: le frequenze del piano e i limiti "max 1 a settimana" non sono controllati; l'utente, che può scambiare pasti tra giorni, non sa se ha già mangiato 2 carni rosse o 2 pizze.
- Valore: alto.
- Proposta: modulo puro `app/nutrizione/settimana.js` con `contaSettimana(catalogo, diario, lunedi)` → conteggi per gruppo (`gruppoB` degli alimenti con ruolo B dei pasti previsti/mangiati, esclusi i saltati), pizze, bresaola/salmone affumicato, dolci "veri" (extra), spritz. In `Oggi`, una riga compatta "Settimana: legumi 3/4 · pesce 2/3 · carne rossa 1/2 · pizza 0/1" aprendo un foglio con i dettagli; avvisi gialli quando si supera (seconda pizza → "stasera niente dolce", seconda bresaola). Nel selettore ricetta (`foglioRicetta`) badge "già fatto 2 volte" e ordinamento che mette in cima ciò che manca alla settimana. Nessun dato nuovo: si legge il diario.
- Vincoli iOS/PWA: nessuno.
- Sforzo: M.
- File: nuovo `app/nutrizione/settimana.js`; `app/oggi/schermata.js`, `app/oggi/diario.js`, `app/ricette/schermata.js`, `app/costruttore/regole.js` (usa `piano.regole.frequenze` e `maxSettimana`); test in `tests/nutrizione/`.
- Rischi: i gruppi sono definiti per alimento (`gruppoB`), ma "pesce 3 di cui 2 grasso" e il menù di base danno 5 pasti con pesce: il contatore mostrerebbe subito "pesce 5/3". Va deciso con l'utente se la frequenza è un obiettivo, un tetto o una media (tabella in `piano-sorgente.md` §5 è ambigua). Mostrare come indicatore, non come blocco.

**F2 — "Chiudi il divario": suggerimento di aggiunta**
- Problema: 24 giornate ON su 28 e 14 OFF su 28 stanno sotto il minimo (sezione 3) e l'app non lo dice finché l'utente non guarda i totali; non propone cosa aggiungere.
- Valore: alto.
- Proposta: in `Oggi`, quando la proiezione (`totali.proiezione`) è sotto il minimo di kcal, una scheda "Mancano circa 60 kcal per il minimo" con 2–3 aggiunte pronte (un solo tocco = extra del giorno), ordinate per coerenza con il piano: 1) un frutto della tabella E (circa 80 kcal), 2) pane integrale in grammi arrotondati (45 g ≈ 100 kcal), 3) un giro di carboidrato A della tabella nel pasto serale. Se mancano proteine (< 170 g), proporre una porzione di yogurt greco o una frazione di whey. Calcolo in un modulo puro `app/nutrizione/suggerimenti.js`, che riceve la vista del giorno e restituisce aggiunte `[{nome, voci, kcal, proteine}]`; l'aggiunta passa da `conExtra`. Nessuna modifica al piano né ai totali di base.
- Vincoli iOS/PWA: nessuno.
- Sforzo: S (M se si aggiunge l'ottimizzazione su più macro).
- File: nuovo `app/nutrizione/suggerimenti.js`; `app/oggi/schermata.js` (accanto a `suggerisciFrutta`); `tests/nutrizione/`.
- Rischi: non trasformare un suggerimento in obbligo (il piano ammette ±50 kcal); soglia a "sotto il minimo di più di 30 kcal" per evitare rumore; non suggerire dopo le 22 senza dolce.

**F3 — Cena ON: porzione carboidrato proporzionale (opzione)**
- Problema: a pranzo il carboidrato ON è scalato dalla tabella A, a cena si aggiungono solo 30 g di pane; è la causa principale del divario ON (sezione 3).
- Valore: medio.
- Proposta: nelle impostazioni "Cena ON", due modalità: `piano` (30 g di pane, predefinita, invariata) e `scalata` (stesso fattore ON/OFF della tabella A applicato al carboidrato A della cena). Il toggle si propone solo da una scheda esplicativa che mostra l'effetto misurato sull'intera settimana ("ON: media da 2.504 a circa 2.560 kcal" calcolata al volo con `componiGiorno`). Il piano resta invariato per chi non attiva l'opzione.
- Vincoli iOS/PWA: nessuno.
- Sforzo: S.
- File: `app/nutrizione/pasti.js` (`vociPasto`), `app/nutrizione/giornata.js`, `app/impostazioni/schermata.js`, `app/spesa/genera.js` (usa `vociPasto`, quindi coerente); test.
- Rischi: cambia le quantità della spesa; richiede conferma esplicita e nota "personalizzazione fuori dal piano".

**F4 — Controlli di qualità del piatto in `Oggi`**
- Problema: i piatti del menù sono fuori da 600–650 kcal e 40–50 g P (sezione 2) ma l'app valuta il piatto solo nel Costruttore, quindi non c'è modo di vedere "questo pasto è leggero/pesante".
- Valore: basso.
- Proposta: piccolo indicatore (punto colorato) su ogni scheda pranzo/cena che confronta kcal e proteine con le fasce del piano, con tolleranza coerente con lo scarto del documento (±5 %). Solo informativo.
- Vincoli: nessuno.
- Sforzo: S.
- File: `app/oggi/schermata.js`, `app/costruttore/regole.js` (riuso delle soglie).
- Rischi: rumore visivo, molti piatti ON saranno "sopra"; si propone di mostrarlo solo nel foglio dettagli.

### Gruppo B — Pianificazione e uso quotidiano

**F5 — Pianificazione della settimana (A/B per giorno, rotazione)**
- Problema: A/B si sceglie giorno per giorno in `Oggi`; la Spesa ha una selezione separata (`spesa.selezione.pasti`); non c'è un posto dove decidere la settimana (pizza, giorni ON, scambi tra giorni) e poi fare la spesa di conseguenza.
- Valore: alto.
- Proposta: nuova chiave `piano-settimana` `{ "2026-W49": { lun: { tipo, pranzo, cena, dolce, pizza }, ... } }`. Schermata "Settimana" (scheda in Oggi o voce di menu) con 7 righe, per ognuna tipo ON/OFF, A/B pranzo e cena, dolce, interruttore pizza e la proiezione kcal del giorno; in alto le frequenze di F1 aggiornate in tempo reale e il pulsante "Genera la spesa da questa settimana" (precompila `spesa.selezione`). `vistaGiorno` legge prima `diario[data].scelte`, poi `piano-settimana`, poi il predefinito. Rotazione: bottone "Alterna rispetto alla settimana scorsa" (scambia A/B), per variare senza pensarci.
- Vincoli iOS/PWA: nessuno.
- Sforzo: M.
- File: nuovo `app/settimana/schermata.js` + modulo puro; `app/oggi/diario.js` (`vistaGiorno`), `app/spesa/schermata.js`, `app/nucleo/registro.js`, `app/nucleo/store.js` (chiave in `CHIAVI`, migrazione, vedi F23); `sw.js` regenerato con `tools/genera-precache.mjs`.
- Rischi: due fonti di verità per le scelte (diario e piano settimana): fissare la precedenza e mostrarla ("scelta cambiata oggi").

**F6 — Giorno ON/OFF predefinito per giorno della settimana**
- Problema: `tipo` è OFF di default per ogni giorno; l'utente deve ricordarsi di passare a ON ogni volta che va in palestra/corsa/tennis.
- Valore: alto (per lo sforzo S).
- Proposta: in impostazioni "Giorni ON abituali" (7 interruttori, es. lun/mer/ven/sab ON) usati come predefinito quando il diario del giorno non ha `tipo`. Il giorno resta modificabile con un tocco. Notare in `Oggi` "ON di default (impostato)".
- Vincoli iOS/PWA: nessuno.
- Sforzo: S.
- File: `app/oggi/diario.js` (`vistaGiorno`, riga `const tipo = rec.tipo ?? 'OFF'`), `app/impostazioni/schermata.js`; `app/spesa/schermata.js` (`tipi`); test in `tests/oggi/diario.test.js`.
- Rischi: i giorni futuri già salvati con OFF esplicito non cambiano; spiegare che vale solo dove manca `tipo`.

**F7 — Giorno ON suggerito dall'allenamento (Salute e calendario)**
- Problema: il giorno ON è definito da "palestra, corsa, tennis o lavoro in piedi", ma i dati dell'allenamento non arrivano all'app: l'import da Salute prende peso, massa grassa, passi, energia attiva/a riposo e sonno (`importa.js`, `TIPI_ALIAS`), non gli allenamenti.
- Valore: medio.
- Proposta: aggiungere al Comando rapido il tipo `allenamento` (durata, tipo, energia) e, nell'anteprima di import, "Ieri 52 min di corsa: segno ON?". Nuova chiave dentro `misure.giorni[data]`: `allenamentoMin`, `allenamentoTipo`. Opzione ulteriore: soglia su energia attiva (es. > N kcal) per proporre ON retroattivo e correggere la spesa/le medie. Per il futuro, il Comando rapido può anche leggere eventi del Calendario di oggi (azione "Trova eventi") e inviarli nello stesso JSON, così `Oggi` mostra "Hai Tennis alle 18: giorno ON?" al primo avvio della giornata.
- Vincoli iOS/PWA: il Comando rapido è l'unica via (nessuna API di Salute dal browser); funziona solo quando l'utente lo lancia (nessun trigger in background dalla PWA; si può usare un'automazione personale di Comandi alle 7:00).
- Sforzo: M.
- File: `app/salute/importa.js`, `app/salute/schermata-importa.js`, `docs/iphone.md`, `app/oggi/schermata.js`; test in `tests/salute/`.
- Rischi: aumenta la complessità del Comando rapido (già fragile, `docs/iphone.md`); mantenere l'import tollerante e opzionale.

**F8 — Preferiti e ultimi usati per extra e ricette**
- Problema: ogni extra richiede ricerca nel database e peso; l'utente aggiunge spesso gli stessi alimenti (uovo sodo, frutta, yogurt, barretta, spritz).
- Valore: medio.
- Proposta: chiave `preferiti` `{ alimenti: [{alimentoId, grammiTipici}], ricette: [id] }` più ricavo degli ultimi 10 extra dal diario (nessuna nuova scrittura). Nel foglio "Aggiungi alimento extra" due scorciatoie in alto: "Recenti" e "Preferiti", con i grammi dell'ultima volta già impostati e tocco unico. Stella nel selettore e nella scheda ricetta.
- Vincoli iOS/PWA: nessuno.
- Sforzo: S.
- File: `app/oggi/schermata.js` (`foglioExtra`), `app/nucleo/ui.js` (`selettoreAlimento`), `app/ricette/schermata.js`, nuovo modulo puro; `store.js`.
- Rischi: nessuno rilevante.

**F9 — Copia di un giorno e "ripeti ieri"**
- Problema: quando si mangia due volte lo stesso menù (avanzi, meal prep) o si dimentica di registrare, non c'è modo di duplicare un giorno.
- Valore: medio.
- Proposta: azione nel menu del giorno: "Copia da…" (ieri, 7 giorni fa, data a scelta) che duplica `scelte`, `tipo`, `pizza`, voci modificate e extra del giorno scelto (stato `previsto`). Funzione pura `copiaGiorno(diario, da, a)`.
- Vincoli iOS/PWA: nessuno.
- Sforzo: S.
- File: `app/oggi/diario.js`, `app/oggi/schermata.js`; test.
- Rischi: sovrascrittura accidentale: conferma se il giorno di destinazione ha già dati.

**F10 — Pasti fuori casa e preset rapidi**
- Problema: non esiste un modo rapido di registrare pizzeria, ristorante, aperitivo o una cena improvvisata; l'unica strada è sommare extra grammo per grammo.
- Valore: alto.
- Proposta: foglio "Fuori casa" con preset che usano valori del piano (pizza 900 kcal, spritz 150 kcal: `piano-sorgente.md` §4 e §8), più "Stima libera" con kcal e proteine/carboidrati/grassi facoltativi. Il preset genera un pasto sostitutivo (cena fuori) o un extra, marcato `origine: 'fuori-casa'`; la stima libera usa un alimento sintetico `stima-libera` (per100 = valori per 100 g, grammi = 100 × kcal/100) o, meglio, un nuovo tipo di voce `{kcal, proteine, ...}` accettato da `calcolaVoci`. Dopo il pasto fuori, mostra i macro mancanti per chiudere la giornata (riusa F2) e applica la regola dello spritz (via dolce o pane).
- Vincoli iOS/PWA: nessuno.
- Sforzo: M.
- File: `app/nutrizione/calcolo.js` (voce con macro diretti), `app/oggi/diario.js`, `app/oggi/schermata.js`, `app/dati/piano.json` (preset), `app/claude/dati.js` (nome pasto); test.
- Rischi: voci senza `alimentoId` toccano `calcolaVoci`, spesa e backup; isolare nei moduli che le consumano e aggiungere test di contratto.

**F11 — Alimenti liberi dell'utente e codice a barre**
- Problema: il database ha 164 alimenti; prodotti del Conad non presenti (barrette, yogurt, pasta specifica) non si possono pesare né registrare; non c'è un modo di creare un alimento con i valori dell'etichetta.
- Valore: medio.
- Proposta: due fasi. (1) Alimenti utente: chiave `alimenti-utente` (id `u-…`, nome, per100 kcal/proteine/carboidrati/grassi/fibre, reparto, unità, confezione) unita al catalogo come `ricette-utente` in `unisciRicetteUtente`; editor semplice con 6 campi. (2) Codice a barre: campo EAN con digitazione e lettura dalla fotocamera; ricerca su Open Food Facts (`world.openfoodfacts.org/api/v2/product/<ean>.json`, sola lettura, sul solo codice) con anteprima dei valori per 100 g da confermare prima di salvare l'alimento utente; i 10 alimenti già presi da OFF (`docs/valori-alimenti.md`) mostrano che la fonte è affidabile per prodotti italiani.
- Vincoli iOS/PWA: `BarcodeDetector` non è disponibile in Safari su iOS; la fotocamera è accessibile con `getUserMedia` anche nella PWA installata ma serve una libreria JS di decodifica (ZXing/quagga) da includere come file locale versionato (nessun CDN, per il service worker e la privacy); il lookup richiede rete e va dichiarato come eccezione alla regola "nessuna rete" (la richiesta contiene solo il codice, nessun dato personale). In alternativa solo digitazione dell'EAN (S).
- Sforzo: M (alimenti utente + EAN digitato) / L (scansione dalla fotocamera).
- File: `app/nucleo/dati.js`, `app/nucleo/main.js`, `app/nucleo/store.js`, nuovo `app/alimenti/`, `app/nucleo/ui.js` (`selettoreAlimento`), `app/spesa/genera.js` (reparto), `sw.js`/precache.
- Rischi: un alimento utente con valori sbagliati falsa i totali; mostrare sempre l'origine ("da etichetta", "Open Food Facts"); l'import del backup deve unire gli alimenti utente prima delle ricette che li usano.

**F12 — Fattore porzione per persona (papà) nella spesa e nelle ricette**
- Problema: `generaSpesa` moltiplica le quantità per il numero di persone (`molt = n`): tutti mangiano gli stessi grammi del piano di Daniele. Un papà che mangia più o meno non è rappresentabile.
- Valore: medio.
- Proposta: aggiungere a `persone` il campo `fattore` (predefinito 1; es. 0,8 o 1,2) e usarlo nei pranzi e nelle cene (`molt = somma dei fattori`). Nella ricetta in `Oggi`, il foglio "Cucina per due" mostra i grammi totali da pesare in pentola per tutte le persone, mantenendo le porzioni individuali.
- Vincoli iOS/PWA: nessuno.
- Sforzo: S.
- File: `app/spesa/genera.js`, `app/spesa/schermata.js` (gestione persone), `app/ricette/schermata.js`; `tests/spesa/`.
- Rischi: nessuno; retrocompatibile (persone senza `fattore` = 1).

**F13 — Spesa: dalla settimana, scarico dispensa, ordine corsie del Conad**
- Problema: la selezione dei pasti è manuale; la dispensa non cala con quanto consumato; i reparti sono in un ordine fisso (`reparti.json`) che può non corrispondere al negozio.
- Valore: medio.
- Proposta: (a) precompilazione da F5; (b) in chiusura settimana, "Scarica dalla dispensa" sottrae i grammi dei pasti segnati come mangiati; (c) ordine reparti personalizzabile con spostamento su/giù e salvataggio in `impostazioni.ordineReparti`; (d) voci "preferite" ricorrenti (latte, caffè) aggiunte automaticamente.
- Vincoli iOS/PWA: nessuno.
- Sforzo: M.
- File: `app/spesa/schermata.js`, `app/spesa/genera.js`, `app/impostazioni/schermata.js`, `app/dati/reparti.json`.
- Rischi: lo scarico dispensa dipende da una registrazione accurata del diario; renderlo opzionale.

**F14 — Storico delle spese**
- Problema: la lista si sovrascrive di settimana in settimana; non resta traccia di cosa è stato comprato né di quanto costa.
- Valore: basso.
- Proposta: pulsante "Chiudi spesa" che archivia la lista in `spese-storico` `[{data, voci, totale?}]` (ultime 26), con prezzo facoltativo per voce e totale scontrino; vista "Storico" con totale per mese e voci più frequenti; da qui un "ricompra come l'ultima volta".
- Vincoli iOS/PWA: nessuno; attenzione allo spazio (archiviare solo id e grammi).
- Sforzo: M.
- File: `app/spesa/schermata.js`, nuovo modulo storico, `app/nucleo/store.js`.
- Rischi: bassa utilità percepita se i prezzi non si inseriscono; tenere tutto facoltativo.

**F15 — Idratazione**
- Problema: il piano prescrive 2,5–3 litri di acqua al giorno; l'app non la traccia.
- Valore: medio.
- Proposta: riga in `Oggi` con contatore a pulsanti +250 / +500 ml (annulla), barra verso 2,5 L; dato in `diario[data].acqua` (numero). Nei giorni ON obiettivo 3 L. Include nel prompt di Claude.
- Vincoli iOS/PWA: nessuno; niente promemoria automatici (F18).
- Sforzo: S.
- File: `app/oggi/diario.js` (`vistaGiorno`, nuova funzione `conAcqua`), `app/oggi/schermata.js`, `app/claude/dati.js`, `app/claude/prompt.js`; test.
- Rischi: nessuno; non incide sui macro.

### Gruppo C — Dati, progressi e Claude

**F16 — Statistiche settimanali dei macro e aderenza al piano**
- Problema: `Progressi` mostra peso, vita, passi, sonno e il suggerimento, ma non quanto si è realmente mangiato né quanto si è aderito al piano. Il suggerimento di aggiustamento (§7) ragiona sul peso senza sapere se le porzioni sono state rispettate: è esattamente il caso "ricontrolla le porzioni".
- Valore: alto.
- Proposta: modulo puro `statistiche.js` con, per settimana: media kcal/P/C/G/fibre dei giorni con diario, giorni registrati, % pasti `mangiato`/`previsto`/`saltato`, % pasti modificati rispetto al piano, giorni ON, frequenze (F1). Nuova scheda "Settimane" in Progressi con barre delle kcal rispetto all'intervallo e linea del peso medio; indicatore "aderenza 86 %". Stima del fabbisogno reale: kcal medie registrate vs. variazione della media del peso (modello 7.700 kcal/kg indicativo) mostrata come informazione, non come regola. Il suggerimento di aggiustamento mostra l'aderenza sopra e, se bassa (< 70 %), propone "ricontrolla le porzioni" prima di cambiare i numeri.
- Vincoli iOS/PWA: nessuno.
- Sforzo: M.
- File: nuovo `app/progressi/statistiche.js`; `app/progressi/schermata.js`, `app/progressi/grafico.js`, `app/salute/aggiustamento.js`; `tests/progressi/`.
- Rischi: dati incompleti se l'utente non segna "mangiato": definire cosa conta come registrato (pasto `previsto` oltre il giorno trascorso = non registrato o seguito?). Decidere e dichiararlo.

**F17 — Chiedi a Claude più ricco, senza API**
- Problema: il prompt contiene la giornata di oggi e 7 valori per serie; la domanda è libera ma non ci sono modalità guidate né modo di riportare la risposta di Claude nell'app.
- Valore: alto.
- Proposta: tre modalità selezionabili nel foglio: (1) "Revisione della settimana" (statistiche di F16, frequenze, aderenza, peso medio, vita); (2) "Cosa mangio stasera/domani" con macro e kcal rimanenti, alimenti in dispensa e frequenze mancanti; (3) "Nuova ricetta": ingredienti in frigo, tempo, giorno ON/OFF, risposta richiesta in un formato JSON ricetta. Nuovo pulsante "Importa ricetta da Claude" che legge gli appunti, valida con la stessa logica di `tools/controlla-ricette.mjs` (ruoli, id alimenti, grammi) e salva in `ricette-utente.aggiunte`. Aggiungere istruzioni di formato nel prompt ("rispondi con un blocco JSON …").
- Vincoli iOS/PWA: limite di circa 14.000 caratteri dell'URL (già gestito da `promptAdattato`); lettura appunti da `navigator.clipboard.readText` solo dopo un tocco e con la richiesta di consenso di iOS (già usata in `schermata-importa.js`).
- Sforzo: M.
- File: `app/claude/prompt.js`, `app/claude/dati.js`, `app/claude/pulsante.js`, `app/ricette/editor.js` (validazione), `tests/claude/`.
- Rischi: i dati sanitari dell'utente vengono incorporati nel testo inviato a claude.ai: già così oggi, ma con la revisione settimanale il volume aumenta; mostrare il testo prima di inviare e permettere di escludere sezioni (livelli già presenti).

**F18 — Promemoria e "Da fare oggi" dentro l'app**
- Problema: nessun promemoria (peso, vita il lunedì, pasti da segnare, acqua, backup).
- Valore: medio.
- Proposta: in ordine di fattibilità. (1) Card "Da fare oggi" in `Oggi`, calcolata all'apertura: peso non inserito da 3 giorni, lunedì senza vita, ultimo backup > 14 giorni, spesa non generata per la settimana, pasti di ieri ancora "previsto". (2) File calendario `.ics` generato dall'app con eventi ricorrenti (pesata, vita, shake alle 11:30 e 17:00, backup mensile) con allarmi: si scarica o si condivide e Calendario li importa. (3) Istruzioni nei Comandi per un'automazione personale a orario che apre `#/oggi`. (4) Notifiche web push: richiedono un server di invio (VAPID) e un'iscrizione `PushManager`, quindi sono fuori dal modello "senza server".
- Vincoli iOS/PWA: le notifiche web push funzionano solo per le PWA aggiunte alla Home da iOS 16.4 e richiedono un permesso richiesto da un gesto utente; servono un endpoint di invio e chiavi, assenti in un'app statica su GitHub Pages. Non esistono notifiche locali programmate (nessun `showNotification` con trigger) né sveglie in background del service worker su iOS. Per questo (1) e (2) sono le vie realistiche.
- Sforzo: S per (1), S per (2).
- File: `app/oggi/schermata.js`, nuovo modulo `app/nucleo/promemoria.js`, `app/impostazioni/schermata.js`, `docs/iphone.md`.
- Rischi: la card può diventare rumorosa; ogni promemoria ha un interruttore e si può rimandare.

**F19 — Condivisione con il papà senza server**
- Problema: la spesa si condivide come testo (WhatsApp) ma il papà non vede il menù della settimana né le scelte; non esiste sincronizzazione tra due iPhone.
- Valore: medio.
- Proposta: "Pacchetto settimana" condivisibile: scelte della settimana (F5), persone, voci manuali della spesa, in JSON compresso (`CompressionStream` disponibile su iOS 16.4+) codificato nel frammento URL `#/importa-settimana/<payload>` (come già avviene per Salute) o come file `.json` via foglio di condivisione; l'altro dispositivo mostra l'anteprima e la differenza prima di importare. Per il papà una vista di sola lettura "Cosa si mangia" senza dati personali (nessun peso, misura o diario).
- Vincoli iOS/PWA: nessuna sincronizzazione in tempo reale possibile senza server o servizio cloud (CloudKit/iCloud non raggiungibili da una PWA); File System Access API assente su iOS; il frammento ha un limite pratico di qualche kB; l'invio passa da un'altra app (Messaggi/WhatsApp).
- Sforzo: M.
- File: `app/spesa/schermata.js`, nuovo `app/condivisione/`, `app/nucleo/router.js` (`importa-settimana`), `app/nucleo/registro.js`.
- Rischi: l'import sostituisce dati locali: sempre con anteprima. Non includere mai chiavi personali (`misure`, `diario`, `profilo`).

**F20 — Modalità mantenimento e regola delle "3 giorni di controllo"**
- Problema: il piano prevede, ogni 8–12 settimane, una o due settimane a mantenimento (+300 kcal) e, con peso in salita, 3 giorni di controllo con la bilancia; l'app non li gestisce.
- Valore: basso.
- Proposta: promemoria (card di F18) dopo 8 settimane dalla data di inizio o dall'ultimo mantenimento; interruttore "Mantenimento fino al <data>" che somma +300 kcal all'obiettivo (come `aggiustamentoKcal`, ma temporaneo e senza finire nello storico degli aggiustamenti) e, per la regola `ricontrolla-poi-riduci`, un contatore "giorni pesati: 2/3".
- Vincoli iOS/PWA: nessuno.
- Sforzo: S.
- File: `app/impostazioni/schermata.js`, `app/nutrizione/obiettivi.js`, `app/salute/aggiustamento.js`, `app/progressi/schermata.js`.
- Rischi: due meccanismi (aggiustamento e mantenimento) sul solo obiettivo: mostrare chiaramente l'obiettivo effettivo.

### Gruppo D — Qualità tecnica (dettaglio in sezione 5)

**F21 — Backup ricorrente, ultimo backup e backup su iCloud/File**
- Problema: unico backup è manuale (`Impostazioni → Backup`); nessuna indicazione di quando è stato fatto l'ultimo; se Safari/iOS elimina i dati (sezione 5) si perdono mesi di diario e misure.
- Valore: alto.
- Proposta: salvare `impostazioni.ultimoBackup` (data) e un contatore di modifiche; banner in `Oggi` dopo 14 giorni o 100 modifiche ("Fai un backup"); un tocco che apre il foglio di condivisione con il file nominato `mazzini-diet-AAAA-MM-GG.json` per "Salva su File" (iCloud Drive). Opzione "Copia anche negli appunti" come ulteriore via. Dopo l'import di un backup mostrare quante giornate/misure contiene (anteprima).
- Vincoli iOS/PWA: nessun salvataggio automatico verso iCloud Drive da una PWA; `navigator.share` con file richiede un gesto; si può solo ricordare.
- Sforzo: S.
- File: `app/impostazioni/schermata.js`, `app/nucleo/store.js` (esporta), `app/oggi/schermata.js`, `app/nucleo/main.js`.
- Rischi: nessuno.

**F22 — Resilienza dei dati: spazio, rilevamento perdita, copia di sicurezza interna**
- Problema: `store.leggi` ritorna il predefinito se un valore è corrotto (`catch` silenzioso) e una scrittura successiva lo sovrascrive; l'errore di quota arriva come eccezione catturata nelle singole schermate; nessuno stima lo spazio usato; nessun segnale se l'archivio è stato svuotato.
- Valore: alto.
- Proposta: (1) in `store.leggi`, se il JSON è corrotto, spostare il valore grezzo in una chiave `md1:_corrotto:<chiave>:<ts>` prima di restituire il predefinito, e avvisare con un toast; (2) memorizzare un "sentinella" (`md1:_installazione` con id e data di creazione) e un hash: se al caricamento manca ma `navigator.storage.persisted()` era vero o il diario era presente nell'ultima sessione, mostrare "I dati sembrano essere stati cancellati dal dispositivo: importa l'ultimo backup"; (3) indicatore dello spazio con `navigator.storage.estimate()` in Impostazioni; (4) copia di sicurezza rotante (ultime 2) di `diario` e `misure` in IndexedDB, separata da localStorage, scritta una volta al giorno.
- Vincoli iOS/PWA: `storage.persist()` esiste in Safari 17+ ma non garantisce nulla; la quota di localStorage è circa 5 MB per origine (e le stringhe sono UTF-16). Le PWA installate sono esenti dal limite di 7 giorni senza interazione dell'ITP, ma i dati si perdono con l'eliminazione dell'app, con "Svuota dati dei siti" e in alcune condizioni di spazio. IndexedDB e localStorage condividono lo stesso destino sull'origine: la copia interna non protegge da eliminazione dell'app, solo da corruzione di una chiave.
- Sforzo: M.
- File: `app/nucleo/store.js`, `app/nucleo/main.js`, `app/impostazioni/schermata.js`; `tests/nucleo/store.test.js`.
- Rischi: non introdurre scritture ad ogni avvio che consumino spazio; limitare le copie.

**F23 — Versione dello schema e migrazioni**
- Problema: le chiavi hanno prefisso `md1:` e il backup `versione: 1`; `importa()` rifiuta altre versioni ma non esiste un meccanismo per far evolvere i dati (nuovi campi di F5, F8, F10, F11…). `importa` non valida la forma dei dati (una chiave con tipo errato è accettata e poi gestita a macchia di leopardo con `Array.isArray`).
- Valore: medio.
- Proposta: chiave `md1:_schema` con numero di versione dei dati e un elenco ordinato di migrazioni pure (`migrazioni.js`, `[v1→v2, …]`) eseguite all'avvio prima del montaggio; il backup porta `schema`; l'import applica le migrazioni e valida le forme minime (diario oggetto con date ISO, misure `{giorni}`, ecc.) scartando e riportando le sezioni non valide. Backup automatico interno prima di ogni migrazione.
- Vincoli iOS/PWA: nessuno.
- Sforzo: M.
- File: `app/nucleo/store.js`, nuovo `app/nucleo/migrazioni.js`, `app/nucleo/main.js`, `app/impostazioni/schermata.js`; test.
- Rischi: da fare prima di introdurre nuovi campi dati (F5, F8, F10, F11, F15).

**F24 — Aggiustamento calorico applicato alle porzioni (non solo all'obiettivo)**
- Problema: quando l'utente preme "Applica" nel suggerimento (`progressi/schermata.js`), cambia solo `aggiustamentoKcal`, quindi l'intervallo obiettivo si sposta ma i piatti no: dopo +150 kcal il 100 % delle giornate di base risulta sotto il minimo (sezione 3). Il testo del suggerimento dice "+20 g di pasta o riso a pranzo, tutti i giorni", ma non lo realizza.
- Valore: alto.
- Proposta: tradurre il suggerimento in una regola di porzione: `impostazioni.aggiustamento` `{ pranzoCarboG: +20, paneCenaOFF: false }` applicata da `vociPasto` (il carboidrato A del pranzo +20 g; nel caso "riduci", niente pane a cena OFF o +2.000 passi come promemoria). Mostrare l'effetto prima di applicare ("la settimana sale da 2.250 a circa 2.410 kcal") calcolato con `componiGiorno`. La spesa (che usa `vociPasto`) si aggiorna da sola. Lo storico (`storicoAggiustamenti`) conserva l'effetto reale.
- Vincoli iOS/PWA: nessuno.
- Sforzo: M.
- File: `app/nutrizione/pasti.js`, `app/nutrizione/obiettivi.js`, `app/salute/aggiustamento.js`, `app/progressi/schermata.js`, `app/spesa/genera.js`; test in `tests/integrazione/aggiustamento.test.js`.
- Rischi: cambia le quantità registrate nel diario; applicare solo da oggi in avanti (non riscrivere il passato: salvare nel diario le voci effettive o la data di decorrenza).

**F25 — Aggiornamenti del service worker e gestione degli errori in avvio**
- Problema: il service worker serve sempre la cache per le navigazioni (`caches.match('./index.html')`) e chiede conferma per l'aggiornamento: funziona, ma (a) un aggiornamento che cambia la forma dei dati senza migrazioni (F23) è rischioso, (b) nuovi dati JSON aggiunti sono cache-first senza versionamento finché non cambia `VERSIONE`, (c) nessuna pagina di ripiego se il precache fallisce a metà (`cache.addAll` fallisce in blocco, l'installazione si ripete), (d) nessun modo di vedere o copiare un log degli errori.
- Valore: medio.
- Proposta: in Impostazioni → Informazioni, "Registro errori" (ultimi 20, in memoria e nell'ultima sessione, con `window.onerror` e `unhandledrejection`) con "Copia" per incollarlo a Claude; pulsante "Forza aggiornamento" (disregistra il SW e svuota le cache `md-*` senza toccare `md1:`); schermata di errore di avvio con "Riprova" e "Esporta dati" (già parzialmente in `main.js` `Errore di avvio`). Test che verifichi che `genera-precache.mjs --check` passi in CI (esiste già come controllo manuale).
- Vincoli iOS/PWA: su iOS un SW aggiornato attende la chiusura completa dell'app; il messaggio "Aggiorna" già presente è corretto; la cache può essere svuotata dal sistema.
- Sforzo: S.
- File: `app/nucleo/main.js`, `app/impostazioni/schermata.js`, `app/sw.js`.
- Rischi: nessuno.

**F26 — Test mancanti e prestazioni con mesi di dati**
- Problema: i test coprono bene i moduli puri e alcuni flussi (272 test), ma i test di UI su browser reale sono manuali/Playwright separati (`tests/integrazione/browser/*.cjs`, non nel `npm test`); `vistaGiorno` ricalcola l'intero giorno a ogni disegno; `Progressi` e il prompt iterano su `diario`/`misure` interi (`Object.keys(...).sort()` a ogni uso); nessun test con 12 mesi di dati.
- Valore: basso (oggi), medio con l'uso prolungato.
- Proposta: fixture generata (365 giorni di diario con extra e modifiche + 365 misure) e test di prestazione/dimensione: tempo di `vistaGiorno`, `medieSettimanali`, `suggerisciAggiustamento`, `costruisciDatiPrompt` e dimensione JSON (misurare e fissare soglie, stima: un giorno con 7 pasti modificati e 3 extra occupa alcune centinaia di byte, quindi 5 MB bastano per anni; il vero rischio non è lo spazio ma la lettura sincrona di grandi stringhe a ogni cambio di schermata). Test della migrazione e di import backup corrotto. Aggiungere uno script `npm run test:browser` che raggruppa i `.cjs` esistenti.
- Vincoli iOS/PWA: nessuno.
- Sforzo: S.
- File: `tests/`, `package.json`, `tests/fixtures/`.
- Rischi: nessuno.

---

## 5. Qualità tecnica che incide sull'utente (domanda 4)

Fatti verificati nel codice.

- **Archiviazione**: tutto in `localStorage` con prefisso `md1:` (`store.js`), JSON serializzato a ogni scrittura, lettura sincrona con `JSON.parse` ad ogni `leggi`. Quota tipica 5 MB per origine. Stima prudente: un record giornaliero con 2–3 modifiche e qualche extra pesa poche centinaia di byte; l'unico dato che cresce senza limite è `diario` (chiave unica), `misure` e `storicoAggiustamenti`. `salute-log` è limitato a 20 voci. Non c'è alcun avviso di spazio fino al fallimento di `setItem` (che produce l’errore "Spazio esaurito"; `scrivi` lancia l’eccezione e spetta a ogni schermata catturarla).
- **Eliminazione da parte di Safari**: l'ITP elimina dopo 7 giorni senza interazione i dati dei siti aperti nel browser, ma non quelli delle web app aggiunte alla Home (SPEC §7 lo dice). L'utente deve quindi usare l'app installata; se la apre dal link in Safari i suoi dati sono separati e a rischio. Non c'è alcun avviso in-app "stai usando Safari, installa l'app" (la guida `docs/iphone.md` lo spiega, l'app no). `navigator.storage.persist()` viene richiesto all'avvio (`main.js`) ma il risultato non è mostrato né registrato. Eliminare l'app dalla Home cancella tutto.
- **Migrazioni**: nessuna. `esporta()` scrive `versione: 1` e `importa()` rifiuta il resto; nessuna validazione della forma dei dati importati; `leggi` ripiega silenziosamente sul predefinito se il JSON è corrotto e il primo `scrivi` successivo sovrascrive il dato rovinato.
- **Prestazioni**: il catalogo (150 ricette, 164 alimenti) viene caricato e costruito all'avvio; `vistaGiorno` è pura e leggera. Con mesi di dati il costo viene da `suggerisciAggiustamento` e `costruisciDatiPrompt` (ordinamenti su tutte le date) e dal fatto che ogni modifica riscrive l'intera chiave `diario`. A 12 mesi (qualche centinaio di KB) è accettabile, ma va misurato (F26).
- **Service worker**: cache-first con precache completo generato (`genera-precache.mjs`), aggiornamento con avviso e `skipWaiting` su richiesta, pulizia delle cache vecchie in `activate`. Punti deboli: nessun log, nessun "forza aggiornamento", `addAll` tutto-o-niente.
- **Gestione errori**: errori di avvio mostrati in `#md-vista`; toast di errore nelle schermate; `console.error` negli ascoltatori. Manca un registro consultabile e una procedura "esporta i dati" dalla schermata di errore.
- **Test**: 272 test verdi (Node `--test`) su moduli puri e flussi con store in memoria; browser test in `.cjs` non eseguiti da `npm test`; nessun test di prestazione, di migrazione o di import malformato oltre ai casi base.

Proposte collegate: F21, F22, F23, F25, F26.

---

## 6. Rischi di privacy e sicurezza (domanda 5)

- **Repository pubblico** (SPEC §principi 5): la regola "nessun dato corporeo nel repository" è rispettata nei file letti (`docs/piano-sorgente.md` esclude di proposito peso, età, misure; i test usano fixture inventate). Restano tre esposizioni deboli: (1) il **nome "Daniele"** è il valore predefinito di `PROFILO_PREDEFINITO` in `impostazioni/schermata.js` e `claude/pulsante.js` e compare nel prompt a Claude; (2) il **piano alimentare in sé** (obiettivi calorici 2.250–2.350/2.550–2.650, 170–190 g di proteine, ricomposizione, uso di creatina e whey) è pubblico e riconducibile all'utente tramite il nome del repository e `package.json`; non è un dato sanitario di per sé ma lo rende inferibile; (3) il nome dell’account GitHub compare nell’URL del sito pubblicato. Proposta: lasciare il nome predefinito vuoto (l'utente lo inserisce in app), tenere `docs/analisi/` privi di dati reali, e valutare un repository privato con Pages privato o un dominio senza nome personale (richiede un piano GitHub che lo consenta).
- **Frammento URL** `#/importa/<payload>`: il Comando rapido apre l'app con peso, massa grassa, passi e sonno nel frammento. Il frammento non viene inviato al server (GitHub Pages non lo riceve), ma finisce nella cronologia di Safari, nel campo URL e, se condiviso, nell'anteprima del link. L'app lo cancella con `history.replaceState(null, '', '#/importa')` (`schermata-importa.js`), il che è corretto; resta la copia nella cronologia di Safari se il collegamento è stato aperto lì (l'avviso `AVVISO_SAFARI` copre il caso). Il payload è accettato da qualunque pagina che apra l'URL: un link malevolo potrebbe pre-compilare misure false, ma l'app mostra un'anteprima e richiede la conferma (nessuna scrittura automatica): rischio basso.
- **Appunti**: `navigator.clipboard.readText` è usato dopo un tocco; iOS mostra il suo avviso "Incolla da…". Il testo copiato (JSON di Salute) resta negli appunti finché non viene sovrascritto e può essere letto da altre app o dalla Universal Clipboard di altri dispositivi Apple. Proposta: dopo l'import, sovrascrivere gli appunti con una stringa vuota (`writeText('')`) quando l'origine è `appunti` e dire all'utente che l'ha fatto.
- **Chiedi a Claude**: il testo (giornata, peso medio, vita, passi, sonno, nome, altezza, anno di nascita, note del profilo) viene codificato in un URL `claude://` o `https://claude.ai/new?q=…` e quindi può restare nella cronologia di Safari (variante https) e passare attraverso i gestori di schema del sistema. È una scelta consapevole (nessuna API, nessun server), ma vale per i dati sanitari: mostrare una nota di consenso la prima volta e permettere di escludere profilo e misure (esistono i livelli 0–3 nel codice, ma solo come adattamento alla lunghezza, non come scelta dell'utente). Il testo "Copia testo" evita la cronologia degli URL: è la via più riservata e andrebbe indicata come tale.
- **Backup**: il file JSON contiene l'intero diario e le misure in chiaro; viene condiviso con `navigator.share` e può finire in iCloud/AirDrop/Messaggi. Proposta: opzione di cifratura con passphrase (Web Crypto `AES-GCM` con `PBKDF2`, disponibile in Safari, sforzo M) e avviso in fase di esportazione.
- **Sicurezza dell'app**: nessun uso di `innerHTML` con dati utente (`ui.js` lo dice e il controllo con grep conferma l'unico uso con SVG statici); nessuna dipendenza esterna; nessun CSP. Proposta a basso costo: aggiungere `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self'">` in `index.html` (adattare a F11 se si introduce Open Food Facts). Le ricette importate da Claude (F17) e gli alimenti utente (F11) vanno trattati come dati non fidati: validare, mai interpolare in HTML.
- **Condivisione con il papà** (F19): mai includere `misure`, `diario`, `profilo`; usare un pacchetto minimale.

Proposte collegate: F11, F17, F19, F21 (cifratura del backup come variante), più i correttivi sopra riassunti nella Fase 1 della roadmap (nome predefinito vuoto, svuotare gli appunti, CSP, nota di consenso).

---

## 7. Le 10 proposte con il miglior rapporto valore/sforzo

1. **F6 — Giorni ON abituali** (alto, S): evita l'errore più frequente, dimenticare di passare a ON.
2. **F2 — Chiudi il divario** (alto, S): trasforma il dato "ON sotto di 96 kcal in media" in un tocco.
3. **F21 — Backup ricorrente e ultimo backup** (alto, S): protegge mesi di dati.
4. **F24 — Aggiustamento applicato alle porzioni** (alto, M): rende vero il suggerimento di §7 e allinea spesa e menù.
5. **F1 — Contatore settimanale delle frequenze e dei limiti** (alto, M): chiude tutte le regole "Mostrato/Manca" del piano.
6. **F10 — Pasti fuori casa e preset rapidi** (alto, M): rende l'app usabile anche nei giorni non ideali.
7. **F16 — Statistiche settimanali e aderenza** (alto, M): dà senso al suggerimento di aggiustamento.
8. **F5 — Pianificazione della settimana** (alto, M): una sola decisione al weekend che guida Oggi e Spesa.
9. **F8 — Preferiti e ultimi usati** (medio, S): riduce i tocchi per ogni extra.
10. **F9 — Copia di un giorno** (medio, S) a pari merito con **F15 — Idratazione** (medio, S) e **F12 — Fattore porzione per persona** (medio, S): rapidi e senza rischi. Se serve una sola scelta, F12 per il caso d'uso con il papà.

Seguono per valore/sforzo: F18 (promemoria in-app), F22 (resilienza dei dati), F23 (migrazioni, prerequisito di F5/F8/F10/F11), F17 (Claude più ricco).

---

## 8. Roadmap in 3 fasi

**Fase 1 — Proteggere i dati e correggere ciò che mente (circa 1 settimana)**
F21 (backup ricorrente), F22 (resilienza: valori corrotti, sentinella, spazio), F23 (versione schema e migrazioni), F25 (registro errori e forza aggiornamento), F26 (fixture a 12 mesi e `npm run test:browser`), e i correttivi di sicurezza: nome predefinito vuoto, svuotare gli appunti dopo l'import, CSP, nota di consenso per Claude. Poi F24 (aggiustamento sulle porzioni), perché cambia dati e ha bisogno delle migrazioni.

**Fase 2 — Uso quotidiano e rispetto del piano (circa 2–3 settimane)**
F6 (ON abituali), F2 (chiudi il divario), F1 (frequenze e limiti), F5 (settimana), F13 (spesa dalla settimana), F8 (preferiti), F9 (copia giorno), F10 (fuori casa), F12 (fattore porzione), F15 (acqua), F18 punto 1 (card "Da fare oggi"). Ordine: F6 → F2 → F1 → F5 → il resto in parallelo.

**Fase 3 — Intelligenza e collaborazione (circa 3–4 settimane)**
F16 (statistiche e aderenza), F17 (Claude con modalità e import ricette), F7 (ON da Salute/Calendario), F11 (alimenti utente ed EAN), F19 (pacchetto condiviso con il papà), F3 (cena ON proporzionale, opzionale), F14 (storico spese), F20 (mantenimento), F4 (indicatori di piatto), F18 punto 2 (`.ics`), cifratura del backup.

Dipendenze principali: F23 prima di F5, F8, F10, F11, F15; F1 prima di F5 e F17; F16 prima della revisione settimanale di F17; F5 prima di F13 e F19.

---

## Appendice: come sono state ottenute le misure

Script (nel scratchpad della sessione): importano `catalogoReale()` da `tests/integrazione/aiuti.js`, `componiGiorno` e `arrotondaNutrienti` da `app/nutrizione/`, e iterano 7 giorni × {OFF, ON} × {A, B} pranzo × {A, B} cena con `dolceId: 'crema-proteica'`. "Sotto/dentro/sopra" confronta le kcal arrotondate con `piano.obiettivi[tipo].kcal`. Per l'aggiustamento di +150 kcal si somma 150 a entrambi gli estremi dell'intervallo (come fa `obiettiviDelGiorno`). I conteggi delle frequenze usano `gruppoB` degli alimenti con ruolo B delle ricette del menù. Nessun file di `app/` o di `tests/` è stato modificato.
