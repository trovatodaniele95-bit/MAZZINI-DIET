# Revisione di design: Mazzini Diet

Revisione indipendente secondo le Human Interface Guidelines di Apple (skill `apple-design`). Data: 2026-11-30. Versione esaminata: `origin/main` (precache `v-14ac58aa1e`). Nessun file dell'app è stato modificato.

## Sintesi

Mazzini Diet è una PWA personale per seguire un piano alimentare a giornate OFF/ON. La tesi della schermata principale, Oggi, è chiara: "cosa mangio adesso e quanto mi manca". L'elemento che la rende riconoscibile è la coppia **OFF viola / ON lime**, ripresa in ogni schermata. Le fondamenta sono buone: i colori di testo dei token superano 4,5:1 in entrambi i temi (una sola coppia a 4,43:1), nessun controllo misurato scende sotto 44 × 44 px, le aree sicure sono gestite e `prefers-reduced-motion` è rispettato. Tre punti però non superano la soglia di accessibilità: il testo dinamico è bloccato a 24 px (141 %) e l'interfaccia si rompe già a quella dimensione; la scheda selezionata si distingue solo per il colore (1,11:1 rispetto alle altre); i pasti saltati scendono a 2,82:1. Ci sono poi attriti di navigazione tipici di iPhone: indietro mancante o doppio, icona Impostazioni che sembra un sole, barra di stato da verificare in tema chiaro.

**Valutazione complessiva: Problemi critici** (3 critici, 6 di priorità alta, 8 media, 5 bassa, più 3 note di mestiere).

### Contesto, metodo e limiti

- **Piattaforma**: web app (HTML, CSS e JS senza framework) installata sulla Home di iPhone, modalità `standalone`. Le fondamenta (accessibilità, colore, tipografia, layout, scrittura) valgono per intero. Le convenzioni iOS (barra schede, fogli, indietro con lo scorrimento) valgono come principi, perché l'app vuole sembrare a casa su iPhone. Lessico tradotto con `references/cross-platform.md`: "Dynamic Type" = dimensione del testo di sistema (`font: -apple-system-body` e `rem`), "tab bar" = `.md-tabbar`, "sheet" = `apriFoglio()`, "semantic colors" = proprietà CSS `--md-*`.
- **Materiale**: codice di `app/` e screenshot Playwright (Chromium, 390 × 844, `deviceScaleFactor` 1, user agent Safari iOS, tema chiaro e scuro) di Benvenuto, Oggi, Settimana, Ricette, una ricetta, Spesa, Progressi (che contiene peso, vita, passi e sonno da Salute), Importa da Salute, Impostazioni, Costruttore, due fogli dal basso, la finestra di conferma e i toast. Dati di prova inventati: 27 giorni di diario e misure, due persone. Gli screenshot stanno fuori dal repository.
- **Contrasti**: calcolati con la formula WCAG dai valori esadecimali di `app/stile/token.css`, con le trasparenze (`color-mix`, `opacity`) composte sullo sfondo reale. Le dimensioni sono misurate con `getBoundingClientRect` e `getComputedStyle`.
- **Limiti**: Chromium non è Safari. Non sono verificabili qui la barra di stato `black-translucent` in modalità standalone, VoiceOver, il gesto di scorrimento da bordo e il comportamento di `font: -apple-system-body`: in Chromium `1rem` = 16 px, su iPhone alla dimensione predefinita `1rem` = 17 px. La dimensione massima del testo è simulata impostando `font-size` su `html` (24 px e 34 px).
- **Riferimenti caricati** (12 pagine HIG più 2 guide): `accessibility.md`, `layout.md`, `typography.md`, `color.md`, `designing-for-ios.md`, `tab-bars.md`, `sheets.md`, `alerts.md`, `dark-mode.md`, `feedback.md`, `icons.md`, `liquid-glass.md`; `cross-platform.md`, `code-audit.md`. Dove nessuna pagina copre un punto, è indicato come giudizio.

---

## Critici

### C1. Il testo dinamico è limitato al 141 % e già a quella dimensione la barra delle schede e la Spesa si sovrappongono

- **Cosa**: `limitaDimensioneTesto()` (`app/nucleo/main.js:35-40`) ferma la radice a 24 px, cioè 24/17 = **141 %** della dimensione predefinita di iOS. Le dimensioni accessibili di iOS arrivano a 53 pt per il corpo (AX5), il 312 %. Già a 24 px le etichette della barra schede, che scalano con `--md-t-xs: .75rem` (`app/stile/base.css:69`), non entrano nei loro 78 px: "Costruttore" misura 99 px e "Progressi" 82 px. Sullo schermo si leggono "CostruttoreRicette" attaccate e "Progressi" tagliato. Il controllo segmentato della Spesa (5 voci) sovrappone "Dispensa", "Persone" e "Altro". A 34 px (200 %) "Costruttore" arriva a 140 px su 78. Anche le tacche dei grafici sono fisse a 11 px (`app/progressi/progressi.css:14`) e non scalano.
- **Perché**: `accessibility.md › Vision`: "Ideally, give people the option to enlarge text by at least 200 percent". `typography.md › Supporting Dynamic Type`: "Make sure your app's layout adapts to all font sizes", e "Consider adjusting your layout at large font sizes … consider using a stacked layout". `typography.md › Conveying hierarchy`: "when people increase text size … they don't expect the tab titles to increase in size."
- **Correzione**:
  1. `app/nucleo/main.js:35-40`: alzare il limite ad almeno 34 px (200 %) oppure toglierlo. Il commento in `app/stile/base.css:4` va aggiornato di conseguenza.
  2. `app/stile/base.css:69`: le etichette delle schede non seguono il testo dinamico, come nelle app di sistema: `font-size: 11px` fisso (minimo iOS, `typography.md › Ensuring legibility`), `white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%`. Eventualmente si accorcia "Costruttore" in "Piatto" (vedi A3).
  3. `app/spesa/spesa.css:21`: il segmentato a 5 voci va a capo (`.sp .md-seg { flex-wrap: wrap }`) oppure scende a 3 voci (vedi A14).
  4. `app/progressi/progressi.css:14` e `:19`: tacche e valore del grafico in `rem` (`.6875rem` e `.75rem`) invece di 11 e 12 px.
  5. Prova di accettazione: le schermate Oggi, Spesa, Ricetta e Progressi a `html { font-size: 34px }` senza sovrapposizioni né scorrimento orizzontale.

