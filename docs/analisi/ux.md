# Analisi di usabilità — Mazzini Diet

Data: 2026-11-30. Versione analizzata: ramo `claude/peaceful-albattani-21wg97`. Nessun file dell'app è stato modificato.

## Metodo

- Chromium (Playwright) con iPhone emulato: 390×844, `deviceScaleFactor` 1, userAgent Safari iOS 17.5, `hasTouch`, locale `it-IT`. Tema chiaro e scuro. Server `python3 -m http.server`.
- Dati inventati per 4 settimane: 27 giorni di diario (ON/OFF alternati, pasti mangiati/saltati, qualche extra), 27 giorni di misure (peso in calo, vita, massa grassa, passi, sonno), 2 ricette utente, dispensa di 3 alimenti, 2 persone (Daniele e Papà).
- Lo script `tests/integrazione/browser/analisi-ux.cjs` percorre i flussi con un contatore: ogni `tap` è un tocco; se il bersaglio non è nell'area visibile (tra header e tab bar) conta uno scorrimento; le cifre digitate sono contate a parte. Misura inoltre contrasti WCAG calcolati dai colori effettivi (`getComputedStyle` e fusione degli sfondi), bersagli tattili, dimensione dei font dei campi, nomi accessibili, tempi di caricamento (CDP: 4G 9 Mbit/s 70 ms, 3G veloce 1,6 Mbit/s 150 ms, CPU 4×).
- Screenshot e `risultati.json` stanno fuori dal repository, in `/tmp/claude-0/-home-user-MAZZINI-DIET/78ce7ad4-8596-5f85-bb30-b4e58e5377e6/scratchpad/analisi-ux/` (file `light|dark-<flusso>-<n>.png`, `*-intera.png` a pagina intera). Uso: `node tests/integrazione/browser/analisi-ux.cjs <cartella-screenshot> <cartella-risultati>`.
- Limiti: Chromium non è Safari. Non sono provati su dispositivo reale: tastiera iOS, VoiceOver, foglio di condivisione, apertura di `claude://`, modalità standalone (barra di stato `black-translucent`). Il service worker non si registra su localhost, quindi i tempi sono quelli del primo avvio a freddo.

## Sintesi

L'app è solida: nessun errore di rete o di console, nessuno scorrimento orizzontale, tema scuro curato (tutti i testi ≥ 4,66:1 tranne i disabilitati), campi di testo a 16 px (tranne uno), fogli modali con `role="dialog"`, `aria-modal`, focus sul pulsante Chiudi e chiusura con Esc o tocco sullo sfondo, conferme in due passaggi per le azioni distruttive, `prefers-reduced-motion` rispettato, safe area gestite, import da Salute con messaggi d'errore chiari.

I problemi stanno soprattutto nell'**uso quotidiano con una mano**:

1. Segnare la giornata come mangiata richiede 8 tocchi e 3 scorrimenti; la pagina Oggi è alta 2.506 px (3 schermate) e sopra la piega c'è un solo pasto intero.
2. Il Costruttore mostra il totale a 742 px: chi cambia le verdure non vede l'effetto. I tasti −/+ sono larghi 29 px.
3. Nei Progressi il suggerimento settimanale, cioè il dato per cui si apre la schermata, è dopo cinque grafici e una tabella (circa 1.900 px).
4. Il foglio "Modifica grammi" ha il cestino che va a capo sotto ogni nome e "Salva" fuori vista con 5 ingredienti; i passi sono fissi a 5 g.
5. Un testo `false` compare in Importa da Salute (ogni sera) e in Ricette con "Cosa ho in frigo".
6. Cambiare ON/OFF cancella in silenzio le modifiche ai grammi, senza avviso né annulla. In nessuna schermata c'è un "Annulla" dopo un'azione, benché `toast` lo supporti.
7. Voci della spesa: la casella misura 28×28 px, la riga non è toccabile, il contrasto del bordo è 1,38:1.
8. Contrasto in tema chiaro: etichette dei controlli selezionati 3,87:1 (accento) e 3,65:1 (ON), sotto AA.

Conteggio: **29 problemi**: 7 di gravità alta, 13 media, 9 bassa.

## Flussi: tocchi oggi → tocchi possibili

Tocchi = tocchi sullo schermo; "scr." = scorrimenti necessari per raggiungere il bersaglio; "cifre" = caratteri digitati. Misure del 2026-11-30, tema chiaro (il tema scuro dà gli stessi valori).

