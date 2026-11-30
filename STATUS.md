# STATUS — Mazzini Diet

Ultimo aggiornamento: 2026-11-30 14:02 UTC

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
- Verifica fatta (docs/verifica-2.md): 46 voci realizzate, 9 parziali; 5 problemi importanti (W1–W5), 16 minori (W6–W21).
- In corso: correzioni-numeri (W1–W5, W11–W14) e correzioni-fondamenta (W8, W16, W17, W18, W21 nelle parti di nucleo/stile/impostazioni).

Prossima azione: unire i due branch; poi correzioni nelle schermate (W6, W7, W9, W10, W15, W18, W19, W20 e resti di W8/W16); consegna.