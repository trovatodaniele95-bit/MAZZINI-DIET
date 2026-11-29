# Piano sorgente (dati iniziali)

Estratto strutturato del documento del piano alimentare (schede "Piano" e "Tabelle e ricette"), letto il 2026-11-29.
Contiene SOLO dati generici del piano: menù, ricette, dolci, tabelle e regole. Sono stati esclusi di proposito tutti i dati corporei, medici, di diario e di attività della persona.

Convenzioni di questo file:
- ogni ingrediente è scritto `id-alimento grammi (ruolo)`; gli id sono quelli dell'elenco obbligatorio di SPEC.md, sezione 4.2;
- ruoli: `A` carboidrato, `B` proteina, `C` verdura, `D` grasso, `extra` (parmigiano sul primo, salse, capperi…), `qb` = quanto basta (grammi 0, escluso dai calcoli);
- grammi a crudo, per il giorno OFF; legumi e tonno in scatola già sgocciolati; 1 ml di bevanda = 1 g;
- `*` = grammatura non scritta nel documento e fissata dalla Tappa 0 (regola: verdure non pesate = 250 g; insalata di contorno = 100 g; erbe, spezie, aglio, limone = q.b.; capperi 10 g; salsa di soia 10 g; 1 sottiletta light = 20 g);
- "kcal doc / P doc" = valori indicativi scritti nel documento (±5 %). L'app NON li usa: calcola tutto dal database alimenti. Servono solo come confronto nella verifica (Tappa 8).

## 1. Obiettivi giornalieri

| | Giorno OFF | Giorno ON |
|---|---|---|
| Calorie | 2.250–2.350 kcal | 2.550–2.650 kcal |
| Proteine | 170–190 g | 170–190 g |
| Carboidrati | circa 225 g | circa 285 g |
| Grassi | circa 70 g | circa 70 g |
| Fibre | almeno 35 g | almeno 35 g |

Giorno ON = palestra, corsa, tennis o lavoro in piedi sul set. Giorno OFF = sedentario.
Cosa aggiunge il giorno ON (circa +300 kcal): carboidrato del pranzo dalla colonna ON della tabella A; +1 banana nello shake classico; +30 g di pane integrale a cena.

## 2. Pasti fissi (uguali ogni giorno)

| Slot | Ora | Voci |
|---|---|---|
| colazione | 9:00–9:30 | muesli-cameo-high-protein 50 · alpro-mandorla-senza-zuccheri 200 · kiwi-giallo 90 · kiwi-verde 80 · mirtilli 60 |
| shakeLeggero | 11:30 | alpro-mandorla-senza-zuccheri 200 · watt-whey-90-fiordilatte 30 · cacao-amaro 5 |
| shakeClassico | 17:00 | alpro-mandorla-senza-zuccheri 280 · watt-whey-90-fiordilatte 30 · cacao-amaro 5 · pasta-nocciola 6 · creatina 3,8; **solo giorni ON**: + banana 120* (1 banana) |
| caffe | durante il giorno | 3 caffè con mezza bustina di zucchero ciascuno: zucchero 7,5* (3 × 2,5 g) |
| dolce | 22:00–22:30 | predefinito: crema proteica (sezione 3) |

