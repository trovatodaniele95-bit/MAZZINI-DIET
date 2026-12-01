// Settimana (S1): l'unico posto dove si programma. I prossimi 14 giorni, oggi in cima; ogni giorno è una card con tipo ON/OFF,
// pizza, pranzo, cena, dolce, fuori casa e gli ospiti noti in anticipo. La Spesa (scheda Pasti) legge da qui pasti, dolci e ospiti.
// Dati: `pianoSettimana` (+ diario per i giorni già toccati da Oggi, con la stessa precedenza di Oggi); vedi piano/programma.js.
import { vistaGiorno, statoKcalConSoglia, dolciSceglibili, etichettaDolce } from '../oggi/diario.js';
import { opzioniVista } from '../oggi/opzioni.js';
import { creaFogli } from '../oggi/fogli.js';
import { normalizzaAbituali, vocePiano, conOspitiDalContatore, conFuoriCasa } from './settimana.js';
import { cambiaGiorno, copiaDalGiorno, ripetiSettimanaScorsa, giorniProgrammabili } from './programma.js';
import { contaSettimana, valutaSettimana, avvisiSettimana, testoSettimana } from '../nutrizione/settimana.js';
import { arrotonda } from '../nutrizione/calcolo.js';
import { aggiungiGiorni, formattaData, giornoSettimana, GIORNI, NOMI_GIORNI } from '../nucleo/date.js';
import { formattaNumero } from '../nucleo/numeri.js';
import { limitaOspiti, MAX_OSPITI } from '../nucleo/migrazioni.js';
import { COLORE_STATO } from '../nucleo/ui.js';

export const titolo = 'Settimana';

const COLORE = { ...COLORE_STATO, vicino: 'var(--md-testo-2)' };
const NOME_SLOT = { pranzo: 'Pranzo', cena: 'Cena', dolce: 'Dolce' };
const testoOspiti = (n) => (n === 0 ? 'nessuno' : `${n} ${n === 1 ? 'ospite' : 'ospiti'}`);

