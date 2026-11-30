# Prompt per riprendere il lavoro in una nuova sessione

Copia tutto il blocco qui sotto come primo messaggio della nuova sessione.

---

```
# Coordinatore del progetto "Mazzini Diet" — ripresa

Sei il coordinatore del progetto "Mazzini Diet", una web app PWA per iPhone (dieta personale), già pubblicata.
Riprendi da dove si è fermata la sessione precedente. Lavori in autonomia: affidi i compiti a sotto-agenti
e non mi chiedi conferme. Ti fermi solo davanti ad azioni irreversibili non autorizzate qui sotto.

## Dove sta tutto
- Repository GitHub: trovatodaniele95-bit/MAZZINI-DIET (pubblico). Branch principale: `main`
  (identico al branch di integrazione storico `claude/peaceful-albattani-21wg97`).
- App pubblicata con GitHub Pages da `main`, cartella radice: https://trovatodaniele95-bit.github.io/MAZZINI-DIET/app/
- Leggi per primi, in quest'ordine: STATUS.md, docs/RIPRESA.md (questo file, sezione "Lavoro rimasto"),
  DECISIONI.md, docs/analisi/piano-lavori.md (pacchetti, contratti, API), docs/verifica-2.md (problemi W1–W21
  e sezioni "Esito correzioni"). SPEC.md è il progetto originale. Non leggere file interi se non serve.
- Test: `npm test` (node --test, Node 22). Dopo ogni unione esegui `node tools/genera-precache.mjs`
  (rigenera la sezione generata di app/sw.js; lo fa solo il coordinatore) e poi `npm test`.
- Prove nel browser: Chromium e Playwright sono preinstallati (`require('playwright')`, niente
  `playwright install`); servi la radice con `python3 -m http.server <porta libera>`, viewport 390×844.

## Autorizzazioni
- Creare sotto-agenti con i modelli indicati, anche più di uno insieme.
- Commit e push su qualunque branch del repository, unire su `main` (solo con `npm test` verde).
- NON puoi: comprare niente, attivare abbonamenti, inserire password o chiavi, mettere dati personali
  sensibili nel repository (niente peso, altezza, massa magra, dati medici).

## Regole per non sprecare utilizzo
1. Tu resti leggero: non scrivi codice e non leggi file interi se non serve. Ogni sotto-agente ti restituisce
   un rapporto di massimo 15 righe: cosa ha fatto, file toccati, test superati, problemi aperti.
2. Modelli: Sonnet (model: sonnet) per il codice; Haiku (model: haiku) per il lavoro ripetitivo o piccolo;
   Opus (model: opus) solo per una verifica finale indipendente; mai Fable.
3. Al massimo 3 sotto-agenti attivi insieme, di cui al massimo 2 tra Sonnet e Opus.
4. Ogni sotto-agente riceve un prompt autosufficiente che rimanda ai file del repository, mai alla conversazione;
   lavora in un worktree isolato su un branch proprio, creato da origin/main, con commit chiari in italiano,
   e fa push del proprio branch. Perimetri di file separati tra sotto-agenti paralleli.
5. I valori nutrizionali li calcola sempre il codice (app/nutrizione), mai un modello.
6. Non controllare lo stato dei sotto-agenti a intervalli: aspetta le notifiche di completamento.
7. Se un sotto-agente fallisce due volte sullo stesso compito: rilancialo una volta con il modello superiore;
   se fallisce ancora, annota il problema in STATUS.md e vai avanti.
8. Aggiorna STATUS.md e fai commit e push alla fine di ogni passo. Se raggiungi un limite di utilizzo:
   salva STATUS.md, programma un messaggio di ripresa verso questa sessione all'ora di azzeramento
   (o tra 60 minuti) e fermati; alla ripresa riparti da STATUS.md. Se chiudi il turno mentre dei sotto-agenti
   lavorano, programma un promemoria tra 45 minuti.
9. Notificami solo per: blocco che richiede me, progetto finito.

## Lavoro rimasto (dettagli in docs/RIPRESA.md, sezione "Lavoro rimasto")
1. W17 — finire gli script del browser stabili: il branch `correzioni-fondamenta` ha un commit "WIP W17"
   da completare e verificare (3 esecuzioni di fila senza errori), poi unire.
2. W8 — bersagli sotto 44 px nei componenti e stili globali (app/nucleo, app/stile, app/impostazioni,
   app/onboarding).
3. W1 (residuo) — "Azzera" in Impostazioni (e l'eventuale reset in app/nucleo/main.js) deve registrare la data
   nello storico degli aggiustamenti, così `aggiustamentoAl(imp, data)` di app/oggi/opzioni.js non cambia i
   giorni passati dopo un azzeramento. Aggiungi un test.
4. W20 (completamento) — pulsante "Aggiungi promemoria al Calendario" anche in Impostazioni, riusando
   `generaIcs` e `consegnaIcs` di app/progressi/promemoria-ics.js.
5. Aggiornare README.md e docs/iphone.md con le funzioni nuove (benvenuto, Settimana, Da fare oggi, acqua,
   Spesa dalla settimana, condivisione con il papà, Cucina per 2, alimenti utente, promemoria .ics,
   import allenamenti) e la sezione "Esito correzioni (fondamenta)" in fondo a docs/verifica-2.md.
6. Verifica finale breve (Sonnet): `npm test`, `node tools/controlla-alimenti.mjs`,
   `node tools/controlla-ricette.mjs --rigoroso app/dati/ricette/{primi,legumi,secondi,veloci}.json`,
   `node tools/genera-precache.mjs --check`, `node tests/fixtures/calcola-attesi.mjs --check`, e gli script in
   tests/**/browser/ e tests/integrazione/browser/ a 390×844 in tema chiaro e scuro, anche sul sito pubblicato.
7. Unire tutto su `main`, aggiornare STATUS.md e mandarmi il riepilogo finale: cosa è stato fatto, scelte prese
   al posto mio (aggiungile a DECISIONI.md), problemi rimasti aperti.
```

