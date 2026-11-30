# Piano dei lavori: correzione di U1–U29 e realizzazione di F1–F26

Fonti: `docs/analisi/ux.md` (U = problemi di usabilità), `docs/analisi/funzioni.md` (F = proposte). Ogni pacchetto lavora sul proprio branch, solo nei propri file, e viene unito sul branch di integrazione `claude/peaceful-albattani-21wg97` con `npm test` verde. `app/sw.js` lo rigenera solo il coordinatore (`node tools/genera-precache.mjs`).

## Regole comuni
- Valgono SPEC.md §0 e le regole di progetto: niente build, niente dipendenze npm a runtime, italiano, valori nutrizionali calcolati solo dal codice (`app/nutrizione`), nessun dato personale reale nel repository.
- Le API esistenti di `app/nucleo/**` e `app/nutrizione/**` restano compatibili: si possono AGGIUNGERE funzioni, non cambiare firme o comportamenti esistenti.
- Nuove chiavi dello store: facoltative, con valore predefinito letto dal modulo che le usa (nessuna migrazione necessaria per chiavi nuove). Il backup esporta tutte le chiavi dello store.
- Ogni pacchetto aggiunge test (`node --test`) per la logica pura e prova la resa con Playwright/Chromium a 390×844, tema chiaro e scuro (`tests/integrazione/browser/`).
- Bersagli tattili ≥ 44×44 px, testo dei campi ≥ 16 px, contrasto AA (token di `app/stile/token.css`).

## Pacchetti, ondate e perimetri

| Ondata | Pacchetto | Perimetro (solo questi file) | Voci |
|---|---|---|---|
| 1 | **A — Fondamenta e Impostazioni** | `app/nucleo/**`, `app/stile/**`, `app/impostazioni/**`, `app/index.html`, `index.html`, `app/manifest.webmanifest`, `tools/**` (non `app/sw.js`), `tests/nucleo/**`, `tests/impostazioni/**`, `tests/prestazioni/**` | U7 (infrastruttura toast con "Annulla"), U9, U10, U11, U13, U21, U22, U23, U24, U28, U29, F11 (alimenti utente nel catalogo + gestione in Impostazioni), F21, F22, F23, F25, F26 (prestazioni con 12 mesi di dati) |
| 1 | **D — Ricette e Costruttore** | `app/ricette/**`, `app/costruttore/**`, `tests/ricette/**`, `tests/costruttore/**` | U1 (parte Ricette), U4, U15, U16, U17, F8 |
| 2 | **C — Oggi, piano della settimana, nutrizione** | `app/oggi/**`, `app/piano/**` (nuova cartella), `app/nutrizione/**` (solo aggiunte), `tests/oggi/**`, `tests/piano/**`, `tests/nutrizione/**` | U2, U5, U6, U7 (uso in Oggi), U14, U27, F1, F2, F3, F4, F5, F6, F9, F10, F15, F18, F24 |
| 2 | **E — Progressi, Salute, Claude** | `app/progressi/**`, `app/salute/**`, `app/claude/**`, `tests/progressi/**`, `tests/salute/**`, `tests/claude/**`, `docs/iphone.md` | U1 (parte Importa), U3, U12, U25, U26, F7, F16, F17, F20 |
| 3 | **B — Spesa e condivisione** | `app/spesa/**`, `tests/spesa/**` | U8, U18, U19, U20, F12, F13, F14, F19 |
| 4 | **V — Verifica** | `docs/verifica-2.md`, `tests/integrazione/**` | controllo di tutte le voci |

`app/nucleo/registro.js` può ricevere nuove schermate solo dal pacchetto A (es. onboarding).

