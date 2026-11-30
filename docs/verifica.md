# Verifica indipendente (Tappa 8)

Data: 2026-11-29 · branch `tappa-8-verifica` (da `origin/claude/peaceful-albattani-21wg97`, commit `bd746fe`) · verificatore: Opus.

**Esito complessivo: NON PRONTO per il rilascio.** Il motore, i dati e i casi di prova sono solidi (tutti i comandi escono con 0, tutti i casi C1–C11 verdi, nessuna violazione di privacy o di confini), ma ci sono **1 problema bloccante** (la schermata Oggi si rompe in modo permanente se si elimina una ricetta scelta) e **6 importanti**. Tutte le correzioni proposte qui sotto sono già state provate dal verificatore su una copia del repository fuori da git: con tutte applicate `npm test` dà 178 test superati e 0 todo, `controlla-ricette --rigoroso` esce con 0 e lo script del browser passa su tutti i punti.

Per decisione del coordinatore il verificatore **non ha corretto il codice dell'app**: le correzioni le fa un altro agente seguendo solo la sezione [Problemi aperti](#problemi-aperti).

---

## Esito comandi

| Comando | Esito |
|---|---|
| `npm test` (prima della Tappa 8) | 0 · 99 test, 99 superati |
| `npm test` (con i test della Tappa 8) | 0 · 178 test: 163 superati, 0 falliti, 15 `todo` (= i bug V1, V3, V4, V7, V8, V12, V13) |
| `node tools/controlla-alimenti.mjs` | 0 · "OK (164 alimenti, 150 ricette citate controllate)" |
| `node tools/controlla-ricette.mjs --rigoroso app/dati/ricette/{primi,legumi,secondi,veloci}.json` | 0 · 120 ricette, nessun errore strutturale, nessuna fuori misura; italiane 22 / 21 / 23 / 23 |
| `node tools/genera-precache.mjs --check` | 0 · "app/sw.js è aggiornato." |
| `node tests/fixtures/calcola-attesi.mjs --check` | 0 · "attesi.json aggiornato" |

---

## Criteri per tappa

| Tappa | Criterio | Esito | Prova |
|---|---|---|---|
| T1 | 140–175 alimenti, tutti gli id obbligatori, `fonte` presente | rispettato | 164 alimenti; `controlla-alimenti` OK |
| T1 | 3 prodotti di marca esattamente come §4.2 | rispettato | test `ricette-menu.test.js` "i 3 prodotti di marca…" (anche 30 g whey = 113 kcal, P 27,6) |
| T1 | `reparti.json` = `reparti-prova.json` | rispettato | `tests/dati/dati.test.js` |
| T1 | `piano.json` conforme a §4.4 con i valori del documento | rispettato | confronto riga per riga (pasti fissi, 6 dolci, tabelle A–E, regole, obiettivi) eseguito dal verificatore |
| T1 | 30 ricette del menù con ingredienti/grammi/ruoli del documento | rispettato | test "le 30 ricette del menù hanno gli stessi ingredienti…" (0 differenze) |
| T1 | motore §5.1–5.3 e C1, C2, C3, C3b, C3c | rispettato | `tests/nutrizione/motore.test.js` |
| T1 | script di controllo (schema, coerenza energetica, `--json`, `--rigoroso`) | rispettato | comandi sopra; `tests/dati/` |
| T1 | valori CREA "da memoria" | **parziale** | 46 valori su 53 controllati entro il 10 %; 7 fuori → **V7**, **V8** |
| T3 | file di §3.1, `index.html` di radice, `.nojekyll`, manifest, icone | rispettato | `tests/nucleo/pwa.test.js`; manifest con tutti i campi di §7.5 |
| T3 | 7 rotte senza errori in console, tema automatico e manuale | rispettato | prova nel browser: 0 errori di pagina, 0 risposte ≥ 400 (vedi Prova manuale) |
| T3 | precache generato e `--check` | rispettato | comando sopra; test "ogni file elencato nel precache esiste" |
| T3 | store, dati, router, numeri, date e test | rispettato | `tests/nucleo/` (C8_settimanaISO compreso) |
| T3 | Impostazioni con backup e vetrina "Componenti" | rispettato | prova manuale; vetrina aperta in entrambi i temi |
| T2a | 30 ricette per file, ≥ 20 italiane, ricette del documento incluse | rispettato | test "conteggio ricette"; 27/27 ricette del documento trovate con `fonte: "piano"` |
| T2b | `--rigoroso` a 0, registro in `docs/ricette-correzioni.md`, ricette "piano" cambiate solo nei grammi con nota | rispettato | 4 ricette del documento cambiate nei grammi (n. 13, 15, 26, 27), tutte con nota |
| T4 | `diario.js`, `regole.js`, `filtri.js` con C3, C6, C9, C11 e ricerca con accenti | rispettato | `tests/oggi`, `tests/costruttore`, `tests/ricette` |
| T4 | schermate §6.1–6.3 funzionanti con i dati reali | **non rispettato** | **V1** (Oggi si blocca), **V2**, **V5**, **V6**, **V9**, **V11** |
| T5 | `generaSpesa`, `testoWhatsApp`, C4, C5, C5b | rispettato | `tests/spesa/`; settimana intera per 2 persone senza NaN (`spesa.test.js`) |
| T5 | schermata §6.4 (4 sezioni, persistenza, condivisione) | rispettato | prova manuale |
| T6 | `importa.js`, `medie.js`, `aggiustamento.js`, C7, C7b, C8 (10 scenari) | rispettato | `tests/salute/` |
| T6 | grafici SVG e `scalaAsse` | rispettato | `tests/progressi/`; prova manuale |
| T6 | schermate §6.5 e §6.7 | **parziale** | **V4** (forza), **V10** (tabelle), V14 (etichetta del grafico) |
| T7 | `prompt.js` e test di §9 T7 | rispettato | `tests/claude/prompt.test.js`; prompt reale < 14.000 (`claude.test.js`) |
| T7 | dati raccolti con `serie`/`medieSettimanali` e `suggerisciAggiustamento` di `app/salute/` | **non rispettato** | `app/claude/dati.js` usa una copia locale (`app/claude/aggiustamento.js`) e una propria `serie` → **V3** |

---

## Privacy

Ricerche eseguite sul contenuto attuale (`git grep`) e sulla storia (`git log --all`):