| # | Flusso | Oggi | Possibile | Note (prove) |
|---|---|---|---|---|
| F1 | Primo avvio / onboarding | 0 tocchi; nessuna introduzione | 3 (benvenuto: tipo giorno, data inizio, promemoria backup) | Si apre direttamente Oggi con "OFF" preselezionato e nessuna spiegazione di ON/OFF. Prima schermata: 1,4 s (4G), 3,0 s (3G veloce), 0,36 s (rete locale, CPU 4×); 31 richieste, 307 KB. Ricarico con dati: 52–74 ms |
| F2 | Segnare l'intera giornata come mangiata | 8 tocchi + 3 scr. (ON + 7 "Mangiato") | 1–2 tocchi (ON + "Segna tutto") | Sopra la piega: 1 pasto intero su 7. Nessun toast, nessun annulla |
| F2b | Segnare un solo pasto (la cena) | 1 tocco + 1 scr. | 1 tocco, 0 scr. | Il pasto da segnare non è raggiungibile dall'alto |
| F3 | Cambiare i grammi di un ingrediente (70 → 130 g) | 3 tocchi + 3 cifre + 2 scr. (con ± servirebbero 12 tocchi) | 2 tocchi + 3 cifre | Foglio: cestino a capo, "Salva" fuori vista con 5 voci |
| F3b | Annullare la modifica | 2 tocchi + 1 scr. | 1 tocco (annulla dal toast) | "Ripristina piano" solo dentro il foglio |
| F4 | Sostituire il pranzo con una ricetta | 3 tocchi + 8 cifre + 1 scr. | 2 tocchi | Nessuna kcal/proteina nella lista; nessun feedback |
| F5 | Costruttore → salva come ricetta | 8 tocchi (9 con "Usa a pranzo oggi") + 27 cifre + 2 scr. | 3 tocchi + 0 cifre | 4 `select` nativi = 2 tocchi ciascuno; nome non precompilato |
| F6 | Ricerca ricetta ("zucchine") | 2 tocchi + 8 cifre | 2 tocchi | 27 risultati, 0 scr. |
| F7 | "Cosa ho in frigo" (3 alimenti → ricette) | 7 tocchi + 17 cifre + 1 scr. | 3 tocchi | Dispensa già precompilata; ricerca nel foglio non si svuota; risultato: 1 ricetta |
| F8 | Spesa 3 giorni, 2 persone, condivisione | 8 tocchi + 3 scr. (3 "Giorno intero", "Genera lista", 3 spunte, "Condividi") | 5 tocchi (spunte a parte) | "Genera lista" a 1.726 px; "Condividi" a 1.630 px nella lista. Se i giorni sono ON, +1 tocco per giorno |
| F8b | Aggiungere un alimento alla dispensa | 4 tocchi + 4 cifre + 1 scr. | 3 tocchi | |
| F9 | Import da Salute (JSON negli appunti) | 2 tocchi ("Incolla dagli appunti", "Importa") | 2 tocchi (0 se il Comando rapido apre l'app con il dato) | Flusso buono; errore JSON chiaro; compare `false` in cima |
| F10 | Leggere i progressi e il suggerimento | 0 tocchi ma ~3 scr. (suggerimento a ~1.900 px) | 0 tocchi, 0 scr. | Pagina 2.270 px, 13 SVG, 1 tabella |
| F10b | Inserire una misura a mano | 1 tocco per aprire il foglio; 5 campi | — | Campi decimali con `inputmode="decimal"` |
| F11 | Chiedi a Claude | 3 tocchi + 45 cifre (domanda) | 2 tocchi (domande rapide) | Contatore 4.443/14.000 caratteri; il toast "Testo copiato" copre "Apri in Claude" |
| F12 | Backup (Esporta) | 1 tocco + 1 scr. (il pulsante è a 1.290 px) | 1 tocco | Con `navigator.share(files)` apre il foglio di iOS, altrimenti scarica il file |

## Criteri e risultati globali

**Bersagli tattili (≥ 44×44 pt).** Passano: tab bar (78×53), pulsanti `md-btn` (44), −/+ grammi nei fogli (44), A/B della Spesa (44), pulsanti icona. Non passano:

| Elemento | Dimensione | Dove |
|---|---|---|
| Controllo segmentato (OFF/ON, A/B/Altra…, Pranzo/Cena, periodi, schede Spesa, tema) | altezza 38, larghezza 48–157 | `app/stile/componenti.css` `.md-seg__opt` |
| Chip (filtri ricette, tag) | altezza 36 | `.md-chip` |
| `summary` "N alimenti" | altezza 32 | `app/oggi/oggi.css` |
| Spunta della spesa | 28×28, riga non toccabile | `.md-spunta`, `app/spesa/schermata.js` |
| −/+ del Costruttore | larghezza 29 | `app/costruttore/schermata.js` (il campo grammi comprime `.md-grammi__bottone`) |
| "Giorno intero" | altezza 36 | Spesa |

Oggi: 15 bersagli sotto soglia; Spesa/Seleziona: 29; Ricetta nuova: 29 (chip dei tag).

**Contrasto (WCAG AA 4,5:1 testo normale, 3:1 testo grande e componenti), calcolato dai token CSS.**

| Coppia | Chiaro | Scuro |
|---|---|---|
| testo / sfondo | 16,60 | 16,39 |
| testo-2 / superficie | 5,95 | 6,27 |
| testo-2 / superficie-2 | 5,25 | 5,71 |
| accento / superficie | 5,36 | 9,86 |
| su-accento / accento (pulsante primario) | 5,36 | 9,25 |
| attenzione / superficie | 5,02 | 10,67 |
| errore / superficie | 6,47 | 6,44 |
| **accento su tinta 15% (controllo selezionato)** | **3,87** | 6,48 |
| **ON su tinta 15% (selezionato)** | **3,65** | 7,48 |
| OFF su tinta 15% (selezionato) | 4,93 | 4,65 |
| **bordo / superficie (casella, campo)** | **1,38** (richiesto 3:1) | **1,37** |

Scansione di tutti i testi visibili (tema chiaro): minimo 3,88:1 nelle etichette selezionate (Oggi, Costruttore, Spesa, Progressi, Impostazioni), 4,04 sul chip "Tutte"; "Azzera" disabilitato 2,56 (esente). Tema scuro: minimo 4,66 (3,42 solo sul disabilitato "Azzera").

**Font dei campi.** Tutti ≥ 16 px (nessuno zoom automatico di iOS) tranne l'area di testo di Importa da Salute: 14 px.

**Accessibilità.** Lingua `it`, `header`/`main`/`nav` presenti, `main` con `tabindex=-1`, un solo `h1` per schermata (due in dettaglio ricetta e nuova ricetta), tutti i controlli con nome accessibile (0 campi senza etichetta nelle 9 schermate), grafici con `aria-label` descrittivo (2 su 8 SVG senza etichetta). Costruttore, Ricette, Spesa, Progressi non hanno `h2`: il rotore di VoiceOver non offre scorciatoie.

## Problemi

Gravità: **alta** = blocca o rallenta un flusso quotidiano o perde dati; **media** = attrito o difetto visibile; **bassa** = rifinitura. Sforzo: S = meno di mezza giornata, M = 1–2 giorni, L = oltre.

### U1 — Testo `false` visibile in Importa da Salute e in Ricette (alta)
- **Schermata**: `#/importa` (sempre, se non si arriva da frammento); `#/ricette` con "Cosa ho in frigo" attivo.
- **Prova**: screenshot `light-schermata-importa.png`: la prima riga della pagina è "false". Il testo della pagina è `["false", ""]`; in Ricette l'ultima riga dopo il filtro frigo è "false".
- **Causa**: `radice.append((daFrammento && inSafari) && avviso(...), ...)` e `zonaRisultati.replaceChildren(..., !frigo && nascoste.length > 0 && h(...))`: `append`/`replaceChildren` convertono `false` in testo; `h()` lo ignora ma qui non è usato.
- **Proposta**: filtrare con `.filter(Boolean)` come fanno già Oggi e Progressi, oppure passare dal costruttore `h`.
- **Sforzo**: S. **File**: `app/salute/schermata-importa.js` (righe 142–153), `app/ricette/schermata.js` (righe 105–109). Aggiungere un controllo in `tests/integrazione/browser`.

### U2 — Segnare la giornata richiede 8 tocchi e 3 scorrimenti (alta)
- **Schermata**: Oggi.
- **Prova**: F2: ON + 7 × "Mangiato" = 8 tocchi, 3 scorrimenti; pagina 2.506 px; sopra la piega 1 pasto su 7 (`light-segna-tutta-la-giornata-0-sopra-la-piega.png`). Ogni "Mangiato" è a metà scheda, distante dagli altri di circa 240 px.
- **Proposta**: (a) pulsante "Segna tutto come mangiato" nella scheda riepilogo (con toast "Annulla"); (b) in cima una striscia "Prossimo pasto: Pranzo · 593 kcal [Mangiato]" che avanza durante la giornata (usando le ore dei pasti fissi); (c) schede dei pasti già mangiati compresse a una riga, così la pagina si accorcia mentre si segna.
- **Sforzo**: M. **File**: `app/oggi/schermata.js` (`riepilogo`, `schedaPasto`), `app/oggi/diario.js` (nuova `conStatoTutti`), `app/oggi/oggi.css`.

### U3 — Progressi: il suggerimento è in fondo, dopo cinque grafici (alta)
- **Schermata**: Progressi.
- **Prova**: F10, `light-schermata-progressi-intera.png`: pagina 2.270 px; il riquadro "Suggerimento" comincia a circa 1.900 px (3 scorrimenti). Sopra la piega: selettore periodo, "Importa da Salute" e metà del grafico del peso; nessun numero (peso medio, variazione settimanale).
- **Proposta**: riga di sintesi in cima ("Peso medio 81,9 kg · −0,79 kg/sett. · vita −1,4 cm") e subito sotto la scheda Suggerimento con "Applica"; i grafici dopo; la tabella settimanale in un `<details>`. "Importa da Salute" come pulsante secondario accanto ai periodi.
- **Sforzo**: S–M. **File**: `app/progressi/schermata.js` (ordine in `disegna()`), `app/progressi/progressi.css`.

### U4 — Costruttore: totale fuori vista e tasti −/+ da 29 px (alta)
- **Schermata**: Costruttore.
- **Prova**: `light-schermata-costruttore-intera.png`: il riquadro kcal/macro inizia a y = 742; i pulsanti "Usa a pranzo/cena oggi" a y = 1.072. Cambiando A, B o le verdure l'effetto non si vede senza scorrere. −/+ della verdura: 29×44 px (il campo grammi da 105 px li comprime). I quattro `select` nativi costano 2 tocchi ciascuno.
- **Proposta**: barra fissa in basso (sopra la tab bar) con kcal e proteine del piatto, stato dell'intervallo e "Usa a pranzo oggi"; `flex: none` sui pulsanti −/+; "Salva come ricetta" come azione secondaria. Valutare chip con le scelte frequenti al posto dei `select`.
- **Sforzo**: M. **File**: `app/costruttore/schermata.js`, `app/costruttore/costruttore.css`, `app/stile/componenti.css`.

### U5 — Foglio "Modifica grammi": layout rotto e passi fissi (alta)
- **Schermata**: Oggi → Modifica grammi.
- **Prova**: `light-extra-foglio-grammi-a-regime.png`: per ogni ingrediente il cestino va a capo sotto il nome (riga `flex-wrap`: nome 152 px + campo 196 px + cestino 44 px non entrano in 356 px; posizioni misurate: cestino a y = 52 dentro la riga). Con 5 ingredienti "Salva" è sotto il bordo e serve scorrere il foglio. Passo fisso ±5 g: da 70 a 130 g sono 12 tocchi (si può digitare: 3 cifre).
- **Proposta**: nome sopra, riga sotto con −/campo/+ e cestino a destra; "Salva" e "Ripristina piano" in barra fissa in fondo al foglio; passo adattivo (5 g in grammi, 1 per frutti e unità, 10 per le verdure) con pressione prolungata che ripete; kcal totali aggiornate in tempo reale in testa al foglio; `enterkeyhint="done"` sul campo (la tastiera decimale di iOS non ha un tasto di conferma).
- **Sforzo**: M. **File**: `app/oggi/schermata.js` (`foglioGrammi`), `app/oggi/oggi.css` (`.oggi-modifica__riga`), `app/nucleo/ui.js` (`campoGrammi`, `apriFoglio`).

### U6 — Cambiare ON/OFF cancella in silenzio le modifiche ai grammi (alta)
- **Schermata**: Oggi.
- **Prova**: dopo aver salvato 130 g sul pranzo, il badge "✎ modificato" è 1; dopo il tocco su "ON" è 0, senza toast né conferma (`risultati.json`, `extra.modificatoPrima/modificatoDopoCambioON`). Lo stesso vale per la scelta A/B/Altra… (`conScelta` azzera le voci degli slot interessati).
- **Proposta**: se esistono voci modificate o pasti già segnati, chiedere conferma ("Il pranzo modificato torna al piano. Continuare?") oppure conservare i grammi e ricalcolare; in ogni caso toast con "Annulla".
- **Sforzo**: S. **File**: `app/oggi/diario.js` (`conScelta`), `app/oggi/schermata.js`.

### U7 — Nessun feedback né annullamento dopo le azioni (media)
- **Schermata**: Oggi, Spesa, Ricette.
- **Prova**: dopo "Mangiato", "Salva" (grammi), scelta della ricetta per il pranzo, "Aggiungi" extra: 0 toast (misurato in F2, F3, F4). Il solo feedback è il cambio di stile del pulsante. Due azioni hanno invece un toast ("Importati N giorni", "Testo copiato"). `toast()` supporta già `azione: {etichetta, onClick}`.
- **Proposta**: toast breve con "Annulla" per sostituzione pranzo/cena, cambio ON/OFF, salvataggio grammi, extra aggiunto/rimosso, "Segna tutto".
- **Sforzo**: M. **File**: `app/oggi/schermata.js`, `app/oggi/diario.js`, `app/nucleo/ui.js`.

### U8 — Spunte della spesa: 28×28 px, riga non toccabile, bordo 1,38:1 (alta)
- **Schermata**: Spesa → Lista (al Conad).
- **Prova**: F8: `.md-spunta` 28×28; `elementFromPoint` sul resto della riga non trova pulsanti (verificato). Il bordo `--md-bordo` (#D5DCE6) su bianco è 1,38:1: la casella vuota è quasi invisibile in piena luce. Le voci spuntate restano al loro posto (barrate) e la lista di 32 voci è alta 2.747 px.
- **Proposta**: rendere toccabile tutta la riga (min 56 px) con la casella come indicatore; bordo ≥ 3:1 (es. #7C8BA0 → 3,47:1); spostare le voci acquistate in fondo al reparto (o nasconderle con "Mostra N acquistati"); "3/30 acquistati" e "Condividi" in una barra fissa in alto.
- **Sforzo**: S–M. **File**: `app/spesa/schermata.js` (`riga`), `app/spesa/spesa.css`, `app/stile/componenti.css` (`.md-spunta`), `app/stile/token.css` (nuovo token `--md-bordo-forte`).

### U9 — Controlli segmentati, chip e `summary` sotto i 44 pt (media)
- **Schermata**: tutte.
- **Prova**: OFF/ON 56×38 (usato ogni giorno), A/B/Altra… 48×38, periodi Progressi 38, tema 38, chip 36, "N alimenti" 32, "Giorno intero" 36 (tabella sopra).
- **Proposta**: `min-height: 44px` per `.md-seg__opt` (il contenitore diventa 50 px), `.md-chip` 44 px con 8 px di spazio, `summary` a 44 px. Per i tag dell'editor, una riga scorrevole orizzontale invece di 29 pulsanti.
- **Sforzo**: S. **File**: `app/stile/componenti.css`, `app/oggi/oggi.css`.

### U10 — Controlli principali nella zona alta, difficili da raggiungere con una mano (media)
- **Schermata**: Oggi, fogli, Costruttore.
- **Prova**: frecce del giorno a y = 68, ON/OFF a y = 128–166, "Chiudi" dei fogli a y = 123 (in alto a destra), Pranzo/Cena e ON/OFF del Costruttore a y = 72. Su un iPhone di 844 pt la zona comoda del pollice (terzo inferiore) contiene solo la tab bar.
- **Proposta**: swipe orizzontale sul riepilogo per cambiare giorno (le frecce restano); ON/OFF ripetibile accanto alle azioni in basso; nei fogli un pulsante "Fine" in fondo oltre alla X (il tocco sullo sfondo e Esc chiudono già il foglio, verificato).
- **Sforzo**: M. **File**: `app/oggi/schermata.js`, `app/nucleo/ui.js` (`apriFoglio`).

### U11 — Contrasto sotto AA in tema chiaro (media)
- **Schermata**: tutte (controlli selezionati, chip attivi, tab).
- **Prova**: accento #0E7490 su tinta 15% = 3,87:1; ON #4D7C0F su tinta = 3,65:1; chip "Tutte" 4,04:1 (scansione in `risultati.json`). Casella e campi: bordo 1,38:1 (WCAG 1.4.11 richiede 3:1 per i componenti).
- **Proposta**: testo dei selezionati con `#0B617A` (5,05:1) o `--md-testo`; ON `#3F6212` (5,17:1); bordo dei componenti interattivi `#7C8BA0` (3,47:1) tenendo `--md-bordo` per i separatori. Il tema scuro è a posto.
- **Sforzo**: S. **File**: `app/stile/token.css`, `app/stile/componenti.css`.

### U12 — Area di testo di Importa a 14 px: zoom di iOS (media)
- **Schermata**: Importa da Salute.
- **Prova**: `getComputedStyle(textarea).fontSize` = 14px (`.sa__testo`); iOS ingrandisce la pagina al focus se < 16 px (l'import avviene ogni sera).
- **Proposta**: `font-size: 16px` su `.sa__testo`.
- **Sforzo**: S. **File**: `app/salute/salute.css`.

### U13 — Il toast copre il pulsante del foglio (bassa)
- **Schermata**: Chiedi a Claude.
- **Prova**: `light-chiedi-a-claude-2-copiato.png`: "Testo copiato" è sopra "Apri in Claude" (toast ancorato sopra la tab bar, z-index 60 sopra il foglio).
- **Proposta**: nei fogli, cambiare l'etichetta del pulsante in "Copiato ✓" per 2 s invece del toast.
- **Sforzo**: S. **File**: `app/claude/pulsante.js`.

### U14 — Scelta del pranzo/cena senza kcal né proteine, voci con testo incollato (media)
- **Schermata**: Oggi → "Altra…".
- **Prova**: `light-pranzo-con-ricetta-1-foglio.png`: righe "Alici gratinate, patate e cicoriasecondi" (categoria attaccata al nome, spazio mancante); nessun kcal/proteine; elenco alfabetico limitato a 60 voci; nessun filtro per tag o tempo.
- **Proposta**: riga con nome, kcal e P (come nell'elenco Ricette), categoria su seconda riga; ordine per vicinanza all'obiettivo kcal del pasto o "usate di recente"; chip "Veloci" e "Con ciò che ho".
- **Sforzo**: S–M. **File**: `app/oggi/schermata.js` (`foglioRicetta`), `app/oggi/oggi.css`.

### U15 — "Cosa ho in frigo": filtri che si combinano in silenzio (media)
- **Schermata**: Ricette.
- **Prova**: con la ricerca "zucchine" ancora scritta, il filtro frigo dà "Nessuna ricetta con questi ingredienti." senza dire che la ricerca resta attiva (`light-cosa-ho-in-frigo-3-risultati.png`). Il campo di ricerca nel foglio mantiene "tonno" dopo la selezione; nessun conteggio degli alimenti spuntati.
- **Proposta**: all'apertura del filtro frigo azzerare testo e tag (o mostrare "Cerca: zucchine ×" come chip rimovibile); stato vuoto con azioni "Ammetti 1 ingrediente mancante" e "Togli filtri"; svuotare il campo dopo ogni scelta; pulsante "Mostra N ricette".
- **Sforzo**: S–M. **File**: `app/ricette/schermata.js` (`foglioFrigo`, `disegnaRisultati`).

### U16 — Elenco ricette lungo, filtri non fissi, scroll perso al ritorno (media)
- **Schermata**: Ricette.
- **Prova**: 13.414 px e 153 link nel DOM; ricerca e chip occupano 270 px sopra la lista e scorrono via. `goBack` dal dettaglio conserva il testo di ricerca ma non la posizione (scrollY 600 → 0, `risultati.json` `extra.indietroDaDettaglio`).
- **Proposta**: barra di ricerca sticky sotto l'header; chip su una sola riga scorrevole; salvare `scrollY` in `history.state` e ripristinarlo; mostrare 30 ricette con "Mostra altre".
- **Sforzo**: M. **File**: `app/ricette/schermata.js`, `app/ricette/ricette.css`, `app/nucleo/main.js`.

### U17 — "Salva come ricetta" dal Costruttore: nome vuoto (bassa)
- **Schermata**: Costruttore → editor.
- **Prova**: F5: il campo nome è vuoto (`light-costruttore-salva-ricetta-1-editor.png`); gli ingredienti arrivano precompilati (Pasta all'uovo 80 g, Manzo magro 150 g…); 27 cifre digitate per il nome. Dopo il salvataggio si apre il dettaglio con toast (bene).
- **Proposta**: nome proposto "Manzo magro con pasta all'uovo" (B + A), selezionato al focus.
- **Sforzo**: S. **File**: `app/costruttore/schermata.js`, `app/ricette/editor.js`.

### U18 — Spesa: "Genera lista" a due schermate di distanza e giorni tutti OFF (media)
- **Schermata**: Spesa → Seleziona.
- **Prova**: F8: "Genera lista" a y = 1.726; la schermata dei 7 giorni occupa 1.852 px; ogni giorno parte OFF (il tipo del diario non viene letto), quindi +1 tocco per giorno se i giorni sono ON. "Persone" e "Pasti fissi" sono in fondo (`light-extra-spesa-fondo-selezione.png`).
- **Proposta**: scorciatoie in cima: "Prossimi 3 giorni", "Fino a domenica", "Tutta la settimana" che applicano "Giorno intero" con il tipo (ON/OFF) già presente in Oggi; barra fissa in basso "Genera lista (3 giorni, 2 persone)".
- **Sforzo**: M. **File**: `app/spesa/schermata.js`, `app/spesa/spesa.css`.

### U19 — Spesa: condivisione in fondo, "già in dispensa" con icona (i) (bassa)
- **Schermata**: Spesa → Lista.
- **Prova**: "Condividi su WhatsApp" a y = 1.630 (lista da 32 voci); le voci in dispensa usano l'icona `info` (cerchio con "i") invece di una casa.
- **Proposta**: pulsante "Condividi" (icona) anche nell'intestazione della lista; icona "casa" per la dispensa.
- **Sforzo**: S. **File**: `app/spesa/schermata.js`, `app/nucleo/icone.js`.

### U20 — Dispensa: nomi che vanno a capo su tre righe (bassa)
- **Schermata**: Spesa → Dispensa.
- **Prova**: `light-spesa-dispensa-aggiungi-1-dispensa.png`: "Pasta di semola" su 3 righe, "Olio extravergine d'oliva" su 2; i controlli −/campo/+/cestino occupano circa 230 px.
- **Proposta**: nome su una riga sopra, controlli sotto (come U5); passo 50 g per la dispensa.
- **Sforzo**: S. **File**: `app/spesa/schermata.js`, `app/spesa/spesa.css`.

### U21 — Nessun onboarding (media)
- **Schermata**: primo avvio.
- **Prova**: F1: con dati vuoti si apre Oggi con giorno OFF e "2.198 / 2.250–2.350 kcal"; nessun testo spiega OFF/ON, la data di inizio del piano è solo in Impostazioni (non richiesta), nessun accenno a "Aggiungi a Home" né al backup (`light-primo-avvio-oggi.png`).
- **Proposta**: tre passi (max 3 tocchi): cos'è ON/OFF e quale è oggi; data di inizio; "I dati restano su questo iPhone: esporta un backup ogni tanto", con rimando a `docs/iphone.md`.
- **Sforzo**: M. **File**: nuovo `app/onboarding/`, `app/nucleo/main.js`, `app/nucleo/registro.js`.

### U22 — Navigazione: titoli e gesto indietro (bassa)
- **Schermata**: dettaglio ricetta, nuova ricetta.
- **Prova**: `document.title` resta "Ricette · Mazzini Diet" per ogni ricetta; 2 `h1` (header e pagina); il ritorno con `goBack` funziona (rotte hash) ma lo scroll si perde (U16). Il link indietro è in cima (44×44), fuori dalla zona del pollice.
- **Proposta**: titolo = nome ricetta; header "‹ Ricette" nelle sotto-schermate invece di un secondo `h1`.
- **Sforzo**: S. **File**: `app/nucleo/main.js`, `app/ricette/schermata.js`.

### U23 — Struttura per VoiceOver e focus perso (media)
- **Schermata**: Costruttore, Ricette, Spesa, Progressi, Oggi.
- **Prova**: 0 `h2` in Costruttore, Ricette, Spesa, Progressi (Oggi ne ha 7, Impostazioni 6); 2 grafici su 8 senza `aria-label`. Dopo "Mangiato" la schermata viene ricostruita: il focus passa a `BODY` e i `details` aperti si chiudono (`extra.dopoMangiato`: focus BODY, dettagli aperti 1 → 0); per VoiceOver il cursore torna all'inizio.
- **Proposta**: titoli `h2` coerenti; sostituire il `replaceChildren` globale con l'aggiornamento della sola scheda toccata (oppure ripristinare focus e `open`); descrizione numerica dei grafici ("Peso: da 84,2 a 81,5 kg in 4 settimane").
- **Sforzo**: M. **File**: `app/oggi/schermata.js` (`disegna`), `app/progressi/grafico.js`, `app/costruttore/schermata.js`, `app/spesa/schermata.js`.

### U24 — Backup nascosto e senza promemoria (media)
- **Schermata**: Impostazioni.
- **Prova**: "Esporta" a y = 1.290 (due schermate); nessun "ultimo backup" né promemoria; "Componenti (riferimento per chi sviluppa)" e "Versione dell'app: sviluppo" sono visibili all'utente (`light-schermata-impostazioni-intera.png`). In Chromium senza `canShare` l'esportazione scarica un file con toast "Backup scaricato"; il foglio di condivisione di iOS va provato su iPhone.
- **Proposta**: riga "Ultimo backup: 12 novembre" nelle Impostazioni e banner discreto in Oggi dopo 14 giorni senza backup; sezione Backup in cima; "Componenti" nascosto fuori dalla modalità sviluppo.
- **Sforzo**: M. **File**: `app/impostazioni/schermata.js`, `app/oggi/schermata.js`, `app/nucleo/store.js`.

### U25 — "Applica +150 kcal" non mostra il risultato (bassa)
- **Schermata**: Progressi.
- **Prova**: la conferma dice "Aggiungere 150 kcal agli obiettivi giornalieri?"; non mostra obiettivo attuale e nuovo. L'etichetta "Forza: Su/Stabile/Giù" è ambigua e i tre pulsanti sono alti 38 px.
- **Proposta**: "Obiettivo da 2.250–2.350 a 2.400–2.500 kcal. Applicare?"; etichetta "Forza in palestra questa settimana".
- **Sforzo**: S. **File**: `app/progressi/schermata.js`.

### U26 — Chiedi a Claude: nessuna anteprima e nessuna domanda rapida (bassa)
- **Schermata**: foglio ✦.
- **Prova**: F11: 3 tocchi + 45 cifre; il contatore mostra 4.443 / 14.000 caratteri ma non cosa verrà inviato; il foglio è alto 411 px; "Copia testo" a y = 784. L'apertura di `claude://` non è verificabile in Chromium.
- **Proposta**: tre chip ("Cosa mangio stasera?", "Com'è andata la settimana?", "Sostituisci questo pasto") che precompilano la domanda; riga "Include: oggi, ultime 7 misure" espandibile.
- **Sforzo**: S. **File**: `app/claude/pulsante.js`, `app/claude/prompt.js`.

### U27 — Gerarchia dei numeri in Oggi: il dato grande è la proiezione (media)
- **Schermata**: Oggi.
- **Prova**: `light-schermata-oggi.png`: "2.198" a 28 px monospazio, ma è la proiezione del piano, non ciò che si è mangiato; "Mangiato finora: 0 kcal · P 0 g" è a 14 px grigio. Il colore ambra segnala "sotto" anche per 52 kcal di scarto a inizio giornata. Manca "restano N kcal".
- **Proposta**: numero grande = mangiato; sotto "restano 975 · proiezione 2.198"; ambra solo oltre una soglia (±5%).
- **Sforzo**: S–M. **File**: `app/oggi/schermata.js` (`riepilogo`), `app/oggi/oggi.css`.

### U28 — Testi piccoli e Dynamic Type (bassa)
- **Schermata**: tab bar, grafici.
- **Prova**: etichette della tab bar 11 px (`base.css`), assi dei grafici 10,5 px, tabella di Importa 13 px. Il corpo è 16 px fisso: Dynamic Type di iOS non lo ingrandisce.
- **Proposta**: tab 12 px; assi 11 px; base `font: -apple-system-body` con unità `rem`.
- **Sforzo**: M. **File**: `app/stile/base.css`, `app/progressi/progressi.css`.

### U29 — Caricamento: 31 richieste in cascata e scheletro generico (bassa)
- **Schermata**: avvio.
- **Prova**: F1: 31 richieste (moduli ES in cascata) e 307 KB; prima schermata 1,4 s su 4G e 3,0 s su 3G veloce, a freddo; con service worker i ricarichi sono immediati. Il segnaposto è un unico blocco `md-scheletro` da 72 px.
- **Proposta**: `<link rel="modulepreload">` per `main.js`, `ui.js`, `oggi/schermata.js`; scheletro con la forma di Oggi (riepilogo e prime schede).
- **Sforzo**: S. **File**: `app/index.html`, `app/nucleo/main.js`.

## Cosa funziona bene

- Fogli modali: ruolo e nome accessibili, focus su Chiudi, Esc, tocco sullo sfondo, maniglia trascinabile, `overscroll-behavior: contain`.
- Import da Salute: anteprima per giorno, conteggio scartati, messaggio chiaro per JSON interrotto, "Rifare l'import non crea doppioni".
- Azioni distruttive: conferma in due passi per "Cancella tutti i dati", conferma per "Applica" e per l'import del backup.
- Safe area su header, tab bar e fogli; `viewport-fit=cover`; nessuno scorrimento orizzontale in 9 schermate × 2 temi.
- Campi decimali con `inputmode="decimal"` e virgola italiana; numeri monospazio tabulari.
- Grafici con punto più recente evidenziato, nota "Punti: pesate; linea: media settimanale" e `aria-label`.
- Tema scuro senza difetti di contrasto; `prefers-reduced-motion` gestito.

## Le 10 migliorie con miglior rapporto impatto/sforzo

| # | Miglioria | Problemi | Sforzo | Impatto |
|---|---|---|---|---|
| 1 | Togliere il `false` (filtrare i figli falsy) con un controllo nei test | U1 | S | difetto visibile ogni sera |
| 2 | Spostare Suggerimento e sintesi numerica in cima ai Progressi | U3 | S–M | la lettura settimanale passa da 3 scorrimenti a 0 |
| 3 | Alzare a 44 px segmentati, chip, `summary` e spunte; riga della spesa toccabile | U8, U9 | S | uso con una mano, al supermercato |
| 4 | Contrasto: testo selezionato `#0B617A`, ON `#3F6212`, bordi dei componenti `#7C8BA0` | U11 | S | porta il tema chiaro a AA |
| 5 | `font-size: 16px` sull'area di testo di Importa e `enterkeyhint="done"` sui grammi | U12, U5 | S | niente zoom a ogni import |
| 6 | Avvisare o annullare quando ON/OFF o A/B cancellano i grammi; toast "Annulla" per le azioni principali | U6, U7 | S–M | niente più perdite silenziose |
| 7 | "Segna tutto come mangiato" e striscia "Prossimo pasto" in Oggi | U2 | M | da 8 tocchi a 1–2 |
| 8 | Foglio "Modifica grammi": cestino sulla stessa riga, "Salva" fisso, passo adattivo | U5 | M | flusso quotidiano, da 12 tocchi a 3 |
| 9 | Barra fissa del Costruttore con kcal/proteine e "Usa a pranzo"; −/+ a 44 px | U4 | M | l'effetto delle modifiche è sempre visibile |
| 10 | Scorciatoie di Spesa ("Prossimi 3 giorni") con barra "Genera lista" fissa; condivisione in testata | U18, U19 | M | da 8 a 5 tocchi, senza scorrere |

Non in classifica ma di valore: onboarding con promemoria backup (U21, U24) e ripristino dello scroll nelle Ricette (U16).