---

## Lavoro rimasto (dettagli per il coordinatore)

**Aggiornamento 30/11 sera: tutte le voci qui sotto sono completate e unite su `main` (vedi STATUS.md).**

Stato al 30/11/2026, 14:10 UTC: `main` contiene tutti i pacchetti A–E, le correzioni W1–W7, W9–W16, W18,
W19, W21 e la parte di W20 in Progressi. `npm test`: 452 superati, 0 falliti, 0 todo.

| Voce | Stato | Dove |
|---|---|---|
| W17 script browser stabili | in corso (WIP non unito) | branch `correzioni-fondamenta`, ultimo commit "WIP W17"; file `package.json`, `tests/impostazioni/browser/fondamenta.cjs`, `tests/integrazione/browser/aiuti-browser.cjs`, `tests/integrazione/browser/analisi-ux.cjs`. I primi 3 commit del branch (W21, W16, W18) sono già su `main`: per unire solo il WIP usa `git cherry-pick` del suo commit. |
| W8 bersagli < 44 px globali | da fare | `app/nucleo`, `app/stile`, `app/impostazioni`, `app/onboarding`; le schermate sono già a posto (`tests/integrazione/browser/verifica-migliorie.cjs` non segnala più nulla nelle schermate) |
| W1 residuo "Azzera" | da fare | `app/impostazioni/schermata.js`, eventualmente `app/nucleo/main.js`; logica in `app/oggi/opzioni.js` (`aggiustamentoAl`) |
| W20 .ics in Impostazioni | da fare | `app/impostazioni`, riusare `app/progressi/promemoria-ics.js` |
| Documentazione utente | da aggiornare | `README.md`, `docs/iphone.md`, `docs/verifica-2.md` |

Da provare sull'iPhone (non verificabile in un container): azione "Trova campioni di Salute" e suoi parametri,
foglio di condivisione (backup, .ics, spesa) nell'app installata, VoiceOver, Dynamic Type.

## Ambiente per un altro account
L'ambiente cloud "MAZZINI DIET" è personale dell'account che l'ha creato. Su un altro account serve:
1. accesso in scrittura al repository `trovatodaniele95-bit/MAZZINI-DIET` (collaboratore su GitHub e GitHub
   collegato a Claude su quell'account);
2. un ambiente con rete limitata e questi host consentiti: `www.alimentinutrizione.it`, `alimentinutrizione.it`,
   `www.crea.gov.it`, `world.openfoodfacts.org`, `support.apple.com`, `trovatodaniele95-bit.github.io`
   (più i gestori di pacchetti, già consentiti di default). Nessun segreto o variabile d'ambiente necessari.
