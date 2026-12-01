# STATUS — Mazzini Diet

Ultimo aggiornamento: 2026-11-30 (ripresa)

| Tappa | Stato | Note |
|---|---|---|
| 0 Progetto (SPEC.md) | completata | SPEC.md, docs/piano-sorgente.md, fixture di prova |
| 1 Database alimenti | completata | 164 alimenti; valori CREA da memoria, "non verificati alla fonte" → controllo in T8 |
| 2a Ricettario | completata | 120 ricette + 30 menù, 0 errori strutturali, 11 fuori misura |
| 2b Correzione ricette | completata | 11 ricette corrette, --rigoroso esce con 0; docs/ricette-correzioni.md |
| 3 Struttura app | completata | GitHub Pages attivo: https://trovatodaniele95-bit.github.io/MAZZINI-DIET/app/ |
| 4 Oggi/Costruttore/Ricette | completata | anteprima notificata |
| 5 Spesa | completata | casi C4, C5, C5b verdi |
| 6 Progressi e Salute | completata | C7, C7b, C8 verdi; tabelle larghe scorrono in orizzontale a 390 px |
| 7 Chiedi a Claude | completata | copia locale di suggerisciAggiustamento da unificare in T8; UI non provata in browser |
| 8 Verifica indipendente | completata | V1–V14 corretti, 178 test verdi, 0 todo; scarto medio con il documento −90 kcal/giorno |
| 9 Rilascio | completata | README.md, docs/iphone.md |

Fase "problemi aperti": completata. Valori alimenti verificati (121 CREA, 10 Open Food Facts, 22 senza fonte), Comando rapido confrontato con la guida Apple, import tollerante, backup provato in browser con iPhone emulato, 0 errori/404 in locale e sul sito pubblicato, V14 corretto. 272 test verdi.

Fase "migliorie" (richiesta di Daniele: correggere U1–U29 e realizzare F1–F26), piano in docs/analisi/piano-lavori.md.
- Unite: A, B, C, D, E e l'allineamento Claude/Progressi. 420 test verdi.
- Verifica fatta (docs/verifica-2.md). Corretti e uniti: W1–W7, W9–W16, W18, W19, W21, W20 (parte Progressi). 452 test verdi.
- Ripresa (30/11): COMPLETATA. Uniti su main: W17 (9 script browser stabili, 3 esecuzioni verdi), W8 globale, W1 "Azzera" nello storico, W20 in Impostazioni, documentazione (README, docs/iphone.md, esito in docs/verifica-2.md), toast "dati cancellati" chiudibile, correzione del service worker (niente ricarica automatica alla prima visita), attesa in resa-e. 455 test verdi; controlli alimenti/ricette/precache/attesi verdi; npm run test:browser verde; sul sito pubblicato schermate senza errori in chiaro e scuro, fondamenta 24/24, resa-e 56/56 (3 esecuzioni), sw-prima-visita: 1 caricamento.

Revisione Apple design fatta (docs/revisione-apple-design.md): valutazione "problemi critici", 3 critici, 6 alti, 8 medi, 5 bassi; interventi proposti in 5 pacchetti P1–P5, NON avviati (in attesa di decisione di Daniele).

Richieste di Daniele (30/11–1/12): tutte unite su main (650 test). Verifica finale indipendente (Opus) superata: niente blocca la reinstallazione; Daniele avvisato che può reinstallare (backup prima!). In corso correzioni minori dalla verifica (branch correzioni-verifica-diet): testi null/false nello scontrino, chiave della memoria con il peso, nome del piatto composto, contatore lista dopo scontrino, plurali e testi, ospiti con dispensa vuota e dolce, un solo toast alla volta, riga compatta a testo grande. Da provare sull'iPhone: foto dello scontrino (Tesseract), condivisione e import backup da File, barra di stato scura, Dynamic Type, Riduci trasparenza, fluidità del vetro.

Pacchetti di design P1–P5: COMPLETATI e uniti su main. Verifica finale: npm test 481/481, controlli alimenti/ricette/precache/attesi verdi, npm run test:browser exit 0 (142 PASSA, 26 OK, 0 KO). Sito pubblicato aggiornato: 10 schermate senza errori/404/scorrimento orizzontale in chiaro e scuro; testo-grande, sw-prima-visita, fondamenta, schermate, backup, analisi-ux, resa-e verdi. Aperti (bassa gravità): ui-p2.cjs (focus della conferma in scuro) e resa.cjs (V1) instabili solo sul sito remoto; spesa.cjs non eseguibile con MD_BASE (percorsi assoluti). Da provare sull'iPhone vero: barra di stato in tema scuro, Comando Salute, foglio di condivisione, VoiceOver, Dynamic Type.