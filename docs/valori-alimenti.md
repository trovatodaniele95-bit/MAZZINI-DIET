# Valori degli alimenti: verifica alla fonte

I valori per 100 g di `app/dati/alimenti.json` erano stati inseriti a memoria. Questa verifica li ha confrontati con le schede delle Tabelle di composizione degli alimenti del CREA (https://www.alimentinutrizione.it/tabelle-nutrizionali/<codice>, revisione 2019, valori per 100 g di parte edibile): energia (kcal), proteine, carboidrati disponibili, lipidi e fibra totale sono **copiati dalle pagine**, senza stime ("tr" = 0; fibra non riportata nella scheda = 0). Tutti i totali (ricette, giornate) restano calcolati dal codice.

Riepilogo: 121 alimenti collegati a una scheda CREA (codice e nome nel campo `nota`, controllati da `tests/integrazione/alimenti-valori.test.js`); 125 alimenti con valori cambiati rispetto a prima; 10 alimenti presi da Open Food Facts (prodotto italiano tipico, codice a barre nella `nota`) perché assenti in CREA; 3 composti (verdure miste, soffritto, frutti di bosco) ricalcolati come media delle schede CREA; alimenti senza scheda né prodotto OFF trovato, con nota esplicita "non verificati alla fonte": bulgur, patate-dolci, macinato-manzo-5, platessa, pesce-spada, ricotta-light, cavolo-nero, semi-sesamo, pesto, kiwi-giallo, cioccolato-fondente-85, caffe-espresso, sottiletta-light, origano, curcuma, zenzero, curry, paprika, cannella, aceto, capperi, feta-light.

Note sulle scelte: dove CREA ha più voci (es. pere, mele, peperoni, zucca) si è presa quella dell'alimento crudo, comune, "come pesato nel piano" (mela con buccia, pera senza buccia, peperoni crudi, zucca gialla); orata = "Orata, filetti"; sardine = "Sardine" (225 kcal; la sarda CREA 129 kcal è un'altra voce); sgombro al naturale = "Sgombro o maccarello, in salamoia"; coscia di pollo = "Pollo, fuso, senza pelle, crudo"; manzo magro = tagli posteriori; polenta = "Farina di mais"; pizza margherita NON è stata cambiata (vedi problemi aperti).

## Alimenti cambiati (per 100 g: kcal / proteine / carboidrati / grassi / fibre)