### C2. La scheda selezionata si distingue solo per il colore

- **Cosa**: la voce attiva cambia solo `color` (`app/stile/base.css:72`): `#0E7490` contro `#55657A` nel tema chiaro, **1,11:1** di luminanza tra loro (nel tema scuro `#22D3EE` contro `#8A9BB0`, 1,57:1). Le icone sono a tratto in entrambi gli stati (`app/stile/base.css:75`, `fill: none`), con lo stesso peso dell'etichetta. In scala di grigi, o per una persona con deficit nella visione dei colori, non si capisce in quale sezione ci si trova. Lo stato `aria-current="page"` arriva a VoiceOver, ma la vista non ha nessun indizio oltre alla tinta.
- **Perché**: `accessibility.md › Vision`: "Offer visual indicators, like distinct shapes or icons, in addition to color to help people perceive differences in function and changes in state." `tab-bars.md › Best practices`: "Prefer filled symbols or icons for consistency with the platform."
- **Correzione**: `app/stile/base.css:72`: aggiungere `.md-tabbar__voce[aria-current="page"] svg { fill: currentColor; stroke-width: 0 }` con varianti piene in `app/nucleo/icone.js` (per esempio `oggi-pieno`, `ricette-pieno`, …; `main.js:168-169` usa la variante piena per la voce attiva). In più, per l'etichetta attiva, `font-weight: 700` invece di 600. Le icone a tratto restano per le voci non attive.

### C3. I pasti saltati scendono sotto 3:1

