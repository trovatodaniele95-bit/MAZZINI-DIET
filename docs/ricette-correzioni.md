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

## Correzione dei valori degli alimenti alla fonte CREA (docs/valori-alimenti.md)

Dopo aver sostituito i valori per 100 g con quelli delle schede CREA e di Open Food Facts, 9 ricette uscivano da 550–700 kcal / P ≥ 30 g (`controlla-ricette --rigoroso`). Corrette solo nei grammi; "prima" = grammi precedenti con i nuovi valori degli alimenti. La nota di ogni ricetta riporta la modifica. Valori calcolati dallo script.

| id | prima kcal / P | dopo kcal / P | cosa è cambiato |
|---|---|---|---|
| primi-farro-cavolo-nero-tofu | 758 / 62,3 | 668 / 52,7 | tofu 240 -> 180 g (tofu OFF 149 kcal/100 g) |
| primi-penne-broccoli-sardine | 800 / 49,4 | 665 / 37,2 | sardine 150 -> 90 g (CREA sardine 225 kcal/100 g) |
| legumi-minestra-lenticchie-orzo (piano) | 641 / 25,4 | 686 / 31,4 | lenticchie 260 -> 320 g, orzo 60 -> 40 g, parmigiano 10 -> 25 g (lenticchie in scatola CREA: P 5,0 invece di 7) |
| legumi-gallette-ceci-tonno-avocado | 727 / 39,9 | 679 / 39,0 | avocado 55 -> 35 g (CREA avocado 238 kcal/100 g) |
| secondi-sardine-forno-farro-cicoria | 788 / 47,1 | 675 / 36,9 | sardine 150 -> 100 g |
| veloci-tofu-strapazzato-spinaci | 725 / 57,5 | 636 / 47,9 | tofu 240 -> 180 g |
| veloci-bowl-tofu-quinoa | 730 / 55,6 | 626 / 44,4 | tofu 240 -> 170 g |
| veloci-edamame-couscous-zucchine | 709 / 47,3 | 654 / 43,3 | edamame 290 -> 260 g, couscous 85 -> 80 g |
| veloci-tofu-melanzane-pane | 710 / 49,8 | 621 / 40,2 | tofu 240 -> 180 g |
