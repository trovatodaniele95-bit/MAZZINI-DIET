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

Prossima azione (Daniele ha detto "avviale"): pacchetti di design. P1 e P2 uniti su main (467 test verdi). In corso P3 Oggi/Settimana (design-p3-oggi) e P4 Ricette/Spesa (design-p4-ricette-spesa). Poi P5 (Progressi, Salute, Impostazioni, Benvenuto, Costruttore, Claude) con in più: icona 'errore' per i toast in app/nucleo/icone.js, barra .cos-barra del Costruttore che copre la pagina a 34 px, titolo "Importa da Salute" troncato, blocchi scuri duplicati in token.css (A12). Infine verifica. Da provare sull'iPhone vero: barra di stato in tema scuro (status-bar-style default), Comando Salute, foglio di condivisione, VoiceOver, Dynamic Type.