- **Cosa**: `.oggi-pasto--saltato { opacity: .65 }` (`app/oggi/oggi.css:47`) sbiadisce l'intera card. Il testo secondario (macro, "5 alimenti") diventa `#909BA9` su `#FFFFFF`, cioè **2,82:1**; le kcal in accento diventano **2,77:1**; nel tema scuro il secondario è **3,39:1**. Sono testi da 14 px, quindi la soglia è 4,5:1. Anche i pulsanti della card perdono contrasto e restano attivi.
- **Perché**: `accessibility.md › Vision`, tabella dei contrasti: "Up to 17 pts · All · 4.5:1". `dark-mode.md › Dark Mode colors`: "make sure the contrast ratio between colors is no lower than 4.5:1".
- **Correzione**: `app/oggi/oggi.css:47`: togliere `opacity`. Lo stato "saltato" si mostra con la forma e con il testo: titolo barrato (c'è già, riga 48), un'etichetta "Saltato" in `--md-testo-2` (5,95:1) accanto al titolo e lo sfondo della card a `--md-superficie-2`. Così lo stato non si affida né alla trasparenza né al colore.

---

## Miglioramenti

### Alta

#### A1. Barra di stato bianca su intestazione chiara (da verificare su iPhone)

- **Cosa**: `app/index.html:9` dichiara `apple-mobile-web-app-status-bar-style` = `black-translucent`. In modalità standalone questo valore disegna ora, batteria e rete in bianco sopra il contenuto. Nel tema chiaro l'intestazione è `#F4F6FA` all'88 % su sfondo `#F4F6FA`: bianco su quel colore fa **1,07–1,08:1**. Se il comportamento è quello documentato da Safari, nel tema chiaro la barra di stato è invisibile. Nel tema scuro (`#0A0E14`) va bene. Il punto non si può provare in Chromium ed era già segnalato come non verificato in `docs/analisi/ux.md`.
- **Perché**: `designing-for-ios.md › Best practices`: "Adapt seamlessly to appearance changes — like device orientation, Dark Mode, and Dynamic Type". `layout.md › Guides and safe areas`: "Respecting the safe area is essential to make sure system UI and hardware features … don't obstruct content".
- **Correzione**: verificare su iPhone con l'app installata, tema chiaro. Se il testo è bianco, cambiare `app/index.html:9` in `content="default"` e aggiungere due meta `theme-color` con `media` (`(prefers-color-scheme: light)` → `#F4F6FA`, `dark` → `#0A0E14`). In `app/nucleo/main.js:25-32` si aggiorna il solo `theme-color` già presente. Poi si ricontrolla che `env(safe-area-inset-top)` in `app/stile/base.css:35` non lasci uno spazio doppio. Nello stesso giro, `app/manifest.webmanifest`: `background_color` `#0A0E14` mostra una schermata di avvio scura anche a chi usa il tema chiaro. Usare `#F4F6FA`, oppure accettarlo come scelta di marca.

#### A2. Indietro mancante, doppio o senza gesto

- **Cosa**:
  - **Importa da Salute** (`#/importa`, `app/salute/schermata-importa.js`) non chiama `impostaIndietro`: non c'è un pulsante Indietro e nessuna scheda è evidenziata. Si arriva da Progressi e si esce solo dalla barra schede.
  - **Impostazioni** (dall'icona nell'intestazione) non ha né Indietro né una scheda attiva.
  - **Ricetta** ha due "indietro": "‹ Ricette" nell'intestazione (`app/ricette/schermata.js:261`) e una freccia nel contenuto (`app/ricette/schermata.js:372`, "Torna alle ricette"). Ha anche due titoli: "Pasta zucchi…" troncato nell'intestazione e l'h1 sotto. L'editor ripete lo schema (`:416` e `:418`).
  - In modalità standalone iOS non offre lo scorrimento dal bordo per tornare indietro e l'app non lo implementa.
- **Perché**: `designing-for-ios.md › Best practices`: "it's especially important to let people swipe to navigate back or initiate actions in a list row." `tab-bars.md › Best practices`: "If you hide the tab bar, people can forget which area of the app they're in." Lo stesso vale per una scheda che resta visibile ma senza selezione.
- **Correzione**:
  1. `app/nucleo/registro.js`: aggiungere `genitore` alle schermate non in barra: `importa → 'progressi'`, `impostazioni → null` (torna con `history.back()`). `app/nucleo/main.js:202-209`: se la schermata ha un `genitore`, evidenziare quella scheda e chiamare `impostaIndietro('#/' + genitore, titoloGenitore)`; per Impostazioni, "‹ Indietro" con `history.back()`.
  2. `app/ricette/schermata.js:372` e `:418`: togliere la freccia nel contenuto; resta quella dell'intestazione. L'intestazione mostra "Ricetta" o resta vuota quando la schermata ha il proprio h1, così il nome non compare due volte.
  3. `app/nucleo/main.js`: gestore di scorrimento dal bordo sinistro (`pointerdown` con `clientX < 20`, spostamento orizzontale > 80 px, verticale < 30 px → `history.back()`), attivo solo sulle schermate con Indietro. Il gesto orizzontale del riepilogo di Oggi (`app/oggi/schermata.js:166-180`) deve ignorare i tocchi che partono nei primi 20 px.

#### A3. L'icona Impostazioni è un sole, Oggi è un orologio

- **Cosa**: in `app/nucleo/icone.js:8` l'icona `impostazioni` è un cerchio con 8 raggi, lo stesso disegno del simbolo di luminosità e tema chiaro. Sta nell'intestazione di ogni schermata, accanto alla scintilla di Claude: chi la vede pensa a un interruttore del tema. `oggi` (`:3`) è un orologio, che su iPhone vuol dire Sveglia o Orologio. `costruttore` (`:4`) a 20–24 px si legge come un cestino o una borsa, proprio nella schermata dove compare anche l'icona `elimina` (cestino, `:11`).
- **Perché**: `icons.md › Best practices`: "icons work best when they use familiar visual metaphors that are directly related to the actions they initiate or content they represent."
- **Correzione**: `app/nucleo/icone.js`: `impostazioni` → ingranaggio (il "gearshape" di SF Symbols, per esempio un cerchio di r 3 dentro una corona dentata a 8 denti); `oggi` → calendario con il giorno ("calendar"); `costruttore` → piatto con forchetta e coltello ("fork.knife"), e l'etichetta "Costruttore" diventa "Piatto", che entra anche in 78 px a testo grande (vedi C1). Per ciascuna, le varianti piene richieste da C2.

#### A4. Lo stesso colore vuol dire cose diverse

- **Cosa**:
  - `--md-attenzione` (`#B45309`) vuol dire **sotto obiettivo** nelle barre di Oggi (`app/oggi/schermata.js:20`, `COLORE_STATO.sotto`) e nel piano (`app/piano/schermata.js:13`), ma **sopra il piano** nel foglio "Frequenze della settimana" (`app/oggi/fogli.js:15`, `sopra: 'var(--md-attenzione)'`: "Pesce 5/3 oltre il piano" in arancione). Lì "sotto" è grigio.
  - `--md-errore` (rosso) indica "sopra obiettivo" nelle barre: mangiare 5 g di grassi in più ha lo stesso colore di un errore di salvataggio.
  - `--md-accento` è sia il colore delle azioni (link, pulsanti fantasma, scheda attiva) sia quello di testi non toccabili: le kcal dei pasti (`app/oggi/oggi.css:45`) e il bordo della card "Prossimo pasto". `SPEC.md §7.1` lo assegna esplicitamente ad "azioni, focus, kcal".
  - `--md-c` è identico a `--md-attenzione` (`#B45309` / `#FBBF24`) e `--md-fibre` a `--md-on` (`token.css:19` e `:22`).
  - Verde "ok" e arancione "attenzione" differiscono per luminanza solo 1,09:1 (chiaro) e 1,15:1 (scuro). Nelle barre lo stato è affidato alla tinta (il numero c'è, il giudizio no).
- **Perché**: `color.md › Best practices`: "Avoid using the same color to mean different things … if you use your brand color to indicate that a borderless button is interactive, using the same or similar color to stylize noninteractive text is confusing." `color.md › Inclusive color`: "Avoid relying solely on color to … communicate essential information."
- **Correzione**:
  1. Una sola mappa stato → colore, usata da `app/oggi/schermata.js:20`, `app/oggi/fogli.js:15` e `app/piano/schermata.js:13`: `sotto` → `--md-testo-2`, `ok` → `--md-ok`, `sopra` → `--md-attenzione`. `--md-errore` resta per gli errori veri.
  2. `app/oggi/oggi.css:45`: `.oggi-pasto__kcal { color: var(--md-testo) }`. L'accento resta solo su ciò che si tocca.
  3. `app/nucleo/ui.js:246-272` (`barraMacro`): aggiungere lo stato in parole dopo il valore ("sotto", "nel piano", "oltre") in `--md-testo-2` e nell'`aria-label`.
  4. `app/stile/token.css`: eliminare `--md-c`, `--md-g` e `--md-fibre`, usati solo nella vetrina (`app/impostazioni/componenti.js:57-60`), oppure dar loro tinte distinte dagli stati.

#### A5. La casella "Stasera pizza" ha un bordo da 1,28:1

- **Cosa**: `.oggi-pizza .md-spunta` (`app/oggi/oggi.css:14`) usa `--md-bordo`: `#D5DCE6` su `#F4F6FA` = **1,28:1** (scuro `#243244` su `#0A0E14` = 1,49:1). La casella generica `.md-spunta` (`app/stile/componenti.css:114`) usa invece `--md-bordo-forte` (3,06–3,47:1). Nello screenshot di Oggi la casella vuota quasi scompare.
- **Perché**: `accessibility.md › Vision`: "it's important that there's enough contrast between foreground text and icons and background colors." Per i contorni dei controlli la soglia corrente è 3:1, la stessa che il progetto si è dato in `token.css:9`.
- **Correzione**: `app/oggi/oggi.css:14`: `border: 2px solid var(--md-bordo-forte)`. Meglio ancora, togliere la regola duplicata (righe 13-16) e riusare `.md-spunta`.

#### A6. Oggi è lunga 3.837 px e ripete i controlli

- **Cosa**: la pagina Oggi con dati di prova misura **3.837 px**, 4,5 schermate a 844 px. Il controllo OFF/ON compare due volte (`app/oggi/schermata.js:99` e `:157`, "anche in basso"). "Settimana" compare due volte con due significati: il pulsante fantasma (`:111`) apre la vista Settimana, la card "Settimana (previsto)" (`:185-188`) apre il foglio "Frequenze della settimana". Prima del primo pasto ci sono 7 blocchi: data, OFF/ON e pizza, 3 pulsanti fantasma, Prossimo pasto, riepilogo, Da fare oggi, frequenze, kcal mancanti.
- **Perché**: `designing-for-ios.md › Best practices`: "Help people concentrate on primary tasks and content by limiting the number of onscreen controls while making secondary details and actions discoverable with minimal interaction." `layout.md › Visual hierarchy`: "Use progressive disclosure to make layouts cleaner and easier to interact with."
- **Correzione**: in `app/oggi/schermata.js`:
  1. Togliere il secondo segmentato (`:157-158`). Quello in alto è a 124 px dal bordo superiore, ma la data e il tipo di giorno sono la stessa informazione e stanno meglio insieme.
  2. Rinominare la card in "Frequenze della settimana" (lo stesso titolo del foglio che apre).
  3. Raccogliere "Copia da…" e "Fuori casa" in un pulsante "Altro" che apre un menu o un foglio. "Settimana" resta come unico pulsante, accanto alla data.
  4. "Da fare oggi" si chiude dopo l'ultima voce rimandata e si riassume in una riga ("2 promemoria") quando ci sono pasti da segnare.

### Media

#### A7. Le schede della barra non ricordano dove si era

- **Cosa**: le voci della barra hanno `href` fissi (`app/nucleo/main.js:168-169`) e ogni cambio di schermata fa `window.scrollTo(0, 0)` (`:212`). Se da una ricetta si passa a Oggi e si torna su Ricette, si riparte dall'elenco, in cima. Toccare la scheda già attiva non fa nulla: l'hash è lo stesso, quindi non c'è `hashchange`. Su iPhone, invece, riporta in cima o alla radice della sezione.
- **Perché**: `tab-bars.md`: "let people quickly switch between sections of the view while preserving the current navigation state within each section."
- **Correzione**: `app/nucleo/main.js`: una mappa `ultima[sezione] = { hash, y }` aggiornata a ogni `mostra()`. L'`href` della voce punta a `ultima[sezione].hash` e lo scorrimento si ripristina a schermata montata. Al tocco sulla voce già attiva: se si è in una sotto-schermata, `naviga(sezione)`; altrimenti `scrollTo({ top: 0, behavior: 'smooth' })`.

#### A8. Fogli: "Fine" e ✕ fanno la stessa cosa, la maniglia promette un ridimensionamento che non c'è

- **Cosa**: `apriFoglio()` (`app/nucleo/ui.js:120-175`) mette sempre una ✕ in alto a destra (`:141`) e, nei fogli dal basso, anche un pulsante "Fine" in fondo (`:145-149`). Entrambi chiudono senza salvare nulla. La maniglia (`app/stile/componenti.css:135`) suggerisce un foglio ridimensionabile, ma esiste solo il trascinamento per chiudere, senza altezze intermedie. Inoltre è `#D5DCE6` su `#FFFFFF`, **1,38:1**. Un tocco sullo sfondo (`ui.js:170`) chiude anche il foglio "Chiedi a Claude" con una domanda già scritta, senza chiedere nulla.
- **Perché**: `sheets.md › Best practices`: "If you provide a Done button, always pair it with a Cancel button … Relying solely on the Done button implies that completing the task is the only way to exit the sheet." `sheets.md › Mobile (iOS, iPadOS)`: "A grabber shows people that they can drag the sheet to resize it", "In an iPhone app, consider supporting the medium detent", e "If people have unsaved changes in the sheet when they begin swiping to dismiss it, use an action sheet to let them confirm their action."
- **Correzione** in `app/nucleo/ui.js`:
  1. Un solo modo esplicito di chiudere. Nei fogli informativi, la ✕ resta (`aria-label` "Chiudi") e `fine` diventa `false` per impostazione predefinita. Nei fogli con modifiche, "Annulla" a sinistra e l'azione ("Salva", "Aggiungi") a destra nella testata, come su iPhone; il piede resta per l'azione principale nella zona del pollice.
  2. Nuova opzione `daSalvare: () => boolean`: se vera, il tocco sullo sfondo, il trascinamento e Esc chiedono "Eliminare le modifiche?" (pulsanti "Elimina modifiche" e "Continua a modificare").
  3. Maniglia: colore `--md-bordo-forte` (3,47:1 chiaro, 3,41:1 scuro). Oppure toglierla finché non esistono le altezze intermedie (in `componenti.css:127` `max-height: 88dvh` è l'unica altezza).

#### A9. Finestra di conferma: titolo generico, ✕ superflua, pulsante distruttivo con il focus

- **Cosa**: `conferma()` (`app/nucleo/ui.js:177-190`) ha sempre il titolo "Conferma" e, passando da `apriFoglio`, una ✕ accanto ad "Annulla". Il pulsante di conferma ha `autofocus` (`:185`): nello screenshot "Elimina" compare con l'anello di focus e sembra il pulsante predefinito.
- **Perché**: `alerts.md › Content`: "Avoid writing a title that doesn't convey useful information". `alerts.md › Buttons`: "If you want to encourage people to read an alert and not just automatically press Return to dismiss it, avoid making any button the default button." `alerts.md › Buttons`: "Always use the title 'Cancel' for a button that cancels an alert's action". "Annulla" è corretto e basta da solo.
- **Correzione**: `app/nucleo/ui.js`: `conferma(messaggio, { titolo, ok, annulla, pericolo })` con il titolo come domanda ("Eliminare la ricetta?") e il messaggio come conseguenza ("Non si può annullare."). In `apriFoglio`, nessuna ✕ quando `centro: true`. Il focus iniziale va sul contenitore (`tabindex="-1"`) o sul titolo, non su un pulsante.

#### A10. I toast spariscono in 3 secondi e il tipo è solo una riga colorata

- **Cosa**: `toast()` dura 3 s, 6 s con un'azione (`app/nucleo/ui.js:65`), senza pausa al tocco. Il tipo (ok, errore, attenzione) è solo un bordo sinistro di 4 px (`app/stile/componenti.css:160-162`). Nel tema scuro il toast è chiaro (`--md-testo` `#E6EDF5`) e il bordo verde su quel fondo fa **1,63:1**, l'arancione **1,41:1**: il tipo non si vede. Nel tema scuro, inoltre, un blocco quasi bianco abbaglia sopra un'interfaccia scura. Due toast insieme hanno larghezze diverse (screenshot) e coprono il contenuto sopra la barra.
- **Perché**: `accessibility.md › Cognitive`: "Minimize use of time-boxed interface elements … Prefer dismissing views with an explicit action." `feedback.md › Best practices`: "Make sure all feedback is accessible … using color, text, sound, and haptics". `color.md › Inclusive color`: non affidare lo stato al solo colore.
- **Correzione**:
  1. `app/nucleo/ui.js:65`: durata minima 5 s, 10 s con "Annulla", timer sospeso mentre il toast ha il focus o un dito sopra (`pointerenter`/`focusin` → `clearTimeout`).
  2. Un'icona per tipo (`spunta`, `info` per l'attenzione, un'icona di errore da aggiungere a `icone.js`) prima del testo.
  3. `app/stile/componenti.css:157`: nel tema scuro, sfondo `--md-superficie-2` con `--md-testo` (13,74:1) e bordo `--md-bordo-forte`, invece dell'inversione. `width: min(100%, 480px)` per avere larghezze uguali.

#### A11. Dodici dimensioni, cinque pesi e un monospazio per la prosa

- **Cosa**: le dimensioni misurate nelle schermate sono 12, 13, 14, 15, 16, 17, 18, 20, 22, 24, 28 e 40 px, con pesi 400, 500, 600, 650 e 700. Molte sono letterali fuori dai token (`oggi.css`, `ricette.css`, `costruttore.css`, `progressi.css`, `claude.css`: `.8125rem`, `.9375rem`, `1.0625rem`, `1.125rem`, `1.5rem`, `2.5rem`). Il monospazio `--md-font-num` (SF Mono) non è usato solo per le cifre: su Oggi sono in monospazio **67 nodi di testo**, comprese frasi come "legumi 4/4 · pesce 5/3 · carne bianca 2/2", "media 3 settimane −0,74 kg/sett · vita −1,4 cm" e "Giorni di controllo con la bilancia: 0/3". In Importa anche il segnaposto del campo è in monospazio (`app/salute/salute.css:4`). SF Mono è più largo e fa andare a capo prima.
- **Perché**: `typography.md › Conveying hierarchy`: "Minimize the number of typefaces you use, even in a highly customized interface." `typography.md › Using system fonts`: "Consider using the built-in text styles … a convenient and consistent way to convey your information hierarchy".
- **Correzione**: `app/stile/token.css`: una scala sui text style di iOS, in `rem` sulla base `-apple-system-body` = 17 pt: `--md-t-titolo-grande: 2rem` (34), `--md-t-titolo-2: 1.294rem` (22), `--md-t-titolo-3: 1.176rem` (20), `--md-t-titoletto` (17 semibold) = `1rem` 600, `--md-t-sottotitolo: .882rem` (15), `--md-t-nota: .765rem` (13), `--md-t-didascalia: .706rem` (12). Pesi solo 400, 600 e 700. `--md-font-num: var(--md-font)` con `font-variant-numeric: tabular-nums`: SF Pro ha cifre tabellari, quindi le colonne restano allineate. Il monospazio, se si vuole tenerlo come tratto di marca, resta solo sul numero grande delle kcal (`.oggi-riepilogo__numero`, `.md-anello__numero`). Ogni modulo poi sostituisce i propri letterali con i token.

#### A12. Interruttore di aspetto dentro l'app

- **Cosa**: Impostazioni → Aspetto offre "Automatico / Chiaro / Scuro" (`app/impostazioni/schermata.js:124-129`), con supporto in `app/nucleo/tema-iniziale.js` e `token.css:76-103`. Il blocco scuro è duplicato due volte per poterlo forzare.
- **Perché**: `dark-mode.md › Best practices`: "Avoid offering an app-specific appearance setting. An app-specific appearance mode option creates more work for people … they may think your app is broken because it doesn't respond to their systemwide appearance choice."
- **Correzione**: togliere la sezione Aspetto da `app/impostazioni/schermata.js`, il ramo `data-tema` da `token.css` (meno 28 righe duplicate) e `tema-iniziale.js`. Una migrazione in `app/nucleo/migrazioni.js` riporta `tema` ad `auto`. Il compromesso: se l'utente usa davvero il tema scuro solo per questa app, la scelta va documentata in `DECISIONI.md` e la voce va in fondo alle Impostazioni.

#### A13. Nessuna risposta a "Aumenta contrasto" e "Riduci trasparenza"

- **Cosa**: in `app/` non c'è nessuna regola `prefers-contrast` o `prefers-reduced-transparency`. Intestazione e barra schede usano `backdrop-filter: blur(14px)` su un fondo all'88 e al 92 % (`app/stile/base.css:36-37` e `:62-63`). Il bordo dei separatori `--md-bordo` è 1,38:1, il secondario `#55657A` è 5,25–5,95:1.
- **Perché**: `color.md › Best practices`: "If you define a custom color, make sure to supply light and dark variants, and an increased contrast option for each variant". `liquid-glass.md › Review checklist`, punto 5: "Reduce Transparency gets an opaque fallback, Increase Contrast gets stronger fills and borders".
- **Correzione**: `app/stile/token.css`: `@media (prefers-contrast: more)` con `--md-testo-2: #3B4859` (8,6:1 su `#F4F6FA`) / `#B4C1D0` scuro (10,57:1 su `#0A0E14`), `--md-bordo: var(--md-bordo-forte)`. `app/stile/base.css`: `@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) { .md-header, .md-tabbar { background: var(--md-sfondo); backdrop-filter: none } }`. `prefers-reduced-transparency` può non essere supportata da Safari: con `prefers-contrast` si copre almeno "Aumenta contrasto".

#### A14. Spesa: un segmentato a 5 voci fa da seconda barra schede

- **Cosa**: la Spesa ha un segmentato "Pasti · Lista · Dispensa · Persone · Altro" (`app/spesa/spesa.css:21` riduce padding e corpo a 14 px per farlo entrare). È navigazione tra sotto-sezioni, con una voce "Altro" che fa da contenitore di riserva. A 24 px le voci si sovrappongono (C1). Il pulsante fisso "Genera lista" (`app/spesa/spesa.css:38`) copre le card senza nessuna dissolvenza: nello screenshot "Mercoledì" è tagliato a metà dietro il pulsante.
- **Perché**: `tab-bars.md › Best practices`: "Avoid overflow tabs … The More tab makes it harder for people to reach and notice content" (principio applicato al segmentato). `liquid-glass.md › Review checklist`, punto 6: "Content fades and blurs where it meets a bar instead of colliding with it."
- **Correzione**: `app/spesa/schermata.js`: segmentato a 3 voci ("Pasti", "Lista", "Dispensa"). "Persone" e "Altro" passano in un pulsante "…" nell'intestazione (`ctx` già espone `#md-header-azioni`) che apre un foglio. `app/spesa/spesa.css:38`: dietro il pulsante fisso, una sfumatura `linear-gradient(to top, var(--md-sfondo) 60%, transparent)` alta 24 px.

### Bassa

#### A15. Etichette in maiuscolo spaziato

- **Cosa**: `.md-etichetta` (`app/stile/base.css:26`), `.sp__reparto-titolo` (`app/spesa/spesa.css:19`), le intestazioni di tabella (`app/ricette/ricette.css:32`) e `.md-anello__unita` sono in maiuscolo a 12–13 px con `letter-spacing: .08em`: "GIORNI E PASTI", "150 RICETTE", "PRANZO ON", "SUGGERIMENTO".
- **Perché**: giudizio. Le intestazioni di sezione di iOS sono passate al maiuscolo iniziale con iOS 15. Il maiuscolo spaziato a 12 px rallenta la lettura e qui si somma al monospazio.
- **Correzione**: `text-transform: none; letter-spacing: 0; font-size: var(--md-t-nota)` (13) e `font-weight: 600`, colore `--md-testo-2` (5,25–5,95:1).

#### A16. Controlli disattivati a 2,43:1 senza spiegazione

- **Cosa**: `.md-btn:disabled { opacity: .4 }` (`app/stile/componenti.css:29`) porta il testo a `#9FA2A8` su `#F8F9FC`, **2,43:1**. In Impostazioni "Azzera" e "Svuota" si leggono a fatica e non dicono perché sono spenti.
- **Perché**: `feedback.md › Best practices`: "Show people when a command can't be carried out and help them understand why." I testi disattivati sono esclusi dalla soglia WCAG, quindi il punto non è critico.
- **Correzione**: opacità `.55` (circa 3,3:1) e una riga di spiegazione sotto ("Nessun aggiustamento attivo", "Registro vuoto"); oppure nascondere il pulsante finché non serve.

#### A17. Titoli doppi e cornice completa durante il benvenuto

- **Cosa**: nel Benvenuto l'intestazione dice "Benvenuto" e l'h1 "Benvenuto in Mazzini Diet". Durante il benvenuto restano visibili la barra schede, la scintilla di Claude e l'icona Impostazioni: si può uscire a metà senza volerlo.
- **Perché**: `designing-for-ios.md › Best practices`: "limiting the number of onscreen controls". Per il resto è un giudizio.
- **Correzione**: `app/onboarding/schermata.js`: nascondere `.md-tabbar` e `#md-header-azioni` finché si è sul benvenuto (classe su `body`, tolta allo smontaggio) e lasciare vuoto il titolo dell'intestazione. "Salta" resta come uscita esplicita.

#### A18. Token macro inutilizzati o duplicati

- **Cosa**: `--md-p`, `--md-c`, `--md-g` e `--md-fibre` (`app/stile/token.css:20-23`) compaiono solo nella vetrina dei componenti (`app/impostazioni/componenti.js:57-60`) e, per `--md-p`, nell'acqua (`app/oggi/schermata.js:325`). Due sono copie di token di stato (vedi A4).
- **Perché**: `color.md › Best practices`: "Use color consistently throughout your interface".
- **Correzione**: tenere `--md-p` rinominato `--md-acqua` e togliere gli altri tre, oppure documentarli in `SPEC.md §7.1` come riservati ai grafici.

#### A19. La scheda attiva non torna in cima al tocco

Il punto è coperto da A7 (stesso file, stessa correzione). È tenuto separato nel conteggio perché vale anche se si rinuncia a ricordare lo stato delle sezioni.

---

## Note di mestiere

### N1. Il tema scuro somiglia a un modello generico (Media)

- **Cosa**: il tema scuro è quasi nero (`#0A0E14`) con un ciano acido (`#22D3EE`) e un lime (`#A3E635`), più cifre in monospazio e un "bagliore" sulle card attive (`--md-bagliore`). È lo stile "tech" di `SPEC.md §7`, ma non nasce dal soggetto: un piano alimentare mediterraneo con pasta, legumi e pesce. Con un'altra app di produttività o di criptovalute si otterrebbe la stessa tavolozza. La parte davvero specifica del prodotto è la coppia **OFF viola / ON lime**, ed è lì che conviene spendere il colore.
- **Perché**: Lente 3 della skill, "Is it a template?": "near-black with one acid-green or vermilion accent … A palette … that arrives with no reason rooted in the product is a default, not a choice." "Is the boldness spent in one place?".
- **Correzione**: tenere OFF/ON come unico elemento acceso e spostare l'accento delle azioni su un tono meno elettrico, solo per le azioni (per esempio il blu di sistema del tema scuro, oppure un verde salvia legato al cibo). Le card attive perdono il bagliore (`app/stile/componenti.css:9`): basta il bordo. I numeri passano a SF Pro tabellare (A11) e il monospazio resta, se si vuole, sul solo numero grande delle kcal: il dettaglio di carattere resta in un punto solo.

### N2. Troppi bordi colorati sulla prima schermata (Bassa)

- **Cosa**: nei primi 844 px di Oggi ci sono la card "Prossimo pasto" con bordo accento, due segmentati con bordo, i pulsanti con bordo e, scorrendo, la card "Mancano circa 52 kcal" con bordo arancione e la card "Settimana". Cinque contorni colorati competono per l'attenzione.
- **Perché**: `layout.md › Visual hierarchy`: "Group related items … you might use negative space, container shapes, or separator lines". Basta uno strumento per gruppo.
- **Correzione**: un accessorio in meno. "Prossimo pasto" tiene il bordo d'accento (è l'azione del momento); la card delle kcal mancanti passa a `--md-bordo` con un'icona di attenzione nel titolo.

### N3. Scrittura (Bassa)

- **Cosa**: le etichette sono chiare e in italiano naturale ("Mangiato", "Segna tutto come mangiato", "Più tardi"), e il toast riprende il verbo del pulsante ("… segnato come mangiato"). Due eccezioni: "Fine" nei fogli che non concludono nulla (A8) e "Settimana" con due significati (A6). Inoltre "Colazione segnato come mangiato" e "Cena segnato come mangiato" non concordano: con un nome femminile serve "segnata".
- **Perché**: `alerts.md › Buttons`: "Aim for a one- or two-word title that describes the result of selecting the button."
- **Correzione**: `app/oggi/schermata.js:126` e `:274`: messaggio "Segnato come mangiato: Colazione", che vale per ogni pasto.

---

## Cosa funziona

- **Token con contrasti dichiarati e veri.** Delle 66 coppie di testo calcolate dai token (11 colori di testo su 3 superfici, per tema), una sola è sotto 4,5:1: `--md-attenzione` su `--md-superficie-2` nel tema chiaro (4,43:1), da riservare al grassetto o alle icone. Nel tema scuro il minimo è 4,65:1 (OFF selezionato); le etichette selezionate dei segmentati nel chiaro sono a 4,93–5,17:1. Il primario fa 5,36:1 (chiaro) e 9,25:1 (scuro). I commenti di `token.css` riportano i rapporti: è da tenere.
- **Bersagli tattili.** Su 8 schermate, nessun controllo sotto 44 × 44 px (l'unica casella nativa da 22 px in Spesa sta in un'etichetta alta 44). La casella da 28 px ha l'area estesa con `::after` (`componenti.css:117`), e la maniglia ha 44 px di altezza toccabile.
- **Aree sicure e movimento.** `viewport-fit=cover` con `env(safe-area-inset-*)` su intestazione, barra, fogli e toast; `prefers-reduced-motion` azzera animazioni e transizioni (`base.css:90-92`).
- **Annulla al posto delle conferme.** `ctx.annullabile` e `toastAnnulla` rendono reversibili le azioni frequenti; la conferma resta per l'irreversibile. È esattamente `alerts.md › Best practices`: "Avoid displaying alerts for common, undoable actions".
- **Accessibilità strutturale.** `role="radiogroup"` e `role="radio"` nei segmentati, `role="img"` con `aria-label` completo sulle barre macro e sull'anello, focus sul contenuto a ogni cambio di schermata (`main.js:241`), `rinfresca()` che conserva focus, sezioni aperte e scorrimento: VoiceOver non riparte da capo.
- **Il toast sale sopra un foglio aperto** (`componenti.css:167`) invece di coprirne i pulsanti.
- **Il vetro sta solo dove deve.** Sfocatura solo su intestazione e barra schede, nessuna nel contenuto (`liquid-glass.md › Review checklist`, punto 1).
- **Campi a 16 px minimo** (`componenti.css:59`): niente zoom automatico di Safari.
- **Il segno OFF/ON** è riconoscibile, coerente in tutte le schermate e spiegato al primo avvio.

## Note di piattaforma

- **Web app su iPhone.** Valgono per intero le fondamenta. Le convenzioni iOS sono applicate come principi: un componente rifatto in HTML deve mantenere misure, posizione e comportamento familiari (barra schede in basso, fogli dal basso, indietro in alto a sinistra e con il gesto). Il vetro "Liquid Glass" non è disponibile in una pagina web. L'imitazione con `backdrop-filter` va bene se resta leggera e ha un'alternativa opaca (A13).
- **Modalità standalone.** Senza la cornice di Safari mancano il pulsante Indietro del browser e il gesto dal bordo: per questo A2 è di priorità alta. La barra di stato `black-translucent` va provata su dispositivo (A1).
- **iPad e schermi larghi.** C'è una sola regola di larghezza (`progressi.css:40`, `min-width: 560px`). Il contenuto si ferma a 720 px e la barra schede resta in basso e larga quanto lo schermo. Per un uso personale su iPhone basta; se un giorno servirà l'iPad, `layout.md › Size classes` chiede di decidere il layout in base allo spazio disponibile (media o container query), non in base al dispositivo.
- **iPhone Duo e controlli disegnati dal web.** La barra schede e quella del Costruttore sono `position: fixed` in basso (`base.css:58`, `costruttore.css:42`). Su dispositivi che spostano le barre di sistema di lato, una barra disegnata in HTML resta dove la mette il CSS (`code-audit.md › iPhone Duo readiness in code`). In una PWA non c'è alternativa: lo si segnala come limite noto, non come difetto.
- **Code audit, Apple Pay.** Nessun riferimento ad Apple Pay né al glifo Apple nel codice: non applicabile.

---

## Interventi proposti

Pacchetti in ordine di esecuzione, con perimetri di file separati. P1 e P2 sono indipendenti e si possono fare in parallelo; P3, P4 e P5 vengono dopo P2, perché usano i nuovi token tipografici e la nuova API di `ui.js`. Ogni pacchetto finisce con `npm test` e `node tools/genera-precache.mjs`. `app/sw.js` cambia in ogni pacchetto (riga `VERSIONE`): in caso di conflitto al merge si rigenera, non si risolve a mano.

1. **P1 · Guscio, barra schede e navigazione** (C1 parte 1-2, C2, A1, A2 parte 1 e 3, A3, A7, A19)
   Perimetro: `app/nucleo/main.js`, `app/nucleo/registro.js`, `app/nucleo/icone.js`, `app/stile/base.css`, `app/index.html`, `app/manifest.webmanifest`.
   Fatto quando: limite del testo ≥ 34 px; etichette della barra a 11 px fissi senza sovrapposizioni a 34 px; scheda attiva con icona piena ed etichetta in grassetto; nuove icone ingranaggio, calendario e piatto; schermate con `genitore` mostrano Indietro e la scheda del genitore; scorrimento dal bordo sinistro torna indietro; ogni scheda ricorda ultima rotta e scorrimento; tocco sulla scheda attiva riporta in cima; barra di stato verificata su iPhone in tema chiaro.

2. **P2 · Token e componenti condivisi** (A4 parte 3-4, A8, A9, A10, A11 token, A13, A15, A16, A18, N1 bagliore)
   Perimetro: `app/stile/token.css`, `app/stile/componenti.css`, `app/nucleo/ui.js`.
   Fatto quando: scala tipografica sui text style iOS in `rem` e `--md-font-num` = SF Pro tabellare; varianti `prefers-contrast: more` e `prefers-reduced-transparency`; `--md-c`, `--md-g` e `--md-fibre` tolti o distinti; `barraMacro` scrive lo stato in parole; fogli con una sola chiusura esplicita, opzione `daSalvare` e maniglia ≥ 3:1; `conferma` con titolo e senza focus su un pulsante; toast ≥ 5 s (10 s con Annulla), con pausa al tocco, icona per tipo e superficie scura nel tema scuro; disattivati a `.55`; etichette non più in maiuscolo.

3. **P3 · Oggi e Settimana** (C3, A4 parte 1-2, A5, A6, A2 parte 3 sul gesto del riepilogo, N2, N3)
   Perimetro: `app/oggi/schermata.js`, `app/oggi/fogli.js`, `app/oggi/oggi.css`, `app/piano/schermata.js`, `app/piano/piano.css`.
   Fatto quando: niente `opacity` sui pasti saltati, sostituita da un'etichetta "Saltato"; un'unica mappa stato → colore (`sotto` grigio, `sopra` arancione); kcal dei pasti in `--md-testo`; casella pizza con `--md-bordo-forte`; un solo segmentato OFF/ON; card rinominata "Frequenze della settimana"; "Copia da…" e "Fuori casa" sotto "Altro"; il gesto del riepilogo ignora i primi 20 px; letterali `font-size` sostituiti dai token di P2.

4. **P4 · Ricette e Spesa** (A2 parte 2, A14, C1 parte 3, letterali tipografici di A11)
   Perimetro: `app/ricette/schermata.js`, `app/ricette/ricette.css`, `app/spesa/schermata.js`, `app/spesa/spesa.css`.
   Fatto quando: un solo Indietro nella ricetta e nell'editor; nessun titolo doppio; segmentato della Spesa a 3 voci, con "Persone" e "Altro" in un foglio dall'intestazione; sfumatura dietro "Genera lista"; nessuna sovrapposizione a `html { font-size: 34px }`.

5. **P5 · Progressi, Salute, Impostazioni, Benvenuto e altre schermate** (C1 parte 4, A12, A17, letterali tipografici e monospazio di A11)
   Perimetro: `app/progressi/progressi.css`, `app/progressi/grafico.js`, `app/salute/salute.css`, `app/impostazioni/schermata.js`, `app/impostazioni/impostazioni.css`, `app/impostazioni/componenti.js`, `app/nucleo/tema-iniziale.js`, `app/nucleo/migrazioni.js`, `app/onboarding/schermata.js`, `app/onboarding/onboarding.css`, `app/costruttore/costruttore.css`, `app/claude/claude.css`.
   Fatto quando: tacche e valori dei grafici in `rem`; segnaposto e prosa di Importa in SF Pro; sezione Aspetto tolta con migrazione `tema` → `auto` (oppure decisione contraria scritta in `DECISIONI.md`); vetrina allineata ai token di P2; benvenuto senza barra schede né azioni nell'intestazione; letterali `font-size` di Costruttore e Claude sostituiti dai token.

---

## Esito interventi (30/11/2026)

Tutti e cinque i pacchetti sono realizzati e uniti su `main`.

| Pacchetto | Stato | Commit (merge) |
|---|---|---|
| P1 · Guscio, barra schede e navigazione | Realizzato e unito | `bc1b80d` (`07cc2f3`) |
| P2 · Token e componenti condivisi | Realizzato e unito | `e31bc91` (`0bb179d`) |
| P3 · Oggi e Settimana | Realizzato e unito | `afd07ca` (`8965d20`) |
| P4 · Ricette e Spesa | Realizzato e unito | `95c20f3`, `0a74918` (`950e730`) |
| P5 · Progressi, Salute, Impostazioni, Benvenuto e altre schermate | Realizzato e unito | `4507192`, `1d7c94b` (`b413cd1`) |

**Dettaglio.**
- P4: C1 parte 3 realizzato (segmentato della Spesa a capo, nessuna sovrapposizione né scorrimento orizzontale a 34 px, script `tests/spesa/browser/testo-grande.cjs`); un solo Indietro nella Ricetta (A2 parte 2).
- P5: A12 risolto togliendo il selettore del tema (l'app segue l'aspetto di iOS; migrazione schema 3), A17 (benvenuto senza barra schede), letterali tipografici di Progressi, Salute, Impostazioni, Costruttore e Claude sostituiti con i token, tacche dei grafici in `rem`; residui: barra del Costruttore a testo grande, titolo "Importa", icona "errore" per gli avvisi, intestazione senza titoli troncati oltre 24 px.
- Non realizzati: A6.4 ("Da fare oggi" riassunto in una riga), righe `.md-motivo` sotto i controlli disattivati (nessuna schermata ne aveva bisogno). A 34 px la barra del Costruttore è corretta ma alta circa 180 px.
- Da provare su iPhone reale: Dynamic Type, VoiceOver, Comando rapido Salute, foglio di condivisione.

Da verificare su iPhone: barra di stato in tema scuro (`status-bar-style` default).
