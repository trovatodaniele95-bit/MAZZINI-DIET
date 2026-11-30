# Analisi di Mazzini Diet — sintesi e priorità

Due analisi indipendenti (30/11/2026):
- [ux.md](ux.md) — usabilità su iPhone emulato (390×844): 29 problemi (U1–U29), 7 gravità alta, 13 media, 9 bassa; tocchi per flusso; contrasti calcolati.
- [funzioni.md](funzioni.md) — funzioni, regole del piano, dati e codice: 26 proposte (F1–F26), 10 valore alto; roadmap in 3 fasi.

## Cosa emerge
1. **Il piano resta sotto gli obiettivi**: con i valori CREA il menù dà in media 2.250 kcal OFF (14/28 combinazioni sotto il minimo) e 2.504 kcal ON (24/28 sotto 2.550). "Applica" in Progressi alza solo l'obiettivo, non le porzioni.
2. **Le regole settimanali non sono controllate**: frequenze (legumi 4, pesce 3, …) e limiti (bresaola, salmone affumicato 1/sett.) sono nei dati ma nessuna schermata li conta.
3. **L'uso quotidiano costa troppi tocchi**: segnare la giornata 8 tocchi e 3 scorrimenti (pagina alta 2.506 px); cambiare 70 → 130 g 12 tocchi; il riepilogo di Progressi è a ~1.900 px.
4. **Difetti visibili subito**: testo "false" in Importa e nel filtro frigo; bersagli tattili sotto 44 px (spunta spesa 28 px); contrasto insufficiente in tema chiaro; zoom di iOS sulla textarea di Importa.
5. **Dati solo sul telefono**: Safari può cancellarli; il backup non ha promemoria né data dell'ultimo export.

## Priorità consigliate

### Fase 1 — correzioni rapide e sicurezza dei dati (sforzo piccolo)
| # | Cosa | Rif. |
|---|---|---|
| 1 | Togliere il testo "false" (Importa, filtro frigo) | U1 |
| 2 | Bersagli tattili 44 px, riga della spesa tutta toccabile | U8, U9 |
| 3 | Contrasto del tema chiaro (selezionati, ON, bordi) | U11 |
| 4 | Font 16 px nella textarea, `enterkeyhint` sui grammi | U12, U5 |
| 5 | Avviso/annulla quando ON/OFF cancella i grammi modificati; toast "Annulla" | U6, U7 |
| 6 | Promemoria backup e data dell'ultimo backup; svuotare gli appunti dopo l'import | F21, F22 |
| 7 | Migrazioni di schema e registro errori | F23, F25 |

### Fase 2 — uso quotidiano (sforzo medio)
| # | Cosa | Rif. |
|---|---|---|
| 8 | Giorni ON abituali per giorno della settimana | F6 |
| 9 | "Segna tutto come mangiato" + striscia "Prossimo pasto" in Oggi | U2 |
| 10 | Foglio "Modifica grammi" con Salva fisso e passo adattivo | U5 |
| 11 | "Chiudi il divario": aggiunte suggerite quando si è sotto il minimo | F2 |
| 12 | Aggiustamento kcal tradotto in porzioni reali e nella spesa | F24 |
| 13 | Contatore settimanale di frequenze e limiti | F1 |
| 14 | Progressi: sintesi e suggerimento in cima | U3 |
| 15 | Costruttore con barra fissa kcal/proteine e −/+ grandi | U4 |
| 16 | Spesa: "Prossimi 3 giorni", "Genera lista" fisso, condividi in testata | U18, U19 |
| 17 | Preferiti/ultimi usati, copia giorno, pasti fuori casa | F8, F9, F10 |

### Fase 3 — funzioni avanzate
Piano della settimana A/B collegato alla spesa (F5), statistiche settimanali e aderenza (F16), Chiedi a Claude più ricco con import di ricette (F17), giorni ON da Salute/Calendario (F7), alimenti utente e codice a barre (F11), condivisione con il papà senza server (F19), acqua e porzione diversa per il papà (F15, F12).

Nota iOS: le notifiche push di una PWA richiedono un server; i promemoria realistici sono una card "Da fare oggi" nell'app e file `.ics` per il Calendario.
