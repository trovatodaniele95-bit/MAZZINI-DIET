// Piano della settimana (F5, F6): vista interna di Oggi, raggiungibile da `#/oggi/settimana` (e `#/oggi/settimana/AAAA-MM-GG` per un'altra settimana).
import { vistaGiorno, conScelta, statoKcalConSoglia, vociPerse, dolciSceglibili, etichettaDolce } from '../oggi/diario.js';
import { opzioniVista } from '../oggi/opzioni.js';
import { creaFogli } from '../oggi/fogli.js';
import { alternaAB, applicaAbituali, conPianoGiorno, giorniDellaSettimana, normalizzaAbituali, selezioneSpesaDaPiano } from './settimana.js';
import { contaSettimana, valutaSettimana, avvisiSettimana, testoSettimana } from '../nutrizione/settimana.js';
import { arrotonda } from '../nutrizione/calcolo.js';
import { aggiungiGiorni, formattaData, lunediDi, GIORNI, NOMI_GIORNI } from '../nucleo/date.js';
import { formattaNumero } from '../nucleo/numeri.js';
import { COLORE_STATO } from '../nucleo/ui.js';

export const titolo = 'Settimana';

const COLORE = { ...COLORE_STATO, vicino: 'var(--md-testo-2)' };
const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;

export async function monta(contenitore, ctx, rotta) {
  ctx.caricaStile(new URL('../oggi/oggi.css', import.meta.url));
  ctx.caricaStile(new URL('./piano.css', import.meta.url));
  const { h, icona, segmentato, rinfresca } = ctx.ui;
  const { store } = ctx;
  const oggi = ctx.oggiISO();
  const param = rotta?.parametri?.[1];
  const lunedi = lunediDi(param && RE_DATA.test(param) ? param : oggi);
  ctx.impostaTitolo?.('Settimana');
  ctx.impostaIndietro?.('#/oggi', 'Oggi');

  const date = giorniDellaSettimana(lunedi);
  // Ogni giorno con le opzioni della propria data (aggiustamento e mantenimento valgono per data, W12).
  const opzioni = () => opzioniVista(store, oggi);
  const vistaDi = (iso, diario = store.leggi('diario', {})) => vistaGiorno(ctx.catalogo, diario, iso, opzioniVista(store, iso));
  const radice = h('div', { class: 'piano md-pila' });
  contenitore.append(radice);

  /** Cambia tipo, pizza, pranzo, cena o dolce di un giorno: aggiorna il piano e, se il giorno ha già scelte nel diario, anche il diario. */
  async function cambia(d, cambi, messaggio) {
    const diario = store.leggi('diario', {});
    const v = vistaDi(d, diario);
    // Pizza: il dolce deve essere uno di quelli ammessi (come in Oggi). Il dolce si scrive nel piano solo se già scelto o cambiato ora.
    const ammessi = ctx.catalogo.menu.pizza.dolciAmmessi ?? [];
    const c = { ...cambi };
    if (c.pizza && c.dolce === undefined && v.scelte.dolce && !ammessi.includes(v.scelte.dolce)) c.dolce = ammessi[0] ?? null;
    const dolce = c.dolce !== undefined ? { dolce: c.dolce } : v.origineDolce !== 'predefinito' ? { dolce: v.scelte.dolce ?? null } : {};
    const piano = conPianoGiorno(store.leggi('pianoSettimana', {}), d, { tipo: v.tipo, pizza: v.pizza, pranzo: v.scelte.pranzo ?? null, cena: v.scelte.cena ?? null, ...dolce, ...c });
    let nuovoDiario = diario;
    if (diario[d]) {
      nuovoDiario = conScelta(diario, d, c, { tipo: v.tipo, pizza: v.pizza });
      // Come in Oggi (U6): avvisa se si perdono grammi modificati.
      const perse = vociPerse(v, vistaDi(d, nuovoDiario));
      if (perse.length) {
        const nomi = perse.map((p) => p.nome.toLowerCase()).join(' e ');
        if (!(await ctx.ui.conferma(`I grammi modificati di ${nomi} tornano al piano. Continuare?`, { ok: 'Continua' }))) { rinfresca(radice, disegna); return; }
      }
    }
    try {
      ctx.annullabile(['pianoSettimana', 'diario'], () => { store.scrivi('pianoSettimana', piano); if (nuovoDiario !== diario) store.scrivi('diario', nuovoDiario); }, messaggio);
    } catch (e) { ctx.ui.toast(e.message, { tipo: 'errore' }); }
  }

  const scrivi = (chiavi, fn, messaggio) => {
    try { ctx.annullabile(chiavi, fn, messaggio); } catch (e) { ctx.ui.toast(e.message, { tipo: 'errore' }); }
  };

  function giornoCard(d, v) {
    const g = GIORNI.indexOf(v.giorno);
    const opzioniMenu = ctx.catalogo.menu.giorni.find((x) => x.giorno === v.giorno) ?? {};
    const stk = statoKcalConSoglia(arrotonda(v.totali.proiezione.kcal), v.obiettivi.kcal);
    const lettere = 'AB';
    const seg = (slot) => {
      const corrente = v.scelte[slot];
      const o = opzioniMenu[slot] ?? [];
      const f = creaFogli({ ctx, data: d, oggi, applica: () => {}, cambiaScelta: (c, m) => cambia(d, c, m), aggiungiExtra: () => {}, opzioni, vistaSettimana: () => date.map((x) => vistaDi(x)) });
      return h('div', { class: 'piano__scelta' }, h('span', { class: 'piano__etichetta' }, slot === 'pranzo' ? 'Pranzo' : 'Cena'),
        segmentato({ etichetta: `${slot} del ${NOMI_GIORNI[g]}`, valore: o.includes(corrente) ? corrente : 'altra',
          opzioni: [...o.map((id, i) => ({ valore: id, etichetta: lettere[i] ?? String(i + 1), tono: 'neutro' })), { valore: 'altra', etichetta: 'Altra…', tono: 'neutro' }],
          onCambio: (x) => { if (x === 'altra') { f.ricetta(slot, v); rinfresca(radice, disegna); } else cambia(d, { [slot]: x }, `${NOMI_GIORNI[g]}: ${slot} ${ctx.catalogo.ricette.get(x)?.nome ?? ''}`); } }));
    };
    const dolciOpz = dolciSceglibili(ctx.catalogo, { pizza: v.pizza, corrente: v.scelte.dolce });
    const selDolce = h('select', { class: 'md-campo piano__dolce', 'aria-label': `Dolce del ${NOMI_GIORNI[g]}`, onChange: (e) => cambia(d, { dolce: e.target.value || null }, `${NOMI_GIORNI[g]}: ${e.target.value ? 'dolce cambiato' : 'dolce tolto'}`) },
      h('option', { value: '' }, 'Nessun dolce'),
      dolciOpz.map((x) => h('option', { value: x.id, selected: v.scelte.dolce === x.id }, etichettaDolce(x))));
    const schedaDolce = h('div', { class: 'piano__scelta' }, h('span', { class: 'piano__etichetta' }, 'Dolce'), selDolce);
    return h('article', { class: `md-card piano__giorno${d === oggi ? ' piano__giorno--oggi' : ''}`, dataset: { data: d } },
      h('div', { class: 'piano__testa' },
        h('a', { class: 'piano__nome', href: `#/oggi/${d}` }, `${NOMI_GIORNI[g]} ${formattaData(d, 'giorno-mese')}`),
        h('span', { class: 'md-num piano__kcal', style: `color:${COLORE[stk]}` }, `${formattaNumero(arrotonda(v.totali.proiezione.kcal))} kcal`)),
      h('div', { class: 'piano__riga' },
        segmentato({ etichetta: `Tipo ${NOMI_GIORNI[g]}`, valore: v.tipo, opzioni: [{ valore: 'OFF', etichetta: 'OFF' }, { valore: 'ON', etichetta: 'ON' }], onCambio: (t) => cambia(d, { tipo: t }, `${NOMI_GIORNI[g]}: giorno ${t}`) }),
        h('button', { class: 'oggi-pizza', type: 'button', role: 'checkbox', 'aria-checked': String(v.pizza), onClick: () => cambia(d, { pizza: !v.pizza }, v.pizza ? 'Pizza tolta' : `${NOMI_GIORNI[g]}: pizza`) },
          h('span', { class: 'md-spunta', 'aria-hidden': 'true' }, icona('spunta')), 'Pizza')),
      v.pizza ? h('p', { class: 'md-secondario oggi-nota' }, 'Pranzo leggero e pizza a cena.') : [seg('pranzo'), seg('cena')],
      schedaDolce);
  }

  function disegna() {
    const diario = store.leggi('diario', {});
    const viste = date.map((d) => vistaDi(d, diario));
    const cons = contaSettimana(ctx.catalogo, viste);
    const righe = valutaSettimana(cons, ctx.catalogo.piano);
    const avvisi = avvisiSettimana(cons, ctx.catalogo);
    const abituali = normalizzaAbituali(store.leggi('giorniOnAbituali', null));
    const piano = store.leggi('pianoSettimana', {});
    const vai = (iso) => ctx.naviga(iso === lunediDi(oggi) ? 'oggi/settimana' : `oggi/settimana/${iso}`);
    radice.replaceChildren(
      h('div', { class: 'oggi-data' },
        h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': 'Settimana precedente', onClick: () => vai(aggiungiGiorni(lunedi, -7)) }, icona('indietro')),
        h('div', { class: 'oggi-data__testo' }, h('div', { class: 'oggi-data__titolo' }, `${formattaData(lunedi, 'giorno-mese')} – ${formattaData(aggiungiGiorni(lunedi, 6), 'giorno-mese')}`),
          lunedi !== lunediDi(oggi) && h('button', { class: 'md-btn md-btn--fantasma oggi-data__torna', type: 'button', onClick: () => vai(lunediDi(oggi)) }, 'Questa settimana')),
        h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': 'Settimana successiva', onClick: () => vai(aggiungiGiorni(lunedi, 7)) }, icona('avanti'))),
      h('section', { class: 'md-card piano__freq', 'aria-label': 'Frequenze della settimana' },
        h('span', { class: 'md-secondario' }, 'Frequenze della settimana'),
        h('span', { class: 'md-num piano__freq-testo' }, testoSettimana(righe.filter((r) => r.id !== 'pesceGrasso'))),
        avvisi.map((a) => h('span', { class: 'piano__avviso' }, a.testo))),
      h('div', { class: 'piano__azioni' },
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => scrivi(['pianoSettimana'], () => store.scrivi('pianoSettimana', alternaAB(piano, ctx.catalogo.menu, lunedi, { giorniOnAbituali: abituali })), 'Opzioni A/B scambiate') }, 'Alterna A/B'),
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => scrivi(['pianoSettimana'], () => store.scrivi('pianoSettimana', applicaAbituali(piano, ctx.catalogo.menu, lunedi, abituali)), 'Giorni ON abituali applicati') }, 'Applica ON abituali')),
      ...date.map((d, i) => giornoCard(d, viste[i])),
      h('section', { class: 'md-card' },
        h('h2', { class: 'oggi-pasto__titolo' }, 'Giorni ON abituali'),
        h('p', { class: 'md-secondario oggi-nota' }, 'Valgono dove il giorno non ha una scelta (non cambiano i giorni già salvati).'),
        h('div', { class: 'md-chip-gruppo' }, GIORNI.map((g, i) => h('button', { class: `md-chip${abituali[i] ? ' md-chip--attivo' : ''}`, type: 'button', 'aria-pressed': String(abituali[i]),
          onClick: () => scrivi(['giorniOnAbituali'], () => store.scrivi('giorniOnAbituali', abituali.map((x, j) => (j === i ? !x : x))), `${NOMI_GIORNI[i]}: ${abituali[i] ? 'non più ON abituale' : 'ON abituale'}`) }, g.toUpperCase())))),
      h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: () => {
        const dal = date.filter((d) => d >= oggi);
        const sel = selezioneSpesaDaPiano(piano, ctx.catalogo.menu, dal.length ? dal : date, { giorniOnAbituali: abituali });
        scrivi(['spesa'], () => { const sp = store.leggi('spesa', {}); store.scrivi('spesa', { ...sp, selezione: { ...(sp.selezione ?? {}), pasti: sel.pasti, tipi: sel.tipi } }); }, 'Spesa preparata dalla settimana');
        ctx.naviga('spesa');
      } }, icona('spesa'), 'Usa per la spesa'));
  }

  rinfresca(radice, disegna);
  const ridisegna = () => rinfresca(radice, disegna);
  const annulla = ['diario', 'pianoSettimana', 'giorniOnAbituali', 'impostazioni', 'mantenimento'].map((k) => store.ascolta(k, ridisegna));
  return () => annulla.forEach((f) => f?.());
}