Valori indicativi del documento: colazione circa 370 kcal e 18 g P; shake leggero circa 160 kcal e 30 g P; shake classico circa 205 kcal e 31 g P; 3 caffè circa 30 kcal.
Varianti di colazione citate dal documento (non usate come predefinite, l'utente può aggiungerle come "extra"): porridge proteico (fiocchi-avena 50, alpro 200, whey 25, 1 kiwi, mirtilli 60, pasta-nocciola 10); colazione salata (pane-integrale 80, 2 uova, salmone-affumicato 50, pomodorini, 1 kiwi).

## 3. Dolci dopo cena (6, a rotazione)

| id | Nome | Voci | kcal doc / P doc |
|---|---|---|---|
| crema-proteica (predefinito) | Crema proteica | yogurt-greco-0 170 · cacao-amaro 5 · miele 8 · pasta-nocciola 5 | 165 / 19 |
| tiramisu-veloce | "Tiramisù" veloce | yogurt-greco-0 170 · cacao-amaro 5 · miele 8 · pasta-nocciola 5 · savoiardo 10* (1 savoiardo) · caffe-espresso qb | 205 / 20 |
| skyr-frutti-bosco | Skyr e frutti di bosco caldi | skyr 150 · frutti-di-bosco 100 · cioccolato-fondente-85 10 | 195 / 17 |
| mela-cotta-ricotta | Mela cotta e ricotta | mela 150* (1 mela) · ricotta-light 100 · miele 5 · cannella qb | 200 / 11 |
| budino-proteico | Budino o mousse proteica pronta | budino-proteico 200* (1 vasetto con almeno 20 g P e al massimo 200 kcal) | ≤200 / 20 |
| fondente-frutta | Fondente e frutta | cioccolato-fondente-85 20 · kiwi-verde 80 (oppure 2 mandarini) | 165 / 3 |

Nel giorno della pizza il dolce è la crema proteica oppure niente. Dolce "vero" (torta, gelato) 1–2 volte a settimana: non modellato, si registra come extra.

## 4. Menù settimanale (2 pranzi e 2 cene per giorno)

Le due opzioni dello stesso pasto si equivalgono. Pranzo basato su un primo; cena su un secondo con verdure e pane o patate.

### Lunedì – legumi e pesce
- **Pranzo A – Pasta e lenticchie**: pasta-semola 70 (A) · lenticchie-scatola 200 (B) · parmigiano 10 (extra) · olio-evo 10 (D) · cicoria 250 (C)
- **Pranzo B – Riso integrale e ceci**: riso-integrale 70 (A) · ceci-scatola 200 (B) · spinaci 250* (C) · olio-evo 10 (D) · parmigiano 10 (extra)
- **Cena A – Salmone al forno**: salmone 150 (B) · patate 350 (A) · verdure-miste 250 (C) · olio-evo 10 (D)
- **Cena B – Orata o branzino**: orata 200 (B) · patate 300 (A) · verdure-miste 250 (C) · pane-integrale 40 (A) · olio-evo 10 (D)

### Martedì – carne bianca e uova
- **Pranzo A – Pasta al pomodoro e pollo**: pasta-integrale 90 (A) · passata-pomodoro 100 (C) · parmigiano 10 (extra) · petto-pollo 120 (B) · verdure-miste 250* (C) · olio-evo 10 (D)
- **Pranzo B – Bowl di riso e pollo**: riso-basmati 90 (A) · petto-pollo 130 (B) · avocado 50 (D) · carote 80* (C) · cetrioli 90* (C) · cavolo-rosso 80* (C) · olio-evo 5 (D) · salsa-soia 10* (extra)
- **Cena A – Frittata**: uovo 165 (B, 3 uova) · albume 60 (B) · zucchine 250* (C, oppure spinaci) · pane-integrale 110 (A) · olio-evo 10 (D)
- **Cena B – Uova strapazzate e salmone affumicato**: uovo 165 (B) · salmone-affumicato 50 (B) · verdure-miste 250* (C) · pane-integrale 110 (A) · olio-evo 10 (D)

### Mercoledì – legumi e carne rossa
- **Pranzo A – Farro, ceci e tonno** (insalata tiepida): farro 70 (A) · ceci-scatola 170 (B) · tonno-naturale 80 (B) · pomodorini 100* (C) · rucola 50* (C) · cetrioli 100* (C) · olio-evo 10 (D)
- **Pranzo B – Pasta e fagioli**: pasta-semola 70 (A) · borlotti-scatola 200 (B) · parmigiano 10 (extra) · olio-evo 10 (D) · verdure-miste 250* (C)
- **Cena A – Tagliata**: manzo-magro 160 (B) · rucola 50* (C) · pomodorini 200* (C) · patate 350 (A) · pane-integrale 40 (A) · olio-evo 10 (D)
- **Cena B – Burger fatto in casa**: pane-integrale 90 (A, panino integrale) · macinato-manzo-5 170 (B) · sottiletta-light 20* (extra) · pomodori 100* (C) · lattuga 50* (C) · patate 200 (A) · olio-evo 5 (D)

### Giovedì – pesce e latticini
- **Pranzo A – Pasta al tonno**: pasta-integrale 100 (A) · tonno-naturale 100 (B) · pomodorini 150 (C) · capperi 10* (extra) · origano qb · olio-evo 10 (D) · verdure-miste 200 (C)
- **Pranzo B – Riso con gamberi e zucchine**: riso-bianco 100 (A) · gamberi 200 (B) · zucchine 250* (C) · olio-evo 10 (D)
- **Cena A – Caprese**: mozzarella-light 125 (B) · pomodori 200 (C) · pane-integrale 130 (A) · verdure-miste 250 (C, grigliate) · olio-evo 15 (D)
- **Cena B – Vellutata di zucca e fiocchi di latte**: zucca 350 (C) · fiocchi-latte 200 (B) · pane-integrale 110 (A, tostato) · semi-zucca 10 (D) · olio-evo 10 (D)

### Venerdì – legumi e pesce azzurro
- **Pranzo A – Dahl di lenticchie e riso**: lenticchie-scatola 200 (B) · passata-pomodoro 100 (C) · curcuma qb · zenzero qb · riso-basmati 70 (A) · yogurt-greco-0 60 (extra) · verdure-miste 200 (C) · olio-evo 10 (D)
- **Pranzo B – Pasta e ceci**: pasta-semola 70 (A) · ceci-scatola 200 (B) · rosmarino qb · parmigiano 10 (extra) · olio-evo 10 (D) · verdure-miste 250* (C)
- **Cena A – Merluzzo in umido**: merluzzo 250 (B, o nasello) · passata-pomodoro 150 (C) · patate 300 (A) · pane-integrale 40 (A) · verdure-miste 250* (C) · olio-evo 10 (D)
- **Cena B – Sgombro o alici al forno**: sgombro 150 (B, o alici) · patate 300 (A) · pane-integrale 40 (A) · verdure-miste 250 (C) · olio-evo 5 (D)

### Sabato – carne bianca e pesce
- **Pranzo A – Tacchino ai ferri con pane**: fesa-tacchino 130 (B) · verdure-miste 300 (C) · pane-integrale 125 (A) · olio-evo 10 (D)
- **Pranzo B – Pollo al forno con patate**: petto-pollo 140 (B) · patate 380 (A) · verdure-miste 300 (C) · olio-evo 10 (D)
- **Cena A – Insalata tiepida di polpo e patate**: polpo 300 (B) · patate 400 (A) · verdure-miste 200 (C) · pane-integrale 40 (A) · olio-evo 10 (D)
- **Cena B – Merluzzo al cartoccio con finocchi**: merluzzo 200 (B) · pomodorini 150 (C) · finocchi 250 (C, gratinati) · pane-integrale 150 (A) · olio-evo 15 (D)

### Domenica – carne rossa e legumi
- **Pranzo A – Pasta al ragù magro**: pasta-semola 80 (A) · macinato-manzo-5 120 (B) · passata-pomodoro 150 (C) · parmigiano 10 (extra) · verdure-miste 250* (C) · olio-evo 10 (D)
- **Pranzo B – Arrosto di lonza**: lonza-maiale 160 (B) · patate 350 (A) · verdure-miste 250* (C) · olio-evo 10 (D)
- **Cena A – Minestrone con fagioli e farro**: borlotti-scatola 200 (B) · farro 40 (A) · verdure-miste 400 (C) · parmigiano 15 (extra) · olio-evo 10 (D) · pane-integrale 40 (A)
- **Cena B – Tofu saltato con riso**: tofu 200 (B) · verdure-miste 300 (C) · salsa-soia 10* (extra) · riso-basmati 80 (A) · olio-evo 10 (D)

### Pizza – una sera a settimana, al posto della cena di qualunque giorno
- **Pranzo leggero (giorno pizza)**: petto-pollo 140 (B, o altra proteina della tabella B) · verdure-miste 300 (C) · pane-integrale 60 (A) · olio-evo 10 (D). kcal doc circa 455.
- **Cena – Pizza**: pizza-margherita 1 pizza (stima del documento: 900 kcal), oppure con verdure e una proteina (tonno, bresaola, prosciutto cotto). Niente antipasti fritti.
- **Dolce**: crema proteica oppure niente. Giornata pizza stimata dal documento: circa 2.290 kcal.
- Se capita una seconda pizza nella settimana, quella sera niente dolce.

### Totali giornalieri dichiarati dal documento (riferimento per la verifica, ±5 %)
Includono colazione, due shake, crema proteica, 3 caffè; le due cifre corrispondono alle opzioni A e B.

| Giorno | kcal OFF | kcal ON | Proteine (g) | Fibre (g) |
|---|---|---|---|---|
| Lunedì | 2.290–2.340 | 2.580–2.630 | 170–181 | 51–53 |
| Martedì | 2.240–2.280 | 2.520–2.570 | 187–190 | 43–48 |
| Mercoledì | 2.320–2.340 | 2.610–2.630 | 188–194 | 55–56 |
| Giovedì | 2.280–2.290 | 2.570–2.580 | 182–184 | 36–52 |
| Venerdì | 2.300–2.330 | 2.590–2.620 | 171–188 | 52–53 |
| Sabato | 2.250–2.260 | 2.540–2.550 | 194–198 | 50–51 |
| Domenica | 2.290 | 2.570–2.580 | 180–182 | 42–57 |

## 5. Tabelle di scambio

Regola del pasto: 1 porzione A + 1 porzione B + verdure C + 1 porzione D = 600–650 kcal e 40–50 g di proteine. Un solo alimento per categoria. Giorni ON: a pranzo A dalla colonna ON; a cena +30 g di pane integrale. 10 g di parmigiano sul primo sono già compresi. Se pranzo e cena stanno entrambi sotto le 600 kcal si aggiunge 1 frutto della tabella E.

### A – Carboidrati (g a crudo: OFF / ON / con legumi; circa 300 kcal OFF e 405 kcal ON)
| Alimento (id) | OFF | ON | Con legumi |
|---|---|---|---|
| pasta-semola | 85 | 115 | 55 |
| pasta-integrale | 90 | 120 | 60 |
| pasta-uovo | 80 | 110 | 55 |
| gnocchi-patate | 180 | 250 | 120 |
| riso-bianco, riso-basmati, riso-integrale | 85 | 115 | 55 |
| farro, orzo-perlato, bulgur | 90 | 120 | 60 |
| couscous | 85 | 115 | 55 |
| quinoa | 80 | 110 | 55 |
| polenta-farina | 85 | 110 | 55 |
| fiocchi-avena | 80 | 110 | 55 |
| pane-integrale | 125 | 170 | 85 |
| pane-comune | 110 | 150 | 75 |
| gallette-riso, gallette-mais | 80 | 105 | 55 |
| patate | 380 | 510 | 250 |
| patate-dolci | 350 | 470 | 230 |

Mais e piselli non sono verdure: i piselli contano come legumi, il mais come carboidrato.

### B – Proteine (porzione da circa 32 g di proteine; peso crudo e senza scarti)
"senza D" = alimento già grasso: in quel pasto si salta la porzione D (al massimo 5 g di olio per cuocere).

| Alimento (id) | Porzione (g) | Gruppo | Note |
|---|---|---|---|
| petto-pollo | 140 | carne-bianca | |
| fesa-tacchino | 130 | carne-bianca | petto o fesa |
| coscia-pollo | 170 | carne-bianca | senza pelle |
| manzo-magro | 150 | carne-rossa | fesa, girello, filetto |
| vitello | 150 | carne-rossa | |
| macinato-manzo-5 | 150 | carne-rossa | 5 % di grassi |
| lonza-maiale | 150 | carne-rossa | filetto o lonza |
| bresaola | 100 | carne-rossa | massimo 1 volta a settimana |
| merluzzo, nasello | 180 | pesce-magro | |
| sogliola, platessa | 190 | pesce-magro | |
| orata, branzino | 160 | pesce-magro | |
| pesce-spada | 190 | pesce-magro | |
| tonno-fresco | 130 | pesce-magro | |
| gamberi | 200 | pesce-magro | |
| calamari, seppie | 250 | pesce-magro | |
| polpo | 300 | pesce-magro | |
| alici | 190 | pesce-grasso | |
| sardine | 150 | pesce-grasso | |
| salmone | 160 | pesce-grasso | senza D |
| sgombro | 170 | pesce-grasso | senza D |
| tonno-naturale | 130 | pesce-scatola | sgocciolato |
| sgombro-naturale | 150 | pesce-scatola | senza D |
| salmone-affumicato | 150 | pesce-scatola | senza D, massimo 1 volta a settimana (molto sale) |
| uovo (+ albume 60) | 165 (3 uova) + 60 | uova | senza D |
| mozzarella-light | 170 | latticini | senza D |
| fiocchi-latte | 270 | latticini | senza D |
| ricotta-light | 300 | latticini | senza D |
| tofu | 240 | vegetale | senza D |
| tempeh | 150 | vegetale | senza D |
| edamame | 290 | vegetale | senza D, sgranati |
| lenticchie-scatola, ceci-scatola, borlotti-scatola, cannellini-scatola | 220 | legumi | piatto unico: A dalla colonna "con legumi" + parmigiano 10 + 1 porzione D; niente altra B |

### C – Verdure
Libere, almeno 250 g a pranzo e a cena. Zucca e carote al massimo 300 g a pasto.
Inverno: broccoli, cavolfiore, cavolo nero, cavolini di Bruxelles, verza, cime di rapa, carciofi, finocchi, cicoria, spinaci, bietole, radicchio, carote, zucca, funghi, insalata, rucola. Tutto l'anno: zucchine, peperoni, melanzane, fagiolini, pomodori.

### D – Grassi (una porzione a pasto, circa 90 kcal)
olio-evo 10 · avocado 55 · noci 13 (3 noci) · mandorle 15 · nocciole 15 · semi-zucca / semi-girasole / semi-sesamo 15 · parmigiano 25 (porta anche 8 g di proteine) · pesto 18 · burro-arachidi 15 (100 %).

### E – Frutta (una porzione, circa 80 kcal; nei giorni leggeri o al posto della banana nello shake ON)
mela 150 · pera 140 · arancia 170 · mandarini 150 (o clementine) · kiwi-verde 140 · banana 90 · cachi 110 · uva 120 · ananas 160 · fragole 250 · frutti-di-bosco 180 · melagrana 100 (chicchi).

### Frequenze settimanali
legumi 4 · pesce 3 (di cui 2 grasso) · carne bianca 2 · carne rossa 2 · uova 1–2 · latticini come secondo 1 · pizza 1.

## 6. Ricettario del documento (27 ricette, grammi OFF, valide a pranzo e a cena)

Nei giorni ON si aumenta il carboidrato secondo la tabella A (es. pasta da 85 a 115 g) oppure, a cena, si aggiungono 30 g di pane. La categoria indicata è quella del ricettario dell'app (SPEC.md, sezione 4.4).

### Primi completi → categoria `primi`
| # | Ricetta | Ingredienti | kcal doc | P doc |
|---|---|---|---|---|
| 1 | Pasta zucchine e gamberi | pasta-semola 85 (A) · gamberi 200 (B) · zucchine 250 (C) · olio-evo 10 (D) · aglio qb · prezzemolo qb | 600 | 48 |
| 2 | Spaghetti integrali con tonno, pomodoro e capperi | pasta-integrale 90 (A) · tonno-naturale 130 (B) · passata-pomodoro 150 (C) · capperi 10* (extra) · olio-evo 10 (D) | 570 | 46 |
| 3 | Orecchiette con cime di rapa e alici | pasta-semola 85 (A) · cime-rapa 300 (C) · alici 190 (B) · olio-evo 10 (D) · peperoncino qb | 655 | 52 |
| 4 | Pasta al ragù bianco di tacchino | pasta-semola 85 (A) · macinato-tacchino 130 (B) · soffritto 150 (C, carota sedano cipolla) · parmigiano 10 (extra) · olio-evo 10 (D) | 615 | 47 |
| 5 | Risotto zucca e gamberi | riso-bianco 85 (A) · zucca 300 (C) · gamberi 200 (B) · olio-evo 10 (D) | 615 | 41 |
| 6 | Pasta salmone e zucchine | pasta-semola 85 (A) · salmone 130 (B) · zucchine 250 (C) · olio-evo 5 (D) | 655 | 42 |
| 7 | Gnocchi al pomodoro con mozzarella light | gnocchi-patate 180 (A) · passata-pomodoro 150 (C) · mozzarella-light 125 (B) · basilico qb · olio-evo 5 (D) · lattuga 100* (C) | 645 | 37 |
| 8 | Farro tiepido con pollo e verdure grigliate | farro 90 (A) · petto-pollo 140 (B) · verdure-miste 300 (C) · olio-evo 10 (D) | 615 | 50 |
| 9 | Couscous con pollo al curry e peperoni | couscous 85 (A) · petto-pollo 140 (B) · peperoni 150* (C) · zucchine 150* (C) · curry qb · olio-evo 10 (D) | 615 | 50 |

### Piatti unici con legumi → categoria `legumi`
| # | Ricetta | Ingredienti | kcal doc | P doc |
|---|---|---|---|---|
| 10 | Zuppa di farro e borlotti | farro 60 (A) · borlotti-scatola 220 (B) · soffritto 100* (C) · cavolo-nero 200* (C) · parmigiano 10 (extra) · olio-evo 10 (D) | 640 | 34 |
| 11 | Bowl di ceci al forno, riso e yogurt | riso-basmati 50 (A) · ceci-scatola 220 (B) · paprika qb · verdure-miste 250 (C, crude) · yogurt-greco-0 100 (extra) · limone qb · olio-evo 10 (D) | 655 | 35 |
| 12 | Chili di fagioli e manzo con riso | riso-bianco 60 (A) · borlotti-scatola 150 (B) · macinato-manzo-5 100 (B) · passata-pomodoro 150 (C) · peperoni 150 (C) · olio-evo 5 (D) | 630 | 42 |
| 13 | Minestra di lenticchie e orzo | orzo-perlato 60 (A) · lenticchie-scatola 220 (B) · soffritto 150 (C) · passata-pomodoro 100 (C) · parmigiano 10 (extra) · olio-evo 10 (D) | 625 | 26 |

### Secondi con contorno → categoria `secondi`
| # | Ricetta | Ingredienti | kcal doc | P doc |
|---|---|---|---|---|
| 14 | Pollo al limone, patate al forno e broccoli | petto-pollo 140 (B) · patate 375 (A) · broccoli 250 (C) · olio-evo 10 (D) · limone qb | 620 | 48 |
| 15 | Insalata tiepida di polpo e patate | polpo 300 (B) · patate 375 (A) · sedano 50* (C) · prezzemolo qb · limone qb · olio-evo 10 (D) | 600 | 42 |
| 16 | Seppie in umido con piselli e pane | seppie 250 (B) · piselli 150 (extra) · passata-pomodoro 100 (C) · pane-integrale 90 (A) · olio-evo 10 (D) | 625 | 49 |
| 17 | Merluzzo al cartoccio, finocchi gratinati e pane | merluzzo 180 (B) · pomodorini 150 (C) · finocchi 250 (C) · pane-integrale 125 (A) · olio-evo 10 (D) | 590 | 47 |
| 18 | Pesce spada, insalata e patate dolci | pesce-spada 190 (B) · patate-dolci 350 (A) · lattuga 200 (C) · olio-evo 5 (D) | 605 | 42 |
| 19 | Spiedini di tacchino e peperoni con couscous | fesa-tacchino 130 (B) · peperoni 150* (C) · cipolla 100* (C) · couscous 85 (A) · olio-evo 10 (D) | 595 | 47 |
| 20 | Scaloppine di vitello al limone, spinaci e pane | vitello 150 (B) · spinaci 250 (C) · pane-integrale 125 (A) · olio-evo 10 (D) · limone qb | 595 | 48 |
| 21 | Alici gratinate, patate e cicoria | alici 190 (B) · pangrattato 10 (extra) · patate 375 (A) · cicoria 250 (C) · olio-evo 5 (D) | 625 | 46 |
| 22 | Tempeh alla griglia, quinoa e verdure | tempeh 130 (B) · quinoa 80 (A) · verdure-miste 300 (C) · olio-evo 5 (D) | 660 | 42 |

### Uova, latticini e piatti veloci → categoria `veloci`
| # | Ricetta | Ingredienti | kcal doc | P doc |
|---|---|---|---|---|
| 23 | Frittata di spinaci al forno | uovo 165 (B, 3 uova) · albume 60 (B, 2 albumi) · spinaci 250 (C) · pane-integrale 110 (A) · olio-evo 5 (D) | 610 | 42 |
| 24 | Uova in purgatorio | uovo 165 (B) · albume 60 (B) · passata-pomodoro 200 (C) · pane-integrale 100 (A) · lattuga 100* (C) · olio-evo 5 (D) | 635 | 43 |
| 25 | Insalatona con pollo, mozzarella light e crostini | petto-pollo 100 (B) · mozzarella-light 60 (B) · verdure-miste 300 (C) · pane-integrale 100 (A, tostato) · olio-evo 10 (D) | 610 | 50 |
| 26 | Toast integrale con bresaola, rucola e grana | pane-integrale 120 (A) · bresaola 70 (B) · grana-padano 15 (extra) · rucola 50* (C) · pomodori 100* (C) · olio-evo 5 (D) | 545 | 42 |
| 27 | Panino integrale con tonno e pomodoro | pane-integrale 125 (A) · tonno-naturale 130 (B) · pomodori 100* (C) · lattuga 50* (C) · olio-evo 5 (D) | 545 | 48 |

## 7. Regole di aggiustamento (dopo 3 settimane, sulla media settimanale del peso)

| Cosa si vede | Cosa fare |
|---|---|
| Peso giù di 0,1–0,4 kg a settimana e vita in calo | Perfetto: non cambiare nulla |
| Peso stabile, vita in calo, forza in salita | Ricomposizione in corso: non cambiare nulla |
| Peso giù di più di 0,5 kg a settimana, oppure forza in calo | Aggiungere circa 150 kcal: +20 g di pasta o riso a pranzo, tutti i giorni |
| Peso e vita fermi | Togliere circa 150 kcal: niente pane a cena nei giorni OFF, oppure +2.000 passi al giorno |
| Peso in salita | Ricontrollare le porzioni con la bilancia per 3 giorni, poi togliere circa 150 kcal |

Cosa misurare: peso 3–4 volte a settimana al mattino a digiuno (conta la media settimanale); vita all'ombelico ogni lunedì; percentuale di grasso della bilancia solo come tendenza; carichi di forza (pressa, squat, affondi); passi (obiettivo 9–10.000 di media); sonno (almeno 7 ore e mezza). Ogni 8–12 settimane una o due settimane a mantenimento (circa +300 kcal).

## 8. Regole pratiche generali
- Tutto pesato a crudo; legumi in scatola sgocciolati e sciacquati (una lattina da 400 g dà circa 240 g sgocciolati).
- Olio: 1 cucchiaio = 10 g.
- Spezie, erbe, limone, aceto e senape liberi; sale con moderazione (iodato).
- Le due opzioni dello stesso pasto si equivalgono; i pasti si possono scambiare tra giorni rispettando le frequenze settimanali.
- Acqua 2,5–3 litri al giorno.
- Spritz fino a 2 a settimana (circa 150 kcal ciascuno): quando se ne beve uno si toglie il dolce o il pane della cena.
