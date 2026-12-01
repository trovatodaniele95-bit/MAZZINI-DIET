// Schermata Oggi (SPEC §6.1).
import { statoKcalConSoglia, vistaGiorno, conVociPasto, conStatoPasto, conStatoTutti, conCaffe, conScelta, conExtra, prossimoPasto, vociPerse, dolciSceglibili, etichettaDolce } from './diario.js';
import { opzioniVista } from './opzioni.js';
import { pastoSupera, proposteRicalcolo, proponiSoloRecupero, proposteRecupero, vistaPianoPura } from './ricalcolo.js';
import { creaFogli } from './fogli.js';
import { acquaDelGiorno, conAcqua, obiettivoAcqua, formattaAcqua, PASSI_ACQUA } from './acqua.js';
import { promemoriaOggi, rimandaPromemoriOggi } from './promemoria.js';
import { arrotonda } from '../nutrizione/calcolo.js';
import { chiudiDivario } from '../nutrizione/suggerimenti.js';
import { valutaPiatto } from '../nutrizione/qualita.js';
import { formattaNumero, formattaMacro, formattaKcal, formattaQuantita } from '../nucleo/numeri.js';
import { aggiungiGiorni, formattaData, lunediDi } from '../nucleo/date.js';
import { conPianoDaVista, giorniDellaSettimana, conFuoriCasa } from '../piano/settimana.js';
import { creaOspitiUI } from './ospiti.js';
import { sincronizzaScarico, fabbisognoPasto, personePasto } from '../spesa/consumi.js';
import { statoBackup } from '../nucleo/backup.js';
import { apriCucinaPer, quantePersone } from '../spesa/cucina-per-foglio.js';
import { COLORE_STATO, ICONA_STATO } from '../nucleo/ui.js';
import { anelli } from '../nucleo/anelli.js';

export const titolo = 'Oggi';

// Stato aperto/chiuso di "Da fare oggi": resta in memoria per la giornata (A6.4). Assente = predefinito.
const daFareAperto = { giorno: null, aperto: null };

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const ETICHETTA_STATO = { sotto: 'sotto', ok: 'nel piano', sopra: 'sopra' };
const NOMI_SLOT = { colazione: 'Colazione', shakeLeggero: 'Shake leggero', pranzo: 'Pranzo', shakeClassico: 'Shake classico', cena: 'Cena', dolce: 'Dolce', caffe: 'Caffè' };
const SOGLIA_ALLENAMENTO_MIN = 20;
const BORDO_GESTO = 20; // px: i tocchi che partono dal bordo sinistro sono del gesto "Indietro" del guscio (A2)
const CHIAVI_ASCOLTATE = ['diario', 'pianoSettimana', 'acqua', 'impostazioni', 'mantenimento', 'preferiti', 'promemoria', 'giorniOnAbituali', 'allenamenti', 'dispensa'];