| Alimento | Prima | Dopo | Fonte |
|---|---|---|---|
| pasta-semola | 353 / 10.9 / 79.1 / 1.4 / 2.7 | 341 / 13.5 / 72.7 / 1.2 / 1.7 | CREA 000800 Pasta di semola |
| pasta-integrale | 324 / 12.5 / 62.2 / 2.5 / 7 | 330 / 13.3 / 64.8 / 2.2 / 7.1 | CREA 000850 Pasta di semola, integrale |
| pasta-uovo | 371 / 13 / 74.7 / 2.8 / 2.9 | 346 / 13 / 71 / 2.4 / 3.2 | CREA 000870 Pasta all'uovo, secca |
| gnocchi-patate | 148 / 3.7 / 32 / 0.4 / 1.7 | 164 / 3.9 / 37.9 / 0.3 / 1.9 | CREA 006590 Gnocchi di patate, crudi |
| riso-bianco | 332 / 6.7 / 80.4 / 0.4 / 1 | 334 / 6.7 / 80.4 / 0.4 / 1 | CREA 000100 Riso, brillato |
| riso-basmati | 332 / 6.7 / 80.4 / 0.4 / 1 | 367 / 9 / 82.9 / 1.9 / 1.3 | CREA 000130 Riso Basmati, crudo |
| riso-integrale | 337 / 7.5 / 75.9 / 2.7 / 2.2 | 341 / 7.5 / 77.4 / 1.9 / 1.9 | CREA 000110 Riso, integrale |
| farro | 335 / 15.1 / 67.1 / 2.5 / 6.8 | 353 / 14.6 / 69.3 / 2.4 / 6.5 | CREA 000020 Farro perlato, crudo |
| orzo-perlato | 319 / 10.4 / 70.5 / 1.4 / 9.2 | 346 / 9.4 / 73.7 / 1.5 / 9.2 | CREA 000090 Orzo perlato |
| couscous | 356 / 12 / 72.4 / 1.5 / 5 | 361 / 13.7 / 76.5 / 1.1 / 4.5 | CREA 000045 Couscous, crudo |
| quinoa | 368 / 14.1 / 57.2 / 6.1 / 7 | 376 / 15.4 / 57.8 / 8.1 / 12.2 | CREA 000096 Quinoa, cruda |
| polenta-farina | 353 / 8.7 / 75 / 2.7 / 2 | 341 / 8.7 / 73.5 / 2.7 / 3.1 | CREA 000260 Farina di mais |
| fiocchi-avena | 372 / 12.5 / 67 / 7 / 9.1 | 367 / 8 / 66.8 / 7.5 / 8.3 | CREA 003030 Fiocchi d'avena |
| pane-integrale | 224 / 7.5 / 45 / 1.3 / 6.5 | 224 / 8.5 / 44.1 / 1.3 / 6.5 | CREA 000550 Pane di tipo integrale |
| pane-comune | 271 / 8.1 / 58 / 0.5 / 3.4 | 268 / 8.1 / 59.5 / 0.5 / 3.8 | CREA 000530 Pane bianco |
| gallette-riso | 385 / 7.5 / 80 / 2.5 / 3.5 | 386 / 7.6 / 79 / 3.5 / 4.2 | Open Food Facts 8017596079725 (Amo Essere Bio, Gallette di riso) |
| gallette-mais | 380 / 8 / 80 / 2.5 / 3 | 384 / 7.4 / 85 / 1.2 / 1.9 | Open Food Facts 8003170092532 (Conad, Gallette di Mais Biologiche) |
| patate | 85 / 2.1 / 18 / 1 / 1.6 | 72 / 2 / 16 / 0.1 / 1.8 | CREA 006500 Patate, crude |
| fesa-tacchino | 107 / 23.8 / 0 / 1 / 0 | 107 / 24 / 0 / 1.2 / 0 | CREA 106850 Tacchino, fesa, crudo |
| coscia-pollo | 121 / 19.5 / 0 / 4.5 / 0 | 107 / 18.5 / 0 / 3.7 / 0 | CREA 106410 Pollo, fuso, senza pelle, crudo |
| macinato-tacchino | 150 / 19.5 / 0 / 7.5 / 0 | 137 / 17 / 1.1 / 7.2 / 0 | Open Food Facts 8006473904663 (Amadori, Macinato di tacchino) |
| manzo-magro | 118 / 21.5 / 0 / 3.5 / 0 | 117 / 21.5 / 0 / 3.4 / 0 | CREA 101130 Bovino adulto o vitellone, tagli posteriori, crudo |
| lonza-maiale | 150 / 21.2 / 0 / 7 / 0 | 146 / 20.7 / 0 / 7 / 0 | CREA 105210 Maiale, lombo, crudo |
| bresaola | 151 / 32 / 0 / 2.6 / 0 | 152 / 33.1 / 0.4 / 2 / 0 | CREA 110020 Bresaola della Valtellina IGP |
| sogliola | 83 / 17 / 0 / 1.4 / 0 | 83 / 16.9 / 0.8 / 1.4 / 0 | CREA 123100 Sogliola |
| orata | 96 / 19 / 0 / 2.3 / 0 | 121 / 20.7 / 1 / 3.8 / 0 | CREA 121720 Orata, filetti |
| branzino | 82 / 16.5 / 0 / 1.5 / 0 | 82 / 16.5 / 0.6 / 1.5 / 0 | CREA 123200 Spigola |
| tonno-fresco | 159 / 21.5 / 0 / 8 / 0 | 159 / 21.5 / 0.1 / 8.1 / 0 | CREA 123500 Tonno |
| calamari | 68 / 12.6 / 2 / 1 / 0 | 68 / 12.6 / 0.6 / 1.7 / 0 | CREA 127100 Calamaro |
| seppie | 72 / 13.6 / 1 / 1 / 0 | 72 / 14 / 0.7 / 1.5 / 0 | CREA 127160 Seppia |
| alici | 96 / 16.8 / 0 / 2.6 / 0 | 96 / 16.8 / 1.5 / 2.6 / 0 | CREA 120010 Acciuga o alice |
| sardine | 129 / 20.8 / 0 / 4.5 / 0 | 225 / 20.3 / 1.5 / 15.4 / 0 | CREA 122800 Sardine |
| salmone | 185 / 19.9 / 0 / 12 / 0 | 185 / 18.4 / 1 / 12 / 0 | CREA 122400 Salmone |
| sgombro | 180 / 18 / 0 / 11.9 / 0 | 170 / 17 / 0.5 / 11.1 / 0 | CREA 123000 Sgombro o maccarello |
| tonno-naturale | 103 / 25.2 / 0 / 1 / 0 | 103 / 25.1 / 0 / 0.3 / 0 | CREA 123550 Tonno in salamoia, sgocciolato |
| sgombro-naturale | 140 / 21 / 0 / 6 / 0 | 177 / 19.3 / 0 / 11.1 / 0 | CREA 123010 Sgombro o maccarello, in salamoia |
| salmone-affumicato | 147 / 25.4 / 0 / 4.5 / 0 | 147 / 25.4 / 1.2 / 4.5 / 0 | CREA 122410 Salmone, affumicato |
| uovo | 128 / 12.4 / 0.7 / 8.7 / 0 | 128 / 12.4 / 0 / 8.7 / 0 | CREA 181100 Uova di gallina, intero |
| albume | 44 / 10.7 / 0.7 / 0.1 / 0 | 43 / 10.7 / 0 / 0 / 0 | CREA 182010 Uova di gallina, albume |
| mozzarella-light | 163 / 18.8 / 1 / 9.7 / 0 | 165 / 19 / 2 / 9 / 0 | Open Food Facts 8000430137019 (Galbani, Mozzarella Light) |
| fiocchi-latte | 85 / 12 / 2.7 / 2.5 / 0 | 83 / 13 / 1 / 3 / 0 | CREA 170010 e un formaggio diverso) |
| tofu | 115 / 13.3 / 1.5 / 6 / 0 | 149 / 16 / 0.7 / 9 / 0.8 | Open Food Facts 8001120797704 (Vivi verde Coop, Tofu al naturale) |
| tempeh | 192 / 20.3 / 7.6 / 10.8 / 5 | 184 / 19 / 3.2 / 9 / 7.2 | Open Food Facts 8001120703736 (Vivi verde Coop, Tempeh al naturale biologico) |
| edamame | 121 / 11.9 / 8.9 / 5.2 / 5.2 | 125 / 11 / 6.1 / 5 / 4.8 | Open Food Facts 3270160871490 (Picard, Fèves de soja edamame, surgelate) |
| lenticchie-scatola | 99 / 7 / 13.5 / 0.5 / 5 | 91 / 5 / 15.4 / 0.5 / 4.2 | CREA 004510 Lenticchie, in scatola, scolate |
| ceci-scatola | 117 / 7 / 16 / 2.4 / 4.6 | 111 / 6.7 / 13.9 / 2.3 / 5.7 | CREA 004010 Ceci, in scatola, scolati |
| borlotti-scatola | 96 / 6.5 / 13 / 0.5 / 5.5 | 102 / 6.7 / 15.9 / 0.5 / 5.5 | CREA 004130 Fagioli, Borlotti, in scatola, scolati |
| cannellini-scatola | 90 / 6.5 / 12.5 / 0.5 / 5 | 86 / 6 / 12.5 / 0.6 / 4.8 | CREA 004210 Fagioli, Cannellini in scatola, scolati |
| piselli | 69 / 5.6 / 9 / 0.4 / 5.1 | 61 / 5.4 / 6.5 / 0.3 / 6.3 | CREA 004730 Piselli, surgelati |
| zucchine | 11 / 1.3 / 1.4 / 0.1 / 1.2 | 16 / 1.5 / 1.7 / 0.1 / 1.2 | CREA 005730 Zucchine, crude |
| broccoli | 27 / 3.2 / 2 / 0.4 / 3.1 | 33 / 3 / 3.1 / 0.4 / 3.1 | CREA 005110 Broccolo a testa, crudo |
| cavolfiore | 25 / 3.2 / 2.7 / 0.2 / 2.4 | 30 / 3.2 / 2.7 / 0.2 / 2.4 | CREA 005160 Cavolfiore, crudo |
| cavolini-bruxelles | 32 / 4.2 / 3 / 0.3 / 4.2 | 47 / 4.2 / 4.2 / 0.5 / 5 | CREA 005170 Cavoli di Bruxelles, crudi |
| verza | 25 / 3.1 / 2.5 / 0.2 / 2.5 | 29 / 2 / 3.8 / 0.1 / 2.9 | CREA 005210 Cavolo verza, cruda |
| cime-rapa | 22 / 3 / 2 / 0.4 / 2.8 | 28 / 2.9 / 2 / 0.3 / 2.9 | CREA 005090 Broccoletti di rapa, crudi |
| carciofi | 22 / 2.7 / 2.5 / 0.2 / 5.5 | 33 / 2.7 / 2.5 / 0.2 / 5.5 | CREA 005120 Carciofi, crudi |
| finocchi | 9 / 1.2 / 1 / 0.2 / 2.2 | 15 / 1.2 / 1.5 / 0 / 2.2 | CREA 005320 Finocchi, crudi |
| cicoria | 11 / 1.4 / 0.7 / 0.2 / 3 | 17 / 1.4 / 0.7 / 0.2 / 3.6 | CREA 005240 Cicoria, di campo, cruda |
| spinaci | 31 / 3.4 / 2.9 / 0.7 / 1.9 | 35 / 3.4 / 2.9 / 0.7 / 1.9 | CREA 005700 Spinaci, crudi |
| bietole | 19 / 1.9 / 2 / 0.1 / 1.6 | 15 / 1.3 / 1.8 / 0.1 / 1.2 | CREA 005080 Bieta, cruda |
| radicchio | 13 / 1.4 / 1.6 / 0.1 / 3 | 19 / 1.4 / 1.6 / 0.1 / 3 | CREA 005440 Radicchio, rosso, fresco |
| carote | 35 / 1.1 / 7.6 / 0.2 / 3.1 | 41 / 1.1 / 7.6 / 0.2 / 3.1 | CREA 005150 Carote, crude |
| zucca | 18 / 1.1 / 3.5 / 0.1 / 2 | 29 / 1.1 / 3.5 / 0.1 / 5.5 | CREA 005720 Zucca gialla, fresca |
| funghi-champignon | 22 / 3.1 / 2.3 / 0.3 / 1 | 24 / 3.7 / 0.8 / 0.2 / 2.3 | CREA 006000 Funghi coltivati, prataioli, crudi |
| lattuga | 19 / 1.8 / 2.2 / 0.4 / 1.5 | 22 / 1.8 / 2.2 / 0.4 / 1.5 | CREA 005410 Lattuga, fresca |
| rucola | 28 / 2.6 / 2 / 0.7 / 1.6 | 30 / 2.6 / 3.9 / 0.3 / 0.9 | CREA 005460 Rucola o Ruchetta, fresca |
| peperoni | 22 / 0.9 / 4.2 / 0.3 / 1.9 | 26 / 0.9 / 4.2 / 0.3 / 1.9 | CREA 005600 Peperoni, crudi |
| melanzane | 18 / 1.1 / 2.6 / 0.4 / 2.6 | 23 / 1 / 2.6 / 0.4 / 2.6 | CREA 005500 Melanzane, crude |
| fagiolini | 24 / 1.9 / 3.6 / 0.2 / 2.4 | 24 / 2.1 / 2.4 / 0.1 / 2.9 | CREA 004310 Fagiolini, freschi |
| pomodori | 19 / 1 / 3.5 / 0.2 / 1 | 19 / 1.2 / 2.8 / 0.2 / 1 | CREA 006600 Pomodori, da insalata, freschi |
| pomodorini | 21 / 1 / 3.8 / 0.2 / 1.2 | 37 / 1.1 / 7.2 / 0.4 / 1 | CREA 006650 Pomodorini ciliegino, freschi |
| cetrioli | 10 / 0.7 / 1.4 / 0.1 / 0.8 | 16 / 0.7 / 1.8 / 0.5 / 0.8 | CREA 005220 Cetrioli, freschi |
| cavolo-rosso | 24 / 1.9 / 3.5 / 0.2 / 2.5 | 22 / 1.9 / 2.7 / 0.2 / 1 | CREA 005190 Cavolo cappuccio, rosso, crudo |
| cipolla | 26 / 1 / 5.7 / 0.1 / 1.5 | 28 / 1 / 5.7 / 0.1 / 1 | CREA 005300 Cipolle, crude |
| sedano | 16 / 1.2 / 2 / 0.2 / 1.8 | 23 / 2.3 / 2.4 / 0.2 / 1.6 | CREA 005680 Sedano, crudo |
| verdure-miste | 22.83 / 1.95 / 3.18 / 0.32 / 2.12 | 28.83 / 1.95 / 3.62 / 0.35 / 2.12 | media in parti uguali dei valori CREA di zucchine (005730), broccolo a testa (005110), spinaci (005700), carote (005150), lattuga (005410) e peperoni (005600) |
| soffritto | 25.67 / 1.1 / 5.1 / 0.17 / 2.13 | 30.67 / 1.47 / 5.23 / 0.17 / 1.9 | media in parti uguali dei valori CREA di carote (005150), sedano (005680) e cipolle (005300) |
| passata-pomodoro | 32 / 1.5 / 5.2 / 0.2 / 1.5 | 21 / 1.3 / 3 / 0.2 / 1.5 | CREA 006670 Pomodori, passata |
| asparagi | 24 / 3.6 / 2 / 0.2 / 1.4 | 33 / 3.6 / 3.3 / 0.2 / 2 | CREA 005040 Asparagi di campo, crudi |
| porri | 30 / 2 / 5 / 0.3 / 2.5 | 35 / 2.1 / 5.2 / 0.1 / 2.9 | CREA 005650 Porri, crudi |
| pomodori-pelati | 21 / 1 / 3.5 / 0.2 / 1.2 | 22 / 1.2 / 3 / 0.5 / 0.9 | CREA 006680 Pomodori, pelati in scatola |
| avocado | 160 / 1.9 / 1.8 / 15.3 / 3.3 | 238 / 4.4 / 1.8 / 23 / 3.3 | CREA 007490 Avocado, fresco |
| noci | 689 / 14.3 / 5.1 / 68.1 / 5.2 | 702 / 14.3 / 5.1 / 68.1 / 6.2 | CREA 008570 Noci, secche |
| mandorle | 603 / 21.2 / 4.6 / 55.3 / 12.2 | 628 / 22 / 4.6 / 55.3 / 12.7 | CREA 008540 Mandorle dolci, secche |
| nocciole | 647 / 14.1 / 4.9 / 62.4 / 8 | 671 / 13.8 / 6.1 / 64.1 / 8.1 | CREA 008550 Nocciole, secche |
| semi-zucca | 559 / 30.2 / 10.7 / 49 / 6 | 565 / 30.3 / 2.7 / 47.2 / 8.5 | Open Food Facts 8058269190309 (semi di zucca sgusciati) |
| burro-arachidi | 614 / 25 / 13 / 50 / 6 | 625 / 24.9 / 8 / 53.7 / 6 | CREA 009010 Burro d'arachidi |
| parmigiano | 392 / 33 / 0 / 28.1 / 0 | 397 / 32.4 / 0 / 29.7 / 0 | CREA 166000 Parmigiano Reggiano DOP |
| grana-padano | 384 / 33 / 0 / 28 / 0 | 392 / 33.9 / 0 / 28.5 / 0 | CREA 162410 Grana Padano, DOP |
| mela | 45 / 0.2 / 11 / 0.1 / 2 | 44 / 0.2 / 10 / 0 / 2.6 | CREA 007120 Mele, fresche, con buccia |
| pera | 41 / 0.3 / 9.5 / 0.1 / 3.8 | 43 / 0.3 / 8.8 / 0.1 / 3.8 | CREA 007260 Pere, fresche, senza buccia |
| arancia | 34 / 0.7 / 7.8 / 0.2 / 1.6 | 37 / 0.7 / 7.8 / 0.2 / 1.6 | CREA 008000 Arance, fresche |
| mandarini | 41 / 0.7 / 8.8 / 0.2 / 1.7 | 76 / 0.9 / 17.6 / 0.3 / 1.7 | CREA 008060 Mandarini, freschi |
| kiwi-verde | 44 / 1.2 / 9 / 0.6 / 2.2 | 48 / 1.2 / 9 / 0.6 / 2.2 | CREA 007570 Kiwi, freschi |
| banana | 65 / 1.2 / 15.4 / 0.3 / 1.8 | 76 / 1.2 / 17.4 / 0.3 / 1.8 | CREA 007510 Banane, fresche |
| cachi | 65 / 0.5 / 15.3 / 0.3 / 2.5 | 70 / 0.6 / 16 / 0.3 / 2.5 | CREA 007090 Loti o kaki, freschi |
| uva | 61 / 0.5 / 15.6 / 0.1 / 1.5 | 64 / 0.5 / 15.6 / 0.1 / 1.5 | CREA 007380 Uva, fresca |
| ananas | 40 / 0.5 / 10 / 0 / 1.2 | 42 / 0.5 / 10 / 0 / 1 | CREA 007460 Ananas, fresco |
| fragole | 27 / 0.9 / 5.3 / 0.4 / 1.6 | 30 / 0.9 / 5.3 / 0.4 / 1.6 | CREA 007730 Fragole, fresche |
| frutti-di-bosco | 43 / 0.7 / 8 / 0.4 / 3.5 | 42.67 / 0.93 / 7.3 / 0.4 / 4.03 | media in parti uguali dei valori CREA di mirtilli (007760), fragole (007730) e lamponi (007740), freschi |
| melagrana | 63 / 0.5 / 15 / 0.3 / 1.5 | 68 / 0.5 / 15.9 / 0.2 / 2.2 | CREA 007100 Melagrane, fresche |
| mirtilli | 39 / 0.6 / 7.4 / 0.6 / 3.1 | 49 / 0.9 / 10.1 / 0.2 / 3.1 | CREA 007760 Mirtilli, freschi |
| cacao-amaro | 355 / 20.4 / 11.5 / 13.7 / 28.5 | 355 / 20.4 / 11.5 / 25.6 / 0 | CREA 508010 Cacao amaro, in polvere |
| pasta-nocciola | 647 / 14.1 / 4.9 / 62.4 / 8 | 671 / 13.8 / 6.1 / 64.1 / 8.1 | CREA 008550 Nocciole, secche |
| savoiardo | 392 / 8.5 / 78 / 5.5 / 1 | 395 / 11.9 / 69.6 / 9.2 / 1.6 | CREA 215000 Savoiardi, industriali |
| yogurt-greco-0 | 54 / 10.3 / 3.5 / 0.2 / 0 | 51 / 9 / 4 / 0 / 0 | CREA 150030 Yogurt greco, 0% lipidi |
| skyr | 62 / 11 / 3.8 / 0.2 / 0 | 59.8 / 11 / 3.5 / 0.2 / 0 | Open Food Facts 5690527992107 (Isey, Skyr al naturale) |
| zucchero | 392 / 0 / 99.8 / 0 / 0 | 392 / 0 / 104.5 / 0 / 0 | CREA 201500 Zucchero, saccarosio |
| pepe | 251 / 10.4 / 38.9 / 3.3 / 25.3 | 311 / 11.4 / 49 / 3.3 / 25.9 | CREA 006820 Pepe nero |
| peperoncino | 40 / 2 / 7 / 0.4 / 1.5 | 30 / 1.8 / 3.8 / 0.5 / 2 | CREA 006830 Peperoncini piccanti, freschi |
| rosmarino | 131 / 3.3 / 13 / 5.9 / 14.1 | 110 / 1.4 / 13.5 / 4.4 / 7 | CREA 006850 Rosmarino, fresco |
| basilico | 23 / 3.2 / 1.1 / 0.6 / 1.6 | 42 / 3.1 / 5.2 / 0.8 / 1.6 | CREA 006800 Basilico, fresco |
| prezzemolo | 36 / 3 / 3 / 0.8 / 3.3 | 30 / 3.7 / 0 / 0.6 / 5 | CREA 006840 Prezzemolo, fresco |
| salsa-soia | 53 / 8.1 / 4.9 / 0.6 / 0.8 | 66 / 8.7 / 8.3 / 0 / 0 | CREA 509020 Soia, salsa |
| aglio | 41 / 6 / 5 / 0.1 / 2.1 | 53 / 8.4 / 1 / 0.8 / 4.3 | CREA 005000 Aglio |
| limone | 11 / 0.6 / 2.3 / 0 / 1.9 | 16 / 0.6 / 2.5 / 0 / 1.9 | CREA 008030 Limoni, freschi |
| pangrattato | 372 / 11 / 76 / 1.5 / 3.5 | 357 / 10.1 / 77.8 / 2.1 / 3.2 | CREA 000570 Pangrattato |
| mais | 86 / 3 / 16 / 1.2 / 2.5 | 105 / 3.4 / 20.5 / 1.3 / 1.4 | CREA 000070 Mais, dolce, in scatola, sgocciolato |
| olive | 145 / 1 / 1 / 15 / 3 | 148 / 0.8 / 1 / 15 / 3 | CREA 008820 Olive, verdi |
| prosciutto-cotto | 215 / 19.8 / 0.5 / 15 / 0 | 138 / 15.7 / 1.7 / 7.6 / 0 | CREA 110400 Prosciutto cotto |
| pecorino | 392 / 28.5 / 0 / 31 / 0 | 404 / 28.8 / 0.2 / 32 / 0 | CREA 166050 Pecorino |
| ceci-secchi | 316 / 20.9 / 46 / 6 / 13.6 | 343 / 20.9 / 46.9 / 6.3 / 13.6 | CREA 004000 Ceci, secchi |
| lenticchie-secche | 291 / 22.7 / 51 / 1 / 13.8 | 319 / 22.7 / 51.1 / 1 / 13.8 | CREA 004500 Lenticchie, secche |
| vongole | 72 / 10.2 / 2.2 / 2.5 / 0 | 65 / 9.8 / 3.9 / 1.2 / 0 | CREA 127170 Vongola |
| latte-scremato | 33 / 3.4 / 5 / 0.2 / 0 | 36 / 3.6 / 5.3 / 0.2 / 0 | CREA 135030 Latte di vacca, pastorizzato, scremato |

