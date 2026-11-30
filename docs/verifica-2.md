# Verifica indipendente della fase "migliorie" (U1–U29, F1–F26)

Data: 2026-11-30 · branch `verifica-migliorie` (da `origin/claude/peaceful-albattani-21wg97`, commit `e79668e`) · verificatore indipendente (non ha scritto il codice dell'app).
Fonti: `docs/analisi/ux.md`, `docs/analisi/funzioni.md`, `docs/analisi/piano-lavori.md`, `SPEC.md`, `docs/piano-sorgente.md`.

## Esito complessivo

**Fase quasi completa, da correggere prima del rilascio su 5 punti importanti; nessun problema bloccante.**

- Voci: **46 realizzate, 9 parziali, 0 mancanti** su 55 (tabella sotto). Le parziali sono U9, U10, U22, U23, U28, F12, F15, F18, F24.
- Regressioni: nessuna. Tutti i comandi escono con 0, i casi C1–C11 sono invariati (fixture e test identici a prima della fase), un backup e i dati della versione precedente (schema 1) passano allo schema 2 senza perdere nulla.
- Browser (Chromium, iPhone 390×844, chiaro e scuro): nessun errore di console, nessuna richiesta fallita, nessun testo "false", "undefined" o "NaN", nessuno scorrimento orizzontale, nessun contenuto coperto dalle barre fisse. 11 flussi su 13 raggiungono i tocchi promessi (tabella sotto).
- Coerenza numerica: nei casi normali Oggi, Spesa, riassunto Claude e Progressi danno gli stessi grammi e totali. Quattro casi divergono: i giorni passati dopo "Applica" (W1), il mantenimento (W2), il giorno pizza nella Spesa (W3) e lo scarico della dispensa (W4).
- Problemi: **0 bloccanti, 5 importanti (W1–W5), 16 minori (W6–W21)**.

Il codice dell'app non è stato toccato. Ho aggiunto `tests/integrazione/verifica-migliorie.test.js` (15 test: 7 superati, 8 `todo` per W1, W2, W3, W4 e W14) e lo script del browser `tests/integrazione/browser/verifica-migliorie.cjs`.

---

## Esito dei comandi

| Comando | Esito |
|---|---|
| `npm test` (prima dei test della verifica) | 0 · 420 test, 420 superati, 0 todo |
| `npm test` (con `tests/integrazione/verifica-migliorie.test.js`) | 0 · 435 test: 427 superati, 0 falliti, 8 `todo` (W1, W2 ×2, W3 ×3, W4, W14) |
| `node tools/controlla-alimenti.mjs` | 0 · "OK (164 alimenti, 150 ricette citate controllate)" |
| `node tools/controlla-ricette.mjs --rigoroso app/dati/ricette/{primi,legumi,secondi,veloci}.json` | 0 · 120 ricette, nessun errore strutturale |
| `node tools/genera-precache.mjs --check` | 0 · "app/sw.js è aggiornato." |
| `node tests/fixtures/calcola-attesi.mjs --check` | 0 · "attesi.json aggiornato" |
| Casi C1–C11 | invariati: `git diff 56e2bab HEAD -- tests/fixtures app/dati` è vuoto; i file di test che li contengono hanno solo righe aggiunte, nessuna tolta |
| Migrazione schema 1 → 2 | nessuna perdita: test "migrazione: un backup della versione precedente…" e "…i dati di localStorage della versione precedente…" (il formato del backup è quello di `app/nucleo/store.js` al commit `56e2bab`) |
| `tests/integrazione/browser/schermate.cjs` | PASSA |
| `tests/integrazione/browser/backup.cjs` | PASSA (6/6) |
| `tests/integrazione/browser/resa.cjs` | PASSA |
| `tests/oggi/browser/resa-c.cjs` | PASSA (30/30) |
| `tests/progressi/browser/resa-e.cjs` | PASSA (54/54) |
| `tests/spesa/browser/spesa.cjs` | PASSA (19/19) |
| `tests/impostazioni/browser/fondamenta.cjs` | **instabile**: 1 run su 2 fallisce "alimenti miei" (2 toast "Annulla" insieme) → W17 |
| `tests/integrazione/browser/analisi-ux.cjs` | **obsoleto**: tutti i flussi falliscono perché i dati di prova non chiudono il benvenuto → W17 |
| `tests/integrazione/browser/verifica-migliorie.cjs` (nuovo) | 0 · flussi e controlli qui sotto; segnala W5 e i bersagli di W8 |

Server per le prove: `python3 -m http.server 8040` dalla radice (porta diversa da 8000). Screenshot in `/tmp/claude-0/-home-user-MAZZINI-DIET/78ce7ad4-8596-5f85-bb30-b4e58e5377e6/scratchpad/verifica-migliorie/` (fuori dal repository).

---

## Le 55 voci

R = realizzata, P = parziale, M = mancante. "Prova" indica file e riga, test o misura.

| Voce | Esito | Prova | Note |
|---|---|---|---|
| U1 testo "false" | R | `app/salute/schermata-importa.js:153` (`.filter(Boolean)`); resa-e "U1 Importa senza false"; verifica-migliorie: 0 parole sospette in 23 schermate × 2 temi, filtro frigo compreso | |
| U2 segnare la giornata | R | `app/oggi/schermata.js:114-125` (Prossimo pasto), `:153-155` (Segna tutto), `:215-221` (pasti mangiati compatti); misura: 2 tocchi (ON + Segna tutto) | 1 scorrimento se "Da fare oggi" ha voci; Oggi è più alta di prima → W10 |
| U3 Progressi: suggerimento in cima | R | `app/progressi/schermata.js:208-222`; suggerimento a y = 276–586 (0 scorrimenti); tabelle in `<details>` | due "kg/sett." diversi → W11 |
| U4 Costruttore | R | barra fissa `cos-barra` (`app/costruttore/schermata.js:193-197`), −/+ 44 px (screenshot `dark-costruttore.png`) | |
| U5 foglio "Modifica grammi" | R | `app/oggi/fogli.js:23-67`, `app/oggi/campo-porzione.js` (passo adattivo, ripetizione, `enterkeyhint`); "Salva" visibile senza scorrere con 5 ingredienti | |
| U6 ON/OFF cancella i grammi | R | `app/oggi/schermata.js:59-69` (`vociPerse` + conferma); resa-c "U6 conferma" | non vale fuori da Oggi → W6 |
| U7 toast con Annulla | R | `app/nucleo/annulla.js`; `app/oggi/schermata.js:52-56`; misura F3b: 1 tocco | Ricette e Costruttore senza Annulla → W6 |
| U8 spunte della spesa | R | `app/spesa/schermata.js:238-255`; spesa.cjs "U8" (riga 56 px, casella ≥ 3:1) | |
| U9 bersagli < 44 px | P | segmentati, chip, spunta: ok | `summary` "N alimenti" 40 px, "Torna a oggi" 32 px, nomi dei giorni in Settimana 32 px → W8 |
| U10 controlli nella zona alta | P | pulsante "Fine" nei fogli (`app/nucleo/ui.js:139-144`) | niente swipe per cambiare giorno, ON/OFF solo in alto → W15 |
| U11 contrasto | R | `app/stile/token.css:9,13,14`; calcolato: selezionato 5,27–5,67:1, ON 5,41–5,82:1, bordo forte 3,2–3,47:1 | |
| U12 textarea 16 px | R | resa-e "U12 16px" | |
| U13 toast sopra il foglio | R | `app/claude/pulsante.js:124-131` ("Copiato ✓"); misura F11 | |
| U14 scelta della ricetta | R | `app/oggi/fogli.js:70-130` (kcal e P, categoria su seconda riga, ordine per vicinanza, chip Veloci / Con ciò che ho) | |
| U15 filtri frigo | R | `app/ricette/schermata.js:157-206` ("Togli filtri", "Anche con 1 mancante", "Mostra N ricette", campo svuotato) | |
| U16 elenco ricette | R | `ric-fisso` sticky, 30 per volta, scroll ripristinato (misura: 900 → 900 px dopo dettaglio e indietro) | |
| U17 nome da Costruttore | R | `app/costruttore/regole.js` `nomePredefinito`; misura F5: nome "Petto di pollo con pasta di semola", 0 cifre | |
| U18 Spesa: Genera lista | R | `app/spesa/selezione.js`, barra fissa; misura F8: 3 tocchi, 0 scorrimenti | |
| U19 condividi in testata, icona casa | R | `app/spesa/schermata.js:280-284`, `app/spesa/icone.js` | |
| U20 dispensa su due righe | R | spesa.cjs "F13b + U20" | |
| U21 benvenuto | R | `app/onboarding/schermata.js`; misura F1: 3 tocchi | |
| U22 titoli e indietro | P | un solo `h1` per schermata; `impostaTitolo`/`impostaIndietro` in `app/nucleo/main.js:145-156` | il dettaglio ricetta resta "Ricette · Mazzini Diet" e non ha "‹ Ricette" → W7 |
| U23 VoiceOver e focus | P | `ui.rinfresca` conserva focus e `details` (misura: dopo "Mangiato" details aperti 1 → 1) | 0 `h2` in Costruttore, Ricette, Spesa, Progressi; grafici senza descrizione numerica → W9 |
| U24 backup in vista | R | `app/impostazioni/schermata.js:80-90` (Backup in cima, "Ultimo backup"), Componenti solo in sviluppo; card "Da fare oggi" | |
| U25 Applica mostra il risultato | R | `app/progressi/schermata.js:133-153`; resa-e "U25" | anteprima delle porzioni → W13 |
| U26 domande rapide e anteprima | R | `app/claude/pulsante.js:200-215`, riga "Include:" | |
| U27 gerarchia dei numeri | R | `app/oggi/schermata.js:127-147` (mangiato grande, "restano", ambra oltre ±5 % con `statoKcalConSoglia`) | |
| U28 testi piccoli, Dynamic Type | P | `app/stile/base.css:5` (`-apple-system-body`), tab 12 px | assi dei grafici 10,5 px; molti testi in px fissi → W16 |
| U29 caricamento | R | `app/index.html:22-28` (modulepreload), scheletro con la forma di Oggi (`app/nucleo/main.js:43-48`) | |
| F1 frequenze settimanali | R | `app/nutrizione/settimana.js`; riga in Oggi, foglio con avvisi (seconda pizza, limiti, spritz, dolci veri), badge nel selettore | |
| F2 chiudi il divario | R | `app/nutrizione/suggerimenti.js`; card in Oggi | |
| F3 cena ON scalata | R | `app/nutrizione/cena-on.js`, opzione nel foglio Frequenze (`app/oggi/fogli.js:258-260`) con effetto misurato | |
| F4 qualità del piatto | R | `app/nutrizione/qualita.js`; punto colorato e testo nel dettaglio | |
| F5 piano della settimana | R | `app/piano/schermata.js`, `app/piano/settimana.js`; resa-c "F5" | il dolce non si pianifica (accettabile) |
| F6 giorni ON abituali | R | `app/piano/settimana.js:9-17`, chip in Settimana, nota "ON di default" in Oggi | |
| F7 ON dall'allenamento | R | chiave `allenamenti`; resa-e "F7"; "Segna ON?" in Da fare oggi (`app/oggi/schermata.js:311-329`) | Calendario rinviato (accettabile) |
| F8 preferiti e ultimi usati | R | `app/ricette/preferiti.js`; foglio extra con scorciatoie | |
| F9 copia giorno | R | `app/oggi/diario.js:182-196`, foglio "Copia da…" con conferma | |
| F10 fuori casa | R | `app/nutrizione/fuoricasa.js`, voci dirette in `calcolo.js:20-22`; resa-c "F10" | |
| F11 alimenti utente e codice a barre | R | `app/nucleo/alimenti-utente.js`, `app/impostazioni/alimenti.js`; fondamenta "codice a barre" | senza fotocamera (limite di Safari, accettato) |
| F12 fattore porzione | P | `app/spesa/genera.js:17-23`; spesa.cjs "F12" | "Cucina per due" nelle ricette non fatto (già noto) → W19 |
| F13 spesa dalla settimana, scarico, corsie, ricorrenti | R | `app/spesa/selezione.js:187-191`, `dispensa.js`, `ordinaReparti`, ricorrenti | grammi dello scarico diversi da Oggi → W4; pizza → W3 |
| F14 storico spese | R | `app/spesa/storico.js`; spesa.cjs "F13d + F14" | prezzo per voce non previsto (solo totale scontrino) |
| F15 acqua | P | `app/oggi/acqua.js`, card in Oggi | non entra nel prompt di Claude → W14 |
| F16 statistiche e aderenza | R | `app/progressi/statistiche.js`, scheda "Alimentazione e aderenza", `conAderenza` | |
| F17 Claude più ricco | R | `app/claude/dati.js` (modalità), `app/claude/ricetta.js` (import validato); resa-e "F17" | |
| F18 promemoria | P | `app/oggi/promemoria.js`, card "Da fare oggi" | notifiche push sostituite dalla card (accettato); file `.ics` non fatto → W20 |
| F19 pacchetto settimana | R | `app/spesa/condivisione.js`; spesa.cjs "F19"; test privacy | |
| F20 mantenimento | R | `app/salute/mantenimento.js`, scheda in Progressi, promemoria, giorni di controllo | alza solo l'obiettivo: incoerente con F24 → W2 |
| F21 backup ricorrente | R | `app/nucleo/backup.js`, "Ultimo backup", promemoria a 14 giorni, nome file, copia negli appunti, anteprima import | contatore di 100 modifiche non fatto (accettabile) |
| F22 resilienza dei dati | R | `app/nucleo/store.js:47-66` (valore corrotto messo da parte), `app/nucleo/sicurezza.js` (sentinella, copia IndexedDB, spazio); fondamenta "valore corrotto", "cancellazione" | appunti non svuotati dopo l'import → W18 |
| F23 schema e migrazioni | R | `app/nucleo/migrazioni.js`, `store.esamina/importa`; test di migrazione della verifica | |
| F24 aggiustamento sulle porzioni | P | `app/nutrizione/aggiustamento-porzioni.js`, usata da Oggi e Spesa | riscrive i giorni passati (W1), giorno pizza nella Spesa (W3), nessuna anteprima dell'effetto (W13) |
| F25 aggiornamenti ed errori | R | registro errori, "Forza aggiornamento", schermata di errore di avvio (`app/nucleo/main.js:280-303`) | |
| F26 test e prestazioni | R | `tests/prestazioni/` (12 mesi), `npm run test:browser` | script del browser non tutti affidabili → W17 |

Totale: U 24 R + 5 P; F 22 R + 4 P; 0 M.

---

## Coerenza numerica

Tutti i numeri qui sotto sono calcolati dal codice dell'app con il catalogo reale (script `coerenza.mjs` nello scratchpad e i test di `tests/integrazione/verifica-migliorie.test.js`). Giorno: lunedì 30/11/2026, ON, pranzo e cena A dal piano della settimana, una persona. "Spesa" = selezione "Dalla settimana" (`pastiDaSettimana`) passata a `generaSpesa` con le opzioni che legge la schermata Spesa.

| Scenario | Obiettivo kcal | Proiezione di Oggi | Spesa = Oggi? |
|---|---|---|---|
| base | 2.550–2.650 | 2.442 | sì |
| aggiustamento +150 | 2.700–2.800 | 2.585 | sì |
| +150 e cena ON scalata | 2.700–2.800 | 2.605 | sì |
| pizza (OFF) | 2.250–2.350 | 2.264 | sì |
| pizza (ON), nessun aggiustamento | 2.550–2.650 | 2.405 | **no**: pane integrale Oggi 82 g, Spesa 112 g (W3) |
| pizza (ON), +150 | 2.700–2.800 | 2.405 | **no**: 82 g contro 145 g (W3) |
| pizza (ON), −150 | 2.400–2.500 | 2.405 | **no**: 82 g contro 80 g (W3) |
| mantenimento +300 | 2.850–2.950 | 2.442 (408 kcal sotto il minimo) | sì, ma nessuno dei due alza le porzioni (W2) |
| aggiustamento +300 (stesso numero) | 2.850–2.950 | 2.746 | sì |
| tipo ON scelto da Ricette (solo nel diario), piano OFF | 2.550–2.650 | 2.442 | **no**: pasta 95 contro 70 g, pane 30 contro 0 g (W5) |
| pranzo B scelto da Ricette, piano A | — | 2.527 | **no**: lista di un altro pranzo (W5) |

Riassunto Claude e Progressi: con le stesse chiavi dello store danno gli stessi totali di Oggi (test "coerenza: giorno ON dal piano…" e `tests/claude/allineamento.test.js`). Fanno eccezione i giorni passati dopo un "Applica": un giorno di 7 giorni prima, tutto mangiato, passa da 2.198 a 2.342 kcal senza che nulla sia cambiato nel diario (W1). Lo scarico della dispensa usa invece una vista senza opzioni: tipo, scelte del piano e porzioni sono diversi da Oggi (W4).

### Mantenimento (+300 kcal): coerenza con F20 e F24

Oggi il mantenimento entra in `vistaGiorno` come `kcalObiettivoExtra` (`app/oggi/opzioni.js:11`, `app/oggi/diario.js:62`) e alza solo l'intervallo obiettivo. L'aggiustamento di Progressi entra come `aggiustamentoKcal` e alza anche le porzioni di pranzo e cena (`app/oggi/diario.js:43-46`). Così, nello stesso giorno ON:

- con +300 di mantenimento Oggi mostra 2.442 kcal su 2.850–2.950 ("sotto" di 408 kcal); la card "Chiudi il divario" propone frutta e fino a 150 g di pane; la Spesa non compra niente in più;
- con +300 di aggiustamento le porzioni crescono e la proiezione arriva a 2.746 kcal.

È fedele alla lettera di F20 ("somma +300 kcal all'obiettivo, come `aggiustamentoKcal`"), ma non a F24. F24 è nata proprio per eliminare il caso "l'app dice mangia di più senza dire cosa", e il piano (§7) intende il mantenimento come cibo in più, non come un numero. Due meccanismi che spostano lo stesso obiettivo devono tradursi nello stesso modo in grammi, nella spesa e nei totali.

**Soluzione proposta (W2).** Le kcal del mantenimento si comportano come l'aggiustamento, ma solo nei giorni del periodo. Entrano quindi nelle porzioni di Oggi, nel riassunto Claude e in Progressi (tutti passano da `opzioniVista`, con la data del giorno), nella Spesa (per data) e nello scarico (W4). Il tetto di `porzioniAggiustate` (fattore 0,6–1,6) resta: quello che non entra nelle porzioni lo segnala già "Chiudi il divario". I dettagli sono in W2.

---

## Resa e usabilità (Chromium, iPhone 390×844, chiaro e scuro)

Script: `MD_PORTA=8040 node tests/integrazione/browser/verifica-migliorie.cjs <cartella-screenshot> <risultati.json>`. Dati inventati: 4 settimane di diario e misure, dispensa di 3 alimenti, 2 persone, un allenamento ieri, piano iniziato da 10 settimane. Ogni flusso parte da una pagina ricaricata e in cima. "scr." = scorrimenti per raggiungere il bersaglio; il tocco sul campo conta come tocco, le cifre a parte. I due temi danno gli stessi valori.

| # | Flusso | Prima (ux.md) | Promesso | Misurato ora | Esito |
|---|---|---|---|---|---|
| F1 | Primo avvio | 0, nessuna introduzione | 3 | 3 tocchi (Avanti, Avanti, Inizia) → Oggi | ok |
| F2 | Segnare la giornata | 8 + 3 scr. | 1–2 | 2 tocchi (ON, Segna tutto) + 1 scr. | quasi: lo scorrimento serve quando "Da fare oggi" ha voci (W10) |
| F2b | Solo la cena | 1 + 1 scr. | 1, 0 scr. | 1 + 1 scr. (0 se la cena è il "Prossimo pasto") | come prima, accettabile |
| F3 | Grammi 70 → 130 | 3 + 3 cifre + 2 scr. | 2 + 3 cifre | 3 tocchi + 3 cifre + 1 scr.; "Salva" visibile senza scorrere | ok (il terzo tocco è il campo) |
| F3b | Annullare | 2 + 1 scr. | 1 | 1 (Annulla nel toast) | ok |
| F4 | Pranzo con ricetta | 3 + 8 cifre + 1 scr. | 2 | 2 + 1 scr. | ok |
| F5 | Costruttore → ricetta | 8 + 27 cifre + 2 scr. | 3 + 0 cifre | 2 tocchi, 0 cifre, 2 scr. | ok |
| F6 | Ricerca "zucchine" | 2 + 8 cifre | 2 | 1 + 8 cifre (25 risultati) | ok |
| F7 | Cosa ho in frigo | 7 + 17 cifre + 1 scr. | 3 | 3 (con "anche con 1 mancante"; 2 senza) | ok |
| F8 | Spesa 3 giorni, 2 persone, condividi | 8 + 3 scr. | 5 | 3 tocchi, 0 scr. (33 voci) | ok |
| F8b | Dispensa: aggiungi | 4 + 4 cifre + 1 scr. | 3 | 4 + 4 cifre, 0 scr. | invariato (non era una voce U) |
| F9 | Import da Salute | 2 | 2 | 2 | ok |
| F10 | Leggere il suggerimento | 0 + ~3 scr. | 0, 0 scr. | 0, 0 scr. (y = 276–586) | ok |
| F11 | Chiedi a Claude | 3 + 45 cifre | 2 | 3 (apri, domanda rapida, Copia testo), 0 cifre, "Copiato ✓" | ok |
| F12 | Backup | 1 + 1 scr. | 1 | 1 da Impostazioni (+1 per aprirle), 0 scr., file `mazzini-diet-AAAA-MM-GG.json` | ok |

Controlli su 23 viste per tema (Oggi, Settimana, Costruttore, Ricette, dettaglio, nuova, le 5 schede di Spesa, Progressi, Impostazioni, Importa, Oggi di ieri, benvenuto, filtro frigo e i 7 fogli di Oggi):

- **Errori di console e richieste fallite: 0.** **Testo "false", "undefined", "NaN", "null", "Infinity": 0.** **Scorrimento orizzontale: 0.** **Campi sotto 16 px: 0.**
- **Barre fisse** ("Genera lista", barra del Costruttore): a fine pagina nessun controllo resta coperto.
- **Bersagli sotto 44 px:** `summary` "N alimenti" in Oggi 324×40, "Torna a oggi" 102×32, i nomi dei giorni in Settimana 104–135×32 (W8). Le caselle `.md-spunta` da 28 px hanno un'area di tocco di 44 px (`::after`, `componenti.css:117`) e quindi passano.
- **Altezza di Oggi** con i dati di prova: 3.751 px, contro 2.506 px prima. Si aggiungono le card Prossimo pasto, Da fare oggi, Settimana, Chiudi il divario e Acqua. Dopo "Segna tutto" scende a 2.057 px (W10).

---

## Privacy e sicurezza

- **Repository**: nessun dato corporeo reale. Fixture e documenti di analisi usano dati inventati e il backup non è versionato (`git ls-files` non ha file `mazzini-diet-*.json`). Restano il nome predefinito "Daniele" in `PROFILO_PREDEFINITO` (`app/impostazioni/schermata.js:9`, `app/claude/pulsante.js:9`) e in `PERSONE_PREDEFINITE` (`app/spesa/genera.js:9`), come già annotato in funzioni.md §6 (W18).
- **Link di condivisione della spesa** (`#/spesa/importa/<codice>`): il pacchetto si costruisce a elenco chiuso (`app/spesa/condivisione.js:54-68`). Contiene solo persone (nome e porzione), selezione dei pasti, voci a mano, ricorrenti e piano della settimana (ricette e ON/OFF dei giorni futuri). Mai misure, diario, profilo, allenamenti o acqua: lo prova il test "privacy: il pacchetto e il link…", che passa chiavi personali per errore e controlla che non entrino. Il codice è compresso e non contiene testo in chiaro. Contiene però i nomi delle persone e i giorni ON pianificati, cosa accettabile per l'uso con il papà.
- **CSP** (`app/index.html:14`): `default-src 'self'; script-src 'self'`, stili `'self' 'unsafe-inline'` (servono per gli attributi `style` creati da `h()`), `connect-src 'self' https://world.openfoodfacts.org`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`. Nessuno `script` inline, nessun `eval`. `innerHTML` compare solo con SVG statici (`ui.js:41`, `spesa/icone.js:11`). Nessuna violazione di CSP nella console. Il `index.html` di radice non ha CSP ma serve solo da reindirizzamento.
- **Import da testo esterno**: la ricetta da Claude è validata su id del catalogo, ruoli, grammi, tag, categoria, cucina e frasi (`app/claude/ricetta.js:43-105`; test "sicurezza: una ricetta da Claude…"). Il pacchetto spesa ignora i campi ignoti, filtra gli id e forza i tipi (test "sicurezza: un pacchetto manomesso…"). Il backup è validato per sezione (`migrazioni.js:57-103`). Fanno eccezione i singoli alimenti utente, che accettano valori negativi o `unita.grammi` 0 (W21).
- **Open Food Facts**: la richiesta parte solo su tocco e contiene solo il codice EAN e l'elenco dei campi (`alimenti-utente.js:157-158`).
- **Appunti**: dopo "Incolla dagli appunti" il JSON di Salute (peso, sonno…) resta negli appunti (W18).

---

## Problemi aperti

Ordine di gravità: bloccante (nessuno), importante (W1–W5), minore (W6–W21). Per ogni problema: dove, come riprodurlo, cosa ci si aspetta, la correzione e il test che la verifica. Dopo ogni correzione: `npm test` verde e togliere il `{ todo: 'W<n>' }` dal test corrispondente in `tests/integrazione/verifica-migliorie.test.js`.

### W1 — "Applica" riscrive grammi e kcal dei giorni passati (importante)
- **Dove**: `app/oggi/opzioni.js:10` (usa sempre l'`aggiustamentoKcal` attuale per qualunque data), `app/oggi/diario.js:43-46` (lo applica alle porzioni), e di conseguenza Oggi sui giorni passati, `app/progressi/statistiche.js` (medie, giorni nell'intervallo, stima del fabbisogno), il riassunto Claude "settimana" e lo scarico della dispensa. `app/impostazioni/schermata.js:122` ("Azzera" non lascia traccia nello storico).
- **Riproduzione**: diario con un giorno di 7 giorni fa tutto "mangiato", senza voci modificate. In Progressi tocca "Applica +150 kcal". Riapri quel giorno in Oggi: le porzioni di pranzo e cena sono cresciute e il totale passa da 2.198 a 2.342 kcal. Lo stesso succede a chi aggiorna l'app con un aggiustamento già attivo: tutti i giorni passati cambiano. funzioni.md (F24, Rischi) chiedeva il contrario: "applicare solo da oggi in avanti".
- **Atteso**: un giorno passato mostra le porzioni e l'obiettivo validi in quel giorno. L'aggiustamento vale dal giorno di "Applica" in poi.
- **Correzione**:
  1. In `app/oggi/opzioni.js` aggiungi ed esporta `aggiustamentoAl(imp, quando)`, che restituisce `(Number(imp.aggiustamentoKcal) || 0)` meno la somma di `Number(s.deltaKcal) || 0` per ogni `s` di `imp.storicoAggiustamenti` (se è un array) con `s.data > quando`. In `opzioniVista` usa `aggiustamentoKcal: aggiustamentoAl(imp, quando)`.
  2. In `app/impostazioni/schermata.js:122` "Azzera" scrive anche `storicoAggiustamenti: [...storico, { data: oggiISO(), codice: 'azzera', deltaKcal: -imp.aggiustamentoKcal }]`.
  3. In `app/salute/aggiustamento.js` (`effettoAggiustamento`) e in Progressi non cambia nulla: lì serve il valore di oggi.
  4. Facoltativo, per chi aveva già un aggiustamento prima di F24: in `app/nucleo/main.js`, dopo le migrazioni, se `imp.aggiustamentoKcal !== 0` e manca `imp.porzioniAggiustateDal`, scrivi `porzioniAggiustateDal = oggiISO()`. In `opzioniVista` usa poi `aggiustaPorzioni: !imp.porzioniAggiustateDal || quando >= imp.porzioniAggiustateDal`.
- **Test**: "W1: Applica +150 kcal oggi non cambia…" (todo) deve passare; "W1 (guardia)" e `tests/claude/allineamento.test.js` restano verdi.

### W2 — Il mantenimento alza l'obiettivo ma non le porzioni (importante)
- **Dove**: `app/oggi/diario.js:43` (porzioni solo con `aggiustamentoKcal`) e `:62` (obiettivo con `+ kcalObiettivoExtra`), `app/oggi/opzioni.js:11`, `app/spesa/genera.js:45,61`, `app/spesa/schermata.js:191`, testi in `app/oggi/schermata.js:146` e `app/progressi/schermata.js:288`.
- **Riproduzione**: Progressi → Mantenimento → "1 settimana". In Oggi, lunedì ON A/A: "2.442 / 2.850–2.950 kcal (sotto)", "Mancano circa 408 kcal". Le porzioni non cambiano e la Spesa nemmeno. Con un aggiustamento di +300 la proiezione sarebbe 2.746.
- **Atteso**: nei giorni del mantenimento le porzioni di pranzo e cena crescono come con un aggiustamento dello stesso valore (vedi "Coerenza numerica"), in Oggi, Claude, Progressi, Spesa e scarico.
- **Correzione**:
  1. `vistaGiorno` riceve un'opzione nuova `kcalPorzioniExtra = 0`. Alla riga 43 diventa `ripartisciKcalExtra(aggiustamentoKcal + kcalPorzioniExtra)`. L'obiettivo resta `aggiustamentoKcal + kcalObiettivoExtra`, per compatibilità.
  2. `opzioniVista` (`app/oggi/opzioni.js`) imposta `kcalPorzioniExtra: kcalMantenimento(m, quando)` accanto a `kcalObiettivoExtra`.
  3. `generaSpesa` accetta `kcalExtra = {}`, mappa `giorno → kcal` (es. `{ lun: 300 }`). Per ogni pasto usa `ripartisciKcalExtra((Number(aggiustamentoKcal) || 0) + (Number(kcalExtra[sel.giorno]) || 0))`: la riga 61 si sposta dentro il ciclo.
  4. In `app/spesa/schermata.js` (`richiestaCorrente`) calcola `kcalExtra`: per ogni data di `dateScorciatoia(ctx.oggiISO(), 'settimana')`, `kcalExtra[giornoSettimana(d)] = kcalMantenimento(store.leggi('mantenimento', null), d)`.
  5. Testi: "Mantenimento: +300 kcal, porzioni di pranzo e cena adeguate." (Oggi) e "…+300 kcal sull'obiettivo e sulle porzioni." (Progressi).
- **Test**: i due "W2: …" (todo) devono passare.

### W3 — Giorno pizza: la Spesa compra pane in più e applica l'aggiustamento (importante)
- **Dove**: `app/spesa/genera.js:62-73`: `vociPasto(..., { tipo, pasto, cenaON })` senza `senzaPaneON`, e `porzioniAggiustate` applicata anche ai pasti del giorno pizza. In Oggi (`app/oggi/diario.js:41-43`, `app/nutrizione/giornata.js:36`) la pizza toglie il pane ON e non riceve aggiustamento. Il caso è nuovo con F13a: `pastiPianificati` (`app/piano/settimana.js:43`) mette in Spesa le ricette `menu-pizza-pranzo` e `menu-pizza-cena`.
- **Riproduzione**: Settimana → lunedì ON con "Pizza" → Spesa → "Dalla settimana" → Genera lista. Pane integrale: 112 g contro gli 82 g di Oggi (145 g con +150 kcal, 80 g con −150).
- **Atteso**: per il giorno pizza la Spesa compra esattamente i grammi di Oggi.
- **Correzione**: in `generaSpesa`, prima del ciclo: `const cenaPizza = catalogo.menu?.pizza?.cena; const giorniPizza = new Set(pasti.filter((s) => s.pasto === 'cena' && s.ricettaId === cenaPizza).map((s) => s.giorno));`. Nel ciclo: `const pizza = giorniPizza.has(sel.giorno);`, poi `vociPasto(catalogo, sel.ricettaId, { tipo, pasto: sel.pasto, cenaON, senzaPaneON: pizza })` e `const extra = pizza ? 0 : (extraGiorno[sel.pasto] ?? 0);`. Corretto anche il testo di Oggi (`schermata.js:147`): nel giorno pizza la nota "porzioni di pranzo e cena adeguate" non va mostrata.
- **Test**: i tre "W3: giorno ON con pizza dal piano…" (todo) devono passare; `tests/spesa/coerenza-oggi.test.js` e C4/C5/C5b restano verdi.

### W4 — "Scarica quanto ho mangiato" toglie dalla dispensa grammi diversi da quelli di Oggi (importante)
- **Dove**: `app/spesa/dispensa.js:26-31`, dove `vistaGiorno(catalogo, diario, d)` è chiamata senza opzioni, e `app/spesa/schermata.js:421`.
- **Riproduzione**: giorni ON abituali impostati, un giorno con pranzo B dal piano della settimana e +150 kcal, tutto "mangiato". In Spesa → Dispensa → scarico: si scaricano gli ingredienti del pranzo A in versione OFF senza aggiustamento (pasta 70 g, lenticchie 200 g) invece di quelli mangiati (riso 115 g, ceci 200 g…).
- **Atteso**: lo scarico usa la stessa vista di Oggi per ogni data.
- **Correzione**: `consumiDaDiario(catalogo, diario, dal, al, opzioni = null)` con `const op = typeof opzioni === 'function' ? opzioni(d) : (opzioni ?? {}); v = vistaGiorno(catalogo, diario, d, op);`. In `schermata.js:421` passa `(d) => opzioniVista(store, d)`, importata da `../oggi/opzioni.js`.
- **Test**: "W4: Scarica quanto ho mangiato usa gli stessi grammi di Oggi…" (todo) deve passare; `tests/spesa/dispensa.test.js` resta verde.

### W5 — Ricette "Usa oggi a pranzo/cena" ignora la pizza e il tipo pianificati e non aggiorna il piano (importante)
- **Dove**: `app/ricette/schermata.js:288-305` (`usaOggi`): legge `giorno.pizza` e `giorno.tipo` solo dal diario e scrive `diario.scelte` senza aggiornare `pianoSettimana`.
- **Riproduzione**:
  1. Settimana → oggi con "Pizza". Ricette → "Pasta zucchine e gamberi" → "Usa oggi a pranzo". Oggi mostra ancora "Pranzo leggero (giorno pizza)" senza modifiche: la scelta va persa (prova nel browser: `verifica-migliorie.cjs`, problema "W5").
  2. Con un giorno ON da giorni abituali o dal piano e la pizza nel diario, il ramo pizza calcola le voci con `tipo: 'OFF'`.
  3. Dopo "Usa oggi a pranzo" (senza pizza), Spesa → "Dalla settimana" compra il pranzo vecchio del piano.
- **Atteso**: lo stesso comportamento di "Altra…" in Oggi, cioè la scelta si vede in Oggi, il piano della settimana si allinea, si chiede conferma se si perdono grammi modificati e c'è il toast "Annulla".
- **Correzione**: in `usaOggi`:
  1. Calcola `const prima = vistaGiorno(cat, diario, oggi, opzioniVista(ctx.store, oggi))` e usa `prima.pizza` e `prima.tipo` al posto di `giorno.pizza` e `giorno.tipo`. Per il ramo pizza: `vociPasto(cat, id, { tipo: prima.tipo, pasto: 'pranzo' })`.
  2. Costruisci il nuovo diario, `dopo = vistaGiorno(...)`; se `vociPerse(prima, dopo).length` chiedi conferma.
  3. Scrivi con `ctx.annullabile(['diario', 'pianoSettimana'], () => { store.scrivi('diario', nuovo); store.scrivi('pianoSettimana', conPianoDaVista(store.leggi('pianoSettimana', {}), dopo)); }, messaggio)`.
  4. Nel ramo non pizza con `prima.pizza` vero, la scelta deve togliere la pizza (`{ cena: id, pizza: false }` per la cena; per il pranzo la stessa strada del ramo pizza).
  5. Importa `vistaGiorno`, `vociPerse` da `../oggi/diario.js`, `opzioniVista` da `../oggi/opzioni.js`, `conPianoDaVista` da `../piano/settimana.js`.
- **Test**: `MD_PORTA=8040 node tests/integrazione/browser/verifica-migliorie.cjs` non deve più stampare "PROBLEMA … W5"; `tests/integrazione/browser/resa.cjs` (V5) resta verde.

### W6 — Fuori da Oggi le scelte cancellano i grammi senza conferma e senza "Annulla" (minore)
- **Dove**: `app/costruttore/schermata.js:200-206` ("Usa a pranzo oggi" sovrascrive le voci già modificate del pasto, toast senza Annulla). `app/ricette/schermata.js:295,302`: vedi W5. `app/piano/schermata.js:34-48`: `cambia` azzera i grammi modificati dei giorni con diario senza conferma; il toast con Annulla c'è.
- **Atteso**: come U6 e U7 in Oggi, conferma se `vociPerse(prima, dopo)` non è vuoto e toast con "Annulla".
- **Correzione**: nel Costruttore, prima di scrivere, se il pasto di oggi ha `modificato` chiedi `conferma('Il pranzo di oggi ha grammi modificati: sostituirli con questo piatto?')`; scrivi con `ctx.annullabile(['diario'], …)`. In `piano/schermata.js` `cambia` calcola `vociPerse(v, vistaDi(d, nuovoDiario))` e chiede conferma come `oggi/schermata.js:64-69`.
- **Test**: prova nel browser: modifica i grammi del pranzo, poi Costruttore → "Usa a pranzo oggi" → compare la conferma; dopo, il toast "Annulla" ripristina i grammi.

### W7 — Dettaglio e editor delle ricette: titolo della pagina e "‹ Ricette" mancanti (minore, U22)
- **Dove**: `app/ricette/schermata.js:249` (`montaDettaglio`) e `:380` (`montaEditor`). Non chiamano `ctx.impostaTitolo` né `ctx.impostaIndietro`, che esistono già (`app/nucleo/main.js:145-156`).
- **Riproduzione**: apri una ricetta, `document.title` resta "Ricette · Mazzini Diet" e l'header non ha il ritorno.
- **Correzione**: in `montaDettaglio`, dopo aver trovato `r`: `ctx.impostaTitolo?.(r.nome); ctx.impostaIndietro?.('#/ricette', 'Ricette');`. In `montaEditor`: `ctx.impostaTitolo?.(id ? 'Modifica ricetta' : 'Nuova ricetta'); ctx.impostaIndietro?.(id ? \`#/ricette/${encodeURIComponent(id)}\` : '#/ricette', id ? 'Ricetta' : 'Ricette');`.
- **Test**: nel browser `#/ricette/menu-lun-pranzo-a` → `document.title === 'Pasta e lenticchie · Mazzini Diet'` (il nome della ricetta) e un link `.md-header__indietro` verso `#/ricette`.

### W8 — Bersagli sotto 44 px rimasti (minore, U9)
- **Dove**: `app/oggi/oggi.css:61` (`.oggi-dettaglio summary { min-height: 32px }` sovrascrive i 44 px globali; misurato 324×40), `app/oggi/oggi.css:8` (`.oggi-data__torna` 32 px), `app/piano/piano.css:10` (`.piano__nome` 32 px).
- **Correzione**: `min-height: 44px` in tutte e tre le regole.
- **Test**: `verifica-migliorie.cjs` non deve più elencare "summary", "Torna a oggi" o "piano__nome" tra i bersagli sotto 44 px.

### W9 — Titoli `h2` e descrizione dei grafici per VoiceOver (minore, U23)
- **Dove**: Costruttore, Ricette (elenco), Spesa e Progressi hanno 0 `h2` (misura). Progressi usa `h3` sotto nessun `h2` (`pr-scheda__titolo`), Spesa usa `h3` per i reparti. I grafici hanno `aria-label` generici ("Peso in kg, punti giornalieri e media settimanale", `app/progressi/grafico.js:63`).
- **Correzione**: titoli delle sezioni in `h2` (stessi stili via classe). Per i grafici: in `graficoLinea` e `graficoBarre` accoda all'etichetta `: da <primo> a <ultimo> <unità> dal <data> al <data>`, con `formattaNumero`.
- **Test**: nel browser, `#md-vista h2` ≥ 1 in `#/costruttore`, `#/ricette`, `#/spesa`, `#/progressi`; l'`aria-label` del grafico del peso contiene due numeri.

### W10 — Oggi più alta di prima, "Segna tutto" sotto la piega con "Da fare oggi" (minore, U2)
- **Dove**: `app/oggi/schermata.js:353` (ordine: intestazione, prossimo, da fare, riepilogo, settimana, divario, pasti, acqua).
- **Misura**: pagina 3.751 px (prima 2.506), "Segna tutto come mangiato" a circa 1.050 px quando "Da fare oggi" ha 3 voci (1 scorrimento).
- **Correzione**: mettere "Da fare oggi" dopo il riepilogo, oppure mostrarne al massimo 1 voce con "Altri N" espandibile; in alternativa un pulsante "Segna tutto" nella striscia "Prossimo pasto".
- **Test**: `verifica-migliorie.cjs`, flusso F2: 2 tocchi e 0 scorrimenti.

### W11 — Progressi mostra due "kg/sett." diversi (minore)
- **Dove**: `app/progressi/schermata.js:239-246` (sintesi: ultima settimana contro la precedente, settimana in corso compresa) e `:359` (suggerimento: media di 3 settimane complete). Esempio misurato: "−0,79 kg/sett." in cima e "−0,74 kg/sett" nella card subito sotto; vita −1,8 contro −1,4 cm.
- **Correzione**: etichette esplicite ("ultima settimana: −0,79 kg" / "media 3 settimane: −0,74 kg/sett") oppure un solo valore (quello del suggerimento) in entrambe le righe.
- **Test**: nel browser i due testi non usano la stessa unità "kg/sett." per valori diversi.

### W12 — Settimana e frequenze usano il mantenimento di un solo giorno (minore)
- **Dove**: `app/piano/schermata.js:28` (`opzioniVista(store, oggi)` per tutti i giorni e tutte le settimane) e `app/oggi/schermata.js:40-43` (`vistaSettimana` usa le opzioni del giorno mostrato per i 7 giorni). Se il mantenimento finisce a metà settimana, colori e obiettivi della Settimana differiscono da quelli di Oggi per lo stesso giorno. Con W2 differiranno anche le porzioni.
- **Correzione**: `vistaDi(iso)` usa `opzioniVista(store, iso)` per ogni giorno.
- **Test**: unitario: mantenimento dal lunedì al mercoledì; la vista del giovedì in Settimana ha `obiettivi.kcal` senza +300.

### W13 — "Applica" non mostra l'effetto sulle porzioni (minore, F24)
- **Dove**: `app/progressi/schermata.js:133-153`: la conferma dice solo "Obiettivo da… a…". F24 chiedeva di mostrare l'effetto ("la settimana sale da 2.250 a circa 2.410 kcal") calcolato con le porzioni.
- **Correzione**: nella conferma aggiungi "Pranzo e cena: <alimento> +N g …; giornata tipo da X a Y kcal". Usa `porzioniAggiustate` e `ripartisciKcalExtra(sug.deltaKcal)` sul pranzo e sulla cena del piano di oggi (`vistaGiorno` con le opzioni di Oggi).
- **Test**: resa-e "U25 la conferma mostra obiettivo da/a" esteso: il testo contiene "g" e una seconda coppia di kcal.

### W14 — L'acqua non entra nel riassunto per Claude (minore, F15)
- **Dove**: `app/claude/dati.js:45-100`, `app/claude/pulsante.js:52-56`, `app/claude/prompt.js`.
- **Correzione**: in `costruisciDatiPrompt` leggi `valori.acqua`. Aggiungi `acqua: { ml: acquaDelGiorno(valori.acqua, oggi), obiettivo: obiettivoAcqua(vista.tipo) }` (da `../oggi/acqua.js`). In `pulsante.js` passa `acqua: ctx.store.leggi('acqua', {})`. In `costruisciPrompt` aggiungi la riga "Acqua: 1,5 L su 2,5 L" ai livelli ≥ 1.
- **Test**: "W14: il riassunto per Claude contiene l'acqua…" (todo) deve passare.

### W15 — Controlli in alto: niente swipe né ON/OFF in basso (minore, U10)
- **Dove**: `app/oggi/schermata.js:85-112`.
- **Correzione**: gesto orizzontale (`pointerdown` e `pointerup` con |dx| > 60 px e |dy| < 30 px) sul riepilogo per giorno precedente o successivo. Ripetere il segmentato OFF/ON nella card del riepilogo, accanto a "Segna tutto".
- **Test**: nel browser uno swipe a sinistra sul riepilogo porta a `#/oggi/<domani>`.

### W16 — Testi piccoli in px fissi (minore, U28)
- **Dove**: `app/progressi/progressi.css:14` (assi 10,5 px; U28 chiedeva 11 px), molte regole in px (`.md-secondario` 14 px, `.pr-nota` 13 px…): Dynamic Type ingrandisce solo il corpo.
- **Correzione**: assi a 11 px; testi secondari in `rem` (`0.875rem`, `0.8125rem`).
- **Test**: `getComputedStyle(document.querySelector('.pr-grafico__tacca')).fontSize === '11px'`.

### W17 — Prove nel browser non affidabili (minore, F26)
- **Dove**:
  - `tests/impostazioni/browser/fondamenta.cjs:150`: `page.locator('.md-toast__azione', { hasText: 'Annulla' }).click()` trova 2 toast ("aggiunto" ed "eliminato") e fallisce circa 1 volta su 2. Correzione: `.last()`.
  - `tests/integrazione/browser/analisi-ux.cjs:41-48` (`semina`): manca `onboardingFatto: true`, quindi si apre il benvenuto e tutti i flussi falliscono. Correzione: aggiungere `onboardingFatto: true` alle impostazioni seminate.
  - `package.json` `test:browser` non comprende `tests/oggi/browser/resa-c.cjs`, `tests/progressi/browser/resa-e.cjs`, `tests/spesa/browser/spesa.cjs` e `tests/integrazione/browser/verifica-migliorie.cjs`: aggiungerli.
- **Test**: `npm run test:browser` esce con 0 per 3 volte di fila.

### W18 — Appunti non svuotati e nome predefinito (minore, privacy)
- **Dove**: `app/salute/schermata-importa.js:117-130` (dopo l'import da appunti il JSON con peso e sonno resta negli appunti). `PROFILO_PREDEFINITO.nome = 'Daniele'` in `app/impostazioni/schermata.js:9` e `app/claude/pulsante.js:9`.
- **Correzione**: in `conferma()`, se `origine === 'appunti'`, `navigator.clipboard.writeText('').catch(() => {})` e toast "…e appunti svuotati". Nome predefinito `''`: il prompt omette il nome vuoto, cosa che `costruisciDatiPrompt` già gestisce.
- **Test**: prova nel browser con `clipboard-read`: dopo "Importa" `navigator.clipboard.readText()` è `''`.

### W19 — "Cucina per due" nelle ricette (minore, F12, già noto)
- **Dove**: `app/ricette/schermata.js` (dettaglio) e Oggi.
- **Correzione**: nel dettaglio della ricetta e nella scheda pranzo/cena di Oggi, un foglio "Cucina per N" con i grammi totali da pesare in pentola per le persone attive di `persone` (somma di `fattorePersona`, da `app/spesa/genera.js`), lasciando le porzioni individuali.
- **Test**: unitario sui totali; con 2 persone a fattore 1 e 1,2 i grammi di pasta del pranzo sono 2,2 volte quelli del piano.

### W20 — Promemoria su Calendario (.ics) non fatto (minore, F18 punto 2)
- **Correzione**: in Impostazioni, pulsante "Aggiungi promemoria al Calendario" che genera un file `.ics` (VEVENT ricorrenti: pesata giornaliera, vita il lunedì, backup mensile, con `VALARM`) e lo passa a `navigator.share({ files })` o lo scarica.
- **Test**: unitario sul testo `.ics` (BEGIN:VCALENDAR, RRULE, VALARM).

### W21 — Alimenti utente da backup senza controllo dei valori (minore, sicurezza dei dati)
- **Dove**: `app/nucleo/alimenti-utente.js:103-114` (`unisciAlimentiUtente` accetta `per100` negativi e qualsiasi `unita`; `unita.grammi` 0 produce "≈ Infinity" in `app/oggi/schermata.js:188`). `validaSezione('alimentiUtente')` controlla solo che sia un elenco.
- **Correzione**: in `unisciAlimentiUtente` scarta le voci con un `per100` < 0 o > 900 (kcal) / 100 (macro). `unita` resta solo se `unita.grammi > 0`, `confezione` solo se `confezione.grammi > 0`.
- **Test**: unitario: `unisciAlimentiUtente([], [{ id: 'u-x', per100: { kcal: -5, proteine: 1, carboidrati: 1, grassi: 1, fibre: 0 } }])` restituisce `[]`.

---

## Test aggiunti dalla verifica

- `tests/integrazione/verifica-migliorie.test.js` (dentro `npm test`):
  - **7 test superati**, che fanno da guardia: coerenza di Oggi, Spesa, Claude e Progressi nel caso normale; porzioni aggiustate da "Applica" in poi; migrazione di un backup schema 1; migrazione dei dati di localStorage schema 1; privacy del pacchetto e del link; pacchetto manomesso; ricetta da Claude non valida.
  - **8 `todo`**: W1, W2 ×2, W3 ×3, W4, W14.
- `tests/integrazione/browser/verifica-migliorie.cjs` (fuori da `npm test`): i flussi della tabella di ux.md con conteggio di tocchi e scorrimenti; i controlli di resa su schermate e fogli in tema chiaro e scuro; il caso W5.

---

## Esito correzioni (numeri)

Funzione centrale: `app/oggi/opzioni.js` (`opzioniVista(store, data)`, con le nuove `aggiustamentoAl` e `effettoSullePorzioni`) è l'unico punto che costruisce le opzioni di `vistaGiorno` per una data; la usano Oggi, Settimana, Spesa (scarico), Ricette, riassunto Claude e Progressi. `npm test`: 443 test superati, 0 `todo` (dopo `node tools/genera-precache.mjs` in locale, poi `app/sw.js` ripristinato). Browser (390×844, chiaro e scuro): `resa-e.cjs`, `resa.cjs` (V5) e `verifica-migliorie.cjs` senza il problema W5.

| W | Esito | Commit | Note |
|---|---|---|---|
| W1 | corretto | `7117fd9` | `aggiustamentoAl`: i giorni prima di "Applica" non cambiano. Dal giorno dell'ultima modifica registrata vale il valore attuale (così un "Azzera" senza traccia non crea valori negativi nel passato). Non toccati (fuori perimetro): "Azzera" in `app/impostazioni` e il facoltativo `porzioniAggiustateDal` in `app/nucleo/main.js`. |
| W2 | corretto | `4edc01a` | `kcalPorzioniExtra` in `vistaGiorno`, `kcalExtra` (giorno → kcal) in `generaSpesa`; testi di Oggi e Progressi aggiornati. |
| W3 | corretto | `0333801` | Giorno pizza in Spesa: senza pane ON e senza aggiustamento, come Oggi. |
| W4 | corretto | `e40487f` | `consumiDaDiario(..., opzioni)` con `opzioniVista` per data. |
| W5 | corretto | `89324e1` | `usaOggi` con vista di Oggi, conferma se si perdono grammi, scrittura di diario e piano con "Annulla". Nel giorno pizza la scelta del pranzo resta nelle voci del diario (il piano della settimana non può rappresentarla). |
| W11 | corretto | `70805f3` | Etichette esplicite ("nell'ultima settimana", "media 3 settimane"). |
| W12 | corretto | `d53bcc0` | Opzioni per data in Oggi (7 giorni, ieri) e Settimana; test unitario aggiunto. |
| W13 | corretto | `14c3312` | La conferma mostra grammi e kcal della giornata; `resa-e.cjs` esteso. |
| W14 | corretto | `b0fddde` | Acqua nei dati e nel prompt (livelli 1–3, se > 0). |

---

## Esito correzioni (schermate)

Branch `correzioni-schermate` (da `origin/claude/peaceful-albattani-21wg97`). Perimetro: `app/oggi`, `app/piano`, `app/ricette`, `app/costruttore`, `app/spesa`, `app/progressi`, `app/salute`, `app/claude` e i relativi test. `npm test`: 449 test superati, 0 falliti (dopo `node tools/genera-precache.mjs` in locale, poi `app/sw.js` ripristinato). Browser (390×844, iPhone emulato, chiaro e scuro): `verifica-migliorie.cjs` non segnala più alcun problema (nessun bersaglio sotto 44 px nelle schermate, nessun errore di console); `resa-c.cjs`, `resa-e.cjs`, `resa.cjs`, `spesa.cjs` e `schermate.cjs` passano. Flusso F2 ("ON" + "Segna tutto"): **2 tocchi e 1 scorrimento prima, 2 tocchi e 0 scorrimenti dopo**.

| W | Esito | Note |
|---|---|---|
| W6 | corretto | Costruttore: conferma se il pasto di oggi ha grammi modificati diversi dal piatto, poi toast con "Annulla" (`ctx.annullabile`). Settimana: `cambia` chiede conferma con `vociPerse`. |
| W7 | corretto | Dettaglio ed editor delle ricette chiamano `impostaTitolo` e `impostaIndietro` (titolo "Pasta e lenticchie · Mazzini Diet", "‹ Ricette"). |
| W8 | corretto | `summary` "N alimenti", "Torna a oggi" e `.piano__nome` a 44 px; la casella della persona principale in Spesa ha ora 44 px reali. |
| W9 | corretto | Titoli in `h2` in Costruttore, elenco Ricette (conteggio), Spesa (anche la scheda di selezione) e Progressi; `aria-label` dei grafici con primo e ultimo valore e periodo. |
| W10 | corretto | "Da fare oggi" dopo il riepilogo: "Segna tutto" resta nella prima schermata. |
| W15 | corretto | Swipe orizzontale sul riepilogo (giorno precedente/successivo) e ON/OFF ripetuto accanto a "Segna tutto". |
| W16 | corretto | Tutti i `font-size` in px delle schermate del perimetro passano a `rem` (seguono Dynamic Type); assi dei grafici a 11 px (testo SVG, resta in px). |
| W18 | corretto | Dopo l'import da appunti, casella "Svuota gli appunti dopo l'import" (attiva, con consenso visibile): scrive stringa vuota negli appunti e il toast lo dice. Nome predefinito vuoto in `app/claude/pulsante.js`; `PROFILO_PREDEFINITO` in `app/impostazioni/schermata.js` è fuori perimetro (resta all'altro agente). `PERSONE_PREDEFINITE` in `app/spesa/genera.js` (nome "Daniele" della persona principale) non è stato toccato: è un dato della Spesa, non del profilo. |
| W19 | corretto | `app/spesa/cucina-per.js` (puro) e `cucina-per-foglio.js`: pulsante "Cucina per N" nel dettaglio ricetta (OFF, Pranzo ON, Cena ON) e nelle schede pranzo/cena di Oggi; grammi totali = somma dei fattori delle persone attive (la principale con la porzione mostrata, le altre con i grammi del piano). Test: 2 persone a fattore 1 e 1,2 danno 2,2 volte il piano. |
| W20 | corretto, con una deviazione | `app/progressi/promemoria-ics.js` genera in locale il `.ics` (pesata giornaliera, vita il lunedì, backup il primo del mese, ognuno con `VALARM`) e lo passa a `navigator.share({ files })` o lo scarica. Il pulsante sta in una scheda di Progressi ("Promemoria sul Calendario") perché `app/impostazioni` è fuori perimetro: chi lavora su Impostazioni può richiamare `generaIcs` e `consegnaIcs` da `app/progressi/promemoria-ics.js`. |

## Esito correzioni (fondamenta)

Commit di riferimento su `main`: `1676943` e `558268b` (merge di `correzioni-w17`), `5b7d2db` e `6716537` (merge di `correzioni-w8`), `32fb2a9` e `2273ea1` (merge `2d40a3b` di `correzioni-impostazioni`), `6c636c2`, `ac74bd4` e `542d9a9` (inclusi con `ae4c693`). Il branch `origin/correzioni-fondamenta` contiene gli stessi interventi W16, W18 e W21 con altri hash (`a802d4f`, `2e6c1ec`, `cf97e8d`) e il WIP W17 (`989b457`); quel branch non è stato unito: i suoi contenuti sono arrivati su `main` come cherry-pick, e il WIP W17 completato tramite `correzioni-w17`. `npm test`: 455 test superati, 0 falliti. Browser: `npm run test:browser` (9 script, chiaro e scuro) eseguito 3 volte di seguito con esito 0.

| W | Esito | Commit | Note |
|---|---|---|---|
| W1 | corretto | `32fb2a9` | "Azzera" in Impostazioni (`campiAzzeraAggiustamento` in `app/impostazioni/schermata.js`) scrive nello storico la voce `{data, codice: 'azzera', deltaKcal}` con la data di oggi, come "Applica". Se non c'è storico ma un aggiustamento attivo, aggiunge prima una voce di base con data minima, così il passato non cambia. Test: `tests/impostazioni/azzera-aggiustamento.test.js`. |
| W8 | corretto | `5b7d2db` | Area di tocco di 44 px per la maniglia dei fogli (`app/stile/componenti.css`) e altezza minima di 44 px per le etichette che contengono caselle o radio (`label:has(> input[type="checkbox"], > input[type="radio"])`). |
| W16 | corretto | `6c636c2` | Nuovi token `--md-t-xs/s/l/xl` in `rem` (`app/stile/token.css`); `base.css`, `componenti.css` e gli stili di Impostazioni e Benvenuto non usano più px fissi per i font (i campi restano a `max(16px, 1rem)`). Le schermate del perimetro sono coperte dalla sezione "schermate" (`8c3a3a4`). |
| W17 | corretto | `1676943` (merge `558268b`) | Script del browser stabili e ripetibili: server locale su porta libera per tutti gli script; `resa-c` attende la fine dell'animazione del foglio prima di misurare "Salva"; `analisi-ux` esce con 1 se un flusso fallisce. `test:browser` comprende ora 9 script. |
| W18 | corretto (profilo) | `ac74bd4` | `PROFILO_PREDEFINITO.nome` diventa `''`: il campo Nome di Impostazioni parte vuoto. Il resto di W18 (appunti, `app/claude/pulsante.js`) è nella sezione "schermate" (`0045e65`). `PERSONE_PREDEFINITE` in `app/spesa/genera.js` non è stato toccato. |
| W20 | corretto | `32fb2a9`, `2273ea1` (merge `2d40a3b`) | Pulsante "Aggiungi promemoria al Calendario" in Impostazioni → Piano e attività. Riusa `generaIcs` e `consegnaIcs` di `app/progressi/promemoria-ics.js`, come la scheda in Progressi. Bersaglio da 44 px in `app/impostazioni/impostazioni.css`. |
| W21 | corretto | `542d9a9` | `alimentoUtenteValido` (`app/nucleo/alimenti-utente.js`) scarta i valori per 100 g negativi, non numerici o fuori scala (es. kcal 900, macro 100) e tiene unità/confezione solo con grammi > 0. Lo usano `unisciAlimentiUtente` e `validaSezione`; l'import mostra quante voci verranno scartate. Test: `tests/impostazioni/valori-alimenti-utente.test.js`. |