export async function monta(contenitore, ctx, rotta) {
  ctx.caricaStile(new URL('./oggi.css', import.meta.url));
  const param = rotta?.parametri?.[0];
  if (param === 'settimana') {
    const m = await import('../piano/schermata.js');
    return m.monta(contenitore, ctx, rotta);
  }
  const { h, icona, toast, apriFoglio, segmentato, barraMacro, avviso, conferma, rinfresca } = ctx.ui;
  const oggi = ctx.oggiISO();
  const data = param && RE_DATA.test(param) ? param : oggi;
  const { store } = ctx;

  const leggiDiario = () => store.leggi('diario', {});
  const opzioni = () => opzioniVista(store, data);
  // Le opzioni sono sempre quelle della data della vista (aggiustamento e mantenimento valgono per data, W12).
  const vistaDi = (iso, diario = leggiDiario()) => vistaGiorno(ctx.catalogo, diario, iso, opzioniVista(store, iso));
  const vistaSettimana = () => {
    const d = leggiDiario();
    return giorniDellaSettimana(lunediDi(data)).map((iso) => vistaDi(iso, d));
  };
  const nomeAlimento = (id) => ctx.catalogo.alimenti.get(id)?.nome ?? id;
  const espansi = new Set(); // pasti mangiati riaperti a mano (U2c)
  // Vista senza modifiche ai pasti principali: base del limite sulle proteine nel ricalcolo (G1). Una per disegno.
  let vistaPianoCache = null;
  const vistaPiano = () => (vistaPianoCache ??= vistaPianoPura(ctx.catalogo, leggiDiario(), data, opzioni()));

  const radice = h('div', { class: 'oggi md-pila' });
  contenitore.append(radice);

  /* ---------- Scrittura con "Annulla" (U7) e scarico automatico della dispensa (punto 52) ---------- */
  const leggiDispensa = () => { const d = store.leggi('dispensa', []); return Array.isArray(d) ? d : []; };
  const ospitiUI = creaOspitiUI({ ctx, data, oggi });
  /** Nel pasto c'è qualcosa che sta in dispensa? (altrimenti non ha senso chiedere per quante persone si è cucinato). */
  const haDaScaricare = (pasto) => {
    const disp = leggiDispensa();
    return fabbisognoPasto(pasto, 1).some((v) => disp.some((d) => d.alimentoId === v.alimentoId && d.grammi > 0));
  };
  /**
   * Allinea la dispensa al diario `nuovo` per i giorni indicati (solo fino a oggi): ciò che risulta mangiato esce, ciò che non lo è più rientra.
   * -> { diario, dispensa, tolto, rimesso } (dispensa = null se non cambia).
   */
  function conScarico(nuovo, giorni = [data], persone = {}) {
    let diario = nuovo; let dispensa = leggiDispensa(); let tolto = 0; let rimesso = 0; let cambiata = false;
    for (const g of giorni) {
      if (g > oggi) continue;
      try {
        const r = sincronizzaScarico({ catalogo: ctx.catalogo, diario, dispensa, data: g, opzioni: opzioniVista(store, g), persone });
        diario = r.diario; dispensa = r.dispensa; tolto += r.tolto; rimesso += r.rimesso; cambiata ||= r.variazioni.length > 0;
      } catch (e) { console.error(e); }
    }
    return { diario, dispensa: cambiata ? dispensa : null, tolto, rimesso };
  }
  const notaDispensa = (e) => (e.tolto ? ' · scalato dalla dispensa' : e.rimesso ? ' · rimesso in dispensa' : '');
  /**
   * Applica una trasformazione del diario, allinea la dispensa e mostra il toast con "Annulla" (ripristina diario, dispensa e piano).
   * Opzioni: `giorni` (date toccate, predefinito la data della vista), `persone` ({ slot: n } per lo scarico), `piuPersone: () => void`
   * per offrire anche "Ho cucinato per più persone" nel toast quando qualcosa è uscito dalla dispensa.
   */
  function applica(fn, messaggio, { giorni = [data], persone = {}, piuPersone = null } = {}) {
    try {
      const e = conScarico(fn(leggiDiario()), giorni, persone);
      ctx.annullabile(['diario', 'pianoSettimana', 'dispensa'], () => {
        store.scrivi('diario', e.diario);
        if (e.dispensa) store.scrivi('dispensa', e.dispensa);
      }, `${messaggio}${notaDispensa(e)}`, { azioni: piuPersone && e.tolto ? [{ etichetta: 'Ho cucinato per più persone', onClick: piuPersone, id: 'piu-persone' }] : [] });
    } catch (er) { toast(er.message, { tipo: 'errore' }); }
  }

  /** "Mangiato" su un pasto: con ospiti già noti chiede prima per quante persone si è cucinato, altrimenti segna e offre "Ho cucinato per più persone". */
  function segnaMangiato(p) {
    const slot = p.slot;
    const fai = (n) => {
      espansi.delete(slot);
      applica((d) => conStatoPasto(d, data, slot, 'mangiato'), `Segnato come mangiato: ${NOMI_SLOT[slot]}`, {
        persone: n ? { [slot]: n } : {},
        piuPersone: n ? null : () => ospitiUI.chiediPersone({ nome: NOMI_SLOT[slot], iniziale: 2, onConferma: (k) => applica((d) => d, `Dispensa scalata per ${k} persone`, { persone: { [slot]: k } }) }),
      });
    };
    const prevista = personePasto(store.leggi('pianoSettimana', {}), data, slot);
    if (prevista > 1 && data <= oggi && haDaScaricare(p)) ospitiUI.chiediPersone({ nome: NOMI_SLOT[slot], iniziale: prevista, onConferma: fai });
    else fai(0);
  }

  /** Cambio di tipo, pizza, pranzo, cena o dolce: avvisa se si perdono grammi modificati (U6) e tiene allineato il piano della settimana. */
  async function cambiaScelta(cambi, messaggio, giorno = data) {
    const diario = leggiDiario();
    const prima = vistaDi(giorno, diario);
    const nuovo = conScelta(diario, giorno, cambi, { tipo: prima.tipo, pizza: prima.pizza });
    const dopo = vistaDi(giorno, nuovo);
    const perse = vociPerse(prima, dopo);
    if (perse.length) {
      const nomi = perse.map((p) => p.nome.toLowerCase()).join(' e ');
      const ok = await conferma(`I grammi modificati di ${nomi} tornano al piano. Continuare?`, { ok: 'Continua' });
      if (!ok) { disegna(); return; }
    }
    try {
      const e = conScarico(nuovo, [giorno]);
      ctx.annullabile(['diario', 'pianoSettimana', 'dispensa'], () => {
        store.scrivi('diario', e.diario);
        if (e.dispensa) store.scrivi('dispensa', e.dispensa);
        if (giorno >= oggi) store.scrivi('pianoSettimana', conPianoDaVista(store.leggi('pianoSettimana', {}), dopo));
      }, `${messaggio}${notaDispensa(e)}`);
    } catch (e) { toast(e.message, { tipo: 'errore' }); }
  }

  function aggiungiExtra(e) {
    applica((d) => conExtra(d, data, [...(d[data]?.extra ?? []), { id: 'x' + Date.now().toString(36), ...e }]), `${e.nome} aggiunto agli extra`);
  }

  const fogli = creaFogli({ ctx, data, oggi, applica, cambiaScelta, aggiungiExtra, opzioni, vistaSettimana });

  /* ---------- Parti della schermata ---------- */
  function intestazione(v) {
    const inOggi = data === oggi;
    const vai = (iso) => ctx.naviga(iso === oggi ? 'oggi' : `oggi/${iso}`);
    const nota = v.origineTipo === 'abituale' ? 'ON di default (giorno abituale)' : v.origineTipo === 'piano' ? 'Tipo dal piano della settimana' : null;
    return h('div', { class: 'md-pila' },
      h('div', { class: 'oggi-data' },
        h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': 'Giorno precedente', onClick: () => vai(aggiungiGiorni(data, -1)) }, icona('indietro')),
        h('div', { class: 'oggi-data__testo' },
          h('div', { class: 'oggi-data__titolo' }, formattaData(data, 'lungo').replace(/ \d{4}$/, '')),
          !inOggi && h('button', { class: 'md-btn md-btn--fantasma oggi-data__torna', type: 'button', onClick: () => vai(oggi) }, 'Torna a oggi')),
        h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': 'Giorno successivo', onClick: () => vai(aggiungiGiorni(data, 1)) }, icona('avanti'))),
      h('div', { class: 'md-riga md-riga--spazio' },
        segmentato({ etichetta: 'Tipo di giorno', valore: v.tipo, opzioni: [{ valore: 'OFF', etichetta: 'OFF' }, { valore: 'ON', etichetta: 'ON' }],
          onCambio: (t) => cambiaScelta({ tipo: t }, `Giorno ${t}`) }),
        h('button', { class: 'oggi-pizza', type: 'button', role: 'checkbox', 'aria-checked': String(v.pizza),
          onClick: () => {
            const ammessi = ctx.catalogo.menu.pizza.dolciAmmessi ?? [];
            const cambio = { pizza: !v.pizza };
            if (!v.pizza && v.scelte.dolce && !ammessi.includes(v.scelte.dolce)) cambio.dolce = ammessi[0] ?? null;
            cambiaScelta(cambio, v.pizza ? 'Pizza tolta' : 'Stasera pizza');
          } },
        h('span', { class: 'md-spunta', 'aria-hidden': 'true' }, icona('spunta')), 'Stasera pizza')),
      nota && h('p', { class: 'md-secondario oggi-nota' }, nota),
      h('div', { class: 'oggi-strumenti' },
        h('button', { class: 'md-btn md-btn--fantasma', type: 'button', 'aria-haspopup': 'dialog', 'data-fuori-casa': '', onClick: () => fogli.fuoriCasa() }, 'Fuori casa'),
        v.tipo === 'ON' && !v.pizza && h('button', { class: 'md-btn md-btn--fantasma', type: 'button', 'aria-haspopup': 'dialog', onClick: () => fogli.cenaON() }, 'Cena ON'),
        h('a', { class: 'md-btn md-btn--fantasma oggi-programma', href: '#/settimana' }, 'Programma i prossimi giorni')));
  }

  function prossimo(v) {
    if (data < oggi) return null; // nei giorni passati non c'è un "prossimo" pasto
    const p = prossimoPasto(v);
    if (!p) return null;
    const ora = ctx.catalogo.piano.pastiFissi[p.slot]?.ora;
    return h('div', { class: 'md-card oggi-prossimo', 'aria-label': 'Prossimo pasto' },
      h('div', { class: 'oggi-prossimo__testo' },
        h('span', { class: 'md-secondario' }, 'Prossimo pasto'),
        h('strong', {}, `${NOMI_SLOT[p.slot]}${ora ? ` · ${ora}` : ''}`),
        h('span', { class: 'md-secondario md-num' }, `${formattaKcal(p.totali.kcal)} · P ${formattaMacro(arrotonda(p.totali.proteine, 1))} g`)),
      h('button', { class: 'md-btn md-btn--primario', type: 'button', 'aria-label': `Segna ${NOMI_SLOT[p.slot]} come mangiato`,
        onClick: () => segnaMangiato(p) }, 'Mangiato'));
  }

  function riepilogo(v) {
    const t = v.totali.proiezione;
    const ob = v.obiettivi;
    const mangiato = v.totali.mangiato;
    const stK = statoKcalConSoglia(arrotonda(t.kcal), ob.kcal);
    const restano = Math.max(0, arrotonda(t.kcal - mangiato.kcal));
    const previsti = v.pasti.filter((p) => p.stato === 'previsto' && !p.fuori);
    const imp = opzioni();
    const kcalMangiate = arrotonda(mangiato.kcal);
    const ml = acquaDelGiorno(store.leggi('acqua', {}), data);
    const obAcqua = obiettivoAcqua(v.tipo);
    // Gli anelli mostrano quanto è stato mangiato rispetto all'obiettivo (massimo dell'intervallo kcal, minimo delle proteine, obiettivo dell'acqua).
    const percentuale = ob.kcal[1] > 0 ? Math.round((kcalMangiate / ob.kcal[1]) * 100) : 0;
    const anelliKcal = anelli({
      centro: `${percentuale}%`,
      anelli: [
        { id: 'kcal', etichetta: 'Kcal', valore: kcalMangiate, obiettivo: ob.kcal[1], unita: 'kcal', decimali: 0, segnalaOltre: true },
        { id: 'proteine', etichetta: 'Proteine', valore: arrotonda(mangiato.proteine, 0), obiettivo: ob.proteine[0], unita: 'g', decimali: 0 },
        { id: 'acqua', etichetta: 'Acqua', valore: ml / 1000, obiettivo: obAcqua / 1000, unita: 'L', decimali: 2 },
      ],
    });
    const iconaK = ICONA_STATO[stK === 'vicino' ? 'sotto' : stK];
    const scheda = h('section', { class: 'md-card oggi-riepilogo', 'aria-label': 'Riepilogo del giorno' },
      h('div', { class: 'oggi-riepilogo__testa' },
        h('span', {}, 'Energia'),
        h('span', { class: 'md-num' }, `restano ${formattaNumero(restano)} kcal`)),
      h('div', { class: 'oggi-riepilogo__kcal' },
        h('span', { class: 'oggi-riepilogo__numero md-num' }, formattaNumero(kcalMangiate)),
        h('span', { class: 'oggi-riepilogo__unita' }, 'kcal mangiate')),
      h('p', { class: 'oggi-riepilogo__restano md-secondario' },
        h('span', {}, 'Proiezione del giorno '), h('strong', { class: 'md-num', style: `color:${stK === 'vicino' ? 'var(--md-testo-2)' : COLORE_STATO[stK]}` }, formattaNumero(arrotonda(t.kcal))),
        h('span', { class: 'md-num' }, ` / ${formattaNumero(ob.kcal[0])}–${formattaNumero(ob.kcal[1])} kcal `),
        h('span', { class: `oggi-riepilogo__stato oggi-riepilogo__stato--${stK}` }, iconaK && icona(iconaK), `${stK === 'vicino' ? 'quasi nel piano' : ETICHETTA_STATO[stK]}`)),
      (imp.kcalObiettivoExtra > 0 || imp.aggiustamentoKcal !== 0) && h('p', { class: 'md-secondario oggi-nota' },
        imp.kcalObiettivoExtra > 0 && `Mantenimento: +${imp.kcalObiettivoExtra} kcal${v.pizza ? " sull'obiettivo" : ', porzioni di pranzo e cena adeguate'}. `,
        imp.aggiustamentoKcal !== 0 && `Aggiustamento ${imp.aggiustamentoKcal > 0 ? '+' : ''}${imp.aggiustamentoKcal} kcal${v.pizza ? " sull'obiettivo" : ': porzioni di pranzo e cena adeguate'}.`),
      h('hr', { class: 'oggi-riepilogo__filo' }),
      anelliKcal,
      h('div', { class: 'oggi-riepilogo__azioni' },
        previsti.length > 0 && h('button', { class: 'md-btn md-btn--secondario', type: 'button',
          onClick: () => applica((d) => conStatoTutti(d, data, previsti.map((p) => p.slot), 'mangiato'), `${previsti.length} ${previsti.length === 1 ? 'pasto segnato' : 'pasti segnati'} come mangiati`) },
        icona('spunta'), 'Segna tutto come mangiato')));
    return conSwipe(scheda);
  }

  /** Macronutrienti del giorno (proiezione), con i colori dei macro e lo stato in parole + icona (barraMacro). */
  function macro(v) {
    const t = v.totali.proiezione;
    const ob = v.obiettivi;
    return h('section', { class: 'md-card oggi-macro', 'aria-label': 'Macronutrienti' },
      h('h2', { class: 'oggi-pasto__titolo' }, 'Macronutrienti'),
      h('div', { class: 'md-pila oggi-riepilogo__barre' },
        barraMacro({ etichetta: 'Proteine', valore: arrotonda(t.proteine, 1), min: ob.proteine[0], max: ob.proteine[1], colore: 'linear-gradient(90deg, var(--md-r2a), var(--md-r2b))' }),
        barraMacro({ etichetta: 'Carboidrati', valore: arrotonda(t.carboidrati, 1), max: ob.carboidrati, colore: 'var(--md-c)' }),
        barraMacro({ etichetta: 'Grassi', valore: arrotonda(t.grassi, 1), max: ob.grassi, colore: 'var(--md-g)' }),
        barraMacro({ etichetta: 'Fibre', valore: arrotonda(t.fibre, 1), min: ob.fibreMin, colore: 'var(--md-fibre)' })));
  }

  /** W15: gesto orizzontale sul riepilogo (> 60 px, quasi senza spostamento verticale) per il giorno precedente o successivo. */
  function conSwipe(el) {
    let inizio = null;
    el.addEventListener('pointerdown', (e) => { inizio = e.clientX < BORDO_GESTO || e.target.closest?.('button, a, input, select, [role="radio"]') ? null : { x: e.clientX, y: e.clientY }; });
    el.addEventListener('pointercancel', () => { inizio = null; });
    el.addEventListener('pointerup', (e) => {
      if (!inizio) return;
      const dx = e.clientX - inizio.x; const dy = e.clientY - inizio.y;
      inizio = null;
      if (Math.abs(dx) > 60 && Math.abs(dy) < 30) {
        const iso = aggiungiGiorni(data, dx < 0 ? 1 : -1);
        ctx.naviga(iso === oggi ? 'oggi' : `oggi/${iso}`);
      }
    });
    return el;
  }

  function divario(v) {
    const ora = new Date().getHours();
    const s = data === oggi ? chiudiDivario(ctx.catalogo, v, { ora }) : null;
    if (!s) return null;
    const titoloTesto = s.mancanoKcal > 30 ? `Mancano circa ${formattaNumero(s.mancanoKcal)} kcal per il minimo` : `Mancano circa ${s.mancanoProteine} g di proteine`;
    return h('section', { class: 'md-card oggi-divario', 'aria-label': 'Chiudi il divario' },
      h('h2', { class: 'oggi-pasto__titolo oggi-divario__titolo' }, icona('info'), titoloTesto),
      h('p', { class: 'md-secondario oggi-nota' }, 'Un tocco aggiunge la voce agli extra del giorno (dalle tabelle del piano). È un suggerimento, non un obbligo.'),
      h('div', { class: 'md-chip-gruppo' }, s.aggiunte.map((a) => h('button', { class: 'md-chip', type: 'button',
        onClick: () => aggiungiExtra({ nome: a.nome.replace(/^Frutto: /, 'Frutta: '), voci: a.voci }) },
      `${a.nome} · +${a.kcal} kcal${a.proteine >= 5 ? ` · P ${formattaMacro(a.proteine)}` : ''}`))));
  }

  function righeVoci(pasto) {
    return h('ul', { class: 'oggi-voci' }, pasto.voci.map((voce) => {
      const a = ctx.catalogo.alimenti.get(voce.alimentoId);
      let quantita;
      if (voce.qb) quantita = 'q.b.';
      else {
        quantita = formattaQuantita(voce.grammi, { ml: !!a?.ml });
        if (a?.unita && !a.ml) {
          const n = arrotonda(voce.grammi / a.unita.grammi, 1);
          quantita += ` (≈ ${formattaMacro(n)} ${n === 1 ? a.unita.nome : a.unita.plurale})`;
        }
      }
      return h('li', { class: 'oggi-voce' },
        h('span', { class: 'oggi-voce__nome' }, voce.nome, voce.aggiuntaON && h('span', { class: 'md-badge md-badge--on oggi-voce__on' }, 'ON')),
        h('span', { class: 'oggi-voce__q md-num' }, quantita),
        h('span', { class: 'oggi-voce__kcal md-num' }, voce.qb ? '' : `${formattaNumero(arrotonda(voce.nutrienti.kcal))}`));
    }));
  }

  /** Indicatore del piatto (F4): punto colorato e testo; solo informativo. */
  function qualita(v, p) {
    if ((p.slot !== 'pranzo' && p.slot !== 'cena') || v.pizza) return null;
    const q = valutaPiatto(ctx.catalogo, v.tipo, p.slot, p.totali);
    const testo = `Piatto: ${q.kcal === 'ok' ? 'kcal nella fascia' : `kcal ${q.kcal === 'sotto' ? 'sotto' : 'sopra'} la fascia`} ${q.fascia.kcal[0]}–${q.fascia.kcal[1]}; proteine ${q.proteine === 'ok' ? 'nella fascia' : q.proteine === 'sotto' ? 'sotto' : 'sopra'} ${q.fascia.proteine[0]}–${q.fascia.proteine[1]} g`;
    return { q, testo };
  }

  /** Voci fuori piano del pasto (G1): marcate, con modifica ed eliminazione (Annulla dal toast). */
  function listaFuoriPiano(v, p) {
    if (!p.fuoriPiano.length) return null;
    return h('ul', { class: 'oggi-voci oggi-fuoripiano', 'aria-label': 'Fuori piano' }, p.fuoriPiano.map((e) => h('li', { class: 'oggi-voce oggi-voce--fp' },
      h('span', { class: 'oggi-voce__nome' }, e.nome, h('span', { class: 'md-badge oggi-voce__on oggi-fp-badge' }, 'fuori piano'), ' ',
        h('span', { class: 'md-secondario' }, e.voci.filter((x) => x.alimentoId).map((x) => formattaQuantita(x.grammi, { ml: !!ctx.catalogo.alimenti.get(x.alimentoId)?.ml })).join(' + '))),
      h('span', { class: 'oggi-voce__kcal md-num' }, formattaKcal(e.totali.kcal)),
      h('span', { class: 'oggi-voce__az' },
        h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Modifica ${e.nome}`, onClick: () => fogli.fuoriPiano(p.slot, v.tipo, e) }, icona('modifica')),
        h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Elimina ${e.nome}`,
          onClick: () => applica((d) => conExtra(d, data, (d[data]?.extra ?? []).filter((x) => x.id !== e.id)), `${e.nome} eliminato`) }, icona('elimina'))))));
  }

  /** Avviso nel pasto che supera il suo obiettivo, con le azioni "Ricalcola il pasto successivo/precedente" solo se possibili (G1). */
  function avvisoEccesso(v, p) {
    if (!pastoSupera(p).supera) return null;
    const prop = proposteRicalcolo(v, p.slot, { vistaPiano: vistaPiano() });
    const azioni = [['successivo', 'Ricalcola il pasto successivo'], ['precedente', 'Ricalcola il pasto precedente']].filter(([d]) => prop[d]);
    if (!azioni.length) return avvisoSoloRecupero(v, p);
    const e = azioni[0] && prop[azioni[0][0]].eccesso;
    const parti = [e.kcal >= 20 && `${formattaNumero(e.kcal)} kcal`, e.grassi >= 4 && `${formattaMacro(e.grassi)} g di grassi`, e.carboidrati >= 4 && `${formattaMacro(e.carboidrati)} g di carboidrati`, e.proteine >= 4 && `${formattaMacro(e.proteine)} g di proteine`].filter(Boolean);
    return h('div', { class: 'md-avviso md-avviso--attenzione oggi-eccesso', role: 'status' }, icona('info'),
      h('div', { class: 'oggi-eccesso__corpo' },
        h('p', { class: 'oggi-eccesso__testo' }, `Questo pasto supera l'obiettivo${parti.length ? ` di circa ${parti.join(', ')}` : ''}. Puoi recuperare ${azioni.length === 2 ? 'dal pasto successivo o da quello precedente' : azioni[0][0] === 'successivo' ? `dal pasto successivo (${NOMI_SLOT[prop.successivo.slot].toLowerCase()})` : `dal pasto precedente (${NOMI_SLOT[prop.precedente.slot].toLowerCase()})`}.`),
        h('div', { class: 'oggi-azioni' }, azioni.map(([d, testo]) => h('button', { class: 'md-btn md-btn--secondario', type: 'button', 'data-ricalcolo': d,
          'aria-label': `${testo}: ${NOMI_SLOT[prop[d].slot]}`, onClick: () => fogli.ricalcolo(prop[d], { vista: v }) }, testo)))));
  }

  /** Nessun pasto di oggi da ridurre (cena dopo un pranzo mangiato, ultimo pasto del giorno): si offre direttamente il recupero su domani o sui 2 giorni dopo (G1c). */
  function avvisoSoloRecupero(v, p) {
    const prop = proponiSoloRecupero(v, p.slot);
    if (!prop) return null;
    const piani = proposteRecupero({ catalogo: ctx.catalogo, diario: leggiDiario(), data, opzioniDi: (iso) => opzioniVista(store, iso) }, prop);
    const azioni = [['domani', 'Recupera domani'], ['giorni2', 'Recupera nei prossimi 2 giorni']].filter(([a]) => piani[a]);
    if (!azioni.length) return null;
    const e = prop.eccesso;
    const parti = [e.kcal >= 20 && `${formattaNumero(e.kcal)} kcal`, e.grassi >= 4 && `${formattaMacro(e.grassi)} g di grassi`, e.carboidrati >= 4 && `${formattaMacro(e.carboidrati)} g di carboidrati`, e.proteine >= 4 && `${formattaMacro(e.proteine)} g di proteine`].filter(Boolean);
    return h('div', { class: 'md-avviso md-avviso--attenzione oggi-eccesso', role: 'status' }, icona('info'),
      h('div', { class: 'oggi-eccesso__corpo' },
        h('p', { class: 'oggi-eccesso__testo' }, `Questo pasto supera l'obiettivo${parti.length ? ` di circa ${parti.join(', ')}` : ''}. Oggi non c'è un altro pasto da ridurre: puoi recuperare nei prossimi giorni.`),
        h('div', { class: 'oggi-azioni' }, azioni.map(([a, testo]) => h('button', { class: 'md-btn md-btn--secondario', type: 'button', 'data-recupero-diretto': a,
          onClick: () => fogli.ricalcolo(prop, { vista: v, ambito: a }) }, testo)))));
  }

  /** Pasto che la Settimana segna fuori casa: non è una ricetta; mostra "Fuori casa" con le kcal di ciò che si aggiunge (foglio Fuori casa). */
  function schedaFuori(v, p) {
    const nome = p.slot === 'pranzo' ? 'Pranzo' : 'Cena';
    const aCasa = () => ctx.annullabile(['pianoSettimana'], () => store.scrivi('pianoSettimana', conFuoriCasa(store.leggi('pianoSettimana', {}), data, p.slot, false)), `${nome}: di nuovo a casa`);
    return h('article', { class: 'md-card oggi-pasto oggi-pasto--fuori', dataset: { slot: p.slot, fuori: 'si' } },
      h('div', { class: 'oggi-pasto__testa' },
        h('h2', { class: 'oggi-pasto__titolo' }, h('span', { class: 'oggi-pasto__nome' }, `${nome} · Fuori casa`)),
        h('span', { class: 'oggi-pasto__kcal md-num' }, p.fuoriPiano.length ? formattaKcal(p.totaliReali.kcal) : '—')),
      !p.fuoriPiano.length && h('p', { class: 'md-secondario oggi-nota' }, 'Programmato fuori casa: nessuna ricetta, niente dispensa. Aggiungi cosa hai mangiato per contare le kcal.'),
      listaFuoriPiano(v, p),
      h('div', { class: 'oggi-azioni' },
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', 'aria-haspopup': 'dialog', 'data-fuori-aggiungi': p.slot, onClick: () => fogli.fuoriCasa(p.slot) }, icona('aggiungi'), 'Cosa hai mangiato'),
        h('button', { class: 'md-btn md-btn--fantasma', type: 'button', onClick: aCasa }, 'Mangio a casa')));
  }

  function schedaPasto(v, p) {
    if (p.fuori) return schedaFuori(v, p);
    const T = p.totaliReali;
    const fissi = ctx.catalogo.piano.pastiFissi;
    const ora = fissi[p.slot]?.ora;
    const mangiato = p.stato === 'mangiato';
    const saltato = p.stato === 'saltato';
    const principale = p.slot === 'pranzo' || p.slot === 'cena';
    const nomeVisto = principale ? `${p.slot === 'pranzo' ? 'Pranzo' : 'Cena'} · ${p.nome}` : `${p.nome}${ora ? ` · ${ora}` : ''}`;
    if (mangiato && !espansi.has(p.slot)) {
      return h('article', { class: 'md-card oggi-pasto oggi-pasto--mangiato oggi-pasto--compatto', dataset: { slot: p.slot } },
        h('button', { class: 'oggi-compatto', type: 'button', 'aria-expanded': 'false', 'aria-label': `${nomeVisto}, mangiato. Mostra i dettagli`, onClick: () => { espansi.add(p.slot); disegna(); } },
          h('span', { class: 'oggi-compatto__spunta', 'aria-hidden': 'true' }, '✓'),
          h('span', { class: 'oggi-compatto__nome' }, nomeVisto),
          h('span', { class: 'oggi-pasto__kcal md-num' }, formattaKcal(T.kcal))),
        avvisoEccesso(v, p));
    }
    let scelta = null;
    if (principale && !v.pizza) {
      const opzioniMenu = ctx.catalogo.menu.giorni.find((g) => g.giorno === v.giorno)?.[p.slot] ?? [];
      const corrente = v.scelte[p.slot];
      const lettere = 'AB';
      scelta = segmentato({
        etichetta: `Scelta del ${p.slot}`, valore: opzioniMenu.includes(corrente) ? corrente : 'altra',
        opzioni: [...opzioniMenu.map((id, i) => ({ valore: id, etichetta: lettere[i] ?? String(i + 1), tono: 'neutro' })), { valore: 'altra', etichetta: 'Altra…', tono: 'neutro' }],
        onCambio: (x) => {
          if (x === 'altra') { fogli.ricetta(p.slot, v); disegna(); return; }
          cambiaScelta({ [p.slot]: x }, `${p.slot === 'pranzo' ? 'Pranzo' : 'Cena'}: ${ctx.catalogo.ricette.get(x)?.nome ?? x}`);
        },
      });
    }
    const ql = qualita(v, p);
    const adeg = p.adeguamento?.modifiche?.map((m) => `${m.nome.toLowerCase()} ${m.a > m.da ? '+' : ''}${arrotonda(m.a - m.da, 1)} g`).join(', ');
    return h('article', { class: `md-card oggi-pasto${mangiato ? ' oggi-pasto--mangiato' : ''}${saltato ? ' oggi-pasto--saltato' : ''}`, dataset: { slot: p.slot } },
      h('div', { class: 'oggi-pasto__testa' },
        h('h2', { class: 'oggi-pasto__titolo' }, h('span', { class: 'oggi-pasto__nome' }, nomeVisto), saltato && h('span', { class: 'oggi-pasto__etichetta' }, 'Saltato')),
        h('span', { class: 'oggi-pasto__kcal md-num' }, ql && h('span', { class: `oggi-punto oggi-punto--${ql.q.complessivo}`, role: 'img', 'aria-label': ql.testo, title: ql.testo }), formattaKcal(T.kcal))),
      scelta,
      h('div', { class: 'oggi-pasto__macro md-secondario md-num' },
        `P ${formattaMacro(arrotonda(T.proteine, 1))} · C ${formattaMacro(arrotonda(T.carboidrati, 1))} · G ${formattaMacro(arrotonda(T.grassi, 1))}`,
        p.modificato && h('span', { class: 'oggi-modificato' }, p.origine === 'ricalcolo' ? `↻ ricalcolato${p.motivo ? ` · ${p.motivo}` : ''}` : '✎ modificato')),
      ospitiDelPasto(v, p),
      listaFuoriPiano(v, p),
      avvisoEccesso(v, p),
      adeg && h('div', { class: 'md-secondario oggi-nota' }, `Porzione adeguata all'aggiustamento: ${adeg}`),
      h('details', { class: 'oggi-dettaglio' }, h('summary', {}, `${p.voci.length} ${p.voci.length === 1 ? 'alimento' : 'alimenti'}`), righeVoci(p), ql && h('p', { class: 'md-secondario oggi-nota' }, ql.testo)),
      h('div', { class: 'oggi-azioni' },
        h('button', { class: `md-btn ${mangiato ? 'md-btn--primario' : 'md-btn--secondario'}`, type: 'button', 'aria-pressed': String(mangiato),
          onClick: () => { espansi.delete(p.slot); if (mangiato) applica((d) => conStatoPasto(d, data, p.slot, 'previsto'), `${NOMI_SLOT[p.slot]} rimesso tra i previsti`); else segnaMangiato(p); } },
        mangiato ? '✓ Mangiato' : 'Mangiato'),
        h('button', { class: `md-btn ${saltato ? 'md-btn--primario' : 'md-btn--secondario'}`, type: 'button', 'aria-pressed': String(saltato),
          onClick: () => applica((d) => conStatoPasto(d, data, p.slot, saltato ? 'previsto' : 'saltato'), saltato ? `${NOMI_SLOT[p.slot]} rimesso tra i previsti` : `${NOMI_SLOT[p.slot]} saltato`) },
        saltato ? 'Saltato' : 'Salta'),
        h('button', { class: 'md-btn md-btn--fantasma', type: 'button', onClick: () => fogli.grammi(p) }, icona('modifica'), 'Modifica grammi'),
        p.origine === 'ricalcolo' && h('button', { class: 'md-btn md-btn--fantasma', type: 'button', 'data-ripristina': p.slot,
          onClick: () => applica((d) => conVociPasto(d, data, p.slot, null), `${NOMI_SLOT[p.slot]} ripristinato al piano`) }, 'Ripristina'),
        h('button', { class: 'md-btn md-btn--fantasma', type: 'button', 'aria-haspopup': 'dialog', onClick: () => fogli.fuoriPiano(p.slot, v.tipo) }, icona('aggiungi'), 'Aggiungi fuori piano'),
        principale && !v.pizza && data >= oggi && !mangiato && h('button', { class: 'md-btn md-btn--fantasma', type: 'button', 'data-segna-fuori': p.slot,
          onClick: () => ctx.annullabile(['pianoSettimana'], () => store.scrivi('pianoSettimana', conFuoriCasa(store.leggi('pianoSettimana', {}), data, p.slot, true)), `${NOMI_SLOT[p.slot]}: fuori casa`) }, 'Fuori casa'),
        principale && !v.pizza && p.voci.length > 0 && quantePersone(ctx) > 1 && h('button', { class: 'md-btn md-btn--fantasma', type: 'button', onClick: () => {
          // Grammi del piano senza adeguamento (la porzione adeguata è solo della persona principale).
          const daPiano = new Map(p.voci.map((x) => [x.alimentoId, p.adeguamento?.modifiche?.find((m) => m.alimentoId === x.alimentoId)?.da ?? x.grammi]));
          apriCucinaPer(ctx, { titolo: `Cucina per ${quantePersone(ctx)}: ${p.slot === 'pranzo' ? 'pranzo' : 'cena'}`, varianti: [{ chiave: 'oggi', etichetta: 'Oggi', voci: p.voci, daPiano }] });
        } }, `Cucina per ${quantePersone(ctx)}`)));
  }

  /** Ospiti dell'ultimo momento (pranzo e cena, da oggi in poi, pasto ancora da mangiare): contatore e, se la dispensa non basta, avviso con la lista. */
  function ospitiDelPasto(v, p) {
    if ((p.slot !== 'pranzo' && p.slot !== 'cena') || data < oggi || p.stato !== 'previsto') return null;
    const piano = store.leggi('pianoSettimana', {});
    const persone = personePasto(piano, data, p.slot);
    return h('div', { class: 'oggi-ospiti-blocco' }, ospitiUI.contatore(p.slot, persone - 1), ospitiUI.avvisoMancanti(p, p.slot, persone));
  }

  /** Caffè uno alla volta (punto 54): prima voce dell'elenco dei pasti. "+1 caffè" segna un bevuto con l'ora, "−" toglie l'ultimo. */
  function schedaCaffe(v, p) {
    const c = p.caffe;
    const saltato = p.stato === 'saltato';
    const pallini = Array.from({ length: Math.max(c.piano, c.bevuti) }, (_, i) =>
      h('span', { class: `oggi-caffe__tazza${i < c.bevuti ? ' oggi-caffe__tazza--bevuta' : ''}${i >= c.piano ? ' oggi-caffe__tazza--oltre' : ''}`, 'aria-hidden': 'true' }, i < c.bevuti ? (i >= c.piano ? '+' : '✓') : ''));
    const ore = c.ore.filter(Boolean);
    const kcalUnita = formattaKcal(c.unita.kcal);
    const quantitaUnita = c.vociUnita.filter((x) => x.alimentoId).map((x) => `${formattaQuantita(x.grammi, { ml: !!ctx.catalogo.alimenti.get(x.alimentoId)?.ml })} di ${x.nome.toLowerCase()}`).join(' + ');
    const adesso = () => (data === oggi ? new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', hour12: false }) : null);
    const piu = () => {
      const k = c.bevuti + 1;
      applica((d) => conCaffe(d, data, c.piano, { aggiungi: adesso() }),
        k > c.piano ? `Caffè in più: ${k - c.piano} oltre il piano` : `Caffè ${k} di ${c.piano} bevuti`);
    };
    const meno = () => applica((d) => conCaffe(d, data, c.piano, { togli: true }), 'Caffè tolto');
    return h('article', { class: `md-card oggi-pasto oggi-caffe${p.stato === 'mangiato' ? ' oggi-pasto--mangiato' : ''}${saltato ? ' oggi-pasto--saltato' : ''}`, dataset: { slot: 'caffe' } },
      h('div', { class: 'oggi-pasto__testa' },
        h('h2', { class: 'oggi-pasto__titolo' }, h('span', { class: 'oggi-pasto__nome' }, 'Caffè'), saltato && h('span', { class: 'oggi-pasto__etichetta' }, 'Saltato')),
        h('span', { class: 'oggi-pasto__kcal md-num' }, formattaKcal(p.totaliReali.kcal))),
      h('div', { class: 'oggi-caffe__stato' },
        h('div', { class: 'oggi-caffe__tazze', role: 'img', 'aria-label': `${c.bevuti} di ${c.piano} caffè bevuti${c.extra ? `, ${c.extra} oltre il piano` : ''}` }, pallini),
        h('strong', { class: 'oggi-caffe__conta md-num', 'data-caffe-conta': '' }, `${c.bevuti} di ${c.piano} bevuti`)),
      h('div', { class: 'oggi-caffe__controlli' },
        h('button', { class: 'md-btn md-btn--secondario md-btn--icona', type: 'button', 'data-caffe': 'meno', 'aria-label': "Togli l'ultimo caffè", disabled: c.bevuti === 0, onClick: meno }, '−'),
        h('button', { class: 'md-btn md-btn--primario oggi-caffe__piu', type: 'button', 'data-caffe': 'piu', onClick: piu }, icona('aggiungi'), '+1 caffè')),
      h('p', { class: 'md-secondario oggi-nota' },
        `1 caffè = ${quantitaUnita || 'una dose'} · ${kcalUnita}.`,
        ore.length > 0 && ` Ultimo alle ${ore[ore.length - 1]}.`,
        c.extra > 0 && ` ${c.extra} oltre il piano.`,
        c.bevuti < c.piano && !saltato && ` ${c.piano - c.bevuti} ancora da bere.`),
      avvisoEccesso(v, p),
      !saltato && c.bevuti < c.piano && h('div', { class: 'oggi-azioni' },
        h('button', { class: 'md-btn md-btn--fantasma', type: 'button', 'data-caffe': 'salta',
          onClick: () => applica((d) => conStatoPasto(d, data, 'caffe', 'saltato'), 'Caffè rimasti saltati') }, 'Non ne bevo altri')),
      saltato && h('div', { class: 'oggi-azioni' },
        h('button', { class: 'md-btn md-btn--fantasma', type: 'button', onClick: () => applica((d) => conStatoPasto(d, data, 'caffe', 'previsto'), 'Caffè rimessi tra i previsti') }, 'Rimetti da bere')));
  }

  function schedaDolce(v) {
    const ammessi = dolciSceglibili(ctx.catalogo, { pizza: v.pizza, corrente: v.scelte.dolce });
    const pasto = v.pasti.find((p) => p.slot === 'dolce');
    const selettore = h('select', { class: 'md-campo', 'aria-label': 'Dolce' },
      h('option', { value: '' }, 'Nessun dolce'),
      ammessi.map((d) => h('option', { value: d.id, selected: v.scelte.dolce === d.id }, etichettaDolce(d))));
    selettore.addEventListener('change', () => cambiaScelta({ dolce: selettore.value || null }, selettore.value ? 'Dolce cambiato' : 'Dolce tolto'));
    if (!pasto) {
      return h('article', { class: 'md-card oggi-pasto', dataset: { slot: 'dolce' } },
        h('div', { class: 'oggi-pasto__testa' }, h('h2', { class: 'oggi-pasto__titolo' }, 'Dolce')), selettore);
    }
    const scheda = schedaPasto(v, pasto);
    if (scheda.classList.contains('oggi-pasto--compatto')) return scheda;
    scheda.querySelector('.oggi-pasto__testa').after(selettore);
    // Ospiti del dolce: precompilati con quelli della cena, modificabili (stesso contatore di pranzo e cena).
    if (data >= oggi && pasto.stato === 'previsto' && !v.pizza) {
      selettore.after(h('div', { class: 'oggi-ospiti-blocco' }, ospitiUI.contatore('dolce', personePasto(store.leggi('pianoSettimana', {}), data, 'dolce') - 1)));
    }
    return scheda;
  }

  function extraCard(v) {
    // Le voci fuori piano stanno nel loro pasto; qui restano quelle senza pasto (o di un pasto che oggi non c'è).
    const extra = v.extra.filter((e) => !e.slot || !v.pasti.some((p) => p.slot === e.slot));
    if (!extra.length) return null;
    return h('section', { class: 'md-card oggi-extra' },
      h('h2', { class: 'oggi-pasto__titolo' }, 'Extra mangiati'),
      h('ul', { class: 'oggi-voci' }, extra.map((e) => h('li', { class: 'oggi-voce' },
        h('span', { class: 'oggi-voce__nome' }, e.nome, ' ', h('span', { class: 'md-secondario' }, e.voci.filter((x) => x.alimentoId).map((x) => formattaQuantita(x.grammi, { ml: !!ctx.catalogo.alimenti.get(x.alimentoId)?.ml })).join(' + '))),
        h('span', { class: 'oggi-voce__kcal md-num' }, formattaKcal(e.totali.kcal)),
        h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Rimuovi ${e.nome}`,
          onClick: () => applica((d) => conExtra(d, data, (d[data]?.extra ?? []).filter((x) => x.id !== e.id)), `${e.nome} rimosso`) }, icona('elimina'))))));
  }

  function acquaCard(v) {
    const acqua = store.leggi('acqua', {});
    const ml = acquaDelGiorno(acqua, data);
    const ob = obiettivoAcqua(v.tipo);
    const pct = Math.min(100, Math.round((ml / ob) * 100));
    const cambia = (delta) => ctx.annullabile(['acqua'], () => store.scrivi('acqua', conAcqua(store.leggi('acqua', {}), data, delta)), delta > 0 ? `+${delta} ml di acqua` : 'Acqua tolta');
    return h('section', { class: 'md-card oggi-acqua', 'aria-label': 'Acqua' },
      h('div', { class: 'oggi-acqua__testa' }, h('h2', { class: 'oggi-pasto__titolo' }, 'Acqua'),
        h('span', { class: 'md-num' }, `${formattaAcqua(ml)} / ${formattaAcqua(ob)}`)),
      h('div', { class: 'md-barra__traccia', role: 'img', 'aria-label': `Acqua ${pct}% dell'obiettivo` }, h('div', { class: 'md-barra__riempimento', style: `width:${pct}%;background:linear-gradient(90deg, var(--md-r3a), var(--md-r3b))` })),
      h('div', { class: 'oggi-azioni' },
        PASSI_ACQUA.map((p) => h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => cambia(p) }, `+${p} ml`)),
        ml > 0 && h('button', { class: 'md-btn md-btn--fantasma', type: 'button', 'aria-label': 'Togli 250 ml', onClick: () => cambia(-250) }, '−250')));
  }

  function daFare(v, vIeri) {
    if (data !== oggi) return null;
    const rimandati = store.leggi('promemoria', {});
    const ieriStati = vIeri.pasti.map((p) => p.stato);
    const voci = promemoriaOggi({
      oggi, misure: store.leggi('misure', null), backup: statoBackup(store, oggi), spesa: store.leggi('spesa', null),
      ieri: { mangiati: ieriStati.filter((s) => s === 'mangiato').length, previsti: ieriStati.filter((s) => s === 'previsto').length },
      mantenimento: store.leggi('mantenimento', null), dataInizioPiano: store.leggi('impostazioni', {}).dataInizioPiano ?? null, rimandati,
    });
    // F7: allenamento di oggi o di ieri con il giorno ancora OFF
    const allen = store.leggi('allenamenti', {});
    const suggerimenti = [[oggi, v], [aggiungiGiorni(oggi, -1), vIeri]].filter(([g, vista]) => {
      const a = allen[g];
      return a && a.minuti >= SOGLIA_ALLENAMENTO_MIN && vista.tipo === 'OFF' && !(rimandati[`on-${g}`] && oggi <= rimandati[`on-${g}`]);
    });
    if (!voci.length && !suggerimenti.length) return null;
    const rimanda = (id) => ctx.annullabile(['promemoria'], () => store.scrivi('promemoria', rimandaPromemoriOggi(store.leggi('promemoria', {}), id, aggiungiGiorni(oggi, id === 'backup' ? 3 : 1))), 'Rimandato');
    const vai = { 'vai-progressi': 'progressi', 'vai-impostazioni': 'impostazioni', 'vai-spesa': 'spesa' };
    // Predefinito: aperta se c'è qualcosa di urgente (pasti di ieri da segnare, allenamento da registrare), altrimenti riassunta in una riga.
    const urgente = suggerimenti.length > 0 || voci.some((p) => p.azione === 'segna-ieri');
    const aperto = daFareAperto.giorno === oggi && daFareAperto.aperto !== null ? daFareAperto.aperto : urgente;
    const mostrate = voci.slice(0, Math.max(1, 3 - suggerimenti.length));
    const quanti = mostrate.length + suggerimenti.length;
    const imposta = (valore) => { daFareAperto.giorno = oggi; daFareAperto.aperto = valore; disegna(); };
    const testa = h('h2', { class: 'oggi-dafare__h' }, h('button', { class: 'oggi-dafare__testa', type: 'button', 'aria-expanded': String(aperto), 'aria-controls': 'oggi-dafare-lista', onClick: () => imposta(!aperto) },
      h('span', { class: 'oggi-pasto__titolo' }, 'Da fare oggi'),
      h('span', { class: 'oggi-dafare__sintesi md-num' }, quanti === 1 ? '1 promemoria' : `${quanti} promemoria`),
      h('span', { class: 'oggi-dafare__freccia', 'aria-hidden': 'true' }, icona('avanti'))));
    if (!aperto) return h('section', { class: 'md-card oggi-dafare oggi-dafare--chiusa', 'aria-label': 'Da fare oggi' }, testa);
    return h('section', { class: 'md-card oggi-dafare', 'aria-label': 'Da fare oggi' },
      testa,
      h('ul', { class: 'oggi-dafare__lista', id: 'oggi-dafare-lista' },
        suggerimenti.map(([g, vista]) => {
          const a = allen[g]; const quando = g === oggi ? 'oggi' : 'ieri';
          return h('li', { class: 'oggi-dafare__riga' }, h('span', {}, `${a.minuti} min di ${(a.tipi ?? []).join(', ') || 'allenamento'} ${quando}: segno ${quando === 'oggi' ? 'la giornata' : 'ieri'} ON?`),
            h('span', { class: 'oggi-dafare__az' },
              h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: () => cambiaScelta({ tipo: 'ON' }, `${quando === 'oggi' ? 'Oggi' : 'Ieri'}: giorno ON`, g) }, 'Segna ON'),
              h('button', { class: 'md-btn md-btn--fantasma', type: 'button', onClick: () => rimanda(`on-${g}`) }, 'No')));
        }),
        mostrate.map((p) => h('li', { class: 'oggi-dafare__riga' }, h('span', {}, p.testo),
          h('span', { class: 'oggi-dafare__az' },
            p.azione === 'segna-ieri'
              ? h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: () => {
                const previsti = vIeri.pasti.filter((x) => x.stato === 'previsto').map((x) => x.slot);
                applica((d) => conStatoTutti(d, aggiungiGiorni(oggi, -1), previsti, 'mangiato'), 'Ieri: pasti segnati come mangiati', { giorni: [aggiungiGiorni(oggi, -1)] });
              } }, 'Segna mangiati')
              : vai[p.azione] && h('a', { class: 'md-btn md-btn--secondario', href: `#/${vai[p.azione]}` }, 'Apri'),
            h('button', { class: 'md-btn md-btn--fantasma', type: 'button', onClick: () => rimanda(p.id) }, 'Più tardi'))))));
  }

  /* ---------- Disegno ---------- */
  function disegna() {
    let v; let vIeri;
    try {
      v = vistaDi(data);
      vIeri = vistaDi(aggiungiGiorni(oggi, -1));
    } catch (e) {
      console.error(e);
      radice.replaceChildren(avviso('errore', `Non riesco a comporre la giornata: ${e.message}`));
      return;
    }
    vistaPianoCache = null;
    const ordine = v.pasti.filter((p) => p.slot !== 'dolce' && p.slot !== 'caffe');
    const caffe = v.pasti.find((p) => p.slot === 'caffe');
    // "Da fare oggi" dopo il riepilogo: "Segna tutto" resta nella prima schermata (W10).
    const figli = [intestazione(v), prossimo(v), riepilogo(v), macro(v), daFare(v, vIeri), divario(v)];
    if (caffe) figli.push(schedaCaffe(v, caffe));
    for (const p of ordine) {
      figli.push(schedaPasto(v, p));
      if (p.slot === 'cena') figli.push(schedaDolce(v));
    }
    if (!ordine.some((p) => p.slot === 'cena')) figli.push(schedaDolce(v));
    figli.push(extraCard(v), acquaCard(v));
    if (v.suggerisciFrutta) {
      figli.push(h('div', { class: 'md-avviso md-avviso--info oggi-frutta' }, icona('info'),
        h('div', { class: 'oggi-frutta__testo' }, 'Pranzo e cena sotto 600 kcal: aggiungi 1 frutto (tabella E).'),
        h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: () => fogli.frutto() }, icona('aggiungi'), 'Frutto')));
    }
    figli.push(h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: () => fogli.extra() }, icona('aggiungi'), 'Aggiungi alimento extra'));
    radice.replaceChildren(...figli.filter(Boolean));
  }

  const ridisegna = () => rinfresca(radice, disegna);
  rinfresca(radice, disegna);
  const annulla = CHIAVI_ASCOLTATE.map((k) => store.ascolta(k, ridisegna));
  return () => annulla.forEach((f) => f?.());
}