## Prodotti di marca

- `muesli-cameo-high-protein`: 420 / 30 / 25 / 19 / 14 invariato; Open Food Facts 8003000189500 (Cameo, High Protein Müesli) riporta gli stessi valori, fibre 14 g.
- `alpro-mandorla-senza-zuccheri`: 13 / 0,5 / 0 / 1,1 invariato; Open Food Facts 5411188139485 (Alpro, Bevanda Mandorla Non Tostata) ha gli stessi valori e fibre 0,2 g. Le fibre restano 0 perché SPEC §4.2 e `tools/controlla-alimenti.mjs` (che confronta tutti e cinque i valori) le fissano a 0: problema aperto.
- `watt-whey-90-fiordilatte`: invariato; il prodotto non risulta su Open Food Facts (la ricerca non dà risultati), fibre 0 da verificare in etichetta.

## Ricette corrette

Con i nuovi valori 9 ricette uscivano da 550–700 kcal / P ≥ 30 g; sono state corrette solo nei grammi (dettaglio in `docs/ricette-correzioni.md`). `controlla-ricette --rigoroso` esce con 0.

## Scarto con il documento (`docs/piano-sorgente.md` §4)

Totali giornalieri dell'app (`componiGiorno` sui dati reali: colazione, due shake, pranzo e cena dell'opzione A o B, crema proteica, 3 caffè) contro i totali dichiarati dal documento (A = prima cifra dell'intervallo, B = seconda). ⚠ = scarto oltre il 5 %.

### Prima delle correzioni

| Giorno | OFF app | OFF doc | scarto | ON app | ON doc | scarto | P app OFF / ON | P doc (OFF) |
|---|---|---|---|---|---|---|---|---|
| lun A | 2231 | 2290 | −59 (-2,6 %) | 2464 | 2580 | −116 (-4,5 %) | 168,5 / 174,9 | 170 |
| lun B | 2267 | 2340 | −73 (-3,1 %) | 2496 | 2630 | −134 (-5,1 %) ⚠ | 181,2 / 186,8 | 181 |
| mar A | 2138 | 2240 | −102 (-4,5 %) | 2381 | 2520 | −139 (-5,5 %) ⚠ | 185,3 / 192,7 | 187 |
| mar B | 2200 | 2280 | −80 (-3,5 %) | 2452 | 2570 | −118 (-4,6 %) | 185,4 / 191,2 | 190 |
| mer A | 2279 | 2320 | −41 (-1,7 %) | 2502 | 2610 | −108 (-4,1 %) | 191,7 / 198,8 | 188 |
| mer B | 2244 | 2340 | −96 (-4,1 %) | 2478 | 2630 | −152 (-5,8 %) ⚠ | 178,9 / 185,4 | 194 |
| gio A | 2228 | 2280 | −52 (-2,3 %) | 2480 | 2570 | −90 (-3,5 %) | 181,5 / 189,3 | 182 |
| gio B | 2124 | 2290 | −166 (-7,3 %) ⚠ | 2385 | 2580 | −195 (-7,6 %) ⚠ | 174,3 / 180,3 | 184 |
| ven A | 2254 | 2300 | −46 (-2,0 %) | 2483 | 2590 | −107 (-4,1 %) | 187,2 / 192,5 | 171 |
| ven B | 2291 | 2330 | −39 (-1,7 %) | 2524 | 2620 | −96 (-3,7 %) | 169 / 175,4 | 188 |
| sab A | 2221 | 2250 | −29 (-1,3 %) | 2467 | 2540 | −73 (-2,9 %) | 191,3 / 198,3 | 194 |
| sab B | 2195 | 2260 | −65 (-2,9 %) | 2451 | 2550 | −99 (-3,9 %) | 194,2 / 200,6 | 198 |
| dom A | 2244 | 2290 | −46 (-2,0 %) | 2488 | 2570 | −82 (-3,2 %) | 177,1 / 183,9 | 180 |
| dom B | 2251 | 2290 | −39 (-1,7 %) | 2498 | 2580 | −82 (-3,2 %) | 182,8 / 189 | 182 |

Scarto medio: OFF −67 kcal (da −166 a −29), ON −114 kcal (da −195 a −73), complessivo −90 kcal; proteine OFF −3 g in media; 5 confronti su 28 oltre il 5 %. Giorno pizza con crema proteica: OFF 2239 kcal, ON 2367 kcal.

### Dopo le correzioni

| Giorno | OFF app | OFF doc | scarto | ON app | ON doc | scarto | P app OFF / ON | P doc (OFF) |
|---|---|---|---|---|---|---|---|---|
| lun A | 2198 | 2290 | −92 (-4,0 %) | 2442 | 2580 | −138 (-5,4 %) ⚠ | 161,6 / 169 | 170 |
| lun B | 2301 | 2340 | −39 (-1,7 %) | 2545 | 2630 | −85 (-3,2 %) | 182 / 187,9 | 181 |
| mar A | 2167 | 2240 | −73 (-3,3 %) | 2424 | 2520 | −96 (-3,8 %) | 185,3 / 193,2 | 187 |
| mar B | 2302 | 2280 | +22 (1,0 %) | 2578 | 2570 | +8 (0,3 %) | 187,8 / 194,7 | 190 |
| mer A | 2297 | 2320 | −23 (-1,0 %) | 2537 | 2610 | −73 (-2,8 %) | 189 / 196,4 | 188 |
| mer B | 2246 | 2340 | −94 (-4,0 %) | 2489 | 2630 | −141 (-5,4 %) ⚠ | 179,9 / 187,3 | 194 |
| gio A | 2294 | 2280 | +14 (0,6 %) | 2562 | 2570 | −8 (-0,3 %) | 182,2 / 190,6 | 182 |
| gio B | 2180 | 2290 | −110 (-4,8 %) | 2455 | 2580 | −125 (-4,8 %) | 175,8 / 182,1 | 184 |
| ven A | 2228 | 2300 | −72 (-3,1 %) | 2478 | 2590 | −112 (-4,3 %) | 181,6 / 187,8 | 171 |
| ven B | 2254 | 2330 | −76 (-3,3 %) | 2497 | 2620 | −123 (-4,7 %) | 166,7 / 174 | 188 |
| sab A | 2205 | 2250 | −45 (-2,0 %) | 2465 | 2540 | −75 (-3,0 %) | 190,7 / 198,5 | 194 |
| sab B | 2210 | 2260 | −50 (-2,2 %) | 2462 | 2550 | −88 (-3,5 %) | 193,4 / 200 | 198 |
| dom A | 2284 | 2290 | −6 (-0,3 %) | 2538 | 2570 | −32 (-1,3 %) | 177,3 / 185,1 | 180 |
| dom B | 2336 | 2290 | +46 (2,0 %) | 2581 | 2580 | +1 (0,0 %) | 186,8 / 193,2 | 182 |

Scarto medio: OFF −43 kcal (da −110 a +46), ON −78 kcal (da −141 a +8), complessivo −60 kcal; proteine OFF −3 g in media; 2 confronti su 28 oltre il 5 %. Giorno pizza con crema proteica: OFF 2264 kcal, ON 2405 kcal.

## Distanza dagli obiettivi giornalieri (`piano.json`: OFF 2250–2350 kcal, ON 2550–2650 kcal, proteine 170–190 g)

Sulle 28 giornate (7 giorni × opzioni A/B × OFF/ON, con crema proteica):

| | kcal sotto | kcal ok | kcal sopra | proteine sotto | proteine ok | proteine sopra | scarto medio dal centro |
|---|---|---|---|---|---|---|---|
| OFF prima | 9 | 5 | 0 | 2 | 9 | 3 | −74 kcal |
| OFF dopo | 7 | 7 | 0 | 2 | 10 | 2 | −50 kcal |
| ON prima | 14 | 0 | 0 | 0 | 8 | 6 | −132 kcal |
| ON dopo | 11 | 3 | 0 | 1 | 6 | 7 | −96 kcal |

Giornate fuori dagli obiettivi dopo le correzioni (distanza dall'estremo più vicino dell'intervallo):

| Giornata | kcal | Obiettivo kcal | Distanza | Proteine g | Distanza proteine |
|---|---|---|---|---|---|
| lun A OFF | 2198 | 2250–2350 | −52 kcal | 161,6 | −8 g |
| lun A ON | 2442 | 2550–2650 | −108 kcal | 169 | −1 g |
| lun B ON | 2545 | 2550–2650 | −5 kcal | 187,9 | ok |
| mar A OFF | 2167 | 2250–2350 | −83 kcal | 185,3 | ok |
| mar A ON | 2424 | 2550–2650 | −126 kcal | 193,2 | +3 g |
| mar B ON | 2578 | 2550–2650 | nell'intervallo | 194,7 | +5 g |
| mer A ON | 2537 | 2550–2650 | −13 kcal | 196,4 | +6 g |
| mer B OFF | 2246 | 2250–2350 | −4 kcal | 179,9 | ok |
| mer B ON | 2489 | 2550–2650 | −61 kcal | 187,3 | ok |
| gio A ON | 2562 | 2550–2650 | nell'intervallo | 190,6 | +1 g |
| gio B OFF | 2180 | 2250–2350 | −70 kcal | 175,8 | ok |
| gio B ON | 2455 | 2550–2650 | −95 kcal | 182,1 | ok |
| ven A OFF | 2228 | 2250–2350 | −22 kcal | 181,6 | ok |
| ven A ON | 2478 | 2550–2650 | −72 kcal | 187,8 | ok |
| ven B OFF | 2254 | 2250–2350 | nell'intervallo | 166,7 | −3 g |
| ven B ON | 2497 | 2550–2650 | −53 kcal | 174 | ok |
| sab A OFF | 2205 | 2250–2350 | −45 kcal | 190,7 | +1 g |
| sab A ON | 2465 | 2550–2650 | −85 kcal | 198,5 | +9 g |
| sab B OFF | 2210 | 2250–2350 | −40 kcal | 193,4 | +3 g |
| sab B ON | 2462 | 2550–2650 | −88 kcal | 200 | +10 g |
| dom A ON | 2538 | 2550–2650 | −12 kcal | 185,1 | ok |
| dom B ON | 2581 | 2550–2650 | nell'intervallo | 193,2 | +3 g |

## Problemi aperti

- `pizza-margherita` non è stata aggiornata con CREA 000720 (255 kcal/100 g): `tools/controlla-alimenti.mjs` impone `unita.grammi = arrotonda(90000 / kcal)` e la ricetta `menu-pizza-cena` (`app/dati/ricette/menu.json`, fuori perimetro) usa 332 g; il valore resta la stima del piano (pizza intera circa 900 kcal), con la voce CREA citata nella nota.
- Alpro: fibre 0,2 g su Open Food Facts, non applicate (vincolo di SPEC §4.2 e del controllo).
- Open Food Facts: la ricerca è stata instabile (risposte 503): i prodotti usati sono i primi italiani con valori coerenti; i valori OFF sono inseriti dagli utenti e andrebbero confrontati con l'etichetta.
- Il documento stima più kcal dei valori CREA: lo scarto residuo con il documento non è un errore dell'app (vedi `docs/verifica.md`).
