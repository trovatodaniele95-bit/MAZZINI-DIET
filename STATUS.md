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
- Ripresa (30/11): uniti su main documentazione, W8, W1 "Azzera", W20 in Impostazioni, W17, toast "dati cancellati" chiudibile, sezione esito in verifica-2. 455 test verdi; verifica finale locale tutta verde. Sito pubblicato: schermate senza errori in chiaro/scuro; fondamenta.cjs fallisce solo sul sito ("alimenti miei") → in corso correzione della ricarica automatica alla prima installazione del service worker (branch correzione-sw-prima-visita). Poi: revisione apple-design richiesta da Daniele.

Prossima azione: riprendere da docs/RIPRESA.md (W17 dal branch correzioni-fondamenta, W8 globale, W1 "Azzera", W20 in Impostazioni, documentazione, verifica finale).