export async function monta(contenitore, ctx) {
  ctx.caricaStile(new URL('../oggi/oggi.css', import.meta.url));
  ctx.caricaStile(new URL('./piano.css', import.meta.url));
  const { h, icona, segmentato, rinfresca, apriFoglio, conferma } = ctx.ui;
  const { store } = ctx;
  const oggi = ctx.oggiISO();
  ctx.impostaTitolo?.('Settimana');

  const date = giorniProgrammabili(oggi);
  const dati = () => ({ catalogo: ctx.catalogo, diario: store.leggi('diario', {}), piano: store.leggi('pianoSettimana', {}), opzioniDi: (iso) => opzioniVista(store, iso) });
  const vistaDi = (iso, diario = store.leggi('diario', {})) => vistaGiorno(ctx.catalogo, diario, iso, opzioniVista(store, iso));
  const radice = h('div', { class: 'piano md-pila' });
  contenitore.append(radice);

  const scrivi = (chiavi, fn, messaggio) => {
    try { ctx.annullabile(chiavi, fn, messaggio); } catch (e) { ctx.ui.toast(e.message, { tipo: 'errore' }); }
  };
  const nomeGiorno = (d) => NOMI_GIORNI[GIORNI.indexOf(giornoSettimana(d))];
  const etichettaGiorno = (d) => `${d === oggi ? 'Oggi' : nomeGiorno(d)} ${formattaData(d, 'giorno-mese')}`;

  /** Applica il risultato di cambiaGiorno / copia / ripeti: se si perdono grammi modificati chiede conferma (come in Oggi, U6). */
  async function applica(r, messaggio) {
    if (!r) return false;
    if (r.perse.length) {
      const nomi = [...new Set(r.perse.map((p) => p.nome.toLowerCase()))].join(' e ');
      if (!(await conferma(`I grammi modificati di ${nomi} tornano al piano. Continuare?`, { ok: 'Continua' }))) { rinfresca(radice, disegna); return false; }
    }
    scrivi(['pianoSettimana', 'diario'], () => {
      store.scrivi('pianoSettimana', r.piano);
      if (r.diario !== store.leggi('diario', {})) store.scrivi('diario', r.diario);
    }, messaggio);
    return true;
  }
  const cambia = (d, cambi, messaggio) => applica(cambiaGiorno(dati(), d, cambi, { oggi }), messaggio);

  const scriviPiano = (piano) => store.scrivi('pianoSettimana', piano);

  /* ---------- Controlli ---------- */
  /** Contatore ospiti − N + (0–12). Pulsanti da 44 px; ogni ospite mangia una porzione uguale alla tua. */
  function contatoreOspiti(d, slot) {
    const n = vocePiano(store.leggi('pianoSettimana', {}), d)?.ospiti?.[slot] ?? 0;
    const imposta = (x) => scriviPiano(conOspitiDalContatore(store.leggi('pianoSettimana', {}), d, slot, limitaOspiti(x)));
    const nome = `${NOME_SLOT[slot].toLowerCase()} di ${nomeGiorno(d).toLowerCase()}`;
    return h('div', { class: 'piano__ospiti', role: 'group', 'aria-label': `Ospiti, ${nome}` },
      h('span', { class: 'piano__ospiti-et' }, 'Ospiti'),
      h('button', { class: 'md-btn md-btn--secondario md-btn--icona', type: 'button', 'data-focus': `ospiti-${d}-${slot}-meno`, 'aria-label': `Togli un ospite, ${nome}`, disabled: n <= 0, onClick: () => imposta(n - 1) }, '−'),
      h('span', { class: 'piano__ospiti-valore md-num', 'aria-live': 'polite' }, testoOspiti(n)),
      h('button', { class: 'md-btn md-btn--secondario md-btn--icona', type: 'button', 'data-focus': `ospiti-${d}-${slot}`, 'aria-label': `Aggiungi un ospite, ${nome}`, disabled: n >= MAX_OSPITI, onClick: () => imposta(n + 1) }, '+'));
  }

  /** Foglio di scelta del dolce: "Nessun dolce" e i dolci del piano con le kcal (in un giorno pizza solo quelli ammessi). */
  function scegliDolce(d, v) {
    let foglio;
    const voce = (id, nome, dettaglio) => h('li', {}, h('button', {
      class: 'md-voce piano__voce-scelta', type: 'button', role: 'radio', 'aria-checked': String((v.scelte.dolce ?? null) === id),
      onClick: () => { foglio.chiudi(); cambia(d, { dolce: id }, `${nomeGiorno(d)}: ${id ? 'dolce cambiato' : 'dolce tolto'}`); },
    }, h('span', { class: 'md-voce__corpo' }, h('span', { class: 'md-voce__titolo' }, nome)), dettaglio && h('span', { class: 'md-voce__fine md-num' }, dettaglio),
    (v.scelte.dolce ?? null) === id && icona('spunta')));
    foglio = apriFoglio({
      titolo: `Dolce di ${etichettaGiorno(d).toLowerCase()}`, fine: 'Chiudi',
      contenuto: h('ul', { class: 'md-lista', role: 'radiogroup', 'aria-label': 'Dolce' },
        voce(null, 'Nessun dolce', null),
        ...dolciSceglibili(ctx.catalogo, { pizza: v.pizza, corrente: v.scelte.dolce }).map((x) => voce(x.id, x.nome, `${formattaNumero(x.kcal)} kcal`))),
    });
  }

  /** Foglio di scelta del piatto: ricette adatte (stesse regole di Oggi) con le kcal. */
  function scegliPiatto(d, slot, v) {
    const f = creaFogli({
      ctx, data: d, oggi, applica: () => {}, aggiungiExtra: () => {}, opzioni: () => opzioniVista(store, d),
      cambiaScelta: (c, m) => cambia(d, c, m || `${nomeGiorno(d)}: ${slot}`),
      vistaSettimana: () => date.slice(0, 7).map((x) => vistaDi(x)),
    });
    f.ricetta(slot, v);
  }

  function pastoCard(d, v, slot) {
    const p = v.pasti.find((x) => x.slot === slot);
    const fuori = vocePiano(store.leggi('pianoSettimana', {}), d)?.fuori?.includes(slot);
    const nome = NOME_SLOT[slot];
    if (v.pizza) {
      return h('div', { class: 'piano__pasto' }, h('div', { class: 'piano__scelta-riga piano__scelta-riga--ferma' },
        h('span', { class: 'piano__etichetta' }, nome), h('span', { class: 'piano__nome-piatto' }, p?.nome ?? '—')));
    }
    const scelta = h('button', {
      class: 'piano__scelta-riga', type: 'button', 'aria-label': `${nome} di ${nomeGiorno(d)}: ${p?.nome ?? 'nessuno'}. Cambia`,
      'data-focus': `scelta-${d}-${slot}`, onClick: () => scegliPiatto(d, slot, v),
    }, h('span', { class: 'piano__etichetta' }, nome),
    h('span', { class: 'piano__nome-piatto' }, fuori ? 'Fuori casa' : (p?.nome ?? 'Scegli'), !fuori && p?.modificato && h('span', { class: 'piano__modificato' }, ' ✎ modificato')),
    !fuori && p && h('span', { class: 'piano__kcal-piatto md-num' }, `${formattaNumero(arrotonda(p.totali.kcal, 0))} kcal`),
    icona('avanti'));
    return h('div', { class: 'piano__pasto' }, scelta,
      !fuori && h('div', { class: 'piano__pasto-azioni' },
        contatoreOspiti(d, slot),
        h('a', { class: 'md-btn md-btn--fantasma piano__componi', href: `#/costruttore/${d}/${slot}` }, 'Componi un piatto')));
  }

  function dolceCard(d, v) {
    const dolce = v.pasti.find((x) => x.slot === 'dolce');
    const scelta = h('button', {
      class: 'piano__scelta-riga', type: 'button', 'aria-label': `Dolce di ${nomeGiorno(d)}: ${dolce?.nome ?? 'nessuno'}. Cambia`,
      'data-focus': `dolce-${d}`, onClick: () => scegliDolce(d, v),
    }, h('span', { class: 'piano__etichetta' }, 'Dolce'),
    h('span', { class: 'piano__nome-piatto' }, dolce?.nome ?? 'Nessun dolce'),
    dolce && h('span', { class: 'piano__kcal-piatto md-num' }, `${formattaNumero(arrotonda(dolce.totali.kcal, 0))} kcal`),
    icona('avanti'));
    return h('div', { class: 'piano__pasto' }, scelta, dolce && h('div', { class: 'piano__pasto-azioni' }, contatoreOspiti(d, 'dolce')));
  }

  function giornoCard(d) {
    const v = vistaDi(d);
    const g = nomeGiorno(d);
    const fuori = vocePiano(store.leggi('pianoSettimana', {}), d)?.fuori ?? [];
    const stk = statoKcalConSoglia(arrotonda(v.totali.proiezione.kcal), v.obiettivi.kcal);
    const chipFuori = (slot) => h('button', {
      class: `md-chip${fuori.includes(slot) ? ' md-chip--attivo' : ''}`, type: 'button', 'aria-pressed': String(fuori.includes(slot)),
      'data-focus': `fuori-${d}-${slot}`, 'aria-label': `${NOME_SLOT[slot]} di ${g} fuori casa`,
      onClick: () => scriviPiano(conFuoriCasa(store.leggi('pianoSettimana', {}), d, slot, !fuori.includes(slot))),
    }, NOME_SLOT[slot]);
    return h('article', { class: `md-card piano__giorno${d === oggi ? ' piano__giorno--oggi' : ''}`, dataset: { data: d } },
      h('div', { class: 'piano__testa' },
        h('a', { class: 'piano__nome', href: `#/oggi/${d}` }, etichettaGiorno(d)),
        h('span', { class: 'md-num piano__kcal', style: `color:${COLORE[stk]}` }, `${formattaNumero(arrotonda(v.totali.proiezione.kcal))} kcal`)),
      h('div', { class: 'piano__riga' },
        segmentato({ etichetta: `Tipo ${g}`, valore: v.tipo, opzioni: [{ valore: 'OFF', etichetta: 'OFF' }, { valore: 'ON', etichetta: 'ON' }], onCambio: (t) => cambia(d, { tipo: t }, `${g}: giorno ${t}`) }),
        h('button', { class: 'oggi-pizza', type: 'button', role: 'checkbox', 'aria-checked': String(v.pizza), 'data-focus': `pizza-${d}`,
          onClick: () => cambia(d, { pizza: !v.pizza }, v.pizza ? 'Pizza tolta' : `${g}: pizza`) },
        h('span', { class: 'md-spunta', 'aria-hidden': 'true' }, icona('spunta')), 'Pizza')),
      pastoCard(d, v, 'pranzo'), pastoCard(d, v, 'cena'), dolceCard(d, v),
      h('div', { class: 'piano__fuori' }, h('span', { class: 'piano__etichetta piano__etichetta--larga' }, 'Fuori casa'),
        h('div', { class: 'md-chip-gruppo' }, chipFuori('pranzo'), chipFuori('cena'))));
  }

  /* ---------- Azioni veloci ---------- */
  function apriCopia() {
    const sorgenti = Array.from({ length: 21 }, (_, i) => aggiungiGiorni(oggi, i - 7));
    let da = aggiungiGiorni(oggi, -7);
    let a = oggi;
    const selDa = h('select', { class: 'md-campo', 'aria-label': 'Copia dal giorno' }, sorgenti.map((d) => h('option', { value: d, selected: d === da }, etichettaGiorno(d))));
    const selA = h('select', { class: 'md-campo', 'aria-label': 'Al giorno' }, date.map((d) => h('option', { value: d, selected: d === a }, etichettaGiorno(d))));
    selDa.addEventListener('change', () => { da = selDa.value; });
    selA.addEventListener('change', () => { a = selA.value; });
    apriFoglio({
      titolo: 'Copia dal giorno',
      azione: { etichetta: 'Copia', onClick: async ({ chiudi }) => {
        if (da === a) { ctx.ui.toast('Scegli due giorni diversi.', { tipo: 'attenzione' }); return; }
        chiudi();
        await applica(copiaDalGiorno(dati(), da, a, { oggi }), `Copiato da ${etichettaGiorno(da).toLowerCase()} a ${etichettaGiorno(a).toLowerCase()}`);
      } },
      contenuto: h('div', { class: 'md-pila' },
        h('p', { class: 'md-secondario' }, 'Tipo, pizza, pranzo, cena e dolce del giorno scelto. Ospiti e fuori casa restano quelli del giorno di arrivo.'),
        h('label', {}, 'Copia dal giorno', selDa), h('label', {}, 'Al giorno', selA)),
    });
  }

  async function ripeti() {
    const ok = await conferma('I prossimi 7 giorni prendono le scelte degli stessi giorni della settimana scorsa. Ospiti e fuori casa non cambiano.', { titolo: 'Ripeti la settimana scorsa?', ok: 'Ripeti' });
    if (ok) await applica(ripetiSettimanaScorsa(dati(), oggi), 'Settimana scorsa ripetuta');
  }

  function disegna() {
    const diario = store.leggi('diario', {});
    const viste = date.slice(0, 7).map((d) => vistaDi(d, diario));
    const cons = contaSettimana(ctx.catalogo, viste);
    const righe = valutaSettimana(cons, ctx.catalogo.piano);
    const avvisi = avvisiSettimana(cons, ctx.catalogo);
    const abituali = normalizzaAbituali(store.leggi('giorniOnAbituali', null));
    radice.replaceChildren(
      h('div', { class: 'piano__azioni' },
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: apriCopia }, icona('aggiungi'), 'Copia dal giorno…'),
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: ripeti }, 'Ripeti la settimana scorsa')),
      h('section', { class: 'md-card piano__freq', 'aria-label': 'Frequenze dei prossimi 7 giorni' },
        h('span', { class: 'md-secondario' }, 'Frequenze dei prossimi 7 giorni'),
        h('span', { class: 'md-num piano__freq-testo' }, testoSettimana(righe.filter((r) => r.id !== 'pesceGrasso'))),
        avvisi.map((a) => h('span', { class: 'piano__avviso' }, a.testo))),
      ...date.map(giornoCard),
      h('section', { class: 'md-card' },
        h('h2', { class: 'oggi-pasto__titolo' }, 'Giorni ON abituali'),
        h('p', { class: 'md-secondario oggi-nota' }, 'Valgono dove il giorno non ha una scelta (non cambiano i giorni già salvati).'),
        h('div', { class: 'md-chip-gruppo' }, GIORNI.map((g, i) => h('button', { class: `md-chip${abituali[i] ? ' md-chip--attivo' : ''}`, type: 'button', 'aria-pressed': String(abituali[i]),
          onClick: () => scrivi(['giorniOnAbituali'], () => store.scrivi('giorniOnAbituali', abituali.map((x, j) => (j === i ? !x : x))), `${NOMI_GIORNI[i]}: ${abituali[i] ? 'non più ON abituale' : 'ON abituale'}`) }, g.toUpperCase())))),
      h('a', { class: 'md-btn md-btn--primario md-btn--blocco', href: '#/spesa' }, icona('spesa'), 'Prepara la spesa'));
  }

  rinfresca(radice, disegna);
  const ridisegna = () => rinfresca(radice, disegna);
  const annulla = ['diario', 'pianoSettimana', 'giorniOnAbituali', 'impostazioni', 'mantenimento'].map((k) => store.ascolta(k, ridisegna));
  return () => annulla.forEach((f) => f?.());
}
