# Mazzini Diet

Mazzini Diet è una piccola app (PWA) per seguire il piano alimentare: cosa mangiare oggi, come comporre i piatti, la lista della spesa, le ricette e l'andamento di peso, vita, passi e sonno. Funziona su iPhone come un'app installata sulla Home e anche senza connessione, una volta aperta.

## Usare l'app

- App pubblicata: https://trovatodaniele95-bit.github.io/MAZZINI-DIET/app/
- Per l'installazione su iPhone e per il Comando rapido Salute, vedi [docs/iphone.md](docs/iphone.md).

## Privacy

I dati vivono solo sul dispositivo in cui usi l'app (nel suo spazio di memoria del browser). Non ci sono account, server o invii automatici: nessun dato viene mandato a GitHub o ad altri. Per tenerli al sicuro, esporta un backup ogni tanto (Impostazioni → Esporta).

Il repository è pubblico e contiene solo codice, ricette, il piano generico e dati di prova inventati. Non contiene dati personali, misure o informazioni sanitarie.

## Provarla in locale

Non serve nessuna installazione né passaggio di build: l'app è fatta di file HTML, CSS e JavaScript.

1. Scarica il repository e apri il terminale nella sua cartella.
2. Avvia un piccolo server locale, per esempio con Python:
   ```
   python3 -m http.server 8000
   ```
3. Apri nel browser http://localhost:8000/app/

Servono Node.js 22 o successivo per i test.

## Eseguire i test

```
npm test
```

I test usano solo `node:test` e non richiedono dipendenze. Per rigenerare la lista di file della cache offline (sezione generata di `app/sw.js`) dopo ogni modifica ai file di `app/`:

```
node tools/genera-precache.mjs
node tools/genera-precache.mjs --check
```

## Struttura in breve

- `app/` — l'app: pagina, stili, moduli per ogni schermata e dati (`app/dati/`: alimenti, piano, menù, ricette).
- `tools/` — strumenti di servizio (controllo di alimenti e ricette, icone, cache offline).
- `tests/` — test automatici.
- `docs/` — guida per iPhone, verifica e note sulle correzioni.
- `SPEC.md` — specifica completa del progetto (per chi sviluppa).
- `STATUS.md`, `DECISIONI.md` — stato delle tappe e scelte di progetto.