## Contratti condivisi (chiavi dello store e funzioni)
- `ultimoBackup` (A scrive): stringa ISO della data dell'ultimo export riuscito. C la legge per la card "Da fare oggi".
- `alimentiUtente` (A scrive): array di alimenti con lo stesso schema di `app/dati/alimenti.json` (id con prefisso `u-`, campo `fonte`); il catalogo (`ctx.catalogo`) li include come gli altri alimenti.
- `giorniOnAbituali` (C scrive e legge): array di 7 booleani, lunedì → domenica.
- `pianoSettimana` (C scrive): `{ "AAAA-MM-GG": { pranzo: idRicetta|null, cena: idRicetta|null, tipo: "ON"|"OFF", pizza: bool } }`. C esporta da `app/piano/settimana.js` la funzione pura `pastiPianificati(pianoSettimana, menu, dataISO) → { tipo, pranzo, cena, pizza }`. B la usa per la spesa "dalla settimana".
- `aggiustamentoKcal` (esistente, numero): C esporta da `app/nutrizione/aggiustamento-porzioni.js` la funzione pura `porzioniAggiustate(pasto, kcalExtra, catalogo, piano) → pasto` che distribuisce le kcal extra sulle porzioni A/D di pranzo e cena; Oggi e Spesa la applicano. E mostra in Progressi l'effetto di "Applica" con un collegamento a Oggi.
- `allenamenti` (E scrive dall'import Salute): `{ "AAAA-MM-GG": { minuti: number, tipi: string[] } }`. C la legge per suggerire il giorno ON (F7).
- `acqua` (C): `{ "AAAA-MM-GG": ml }`.
- `storicoSpese` (B): array di liste salvate.
- `preferiti` (D scrive, già unito): `{ alimenti: [{ alimentoId, grammiTipici }], ricette: [id] }`, letto e scritto tramite `app/ricette/preferiti.js`. C lo usa per le scorciatoie preferiti/ultimi usati negli extra di Oggi.
- `mantenimento` (E scrive, già unito): vedi `app/salute/mantenimento.js`. C DEVE usare `kcalMantenimento(m, oggi)` (oppure `obiettivoEffettivo(piano, tipo, { aggiustamentoKcal, mantenimento, oggi })`) per calcolare gli obiettivi del giorno in Oggi: obiettivi = `obiettiviDelGiorno(piano, tipo, aggiustamentoKcal + kcalMantenimento(...))`. Così F20 è completo.
- `allenamenti` (E scrive, già unito): C mostra in Oggi il suggerimento ON quando c'è un allenamento oggi/ieri (F7).
- API del pacchetto A (già unito): `ctx.annullabile(chiavi, azione, messaggio, {durata, tipo})` (toast con "Annulla" che ripristina le chiavi), `ui.toastAnnulla(msg, onAnnulla)`, `ui.rinfresca(contenitore, disegna)` (ridisegno che conserva focus/scroll/details), `ui.apriFoglio({fine})`, `ctx.impostaTitolo(testo)`, `ctx.impostaIndietro(href, etichetta)`, `statoBackup(store, oggiISO)` in `app/nucleo/backup.js` → `{ultimo, giorni, haDati, serve}` per la card "Da fare oggi". Token CSS nuovi: `--md-bordo-forte`, `--md-accento-testo`, `--md-on-testo`. Schema dati versione 2; il backup include tutte le chiavi dati.
- API del pacchetto C (già unito): `pastiPianificati(pianoSettimana, menu, data, {giorniOnAbituali}) → {tipo, pranzo, cena, pizza}` e `selezioneSpesaDaPiano(piano, menu, date, {giorniOnAbituali}) → {pasti, tipi}` in `app/piano/settimana.js`; `porzioniAggiustate(pasto, kcalExtra, catalogo, piano)` (kcal extra per UN pasto) e `ripartisciKcalExtra(kcalGiorno) → {pranzo, cena}` in `app/nutrizione/aggiustamento-porzioni.js`; `vociPasto` accetta l'opzione `cenaON` (da `impostazioni.cenaON`); `vistaGiorno` accetta `kcalObiettivoExtra`, `pianoSettimana`, `giorniOnAbituali`, `aggiustaPorzioni`, `cenaON`. Chi calcola una giornata (Spesa, Claude, Progressi) deve passare le stesse opzioni di Oggi, così i numeri coincidono.
