# Correzioni delle ricette (Tappa 2b)

Controllo: `node tools/controlla-ricette.mjs --rigoroso` sui 4 file (primi, legumi, secondi, veloci). Valori calcolati dallo script, non stimati. Le ricette con fonte "piano" sono corrette solo nei grammi (nota aggiunta nel campo `nota`).

| id | prima kcal / P | dopo kcal / P | cosa è cambiato |
|---|---|---|---|
| legumi-minestra-lenticchie-orzo (piano) | 609 / 28,1 | 648 / 30,9 | lenticchie 220 -> 260 g |
| secondi-insalata-tiepida-polpo-patate-ricetta (piano) | 531 / 40,3 | 563 / 41,2 | patate 375 -> 420 g |
| secondi-orata-cartoccio-patate-zucchine | 537 / 41,6 | 565 / 42,5 | patate 380 -> 420 g |
| veloci-toast-bresaola-rucola (piano) | 510 / 38,7 | 577 / 40,9 | pane integrale 120 -> 150 g |
| veloci-panino-integrale-tonno (piano) | 483 / 44,0 | 572 / 49,2 | pane integrale 125 -> 160 g, tonno 130 -> 140 g |
| veloci-frittata-patate-zucchine | 506 / 31,8 | 574 / 35,2 | patate 380 -> 450 g, uova 165 -> 180 g |
| veloci-insalatona-tonno-pane | 539 / 45,8 | 573 / 47,0 | pane integrale 125 -> 140 g |
| veloci-pane-sgombro-pomodori | 538 / 43,4 | 571 / 44,5 | pane integrale 125 -> 140 g |
| veloci-insalatona-uova-riso | 529 / 29,9 | 581 / 32,4 | uova 165 -> 180 g, riso basmati 85 -> 95 g |
| veloci-uova-padella-zucchine-pane | 537 / 32,6 | 591 / 34,2 | pane comune 110 -> 130 g |
| veloci-fiocchi-zucchine-pane | 537 / 45,0 | 571 / 46,2 | pane integrale 125 -> 140 g |
| veloci-pane-salmone-affumicato | 548 / 51,2 | 559 / 51,6 | pane integrale 125 -> 130 g (la correzione del salmone affumicato, V8, la portava sotto 550 kcal) |