- email: nessuna, tranne `noreply@anthropic.com` delle righe di attribuzione dei commit (autore e committente di tutti i 43 commit);
- numeri di telefono (`+39`, cellulari a 10 cifre): nessuno;
- parole e numeri di dati corporei o sanitari (peso in kg con valori realistici, altezza, massa magra/grassa, glicemia, pressione, farmaci, patologie, allergie, BMI): solo in SPEC.md, nelle fixture inventate (`tests/fixtures/`, valori attorno a 70 kg scelti apposta lontani da quelli reali, DECISIONI 18) e nei testi dell'interfaccia (etichette "Peso (kg)", segnaposto "es. 70,4"); nessun dato di una persona reale;
- `docs/piano-sorgente.md` contiene solo menù, ricette e regole generiche;
- il nome "Daniele" compare solo come nome predefinito modificabile (`PROFILO_PREDEFINITO`, `PERSONE_PREDEFINITE`) e il nome utente GitHub solo nell'URL pubblico del repository;
- i test della Tappa 8 usano solo dati inventati (misure attorno a 50 kg / 104 kg, profilo "Persona di prova").

**Esito: nessun problema.**

---

## Confronto con il documento

Totali calcolati dall'app (`componiGiorno` sui dati reali, crema proteica, pasti fissi, 3 caffè) contro la tabella "Totali giornalieri dichiarati dal documento" di `docs/piano-sorgente.md` §4. Numeri prodotti dal codice (script del verificatore, stessa logica del test `ricette-menu.test.js`). ⚠ = scarto oltre il 5 %. **Non sono errori dell'app** (l'app calcola dal database alimenti, il documento dà stime ±5 %): sono informazioni per l'utente.

| Giorno | OFF app | OFF doc | scarto | ON app | ON doc | scarto | P app OFF / ON | P doc | Fibre OFF / ON |
|---|---|---|---|---|---|---|---|---|---|
| lun A | 2178 | 2290 | -112 (-4,9 %) | 2412 | 2580 | -168 (-6,5 %) ⚠ | 168,5 / 174,9 | 170 | 47,3 / 52,1 |
| lun B | 2222 | 2340 | -118 (-5,0 %) | 2451 | 2630 | -179 (-6,8 %) ⚠ | 181,2 / 186,8 | 181 | 45,2 / 49,9 |
| mar A | 2138 | 2240 | -102 (-4,6 %) | 2381 | 2520 | -139 (-5,5 %) ⚠ | 185,3 / 192,7 | 187 | 40,3 / 46,5 |
| mar B | 2213 | 2280 | -67 (-2,9 %) | 2464 | 2570 | -106 (-4,1 %) | 185,4 / 191,2 | 190 | 37,3 / 41,7 |
| mer A | 2227 | 2320 | -93 (-4,0 %) | 2449 | 2610 | -161 (-6,2 %) ⚠ | 191,7 / 198,8 | 188 | 43,8 / 49,5 |
| mer B | 2210 | 2340 | -130 (-5,6 %) ⚠ | 2444 | 2630 | -186 (-7,1 %) ⚠ | 178,9 / 185,4 | 194 | 46 / 50,8 |
| gio A | 2228 | 2280 | -52 (-2,3 %) | 2480 | 2570 | -90 (-3,5 %) | 181,5 / 189,3 | 182 | 46,1 / 52,6 |
| gio B | 2124 | 2290 | -166 (-7,2 %) ⚠ | 2385 | 2580 | -195 (-7,6 %) ⚠ | 174,3 / 180,3 | 184 | 35,8 / 40,2 |
| ven A | 2209 | 2300 | -91 (-4,0 %) | 2438 | 2590 | -152 (-5,9 %) ⚠ | 187,2 / 192,5 | 171 | 48,4 / 52,8 |
| ven B | 2246 | 2330 | -84 (-3,6 %) | 2479 | 2620 | -141 (-5,4 %) ⚠ | 169 / 175,4 | 188 | 46,1 / 50,9 |
| sab A | 2161 | 2250 | -89 (-4,0 %) | 2407 | 2540 | -133 (-5,2 %) ⚠ | 191,3 / 198,3 | 194 | 44,8 / 51,8 |
| sab B | 2138 | 2260 | -122 (-5,4 %) ⚠ | 2374 | 2550 | -176 (-6,9 %) ⚠ | 194,2 / 200,6 | 198 | 46,5 / 52,7 |
| dom A | 2244 | 2290 | -46 (-2,0 %) | 2488 | 2570 | -82 (-3,2 %) | 177,1 / 183,9 | 180 | 51,5 / 56,4 |
| dom B | 2198 | 2290 | -92 (-4,0 %) | 2427 | 2580 | -153 (-5,9 %) ⚠ | 182,8 / 189 | 182 | 35,2 / 41,2 |

Scarto medio: OFF −97,4 kcal (da −46 a −166), ON −147,2 kcal (da −82 a −195), complessivo −122,3 kcal. Giorno pizza OFF con crema proteica: 2.239 kcal contro "circa 2.290" del documento (pranzo leggero 433 kcal contro "circa 455"; pizza 900 kcal per costruzione). Proteine e fibre sono in linea con il documento (fibre sempre ≥ 35 g).

**Causa dello scarto di circa 100–130 kcal (richiesta del coordinatore).**

1. **Non le grammature**: le 30 ricette del menù coincidono al grammo con il documento (test automatico, 0 differenze) e i pasti fissi sono trascritti fedelmente.
2. **Pasti fissi: circa −23 kcal al giorno.** L'app calcola colazione 349 (documento "circa 370"), shake leggero 157 (160), shake classico 206 (205), crema proteica 166 (165), caffè 29 (30). Quasi tutto lo scarto è nella colazione: kiwi giallo 90 g = 54 kcal, kiwi verde 80 g = 35 kcal, mirtilli 60 g = 23 kcal (CREA dà per i mirtilli 25 kcal/100 g, USDA 57: valore incerto).
3. **Valori degli alimenti di pranzo e cena: circa −75 kcal al giorno.** La causa singola più grande sono le **patate a 70 kcal/100 g** (CREA 85, USDA 77): la tabella A del documento dice "circa 300 kcal" per 380 g di patate, cioè circa 79 kcal/100 g; con 300–400 g a cena mancano 45–60 kcal in quei giorni. Correggendo le patate (V7) lo scarto medio scende da −122,3 a −89,5 kcal (calcolato). Il resto viene da stime del documento più generose dei valori CREA (verdure miste a 22,8 kcal/100 g, pane integrale 224 kcal/100 g contro i 240 impliciti nella tabella A, gamberi P 13,6 contro i 48 g di proteine dichiarati per la ricetta n. 1).
4. **Giorni ON: altri −50 kcal circa.** Il documento dichiara ON − OFF = +288,6 kcal in media; l'app +238,8. L'aggiunta ON dell'app è banana 120 g = 78 kcal (CREA 65 kcal/100 g; con valori tipo USDA sarebbe circa 107), pane 30 g = 67 kcal, carboidrato del pranzo da 70 a 95 g nei primi con legumi = +88 kcal (meno dei +106 kcal di +30 g di pasta).

Conclusione: l'app è coerente con il suo database; il documento usa stime arrotondate per eccesso. Dopo V7 i giorni OFF restano tutti entro il 5 % tranne gio B; i giorni ON restano 3–7 % sotto: l'utente lo vedrà come "kcal sotto" nei giorni ON, coerente con l'obiettivo 2.550–2.650.

---

## Ricette

- Ricettario: 120 ricette (30 primi, 30 legumi, 30 secondi, 30 veloci) + 30 del menù = 150.
- Italiane: 22 + 21 + 23 + 23 = 89 su 120 (74 %, soglia 2/3 rispettata; ≥ 20 per file).
- Ricette del documento (§6, n. 1–27): tutte presenti con `fonte: "piano"`; 23 identiche al documento, 4 corrette da T2b solo nei grammi con nota (n. 13 lenticchie 220→260, n. 15 patate 375→420, n. 26 pane 120→150, n. 27 pane 125→160 e tonno 130→140). La n. 15 è stata "allungata" anche per via delle patate troppo basse (V7).
- Nomi tutti diversi (150 su 150); ogni ricetta si compone in OFF/ON a pranzo e a cena con nutrienti finiti (test).
- Menù: 7 giorni × 4 + 2 pasti pizza; 28 giornate (A/B × A/B × ON/OFF) per giorno × 7 dolci o nessuno si compongono senza errori (test).

---

## Confini

`git log --no-merges --name-only` confrontato con la tabella di §3.2 (script del verificatore): **0 file fuori perimetro** nei commit "Tappa N:". I commit del coordinatore toccano solo `STATUS.md`, `DECISIONI.md`, `app/sw.js` (precache) e una volta `tests/dati/dati.test.js` (filtro per categoria nel conteggio del menù, commit `52b89af`, dichiarato nel messaggio). La Tappa 8 ha toccato solo `docs/verifica.md` e `tests/integrazione/**`.

---

## Prova manuale

Ambiente: `python3 -m http.server 8000` dalla radice, Chromium 158 (Playwright) a **390 × 844**, `isMobile`, tema chiaro e tema scuro, misure inventate di 35 giorni nello store. Screenshot (fuori dal repository, cartella temporanea della sessione del verificatore): `/tmp/claude-0/-home-user-MAZZINI-DIET/78ce7ad4-8596-5f85-bb30-b4e58e5377e6/scratchpad/screenshot/` (`light-*.png`, `dark-*.png`, `mirato-*.png`; `resa/` = stato attuale, `resa-corretta/` = copia con tutte le correzioni proposte).

| Flusso (§6) | Esito |
|---|---|
| Avvio da `/` → `/app/`, 7 rotte, header, tab bar, tema auto/chiaro/scuro | ok; 0 errori di pagina, 0 risposte HTTP ≥ 400 in entrambi i temi |
| Oggi: giorno ←/→, OFF/ON, "Stasera pizza", Mangiato/Salta, Modifica grammi, A/B/Altra…, dolce, extra, frutto | ok, salvo **V1**, **V6** |
| Chiedi a Claude: riepilogo, domanda, contatore (4.538 / 14.000 con 35 giorni di misure), Apri/Copia | ok, salvo **V1** (il foglio non si apre nel giorno rotto), **V12** |
| Costruttore: pranzo/cena, OFF/ON, A/B/C/D, legumi (parmigiano forzato, avviso "manca D"), salmone (senza D), usa a pranzo/cena, salva come ricetta | ok, salvo **V11** |
| Ricette: ricerca, chip, tag, cucina, dettaglio OFF/Pranzo ON/Cena ON, nuova, modifica, duplica, nascondi, ripristina | ok, salvo **V2**, **V5** |
| Cosa ho in frigo: spunte, interruttore "1 mancante", risultati con "manca: …" | ok, salvo **V9** |
| Spesa: giorni interi, A/B, OFF/ON, fissi, dolce, persone, genera, spunte, voce a mano, dispensa, persone | ok |
| Progressi: periodi, 6 grafici, tabella settimanale, suggerimento, forza, inserisci misura | ok, salvo **V4**, **V10**, V14 |
| Importa: testo incollato, anteprima, scartati, frammento `#/importa/…` (sparisce dalla cronologia, avviso Safari) | ok, salvo **V10** |
| Impostazioni: profilo, tema, data inizio, aggiustamento, fonti, Claude, componenti | ok; "Esporta" non verificabile in Chromium senza interfaccia (né download né toast: `navigator.share` resta in attesa) — da provare su iPhone |

Segnalazioni del coordinatore: tabelle oltre 390 px → confermato (**V10**); avviso "senza D" con selettore disattivato → confermato, ma il comportamento del motore è quello di SPEC C6: è solo resa (**V11**); "Usa oggi a pranzo/cena" spegne la pizza → confermato (**V5**); due 404 in console → **non riprodotti** (vedi **V13**); "forza in calo" vale solo per il giorno corrente → confermato (**V4**).

---

## Correzioni fatte

Nessuna correzione al codice dell'app (decisione del coordinatore). Commit della Tappa 8: test di integrazione in `tests/integrazione/` e questo rapporto.

---

## Problemi aperti

### Come lavorare (per chi corregge)

1. Un commit per problema, messaggio `Tappa 8b: V<n> <titolo breve>` (o il prefisso indicato dal coordinatore).
2. Dopo **ogni** modifica in `app/` esegui `node tools/genera-precache.mjs`: `tests/nucleo/pwa.test.js` controlla che la sezione generata di `app/sw.js` sia aggiornata e fallisce altrimenti. Includi `app/sw.js` nello stesso commit.
3. Per verificare: togli l'opzione `{ todo: 'V<n>' }` dai test indicati (lasciando il resto del test invariato), poi `npm test` deve essere verde **senza** quel todo. I test sono in `tests/integrazione/`.
4. Per i problemi d'interfaccia esiste lo script `tests/integrazione/browser/resa.cjs` (Playwright e Chromium devono essere già installati; NON è parte di `npm test`): `python3 -m http.server 8000 &` dalla radice, poi `node tests/integrazione/browser/resa.cjs`. Stampa `PASSA`/`FALLISCE` per V1, V2, V5, V6, V9, V10, V11. Se Playwright non c'è, fai la prova a mano come descritto in ogni punto.
5. Alla fine: `npm test`, `node tools/controlla-alimenti.mjs`, `node tools/controlla-ricette.mjs --rigoroso app/dati/ricette/primi.json app/dati/ricette/legumi.json app/dati/ricette/secondi.json app/dati/ricette/veloci.json`, `node tools/genera-precache.mjs --check` devono uscire tutti con 0.

Riepilogo: **1 bloccante** (V1) · **6 importanti** (V2–V7) · **7 minori** (V8–V14).

---

### V1 — BLOCCANTE — Oggi e "Chiedi a Claude" si bloccano se la ricetta scelta per il giorno non esiste più

- **File**: `app/oggi/diario.js`, righe 14–16 (funzione `vistaGiorno`).
- **Come riprodurlo**: Ricette → "+ Nuova" → salva una ricetta → "Usa oggi a cena" → torna nella ricetta → "Elimina". Oppure nascondi `menu-<giorno di oggi>-pranzo-a` (vedi V2). La schermata Oggi mostra solo "Non riesco a comporre la giornata: Ricetta sconosciuta: …" senza nessun controllo per rimediare; il pulsante ✦ mostra "Non riesco a preparare il riepilogo della giornata". Il giorno resta rotto per sempre (la scelta è salvata nel diario).
- **Atteso (SPEC §6.1, §5.10)**: Oggi deve sempre mostrare la giornata; una scelta non più valida non può rendere inutilizzabile la schermata principale.
- **Correzione**: in `vistaGiorno`, sostituisci le righe 14–15

  ```js
  const pizza = !!rec.pizza;
  const scelte = { ...sceltePredefinite(catalogo, giorno), ...rec.scelte };
  ```
  con
  ```js
  const scelte = { ...sceltePredefinite(catalogo, giorno), ...rec.scelte };
  // Ricette o dolci che non esistono più (ricetta dell'utente eliminata, ricetta nascosta) non bloccano il giorno.
  const opzioniMenu = catalogo.menu.giorni.find((x) => x.giorno === giorno) ?? {};
  for (const slot of ['pranzo', 'cena']) {
    if (scelte[slot] && !catalogo.ricette.has(scelte[slot])) {
      scelte[slot] = (opzioniMenu[slot] ?? []).find((id) => catalogo.ricette.has(id)) ?? null;
    }
  }
  if (scelte.dolce && !catalogo.piano.dolci.some((d) => d.id === scelte.dolce)) scelte.dolce = null;
  const pizza = !!rec.pizza && catalogo.ricette.has(catalogo.menu.pizza.pranzo) && catalogo.ricette.has(catalogo.menu.pizza.cena);
  ```
  La riga `const comp = componiGiorno(…)` resta com'è. Non toccare `app/nutrizione/giornata.js`.
- **Test**: `tests/integrazione/flussi.test.js`, i due test che iniziano con "V1:" (togli `{ todo: 'V1' }`). Nel browser: `resa.cjs` riga "V1".

### V2 — IMPORTANTE — Le ricette del menù si possono "Nascondere": il giorno del menù sparisce

- **File**: `app/ricette/schermata.js`, riga 272 (pulsante "Nascondi" in `montaDettaglio`); effetto anche in `app/spesa/schermata.js` riga 144 (le ricette nascoste vengono scartate in silenzio dalla lista).
- **Come riprodurlo**: apri `#/ricette/menu-lun-pranzo-a` → "Nascondi" → conferma. Ogni lunedì Oggi si blocca (prima di V1) o perde l'opzione A; in Spesa "Giorno intero" del lunedì mostra il nome ma la ricetta non entra nella lista. Nascondere `menu-pizza-cena` rompe il giorno pizza.
- **Atteso (SPEC §4.6, §6.3)**: il menù settimanale è fisso (30 ricette di `menu.json`); "Nascondi" serve per le ricette di base del ricettario. Una ricetta del menù si può modificare (va in `modificate`) ma non togliere.
- **Correzione**: alla riga 272 sostituisci
  ```js
      h('button', { class: 'md-btn md-btn--pericolo', type: 'button', onClick: elimina }, èUtente ? 'Elimina' : 'Nascondi'))));
  ```
  con
  ```js
      (èUtente || r.categoria !== 'menu') && h('button', { class: 'md-btn md-btn--pericolo', type: 'button', onClick: elimina }, èUtente ? 'Elimina' : 'Nascondi'))));
  ```
  Le ricette del menù già nascoste restano ripristinabili da "Ricette nascoste" nell'elenco (già esistente). Con V1 corretto, Oggi usa l'altra opzione.
- **Test**: `resa.cjs` riga "V2" (nessun pulsante "Nascondi" in `#/ricette/menu-lun-pranzo-a`). A mano: apri quella pagina e controlla che ci siano solo "Usa oggi…", "Modifica", "Duplica".

### V3 — IMPORTANTE — Copia duplicata di `suggerisciAggiustamento` in `app/claude/`: diverge da Progressi

- **File**: `app/claude/aggiustamento.js` (intero, 66 righe), `app/claude/dati.js` righe 5 e 35, `tests/claude/dati.test.js` riga 5 e righe 11, 20, 32.
- **Verifica del duplicato (richiesta del coordinatore)**: le due funzioni NON coincidono. Sui 10 scenari C8 la copia dà un risultato diverso in `aumenta-forza-giu` (copia: `perfetto`, forza `null`; originale: `aumenta`, forza `giu`), perché filtra `typeof … === 'number'` anche per il campo `forza`, che è una stringa: la forza nella finestra viene sempre ignorata. Inoltre la copia non elimina il rumore binario prima delle soglie: con medie 70,3 → 70,1 (d = −0,1 esatto) dà `continua` invece di `riduci`, con 70,1 → 70,3 (+0,1) dà `ricontrolla-poi-riduci` invece di `riduci`. Altre differenze: firma (riceve `giorni` invece di `misure`), `TESTI_AGGIUSTAMENTO` senza `dettaglio`. Il criterio T7 "dati raccolti con … `suggerisciAggiustamento` (da `app/salute/`)" non è rispettato.
- **Come riprodurlo**: inserisci in Progressi la forza "Giù" in un giorno delle 3 settimane precedenti con pesate in calo lento: Progressi dice "Aggiungi circa 150 kcal", il prompt di Claude dice "Perfetto: non cambiare nulla".
- **Atteso (SPEC §5.8, §6.8, §9 T7)**: un solo algoritmo; Progressi e prompt mostrano lo stesso suggerimento.
- **Correzione (unificazione)**:
  1. Cancella `app/claude/aggiustamento.js` (`git rm`).
  2. In `app/claude/dati.js` riga 5 sostituisci l'import con
     `import { suggerisciAggiustamento, TESTI_AGGIUSTAMENTO, forzaSettimana } from '../salute/aggiustamento.js';`
     (`forzaSettimana` è aggiunta in V4: fai V4 nello stesso commit, oppure importa solo le prime due e aggiungi `forzaSettimana` in V4).
  3. Riga 35: `const sugg = suggerisciAggiustamento({ giorni }, { oggi, dataInizioPiano: impostazioni.dataInizioPiano ?? null, forza: forzaSettimana({ giorni }, oggi) });` — la firma di `costruisciDatiPrompt` resta uguale (riceve ancora `misure` = il campo `giorni`).
  4. In `tests/claude/dati.test.js`: riga 5 → `import { suggerisciAggiustamento } from '../../app/salute/aggiustamento.js';`; riga 11 → `suggerisciAggiustamento({ giorni: {} }, { oggi: OGGI })`; righe 20 e 32 → `suggerisciAggiustamento({ giorni }, { oggi: OGGI })`.
  5. (Facoltativo, stesso criterio T7) la funzione locale `serie` di `app/claude/dati.js` (righe 10–14) può essere sostituita da `serie({ giorni }, campo)` di `app/salute/medie.js`; il risultato è identico.
  6. `node tools/genera-precache.mjs` (il file sparisce dall'elenco).
- **Test**: `tests/integrazione/aggiustamento.test.js`, i due test "V3:" (togli `{ todo: 'V3' }`); `tests/claude/dati.test.js` deve restare verde.

### V4 — IMPORTANTE — La forza inserita nella settimana in corso vale solo per quel giorno

- **File**: `app/progressi/schermata.js` righe 225–226 e 233; `app/salute/aggiustamento.js` (manca una funzione); `app/claude/dati.js` riga 35.
- **Come riprodurlo**: lunedì, in Progressi → card Suggerimento → Forza "Giù": il suggerimento diventa "Aggiungi circa 150 kcal". Martedì lo stesso schermo torna "Perfetto" e il selettore Forza è vuoto, perché si passa solo `misure.giorni[oggi].forza` e la finestra di §5.8 (le 3 settimane complete precedenti) non contiene la settimana in corso. Il prompt di Claude non passa nessuna forza.
- **Atteso (SPEC §4.8 "forza inserita a mano, di solito il lunedì", §5.8 "forza: parametro, altrimenti l'ultimo valore nella finestra")**: la forza inserita nella settimana corrente è il parametro `forza` per tutta la settimana, sia in Progressi sia nel prompt.
- **Correzione**:
  1. In `app/salute/aggiustamento.js`, subito prima di `export function suggerisciAggiustamento(` (riga 25), aggiungi:
     ```js
     /** Ultima forza ('su' | 'stabile' | 'giu') inserita dal lunedì della settimana di `oggi` fino a `oggi` compreso; altrimenti null. */
     export function forzaSettimana(misure, oggi) {
       const giorni = misure?.giorni ?? {};
       const lun = lunediDi(oggi);
       const date = Object.keys(giorni).filter((d) => d >= lun && d <= oggi && giorni[d]?.forza).sort();
       return date.length ? giorni[date[date.length - 1]].forza : null;
     }
     ```
     (`lunediDi` è già importato alla riga 2.)
  2. In `app/progressi/schermata.js`: riga 4 → `import { suggerisciAggiustamento, TESTI_AGGIUSTAMENTO, forzaSettimana } from '../salute/aggiustamento.js';`; riga 225 → `const forzaSett = forzaSettimana(misure, oggi);`; riga 226 → `…, forza: forzaSett });`; riga 233 → `valore: forzaSett, etichetta: 'Forza in palestra',`. Il salvataggio (riga 234) resta sul giorno di oggi.
  3. In `app/claude/dati.js`: come V3 punti 2–3.
- **Test**: `tests/integrazione/aggiustamento.test.js`, i due test "V4:" (togli `{ todo: 'V4' }`).

### V5 — IMPORTANTE — "Usa oggi a pranzo/cena" (Ricette) spegne la pizza senza chiedere

- **File**: `app/ricette/schermata.js` righe 212–219 (`usaOggi`), riga 215 `{ [slot]: id, pizza: false }`; import alla riga 6.
- **Come riprodurlo**: in Oggi attiva "Stasera pizza" → Ricette → una ricetta → "Usa oggi a pranzo": la pizza della sera sparisce (`pizza: false` nel diario).
- **Atteso (SPEC §5.2, §6.1, §6.3)**: nel giorno pizza il pranzo è quello leggero e la cena è la pizza; scegliere un pranzo non deve cancellare la pizza; sostituire la cena con una ricetta deve chiedere conferma.
- **Correzione**: riga 6 → `import { conScelta, conVociPasto } from '../oggi/diario.js';` e sostituisci `usaOggi` (righe 212–219) con:
  ```js
  const usaOggi = async (slot) => {
    try {
      const oggi = ctx.oggiISO();
      const giorno = ctx.store.leggi('diario', {})[oggi] ?? {};
      if (giorno.pizza && slot === 'pranzo') {
        // Giorno pizza: il pranzo diventa questa ricetta (voci del pasto), la pizza resta per cena.
        const voci = vociPasto(cat, id, { tipo: giorno.tipo ?? 'OFF', pasto: 'pranzo' });
        ctx.store.scrivi('diario', conVociPasto(ctx.store.leggi('diario', {}), oggi, 'pranzo', voci, 'ricetta'));
        toast('Impostata come pranzo di oggi; stasera resta la pizza', { tipo: 'ok' });
        ctx.naviga('oggi');
        return;
      }
      if (giorno.pizza && !(await conferma('Stasera è prevista la pizza: vuoi sostituirla con questa ricetta?', { ok: 'Sostituisci' }))) return;
      const scelta = giorno.pizza ? { cena: id, pizza: false } : { [slot]: id };
      ctx.store.scrivi('diario', conScelta(ctx.store.leggi('diario', {}), oggi, scelta));
      toast(`Impostata come ${slot} di oggi`, { tipo: 'ok' });
      ctx.naviga('oggi');
    } catch (e) { toast(e.message, { tipo: 'errore' }); }
  };
  ```
  (`vociPasto` e `conferma` sono già disponibili in `montaDettaglio`.)
- **Test**: `resa.cjs` riga "V5" (dopo "Usa oggi a pranzo" il diario ha `pizza: true` e `pasti.pranzo.origine: "ricetta"`; "Usa oggi a cena" mostra la conferma e "Annulla" lascia la pizza). A mano: stessi passi.

### V6 — IMPORTANTE — Giorno pizza: un dolce non ammesso resta contato ma il selettore mostra "Nessun dolce"

- **File**: `app/oggi/schermata.js` righe 146–147 (pulsante "Stasera pizza") e riga 231 (`schedaDolce`).
- **Come riprodurlo**: in Oggi scegli il dolce "Tiramisù veloce" → attiva "Stasera pizza": la scheda del dolce resta "Tiramisù veloce · 205 kcal" e i 205 kcal restano nei totali, ma il selettore mostra "Nessun dolce" e non offre il tiramisù.
- **Atteso (SPEC §5.2 ultima riga, §6.1, `menu.pizza.dolciAmmessi`)**: con la pizza l'interfaccia propone solo crema proteica o niente; quello che si vede nel selettore deve essere quello che si conta.
- **Correzione**:
  1. Righe 146–147: sostituisci `onClick: () => scriviDiario((d) => conScelta(d, data, { pizza: !v.pizza })) },` con
     ```js
          onClick: () => scriviDiario((d) => {
            const ammessi = ctx.catalogo.menu.pizza.dolciAmmessi ?? [];
            const cambio = { pizza: !v.pizza };
            if (!v.pizza && v.scelte.dolce && !ammessi.includes(v.scelte.dolce)) cambio.dolce = ammessi[0] ?? null;
            return conScelta(d, data, cambio);
          }) },
     ```
  2. Riga 231: aggiungi alla condizione del filtro `|| d.id === v.scelte.dolce`, cioè
     `const ammessi = v.pizza ? dolci.filter((d) => (ctx.catalogo.menu.pizza.dolciAmmessi ?? []).includes(d.id) || d.id === v.scelte.dolce) : dolci;`
     (così un dato già salvato incoerente resta visibile e modificabile).
- **Test**: `resa.cjs` riga "V6". A mano: i passi sopra devono portare il dolce a "Crema proteica".

### V7 — IMPORTANTE — Patate: 70 kcal/100 g, sotto il valore CREA (85) del 18 %

- **File**: `app/dati/alimenti.json` riga 20 (`"id":"patate"`).
- **Come riprodurlo**: `per100` attuale `{"kcal":70,"proteine":2.1,"carboidrati":16,"grassi":0.1,"fibre":1.6}`. Il sito CREA (alimentinutrizione.it) non era raggiungibile dalla sessione del verificatore (proxy: host non consentito); valori di riferimento dalle tabelle CREA richiamate a memoria: patate crude 85 kcal, P 2,1, C 18,0, G 1,0, fibre 1,6 (USDA SR Legacy: 77 kcal). La tabella A del documento ("circa 300 kcal" per 380 g) implica circa 79 kcal/100 g. Le patate compaiono in 300–510 g in molte cene: è la causa principale dello scarto dal documento (vedi Confronto).
- **Atteso (SPEC §4.2 "fonte CREA")**: valori CREA.
- **Correzione**: nella riga 20 sostituisci solo `per100` con `{"kcal":85,"proteine":2.1,"carboidrati":18,"grassi":1,"fibre":1.6}`; lascia `"nota":""`. Provato dal verificatore: `controlla-alimenti` OK e `controlla-ricette --rigoroso` esce ancora con 0 (nessuna ricetta supera 700 kcal).
- **Test**: `tests/integrazione/alimenti-valori.test.js`, test "patate: …" (nella riga `['patate', 85, 2.1, 'CREA (USDA: 77 kcal)', 'V7']` togli l'ultimo elemento `, 'V7'`).

### V8 — MINORE — Altri valori degli alimenti con scarto > 10 % su kcal o proteine

Il verificatore ha confrontato 53 alimenti con valori di riferimento (CREA a memoria, USDA dove indicato); 46 sono entro il 10 %. Fuori tolleranza oltre alle patate (V7):

| riga `alimenti.json` | id | attuale kcal / P | suggerito `per100` (sostituire solo `per100`) | fonte |
|---|---|---|---|---|
| 49 | `salmone-affumicato` | 172 / 25,4 | `{"kcal":147,"proteine":25.4,"carboidrati":0,"grassi":4.5,"fibre":0}` | CREA (USDA 117 / 18,3) |
| 163 | `cozze` | 66 / 11,7 | `{"kcal":84,"proteine":11.7,"carboidrati":3.4,"grassi":2.7,"fibre":0}` | CREA (USDA 86 / 11,9) |
| 79 | `lattuga` | 11 / 1,8 | `{"kcal":19,"proteine":1.8,"carboidrati":2.2,"grassi":0.4,"fibre":1.5}` | CREA (USDA 15) |
| 78 | `funghi-champignon` | 26 / 2,9 | `{"kcal":22,"proteine":3.1,"carboidrati":2.3,"grassi":0.3,"fibre":1}` e `"fonte":"generico"`, `"nota":"valori USDA FoodData Central (white mushroom, raw)"` | USDA |
| 44 | `sardine` | 129 / 18,0 | `{"kcal":129,"proteine":20.8,"carboidrati":0,"grassi":4.5,"fibre":0}` | CREA |
| 11 | `bulgur` | 340 / 11,0 | `{"kcal":342,"proteine":12.3,"carboidrati":57.6,"grassi":1.3,"fibre":18.3}` | USDA (bulgur, dry) |

- **Effetto collaterale (provato)**: con il nuovo salmone affumicato `veloci-pane-salmone-affumicato` scende a 548 kcal e `controlla-ricette --rigoroso` esce con 1. Correggi nello stesso commit `app/dati/ricette/veloci.json` (ricetta alla riga 468): `{"alimentoId": "pane-integrale", "grammi": 125, "ruolo": "A"}` → `"grammi": 130` (risultato calcolato: 559 kcal, P 51,6) e aggiungi la riga in `docs/ricette-correzioni.md`. Con tutte le modifiche V7 + V8 il verificatore ha ottenuto `controlla-alimenti` OK e `--rigoroso` 0.
- **Valori incerti, nessuna modifica richiesta** (le fonti non concordano): `mirtilli` 39 kcal (CREA 25, USDA 57); `pesce-spada` P 19,2 (CREA 16,9?); `cacao-amaro` ha kcal CREA (355) ma grassi USDA (13,7; CREA 25,6): coerenza energetica giustificata dalla nota "energia:". Da controllare quando il sito CREA è raggiungibile.
- **Test**: `tests/integrazione/alimenti-valori.test.js`, i 6 test con `'V8'` (togli l'ultimo elemento `, 'V8'` dalle righe della tabella `RIFERIMENTI`).

### V9 — MINORE — "Cosa ho in frigo" senza ricerca mostra solo i primi 80 alimenti

- **File**: `app/ricette/schermata.js` riga 122 (`foglioFrigo`).
- **Come riprodurlo**: Ricette → "Cosa ho in frigo": l'elenco si ferma a 80 voci in ordine alfabetico; "Zucchine", "Tonno", "Uovo"… non compaiono finché non li si cerca; gli alimenti della dispensa oltre l'80° sono spuntati ma invisibili.
- **Atteso (SPEC §6.3)**: "foglio con ricerca e spunte degli alimenti disponibili (precompilate con la dispensa)".
- **Correzione**: sostituisci la riga 122 con
  ```js
      const visibili = q
        ? alimenti.filter((a) => normalizza(a.nome).includes(q))
        : [...alimenti.filter((a) => selezione.has(a.id)), ...alimenti.filter((a) => !selezione.has(a.id))];
  ```
  (tutti gli alimenti non `base`, circa 150; quelli spuntati in cima).
- **Test**: `resa.cjs` riga "V9" (la voce "Zucchine" è visibile senza ricerca).

### V10 — MINORE — Tabelle di Progressi e Importa: l'ultima colonna esce dai 390 px

- **File**: `app/progressi/schermata.js` riga 219, `app/progressi/progressi.css` righe 24–25; `app/salute/schermata-importa.js` righe 76 e 87, `app/salute/salute.css` righe 9–10.
- **Come riprodurlo**: a 390 px di larghezza, con valori a 5 cifre (passi 12.345, peso 104,35): tabella settimanale 360 px in un contenitore di 340 (bisogna scorrere per vedere "Sonno"); anteprima di Importa 462 px in 358.
- **Atteso (SPEC §1.1 PWA per iPhone, §7)**: tutto leggibile a 390 px senza scorrimento orizzontale.
- **Correzione** (misurata dal verificatore: dopo le modifiche 340/340 e 358/358):
  1. `app/progressi/schermata.js` riga 219: intestazioni `['Sett.', 'Peso', 'Δ', 'Vita', 'Passi', 'Sonno']`.
  2. `app/progressi/progressi.css`: riga 24 `font-size: 14px` → `13px`; riga 25 `padding: var(--md-s2) 6px` → `padding: var(--md-s2) 4px`.
  3. `app/salute/schermata-importa.js`: riga 76 `formattaData(d)` → `formattaData(d, 'giorno-mese')`; riga 87 intestazioni `['Giorno', 'Peso', 'Grasso', 'Passi', 'Kcal', 'Sonno']`.
  4. `app/salute/salute.css`: riga 9 `font-size: 14px` → `13px`; riga 10 `padding: var(--md-s2);` → `padding: var(--md-s2) 4px;`.
- **Test**: `resa.cjs` riga "V10" (`scrollWidth ≤ clientWidth` per entrambi i contenitori).

### V11 — MINORE — Costruttore con proteina "senza D": selettore D disattivato ma con "Olio" e avviso giallo

- **File**: `app/costruttore/schermata.js` riga 109 (`disegnaD`, valore del selettore) e riga 155 (resa degli avvisi).
- **Come riprodurlo**: Costruttore → B = Salmone: il selettore D è grigio ma mostra "Olio extravergine d'oliva" con "—" g, e compare un avviso giallo "Proteina già grassa…". Il calcolo è corretto (SPEC §5.4 e caso C6 vogliono l'avviso `senza-d` e nessuna voce D): è solo la resa a sembrare un errore.
- **Atteso (SPEC §6.2 "disattivato con B senza D")**: selettore che dice "Nessuno"; il messaggio è un'informazione, non un'allerta.
- **Correzione**: riga 109, nel terzo argomento di `selettore('Grasso', …)` sostituisci `stato.d` con `bSenzaD() ? null : stato.d` (lo `stato.d` resta salvato e torna quando si sceglie una B normale; il motore continua a ricevere `d: stato.d` e a produrre l'avviso). Riga 155: `r.avvisi.map((a) => avviso(a === 'senza-d' ? 'info' : 'attenzione', TESTI_AVVISI[a] ?? a))`.
- **Test**: `resa.cjs` riga "V11" (con il salmone il selettore vale "", 0 avvisi gialli e 1 avviso info; tornando al pollo il selettore torna "olio-evo"); `tests/costruttore/` deve restare verde.

### V12 — MINORE — Prompt per Claude: gli ingredienti q.b. compaiono come "0 g"

- **File**: `app/claude/dati.js` riga 49; `app/claude/prompt.js` riga 27.
- **Come riprodurlo**: giovedì (pasta al tonno del menù) il prompt contiene "Origano 0 g".
- **Atteso**: "Origano q.b." (come nella schermata Oggi e nel dettaglio delle ricette).
- **Correzione** (i dati di C10 non hanno `qb`: i test esistenti non cambiano):
  - `app/claude/dati.js` riga 49, sostituisci la riga con:
    ```js
          voci: p.voci.map((v) => (v.qb ? { nome: v.nome, grammi: 0, qb: true } : { nome: v.nome, grammi: v.grammi })),
    ```
  - `app/claude/prompt.js` riga 27, sostituisci la riga con:
    ```js
          righe.push(`  ${p.voci.map((v) => (v.qb ? `${v.nome} q.b.` : `${v.nome} ${formattaQuantita(v.grammi)}`)).join(', ')}`);
    ```
- **Test**: `tests/integrazione/claude.test.js`, test "V12: …".

### V13 — MINORE — I due 404 in console non sono stati riprodotti; la pagina di radice non dichiara un'icona

- **File**: `index.html` (radice), dopo la riga 8.
- **Come riprodurlo**: nella prova automatica (Chromium senza interfaccia, `/`, `/app/`, tutte le rotte, manifest, icone) ci sono state 0 risposte ≥ 400 e il log del server non ha 404. Causa più probabile dei 404 visti dal coordinatore: un browser con interfaccia che apre `/` (pagina di reindirizzamento senza `<link rel="icon">`) chiede `/favicon.ico` (e Safari anche `/apple-touch-icon.png`), che non esistono. Su GitHub Pages diventerebbero `/MAZZINI-DIET/favicon.ico`.
- **Atteso**: nessun 404 in console.
- **Correzione**: dopo `<link rel="canonical" href="./app/">` aggiungi `<link rel="icon" type="image/png" href="app/icone/icona-192.png">`. Se i 404 restano, aprire DevTools → Rete su `http://localhost:8000/` e annotare gli URL in questo file.
- **Test**: `tests/integrazione/radice.test.js`, test "V13: …".

### V14 — MINORE — Grafico del peso: l'etichetta dell'ultimo valore si sovrappone alla linea

- **File**: `app/progressi/progressi.css` riga con `.pr-grafico__valore` (selettore unico nel file).
- **Come riprodurlo**: Progressi con pesate in calo: l'etichetta "80,6" accanto all'ultimo punto è scritta sopra la linea della media e sui punti precedenti (screenshot `light-40-progressi.png`).
- **Atteso (SPEC §6.5 "punto più recente evidenziato")**: valore leggibile.
- **Correzione**: aggiungi alla regola `.pr-grafico__valore` le proprietà `paint-order: stroke; stroke: var(--md-superficie); stroke-width: 4px; stroke-linejoin: round;` (alone del colore della card attorno al testo).
- **Test**: a mano, screenshot di Progressi in tema chiaro e scuro: il numero accanto all'ultimo punto è leggibile.

---

## Test di integrazione aggiunti (`tests/integrazione/`)

| File | Cosa verifica | todo |
|---|---|---|
| `aiuti.js` | carica i dati reali con `fs` e costruisce il catalogo come l'app | – |
| `ricette-menu.test.js` | 150 ricette × OFF/ON × pranzo/cena; ogni giorno del menù A/B × OFF/ON × ogni dolce e pizza; conteggi e quota italiane; prodotti di marca; unità della pizza; menù identico al documento | – |
| `spesa.test.js` | settimana intera, 2 persone, A e B, OFF/ON/misto, ogni dolce: nessun grammo negativo o NaN; dispensa più grande del necessario; moltiplicatore persone; testo WhatsApp senza NaN | – |
| `claude.test.js` | prompt reale di 7 giornate ON con misure di 90 giorni ≤ 14.000 al livello 3; domanda di 20.000 caratteri → troncato | V12 |
| `flussi.test.js` | 14 giorni × OFF/ON × pizza; ricetta dell'utente con scalatura ON; Costruttore → diario → Oggi | V1 (2 test) |
| `aggiustamento.test.js` | soglie esatte ±0,1 e −0,5; coerenza Progressi ↔ prompt; forza della settimana | V3 (2), V4 (2) |
| `alimenti-valori.test.js` | 53 alimenti contro riferimenti CREA/USDA (10 %) | V7 (1), V8 (6) |
| `radice.test.js` | reindirizzamento della radice; ogni file del precache esiste | V13 |
| `browser/resa.cjs` | controlli nel browser di V1, V2, V5, V6, V9, V10, V11 (non in `npm test`) | – |

---

## Esito correzioni

Correzioni della Tappa 8 sul branch `tappa-8-correzioni` (un commit per problema, prefisso "Tappa 8 (V<n>):"). Stato finale: `npm test` 178 test superati, 0 falliti, 0 todo; `controlla-alimenti` OK; `controlla-ricette --rigoroso` 0 (120 ricette, nessuna fuori misura); `genera-precache --check` e `calcola-attesi --check` aggiornati; `resa.cjs` a 390×844: PASSA su V1, V2, V5, V6, V9, V10, V11.

| Problema | Esito | Note |
|---|---|---|
| V1 | corretto | `vistaGiorno` ripiega su opzione valida / nessun dolce / niente pizza |
| V2 | corretto | niente "Nascondi" per le ricette del menù |
| V3 | corretto | `app/claude/aggiustamento.js` eliminato, il prompt usa `app/salute/aggiustamento.js` |
| V4 | corretto | `forzaSettimana` in Progressi e nel prompt |
| V5 | corretto | pranzo in giorno pizza = voci del pasto, cena = conferma |
| V6 | corretto | dolce non ammesso sostituito con la crema proteica; resta visibile nel selettore |
| V7 | corretto | patate 85 kcal/100 g (CREA) |
| V8 | corretto | salmone affumicato, cozze, lattuga, champignon (USDA), sardine, bulgur (USDA); `veloci-pane-salmone-affumicato` pane integrale 125 -> 130 g (in `docs/ricette-correzioni.md`) |
| V9 | corretto | |
| V10 | corretto | tabelle 340/340 e 358/358 px |
| V11 | corretto | |
| V12 | corretto | |
| V13 | corretto | `<link rel="icon">` aggiunto; i 404 non riprodotti, da verificare in DevTools con un browser con interfaccia |
| V14 | corretto | alone attorno all'etichetta (non verificato a vista in tema scuro) |

**Effetto sullo scarto dal documento** (calcolato dal codice con `componiGiorno`, crema proteica, 14 combinazioni giorno/opzione): scarto medio OFF da −97,5 a −66,7 kcal, ON da −147,2 a −113,8 kcal, complessivo da −122,3 a −90,2 kcal. Le patate (V7) spiegano la maggior parte; i valori dei valori nutrizionali sono comunque richiamati a memoria, non verificati alla fonte.

---

## Prove browser aggiuntive

Tre prove nel browser, fuori da `npm test` (non fanno parte dell'app e non aggiungono dipendenze). Servono Playwright e Chromium già installati (`require('playwright')`, niente `playwright install`; se `require` non lo trova, esporta `NODE_PATH` verso la cartella `node_modules` che lo contiene). Emulano un iPhone: 390×844, user agent di Safari su iPhone, tocco, fuso Europe/Rome. Ognuna avvia da sola `python3 -m http.server 8000` dalla radice se la porta non risponde (cambia porta con `MD_PORTA`); con `MD_BASE=https://trovatodaniele95-bit.github.io/MAZZINI-DIET/app/` provano il sito pubblicato. Escono con 1 se un controllo fallisce.

| Comando (dalla radice) | Cosa verifica |
|---|---|
| `node tests/integrazione/browser/resa.cjs [cartella]` | V1, V2, V5, V6, V9, V10, V11 (Tappa 8) |
| `node tests/integrazione/browser/backup.cjs` | Backup: inserisce dati in tutte le sezioni (diario, misure, ricetta dell'utente, impostazioni, persone, spesa, dispensa, profilo, log Salute), Esporta, cancella tutto (doppia conferma), Importa dal selettore file e confronta che tutto sia identico, anche dopo un ricaricamento (tema, profilo, ricetta). Lo ripete con la condivisione simulata (`navigator.share`/`canShare` con file: il file condiviso viene letto da lì), assente, con `canShare` falso e rifiutata (ripiego sul download); poi annullamento (AbortError: nessun download), file non validi (testo non JSON, altro formato, versione diversa, sezioni nulle, backup vuoto), annullo nell'avviso di sostituzione, stesso file scelto due volte. Controlla il nome `mazzini-diet-backup-AAAA-MM-GG.json` e il testo dell'avviso di sostituzione |
| `node tests/integrazione/browser/schermate.cjs [cartella]` | Apre ogni schermata (Oggi, Costruttore, Ricette, dettaglio, nuova ricetta, Spesa, Progressi, Impostazioni, Importa, foglio Claude, vetrina componenti) a tema chiaro e scuro, e la pagina di radice: registra ogni richiesta fallita o con risposta ≥ 400 (con URL), ogni errore di console o di pagina, ogni scorrimento orizzontale; controlla l'etichetta del grafico del peso (V14, con 30 giorni di misure di prova) e che il toast "Nuova versione disponibile" resti sopra la barra delle schede. Con `[cartella]` salva gli screenshot: scegli una cartella FUORI dal repository |

Esito (Tappa fix-iphone): `backup.cjs` passa su tutti i casi. Ha trovato due difetti in `app/impostazioni/schermata.js`, corretti: un backup con sezioni nulle o del tipo sbagliato (per esempio `"diario": null`) veniva accettato e poteva rompere le schermate; un backup senza nessuna sezione "importava 0 sezioni" senza dirlo. Ora l'import mostra un errore chiaro e non modifica nulla. `schermate.cjs`, in locale e sul sito pubblicato: 0 richieste fallite, 0 errori di console (nessun 404, compresi favicon e icone; sul sito pubblicato il service worker è attivo). V14 verificato a vista in tema chiaro e scuro: l'alone c'era già, ma l'etichetta "81,0" copriva il penultimo punto; ora sta sopra l'ultimo punto, allineata a destra (`app/progressi/grafico.js`). Il toast "Nuova versione" resta sopra la barra (bordo inferiore a 774 px, barra da 786 px).

Non provabile fuori da iOS: il foglio di condivisione vero e il salvataggio in File. Il ripiego a download in un'app installata sulla Home (blob con `download`) va provato una volta su iPhone.
