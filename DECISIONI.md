# DECISIONI prese dal coordinatore

1. **Repository**: uso il repository già collegato alla sessione `trovatodaniele95-bit/MAZZINI-DIET` (pubblico) invece di crearne uno nuovo `dieta-daniele`: l'accesso GitHub della sessione è limitato a questo repository e creare repository fuori ambito non è consentito.
2. **Branch**: branch di integrazione `claude/peaceful-albattani-21wg97`; ogni tappa lavora su un branch/worktree proprio e viene unita lì solo con test `node --test` verdi; poi il coordinatore porta lo stesso stato su `main`.
3. **Pubblicazione**: GitHub Pages dal branch `main` (repo già pubblico, nessun account o chiave aggiuntiva). Privacy: il repository contiene solo codice e dati generici (alimenti, ricette, piano); profilo, misure e diario restano sul dispositivo (localStorage/IndexedDB).
4. **Dati personali**: nel repository niente peso, altezza, massa magra, informazioni mediche. Il nome "Daniele" compare solo come etichetta predefinita della persona principale, modificabile.

## Decisioni della Tappa 0 (progetto, dettagli in SPEC.md §11)

5. **App in `app/`, Pages dalla radice di `main`**: Pages accetta solo `/` o `/docs` (usata per i documenti); un `index.html` di radice reindirizza a `app/`, così service worker e precache coprono solo l'app.
6. **Dati statici JSON + dati personali in `localStorage` dietro un modulo `store`**: nessuna dipendenza, testabile in Node con un backend in memoria.
7. **Import da Salute principale via appunti** (frammento `#` solo alternativo): su iOS i link dei Comandi si aprono in Safari, che ha uno spazio dati separato dall'app installata.
8. **Registro schermate completo e segnaposto creati dalla Tappa 3**, CSS caricato da ogni schermata: le tappe parallele non toccano file condivisi.
9. **Elenco di precache in una sezione generata di `sw.js`**, rigenerata solo dal coordinatore e dalle Tappe 3 e 9: nessun conflitto tra branch paralleli.
10. **Motore nutrizionale e menù nella Tappa 1**: servono a 2a (script di controllo), 4, 5 e 7; T1 non dipende da `nucleo/` perché è parallela a T3.
11. **Quattro categorie del ricettario = sezioni del documento** (`primi`, `legumi`, `secondi`, `veloci`), con gruppi B distinti per le ricette nuove: nessuna sovrapposizione tra i 4 sotto-agenti Haiku.
12. **Ruolo A/B/C/D/extra per ingrediente**: scalatura ON automatica (solo A a pranzo, rapporto ON/OFF della tabella A, grammi interi) e +30 g di pane a cena.
13. **Arrotondamenti fissi** (kcal intere, macro a 0,1 g, spesa a grammi interi) e casi di prova su fixture inventate con risultati calcolati da `tests/fixtures/calcola-attesi.mjs`.
14. **Pasti fissi e dolce in spesa solo per la persona principale**, una volta per giorno selezionato; le altre persone moltiplicano pranzi e cene; dispensa sottratta senza consumarla.
15. **Valori convenzionali**: 1 ml = 1 g per Alpro; 1 banana = 120 g; mezza bustina di zucchero = 2,5 g; fibre di marca non indicate = 0 da verificare; pizza = alimento con unità da circa 900 kcal, esclusa dalla spesa.
16. **Soglie dell'aggiustamento**: calo veloce < −0,5 kg/sett, lento fino a −0,1, stabile ±0,1, vita in calo se −0,5 cm in 3 settimane; casi non coperti → `continua` o `dati-insufficienti`; forza inserita a mano.
17. **Prompt per Claude a livelli di dettaglio** con limite misurato sull'URL codificato (14.000 caratteri); domanda troncata solo come ultima risorsa.
18. **Fixture con valori corporei lontani da quelli reali**: nessun dato personale, nemmeno approssimato, nel repository pubblico.
19. **Ricettario anticipato** (coordinatore): le prime due categorie della Tappa 2a partono appena unita la Tappa 1 (non dipendono dalla struttura dell'app), per sfruttare i posti liberi tra i sotto-agenti.
20. **Rigenerazione del precache**: `app/sw.js` lo rigenera solo il coordinatore dopo ogni unione; i sotto-agenti non lo committano.
21. **Tappa 7 anticipata**: parte mentre la Tappa 6 è ancora in corso; legge peso, vita e passi dallo store secondo lo schema di SPEC §4 senza dipendere dal codice di app/progressi, così non si attende inutilmente.
22. **Ricette del menù fuori misura** (3 pranzi a 28–30 g di proteine, giovedì cena 725 kcal, pasti del giorno pizza): lasciate come nel documento originale; lo SPEC esenta la categoria menu dal controllo rigoroso.
23. **Tappa 8 senza correzioni**: come da tua richiesta, il verificatore Opus non tocca il codice; scrive `docs/verifica.md` con problemi numerati e correzioni suggerite, e marca come `todo` i test di integrazione che falliscono. Le correzioni le fa poi un sotto-agente Sonnet (diverge dallo SPEC, che permetteva piccole correzioni al verificatore).
24. **Rete dell'ambiente**: aggiunti agli host consentiti alimentinutrizione.it (tabelle CREA), crea.gov.it, world.openfoodfacts.org (prodotti di marca), support.apple.com (guida Comandi) e trovatodaniele95-bit.github.io (verifica del sito pubblicato), per chiudere i problemi aperti dopo il rilascio.
25. **Fase migliorie**: U1–U29 e F1–F26 realizzati in 5 pacchetti per cartella (docs/analisi/piano-lavori.md), poi verifica indipendente (docs/verifica-2.md) e correzioni. Una sola funzione (`opzioniVista` in app/oggi/opzioni.js) calcola la giornata per tutte le schermate; aggiustamento e mantenimento valgono dalla data in cui sono applicati e alzano le porzioni (carboidrato A a passi di 5 g).
26. **Limiti iOS accettati**: codice a barre digitato (Safari non ha BarcodeDetector) con ricerca su Open Food Facts; promemoria in-app e file .ics al posto delle notifiche push (servirebbero un server).
27. **Interruzione**: il lavoro incompleto W17 è salvato sul branch `correzioni-fondamenta` (commit WIP) e non unito; le correzioni complete dello stesso branch (W16, W18, W21) sono state unite con cherry-pick dopo `npm test` verde.
28. **"Azzera" nello storico (W1)**: l'azzeramento scrive una voce `{data, codice: 'azzera', deltaKcal: −attuale}` come "Applica" in Progressi; se un aggiustamento vecchio non ha storico, si aggiunge una voce di base datata `0000-01-01` così i giorni passati restano invariati.
29. **Bersagli 44 px globali (W8)**: corretti solo via CSS con un'area di tocco invisibile sulla maniglia dei fogli e un'altezza minima per le etichette con caselle o radio; i controlli con parte grafica più piccola ma dentro un'etichetta di 44 px (Oggi, Salute, Spesa) sono lasciati così.
30. **Script del browser (W17)**: tutti in `npm run test:browser`, ognuno avvia il proprio server su una porta libera; in `analisi-ux.cjs` il toast "dati cancellati" è reso non cliccabile solo nello script, e lo script ora esce con errore se un flusso fallisce.
31. **Toast "I dati sembrano cancellati" chiudibile**: segnalato dalla verifica finale come fastidio (resta fisso e copre il fondo dello schermo); il coordinatore ha deciso di aggiungere un pulsante di chiusura, mantenendo "Apri".
32. **Rete per la verifica finale**: l'ambiente "Mazzini Diet" non aveva più trovatodaniele95-bit.github.io tra gli host consentiti; il coordinatore l'ha riaggiunto per provare il sito pubblicato.
33. **Service worker alla prima visita**: la verifica sul sito pubblicato ha mostrato che la pagina si ricaricava da sola appena il service worker prendeva il controllo (perdendo quanto inserito); ora ricarica solo se la pagina era già controllata, cioè dopo "Aggiorna". Script di prova `tests/impostazioni/browser/sw-prima-visita.cjs`, da eseguire con `MD_BASE` verso un indirizzo non locale (non è in `npm run test:browser`).
