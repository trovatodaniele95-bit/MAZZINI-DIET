// Spesa (SPEC §6.4): seleziona i pasti (con gli ospiti di ciascuno), genera la lista per reparto, dispensa, condivisione.
import { generaSpesa, PERSONE_PREDEFINITE, ordinaReparti, eProdotto, nuovoProdotto, repartiConProdotti, MAX_GRAMMI_PRODOTTO } from './genera.js';
import { dolciDellaSelezione, testoPersone } from './dolci.js';
import { testoOspiti, selezioneConOspiti } from './ospiti.js';
import { giorniOrdinati, chiaveEsclusione, eSelezioneDalPiano, convertiSelezioneVecchia, riepilogoDalPiano, richiestaDalPiano, totaleOspitiRiepilogo } from './dalpiano.js';
import { creaPacchetto, validaPacchetto, codifica, leggiTestoPacchetto, linkPacchetto, differenze, applicaPacchetto, cosaSiMangia } from './condivisione.js';
import { vociDaArchiviare, leggiImporto, archiviaSpesa, totaliPerMese, vociFrequenti, selezioneDaSpesa } from './storico.js';
import { intervalloScarico, consumiDaDiario, scaricaDispensa, vociPerDispensa, sommaInDispensa } from './dispensa.js';
import { testoWhatsApp, linkWhatsApp, descrizioneVoce, descrizioneProdotto } from './testo.js';
import { GIORNI, NOMI_GIORNI, formattaData, giornoSettimana, aggiungiGiorni } from '../nucleo/date.js';
import { opzioniVista } from '../oggi/opzioni.js';
import { kcalMantenimento } from '../salute/mantenimento.js';
import { iconaCasa, iconaAltro } from './icone.js';
import { SCORCIATOIE, dateScorciatoia } from './selezione.js';
import { formattaNumero, formattaQuantita } from '../nucleo/numeri.js';
import { creaScontrino } from './scontrino-ui.js';

export const titolo = 'Spesa';

const SELEZIONE_PREDEFINITA = {
  giorni: [], esclusi: [], persone: ['daniele'], includiFissi: true,
};
const SPESA_PREDEFINITA = { selezione: SELEZIONE_PREDEFINITA, spuntati: [], vociManuali: [], ricorrenti: [], ultimoScarico: null };

const leggiPersone = (store) => {
  const p = store.leggi('persone', PERSONE_PREDEFINITE);
  return Array.isArray(p) && p.length ? p : PERSONE_PREDEFINITE;
};
/** La spesa salvata, con i valori predefiniti per ciò che manca. */
const leggiSpesa = (store) => {
  const s = store.leggi('spesa', SPESA_PREDEFINITA);
  return { ...SPESA_PREDEFINITA, ...s, selezione: { ...SELEZIONE_PREDEFINITA, ...(s?.selezione ?? {}) } };
};
/**
 * Una selezione salvata col modo di prima (pasti scelti per nome del giorno) diventa una scelta di giorni: le ricette, il tipo, il dolce e
 * gli ospiti che aveva scelto passano nel piano della settimana delle prossime date con quei nomi. Si fa una volta, all'apertura.
 * Restituisce true se ha convertito qualcosa.
 */
function convertiSpesaVecchia(store, oggi) {
  const s = store.leggi('spesa', null);
  if (!s?.selezione || eSelezioneDalPiano(s.selezione)) return false;
  let sel = s.selezione;
  const persone = store.leggi('persone', PERSONE_PREDEFINITE);
  if (Array.isArray(sel.persone) && sel.persone.length > 1) sel = selezioneConOspiti(sel, Array.isArray(persone) && persone.length ? persone : PERSONE_PREDEFINITE);
  const r = convertiSelezioneVecchia({ ...sel, dolci: dolciDellaSelezione(sel) }, store.leggi('pianoSettimana', {}), oggi);
  store.scrivi('spesa', { ...s, selezione: r.selezione });
  if (r.selezione.giorni.length) store.scrivi('pianoSettimana', r.piano);
  return true;
}
const leggiDispensa = (store) => {
  const d = store.leggi('dispensa', []);
  return Array.isArray(d) ? d : [];
};

export async function monta(contenitore, ctx, rotta = { parametri: [] }) {
  ctx.caricaStile(new URL('./spesa.css', import.meta.url));
  ctx.caricaStile(new URL('./scontrino.css', import.meta.url));
  const { ui } = ctx;
  const { h, icona, toast, conferma, segmentato, campoGrammi, apriFoglio, selettoreAlimento, vuoto, interruttore } = ui;
  const { store } = ctx;
  const cat = () => ctx.catalogo;

  convertiSpesaVecchia(store, ctx.oggiISO());
  let scheda = leggiSpesa(store).selezione.giorni.length ? 'lista' : 'seleziona';
  const radice = h('div', { class: 'sp' });
  const corpo = h('div', { class: 'sp__corpo' });
  contenitore.append(radice);

  /* ---------- Salvataggi ---------- */
  const aggiornaSpesa = (fn) => store.scrivi('spesa', fn(leggiSpesa(store)));
  const aggiornaSel = (fn) => aggiornaSpesa((s) => ({ ...s, selezione: fn({ ...s.selezione }) }));

  /* ---------- Scontrino → dispensa (pacchetto SC): foto o testo incollato, revisione, memoria delle righe ---------- */
  function listaAttuale() {
    const r = richiestaCorrente();
    if (!r.pasti.length && !r.dolci.length) return null;
    try { return generaSpesa(cat(), r); } catch { return null; }
  }
  const scontrino = creaScontrino({ ctx, cat, leggiSpesa: () => leggiSpesa(store), listaAttuale, leggiDispensa: () => leggiDispensa(store) });

  /* ---------- Schede ---------- */
  function disegnaSchede() {
    return segmentato({
      opzioni: [
        { valore: 'seleziona', etichetta: 'Pasti' }, { valore: 'lista', etichetta: 'Lista' },
        { valore: 'dispensa', etichetta: 'Dispensa' },
      ],
      valore: scheda, blocco: true, etichetta: 'Sezione della spesa',
      onCambio: (v) => { scheda = v; disegnaCorpo(true); },
    });
  }
  /** Ridisegna la scheda corrente conservando scorrimento e focus; `daCapo` = cambio di scheda (si riparte dall'alto). */
  function disegnaCorpo(daCapo = false) {
    const f = { seleziona: schedaSeleziona, lista: schedaLista, dispensa: schedaDispensa }[scheda];
    if (daCapo) { corpo.replaceChildren(f()); globalThis.scrollTo?.(0, 0); } else ui.rinfresca(corpo, () => corpo.replaceChildren(f()));
    sottoAperta?.ridisegna(); // il foglio "Altro" aperto riflette subito le modifiche
  }
  /* "Altro" non è una sezione di navigazione (A14): si aprono in un foglio dal pulsante "Altro" dell'intestazione. */
  let sottoAperta = null;
  function apriSotto(titolo, costruisci) {
    const contenuto = h('div', { class: 'sp__sotto' });
    const ridisegna = () => ui.rinfresca(contenuto, () => contenuto.replaceChildren(costruisci()));
    contenuto.replaceChildren(costruisci());
    const foglio = apriFoglio({ titolo, contenuto, fine: true, alChiudere: () => { if (sottoAperta?.foglio === foglio) sottoAperta = null; } });
    sottoAperta = { foglio, ridisegna };
  }
  function apriMenuAltro() {
    const voce = (titolo, dettaglio, onClick) => h('li', {}, h('button', { class: 'md-voce sp__menu-voce', type: 'button', onClick },
      h('span', { class: 'md-voce__corpo' }, h('span', { class: 'sp__menu-titolo' }, titolo), h('span', { class: 'md-voce__dettaglio' }, dettaglio)), icona('avanti')));
    const menu = h('div', { class: 'sp__foglio' }, h('ul', { class: 'md-lista' },
      voce('Condivisione e storico', 'Invia la settimana, spese passate, voci ricorrenti', () => { f.chiudi(); apriSotto('Condivisione e storico', schedaAltro); }),
      voce('Scontrini: cosa ho imparato', 'Righe riconosciute da sole: correggi o dimentica', () => { f.chiudi(); scontrino.apriMemoria(); })));
    const f = apriFoglio({ titolo: 'Spesa', contenuto: menu, fine: 'Chiudi' });
  }
  const pulsanteAltro = h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', id: 'sp-altro', 'aria-label': 'Altro: condivisione e storico', onClick: apriMenuAltro }, iconaAltro());
  document.getElementById('md-header-azioni')?.prepend(pulsanteAltro);
  /** Passa a un'altra scheda aggiornando anche il controllo segmentato. */
  function vaiA(nuova) {
    sottoAperta?.foglio.chiudi();
    scheda = nuova;
    radice.replaceChildren(disegnaSchede(), corpo);
    disegnaCorpo(true);
  }

  /* ---------- Seleziona (Spesa dal piano, S1) ---------- */
  // Qui si scelgono solo i giorni: pasti, dolci, tipo e ospiti arrivano dalla Settimana (stessa precedenza di Oggi).
  const dati = () => ({
    catalogo: cat(), diario: store.leggi('diario', {}), pianoSettimana: store.leggi('pianoSettimana', {}),
    opzioniDi: (iso) => opzioniVista(store, iso),
  });
  const GIORNI_VISIBILI = 14;
  const dateFinestra = () => Array.from({ length: GIORNI_VISIBILI }, (_, i) => aggiungiGiorni(ctx.oggiISO(), i));
  const nomeGiorno = (iso) => `${NOMI_GIORNI[GIORNI.indexOf(giornoSettimana(iso))]} ${formattaData(iso, 'giorno-mese')}`;

  function schedaSeleziona() {
    const spesa = leggiSpesa(store);
    const sel = spesa.selezione;
    if (!cat().menu?.giorni?.length) return vuoto({ icona: 'info', testo: 'Il menù non è disponibile.' });
    const oggi = ctx.oggiISO();
    const scelti = new Set(giorniOrdinati(sel.giorni).filter((d) => d >= oggi));
    const esclusi = new Set(sel.esclusi ?? []);
    const riepilogo = riepilogoDalPiano(dati(), [...scelti], [...esclusi]);
    const perData = new Map(riepilogo.map((g) => [g.data, g]));

    const imposta = (giorni) => { aggiornaSel((s) => ({ ...s, giorni: giorniOrdinati(giorni) })); disegnaCorpo(); };
    const alterna = (d) => imposta(scelti.has(d) ? [...scelti].filter((x) => x !== d) : [...scelti, d]);
    const escludi = (d, slot, escludiOra) => {
      const k = chiaveEsclusione(d, slot);
      aggiornaSel((s) => ({ ...s, esclusi: [...(s.esclusi ?? []).filter((x) => x !== k), ...(escludiOra ? [k] : [])] }));
      disegnaCorpo();
    };

    const scorciatoie = h('div', { class: 'sp__scorciatoie', role: 'group', 'aria-label': 'Scelta rapida dei giorni' },
      SCORCIATOIE.map((c) => h('button', { class: 'md-chip sp__scorc', type: 'button', onClick: () => imposta(dateScorciatoia(oggi, c.id)) }, c.etichetta)),
      scelti.size > 0 && h('button', { class: 'md-chip sp__scorc sp__scorc--azzera', type: 'button', onClick: () => imposta([]) }, 'Azzera'));

    const rigaInclusione = (d, slot, titolo, nome, dettaglio, fuori, incluso) => h('div', { class: 'sp__incl' },
      h('div', { class: 'sp__incl-testo' },
        h('span', { class: 'sp__etichetta' }, titolo),
        h('span', { class: 'sp__incl-nome' }, nome),
        dettaglio && h('span', { class: 'sp__nota' }, dettaglio)),
      fuori
        ? h('span', { class: 'md-badge sp__fuori' }, 'Fuori casa')
        : interruttore({ acceso: incluso, etichetta: `${titolo} di ${nomeGiorno(d)} nella lista`, onCambio: (v) => escludi(d, slot, !v) }));

    const giorno = (d) => {
      const attivo = scelti.has(d);
      const g = perData.get(d);
      const testa = h('button', {
        class: 'md-chip sp__giorno-chip' + (attivo ? ' md-chip--attivo' : ''), type: 'button', 'aria-pressed': String(attivo),
        'aria-label': `${nomeGiorno(d)}${d === oggi ? ', oggi' : ''}`, onClick: () => alterna(d),
      }, d === oggi ? `Oggi · ${formattaData(d, 'giorno-mese')}` : nomeGiorno(d));
      if (!attivo || !g) return h('div', { class: 'md-card sp__giorno sp__giorno--spento', dataset: { data: d } }, h('div', { class: 'sp__giorno-testa' }, testa));
      return h('div', { class: 'md-card sp__giorno', dataset: { data: d } },
        h('div', { class: 'sp__giorno-testa' }, testa, h('span', { class: `md-badge md-badge--${g.tipo === 'ON' ? 'on' : 'off'}` }, g.tipo)),
        ...g.pasti.map((p) => rigaInclusione(d, p.slot, p.slot === 'pranzo' ? 'Pranzo' : 'Cena', p.nome,
          [p.composto && '✎ modificato', p.ospiti > 0 && `${testoOspiti(p.ospiti)} (dal piano)`].filter(Boolean).join(' · ') || null, p.fuori, !p.escluso)),
        g.dolce && rigaInclusione(d, 'dolce', 'Dolce', g.dolce.nome,
          g.dolce.ospiti > 0 ? `${testoPersone(g.dolce.persone)} (dal piano)` : null, false, !g.dolce.escluso),
        !g.pasti.length && !g.dolce && h('p', { class: 'sp__nota' }, 'Nessun pasto previsto in questo giorno.'));
    };

    const totOspiti = totaleOspitiRiepilogo(riepilogo);
    const nGiorni = scelti.size;
    const etichettaGenera = nGiorni ? `Genera lista (${nGiorni} ${nGiorni === 1 ? 'giorno' : 'giorni'}${totOspiti ? ', con ospiti' : ''})` : 'Genera lista';
    const principale = leggiPersone(store).find((p) => p.principale);
    const check = (testo, attivo, onCambio) => h('div', { class: 'sp__check' }, h('span', { class: 'sp__check-etichetta' }, testo), ui.interruttore({ acceso: attivo, etichetta: testo, onCambio }));

    return h('div', { class: 'sp__sezione' },
      h('h2', { class: 'sp__reparto-titolo' }, 'Giorni'),
      h('p', { class: 'sp__nota' }, 'Scegli i giorni: pasti, dolci e ospiti arrivano dalla Settimana. Con l\'interruttore togli un pasto dalla lista.'),
      scorciatoie,
      riepilogo.length > 0 && h('div', { class: 'md-card sp__ospiti-riepilogo', 'aria-live': 'polite' },
        h('span', {}, totOspiti > 0 ? `Ospiti: ${totOspiti} ${totOspiti === 1 ? 'porzione in più' : 'porzioni in più'} sui pasti scelti` : 'Nessun ospite programmato sui giorni scelti'),
        h('a', { class: 'md-btn md-btn--fantasma sp__modifica-sett', href: '#/settimana' }, 'Modifica nella Settimana')),
      ...dateFinestra().map(giorno),
      h('h2', { class: 'sp__reparto-titolo' }, 'Opzioni della lista'),
      h('div', { class: 'md-card sp__opzioni' },
        check(`Pasti fissi di ${principale?.nome ?? 'chi segue il piano'} (colazione, shake, caffè)`, sel.includiFissi,
          (v) => aggiornaSel((x) => ({ ...x, includiFissi: v })))),
      h('div', { class: 'md-vetro sp__barra-fissa' },
        h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: genera }, etichettaGenera)));
  }

  /** Mantenimento per data (kcal che entrano nelle porzioni come in Oggi, W2). */
  function kcalExtraGiorni(giorni) {
    const mant = store.leggi('mantenimento', null);
    return Object.fromEntries(giorni.map((d) => [d, kcalMantenimento(mant, d)]));
  }

  function richiestaCorrente() {
    const sel = leggiSpesa(store).selezione;
    // Chi mangia è sempre la persona principale; gli altri sono gli ospiti di ogni pasto (programmati nella Settimana).
    const tutte = leggiPersone(store);
    const persone = [tutte.find((p) => p.principale) ?? tutte[0]];
    const giorni = giorniOrdinati(sel.giorni).filter((d) => d >= ctx.oggiISO());
    const riepilogo = riepilogoDalPiano(dati(), giorni, sel.esclusi ?? []);
    const dalPiano = richiestaDalPiano(riepilogo);
    const imp = store.leggi('impostazioni', {});
    return {
      pasti: dalPiano.pasti.filter((p) => cat().ricette.has(p.ricettaId)), tipi: dalPiano.tipi, persone, giorni: dalPiano.giorni,
      includiFissi: sel.includiFissi, dolci: dalPiano.dolci.filter((d) => cat().piano.dolci.some((x) => x.id === d.dolceId)),
      dispensa: leggiDispensa(store), ordineReparti: imp?.ordineReparti ?? null,
      aggiustamentoKcal: Number(imp?.aggiustamentoKcal) || 0,
      kcalExtra: kcalExtraGiorni(giorni),
      cenaON: imp?.cenaON === 'scalata' ? 'scalata' : 'piano',
    };
  }

  function genera() {
    const r = richiestaCorrente();
    if (!r.pasti.length && !r.dolci.length) { toast('Scegli almeno un giorno con un pasto o un dolce.', { tipo: 'attenzione' }); return; }
    const lista = generaSpesa(cat(), r);
    const ids = new Set(lista.reparti.flatMap((x) => x.voci.map((v) => v.alimentoId)));
    aggiornaSpesa((s) => {
      // F13d: le voci ricorrenti (latte, caffè…) entrano da sole nelle voci a mano e ripartono non spuntate.
      const ric = s.ricorrenti ?? [];
      const manuali = [...s.vociManuali.filter((m) => !m.ricorrente || ric.some((x) => x.id === m.id)),
        ...ric.filter((x) => !s.vociManuali.some((m) => m.id === x.id)).map((x) => ({ id: x.id, testo: x.testo, reparto: x.reparto ?? 'altro', ricorrente: true, ...(eProdotto(x) ? { alimentoId: x.alimentoId, grammi: x.grammi } : {}) }))];
      return { ...s, vociManuali: manuali, spuntati: s.spuntati.filter((id) => (ids.has(id) || manuali.some((m) => m.id === id)) && !ric.some((x) => x.id === id)) };
    });
    vaiA('lista');
  }

  /* ---------- Lista ---------- */
  function titoloLista(r) {
    const giorni = r.giorni ?? [];
    const nomi = giorni.length > 3 ? `${giorni.length} giorni (${formattaData(giorni[0], 'giorno-mese')} – ${formattaData(giorni[giorni.length - 1], 'giorno-mese')})`
      : giorni.map((d) => formattaData(d, 'breve')).join(', ');
    const n = r.pasti.reduce((t, p) => t + (p.ospiti ?? 0), 0);
    return n > 0 ? `${nomi} · ${n} ${n === 1 ? 'porzione' : 'porzioni'} per ospiti` : nomi;
  }

  function dettaglioVoce(v) {
    if (v.qb) return h('span', {}, 'q.b.');
    const ml = !!cat().alimenti.get(v.alimentoId)?.ml;
    // "di cui per ospiti": la parte della quantità che serve agli ospiti (grammi lordi, prima della dispensa).
    const ospiti = v.grammiOspiti > 0 ? h('span', { class: 'sp__di-cui' }, `di cui per ospiti: ${formattaQuantita(v.grammiOspiti, { ml })}`) : null;
    if (v.grammiDispensa > 0 && !v.inDispensa) {
      return h('span', {}, h('s', { class: 'sp__lordi' }, formattaQuantita(v.grammiLordi, { ml })), ' ',
        descrizioneVoce(v, ml), ospiti);
    }
    return h('span', {}, descrizioneVoce(v, ml), ospiti);
  }

  function schedaLista() {
    const spesa = leggiSpesa(store);
    const r = richiestaCorrente();
    const manuali = spesa.vociManuali;
    const spuntati = new Set(spesa.spuntati);
    const ordineReparti = store.leggi('impostazioni', {})?.ordineReparti ?? null;
    const alternaSpunta = (id) => {
      aggiornaSpesa((s) => ({ ...s, spuntati: s.spuntati.includes(id) ? s.spuntati.filter((x) => x !== id) : [...s.spuntati, id] }));
      disegnaCorpo();
    };
    /** U8: tutta la riga è il pulsante (≥ 56 px); la casella è solo l'indicatore. U19: icona casa per la dispensa. */
    const riga = (id, nome, dettaglio, { dispensa = false, elimina = null, modifica = null } = {}) => {
      const fatta = spuntati.has(id);
      const corpoRiga = [
        h('span', { class: 'sp__casella', 'aria-hidden': 'true' }, icona('spunta')),
        h('span', { class: 'md-voce__corpo' }, h('span', { class: 'md-voce__titolo' }, nome),
          dettaglio ? h('span', { class: 'md-voce__dettaglio sp__quantita' }, dettaglio) : null),
      ];
      return h('li', { class: 'md-voce sp__voce sp__voce--tocco' + (fatta ? ' md-voce--fatta' : '') + (dispensa ? ' sp__voce--dispensa' : '') },
        dispensa
          ? h('div', { class: 'sp__tocco sp__tocco--fermo' }, h('span', { class: 'sp__casa', 'aria-hidden': 'true' }, iconaCasa()),
            h('span', { class: 'md-voce__corpo' }, h('span', { class: 'md-voce__titolo' }, nome), h('span', { class: 'md-voce__dettaglio' }, dettaglio)))
          : h('button', {
            class: 'sp__tocco', type: 'button', role: 'checkbox', 'aria-checked': String(fatta), 'aria-label': `${nome}: acquistato`,
            onClick: () => alternaSpunta(id),
          }, ...corpoRiga),
        modifica && h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Modifica ${nome}`, onClick: modifica }, icona('modifica')),
        elimina && h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Elimina ${nome}`, onClick: elimina }, icona('elimina')));
    };
    const eliminaVoce = (m) => () => {
      ctx.annullabile(['spesa'], () => aggiornaSpesa((s) => ({ ...s, vociManuali: s.vociManuali.filter((x) => x.id !== m.id), spuntati: s.spuntati.filter((x) => x !== m.id) })), `${m.testo} tolto dalla lista`);
      disegnaCorpo();
    };
    const rigaProdotto = (m) => riga(m.id, m.testo, descrizioneProdotto(m, cat().alimenti.get(m.alimentoId)), { elimina: eliminaVoce(m), modifica: () => apriQuantita({ alimento: cat().alimenti.get(m.alimentoId), voce: m }) });

    const vediManuali = () => testi.length
      ? h('section', { class: 'sp__reparto' }, h('h2', { class: 'sp__reparto-titolo' }, 'Da aggiungere'),
        h('ul', { class: 'md-lista' }, testi.map((m) => riga(m.id, m.testo, '', { elimina: eliminaVoce(m) }))))
      : null;

    const azioni = h('div', { class: 'sp__azioni' },
      h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => apriAggiungi() }, icona('aggiungi'), ' Aggiungi alla lista'),
      h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: ordineCorsie }, icona('filtro'), ' Ordine corsie'),
      h('button', { class: 'md-btn md-btn--secondario', type: 'button', id: 'sp-scontrino', onClick: () => scontrino.apriIngresso() }, icona('spesa'), ' Aggiungi scontrino'));

    let lista = null;
    if (r.pasti.length || r.dolci.length) {
      try { lista = generaSpesa(cat(), r); } catch (e) { console.error(e); }
    }
    if ((!lista || !lista.totaleVoci) && !manuali.length) {
      return h('div', { class: 'sp__sezione' },
        vuoto({ icona: 'spesa', testo: 'Nessuna lista. Scegli i pasti e genera la lista, oppure aggiungi un prodotto.', azione: { etichetta: 'Vai a Pasti', onClick: () => vaiA('seleziona') } }),
        azioni);
    }
    // Prodotti del database: stanno nel reparto del loro alimento, insieme alle voci della lista; le voci di solo testo in "Da aggiungere".
    const { reparti, testi } = repartiConProdotti(lista, manuali, cat(), ordineReparti);
    const chiudiSpesa = h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: () => chiudiLaSpesa(lista, r) }, 'Chiudi spesa');
    // Una voce comprata con lo scontrino è già in dispensa, ma finché la spesa non è chiusa conta come presa (resta spuntata nella lista).
    const daPrendere = (v) => !v.inDispensa || spuntati.has(v.alimentoId);
    const daComprare = [...reparti.flatMap((x) => x.voci).filter(daPrendere).map((v) => v.alimentoId), ...reparti.flatMap((x) => x.prodotti.map((m) => m.id))];
    const fatti = daComprare.filter((id) => spuntati.has(id)).length;
    const testata = h('div', { class: 'md-vetro sp__testata' },
      h('div', { class: 'sp__testata-testo' },
        h('strong', { class: 'sp__avanzamento', 'aria-live': 'polite' }, `${fatti}/${daComprare.length} acquistati`),
        h('span', { class: 'sp__riepilogo' }, titoloLista(r) || 'Voci aggiunte a mano')),
      h('button', { class: 'md-btn md-btn--primario md-btn--icona', type: 'button', 'aria-label': 'Condividi su WhatsApp', onClick: condividi }, icona('condividi')));
    return h('div', { class: 'sp__sezione' },
      testata,
      reparti.map((rep) => {
        const righe = [
          ...rep.voci.filter((v) => daPrendere(v) && !spuntati.has(v.alimentoId)).map((v) => ({ v })),
          ...rep.prodotti.filter((m) => !spuntati.has(m.id)).map((m) => ({ m })),
          ...rep.voci.filter((v) => daPrendere(v) && spuntati.has(v.alimentoId)).map((v) => ({ v })),
          ...rep.prodotti.filter((m) => spuntati.has(m.id)).map((m) => ({ m })),
          ...rep.voci.filter((v) => !daPrendere(v)).map((v) => ({ v }))];
        return h('section', { class: 'sp__reparto' },
          h('h2', { class: 'sp__reparto-titolo' }, rep.nome),
          h('ul', { class: 'md-lista' }, righe.map(({ v, m }) => (m ? rigaProdotto(m) : !daPrendere(v)
            ? riga(v.alimentoId, v.nome, 'già in dispensa', { dispensa: true })
            : riga(v.alimentoId, v.nome, v.inDispensa ? 'preso, ora in dispensa' : dettaglioVoce(v))))));
      }),
      vediManuali(), azioni, chiudiSpesa);
  }

  /**
   * F14: archivia la lista (id e grammi, totale facoltativo) e riparte da una lista vuota. Le voci spuntate che hanno un alimento
   * si possono mettere in dispensa (interruttore e grammi per ciascuna): i grammi si sommano a quelli già presenti. Un solo Annulla.
   */
  function chiudiLaSpesa(lista, r) {
    const spesa = leggiSpesa(store);
    const voci = vociDaArchiviare(lista, spesa.vociManuali, spesa.spuntati);
    // Gli alimenti già messi in dispensa da uno scontrino (SC) non si sommano una seconda volta.
    const giaDaScontrino = new Set(spesa.daScontrino ?? []);
    const righe = vociPerDispensa(lista, spesa.vociManuali, spesa.spuntati, cat()).filter((x) => !giaDaScontrino.has(x.alimentoId));
    const campo = h('input', {
      class: 'md-campo', type: 'text', inputmode: 'decimal', placeholder: 'Totale dello scontrino (facoltativo)', 'aria-label': 'Totale in euro',
      value: spesa.totaleScontrini > 0 ? String(spesa.totaleScontrini).replace('.', ',') : '',
    });
    const conferma = () => {
      f.chiudi();
      const totale = leggiImporto(campo.value);
      const { dispensa: nuova, aggiunti } = sommaInDispensa(leggiDispensa(store), righe);
      ctx.annullabile(['storicoSpese', 'spesa', 'dispensa'], () => {
        store.scrivi('storicoSpese', archiviaSpesa(store.leggi('storicoSpese', []), { data: ctx.oggiISO(), voci, totale, selezione: spesa.selezione }));
        if (aggiunti.length) store.scrivi('dispensa', nuova);
        aggiornaSpesa((x) => ({ ...x, spuntati: [], vociManuali: [], daScontrino: [], totaleScontrini: 0, selezione: { ...x.selezione, giorni: [], esclusi: [] } }));
      }, aggiunti.length ? `Spesa archiviata, ${aggiunti.length} ${aggiunti.length === 1 ? 'alimento' : 'alimenti'} in dispensa` : 'Spesa archiviata nello storico');
      disegnaCorpo();
    };
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') conferma(); });
    const fatte = voci.filter((v) => v.acquistato).length;
    const inDispensa = leggiDispensa(store);
    const righeDispensa = righe.map((x) => {
      const a = cat().alimenti.get(x.alimentoId);
      const ml = !!a?.ml;
      const c = inDispensa.find((d) => d.alimentoId === x.alimentoId);
      return h('li', { class: 'md-voce sp__voce sp__voce--disp', 'data-alimento': x.alimentoId },
        h('div', { class: 'md-voce__corpo sp__disp-nome' }, h('div', { class: 'md-voce__titolo' }, a?.nome ?? x.alimentoId),
          c ? h('div', { class: 'md-voce__dettaglio' }, `Già in dispensa: ${formattaQuantita(c.grammi, { ml })}`) : null),
        interruttore({ acceso: x.metti, etichetta: `Metti in dispensa: ${a?.nome ?? x.alimentoId}`, onCambio: (v) => { x.metti = v; } }),
        h('div', { class: 'sp__disp-controlli' }, campoGrammi({ valore: x.grammi, passo: 50, min: 0, ml, onCambio: (g) => { x.grammi = g; } })));
    });
    const f = apriFoglio({
      titolo: 'Chiudi spesa',
      contenuto: h('div', { class: 'sp__foglio' },
        h('p', { class: 'sp__nota' }, `${titoloLista(r) || 'Voci aggiunte a mano'}: ${fatte} ${fatte === 1 ? 'voce' : 'voci'} su ${voci.length} acquistate. La lista viene archiviata e svuotata.`),
        righe.length
          ? h('section', { class: 'sp__reparto' }, h('h2', { class: 'sp__reparto-titolo' }, 'Metti in dispensa'),
            h('p', { class: 'sp__nota' }, 'Le voci che hai spuntato: i grammi si sommano a quelli già in dispensa. Togli quelle che non vuoi.'),
            h('ul', { class: 'md-lista' }, righeDispensa))
          : h('p', { class: 'sp__nota' }, 'Nessuna voce spuntata con un alimento: la dispensa resta com\'è.'),
        giaDaScontrino.size > 0 && h('p', { class: 'sp__nota' }, `${giaDaScontrino.size} ${giaDaScontrino.size === 1 ? 'alimento è già in dispensa' : 'alimenti sono già in dispensa'} dallo scontrino.`),
        h('button', {
          class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', id: 'sp-scontrino-chiusura',
          onClick: () => scontrino.apriIngresso({ dopo: () => { f.chiudi(); chiudiLaSpesa(lista, r); } }),
        }, icona('spesa'), ' Aggiungi scontrino'),
        campo,
        h('div', { class: 'md-foglio__azioni' }, h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: conferma }, 'Chiudi e archivia'))),
    });
  }

  /**
   * Aggiungi alla lista: una voce a mano di solo testo oppure un prodotto del database (anche fuori dalla dieta).
   * `ricorrente: true` (dalla sezione "Sempre nella lista") la salva solo tra le ricorrenti; altrimenti l'interruttore
   * "Sempre nella lista" la rende ricorrente.
   */
  function apriAggiungi({ ricorrente = false } = {}) {
    const campo = h('input', { class: 'md-campo', type: 'text', placeholder: ricorrente ? 'Es. Latte' : 'Es. Detersivo piatti', 'aria-label': ricorrente ? 'Voce ricorrente' : 'Voce a mano', autofocus: true, maxlength: '80' });
    let sempre = false;
    const salva = () => {
      const testo = campo.value.trim();
      if (!testo) return;
      const id = (ricorrente || sempre ? 'r-' : 'm-') + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      f.chiudi();
      aggiungiVoce({ id, testo, reparto: 'altro' }, { ricorrente, sempre });
    };
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') salva(); });
    const scegli = () => {
      f.chiudi();
      const g = apriFoglio({
        titolo: 'Prodotto dal database',
        contenuto: selettoreAlimento({ catalogo: cat(), onScelta: (a) => { g.chiudi(); apriQuantita({ alimento: a, ricorrente }); } }),
      });
    };
    const f = apriFoglio({
      titolo: ricorrente ? 'Voce ricorrente' : 'Aggiungi alla lista',
      contenuto: h('div', { class: 'sp__foglio' }, campo,
        !ricorrente && h('div', { class: 'sp__check' }, h('span', { class: 'sp__check-etichetta' }, 'Sempre nella lista'),
          interruttore({ acceso: false, etichetta: 'Sempre nella lista', onCambio: (v) => { sempre = v; } })),
        h('div', { class: 'md-foglio__azioni' }, h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: salva }, 'Aggiungi')),
        h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: scegli }, icona('cerca'), ' Scegli dal database')),
    });
  }

  /** Salva una voce a mano nuova: nella lista, tra le ricorrenti o in entrambe (`sempre`). */
  function aggiungiVoce(voce, { ricorrente = false, sempre = false } = {}) {
    aggiornaSpesa((s) => ({
      ...s,
      vociManuali: ricorrente ? s.vociManuali : [...s.vociManuali, sempre ? { ...voce, ricorrente: true } : voce],
      ricorrenti: ricorrente || sempre ? [...(s.ricorrenti ?? []), voce] : (s.ricorrenti ?? []),
    }));
    disegnaCorpo();
  }

  /**
   * Quantità di un prodotto del database: grammi (o millilitri) o, se l'alimento ha un'unità, pezzi. Con `voce` si modifica
   * quella già in lista (e la sua ricorrente); altrimenti si aggiunge.
   */
  function apriQuantita({ alimento, voce = null, ricorrente = false }) {
    if (!alimento) { toast('Questo alimento non è più nel database.', { tipo: 'attenzione' }); return; }
    const ml = !!alimento.ml;
    const unita = alimento.unita?.grammi > 0 ? alimento.unita : null;
    let grammi = voce?.grammi ?? unita?.grammi ?? 100;
    let modo = unita ? 'pezzi' : 'g';
    let sempre = false;
    const area = h('div', { class: 'sp__quantita-prodotto' });
    const risultato = h('p', { class: 'sp__nota', 'aria-live': 'polite' });
    const aggiornaRisultato = () => { risultato.textContent = descrizioneProdotto({ grammi }, alimento); };
    const disegna = () => {
      let controllo;
      if (modo === 'pezzi' && unita) {
        const n0 = Math.max(1, Math.round(grammi / unita.grammi));
        grammi = n0 * unita.grammi;
        const campoPezzi = h('input', { class: 'md-campo md-grammi__campo', type: 'text', inputmode: 'numeric', 'aria-label': 'Pezzi', value: String(n0) });
        const imposta = (n) => { const k = Math.min(Math.floor(MAX_GRAMMI_PRODOTTO / unita.grammi), Math.max(1, Math.round(n))); campoPezzi.value = String(k); grammi = k * unita.grammi; aggiornaRisultato(); };
        campoPezzi.addEventListener('change', () => { const n = parseFloat(campoPezzi.value.replace(',', '.')); imposta(Number.isFinite(n) ? n : n0); });
        campoPezzi.addEventListener('focus', () => campoPezzi.select());
        const bottone = (t, d, et) => h('button', { class: 'md-grammi__bottone', type: 'button', 'aria-label': et, onClick: () => imposta((parseFloat(campoPezzi.value.replace(',', '.')) || 0) + d) }, t);
        controllo = h('div', { class: 'md-grammi' }, bottone('−', -1, 'Meno 1 pezzo'), campoPezzi, h('span', { class: 'md-grammi__unita' }, unita.plurale ?? unita.nome), bottone('+', 1, 'Più 1 pezzo'));
      } else {
        controllo = campoGrammi({ valore: grammi, passo: unita && unita.grammi >= 10 ? 10 : 50, min: 1, max: MAX_GRAMMI_PRODOTTO, ml, onCambio: (g) => { grammi = g; aggiornaRisultato(); } });
      }
      area.replaceChildren(controllo);
      aggiornaRisultato();
    };
    disegna();
    const salva = ({ chiudi }) => {
      if (!(grammi > 0)) return;
      chiudi();
      if (voce) {
        const g = nuovoProdotto(alimento, grammi, { id: voce.id }).grammi;
        aggiornaSpesa((s) => ({
          ...s,
          vociManuali: s.vociManuali.map((m) => (m.id === voce.id ? { ...m, grammi: g } : m)),
          ricorrenti: (s.ricorrenti ?? []).map((m) => (m.id === voce.id ? { ...m, grammi: g } : m)),
        }));
        disegnaCorpo();
        return;
      }
      const id = (ricorrente || sempre ? 'r-' : 'm-') + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      aggiungiVoce(nuovoProdotto(alimento, grammi, { id }), { ricorrente, sempre });
    };
    apriFoglio({
      titolo: alimento.nome ?? alimento.id,
      azione: { etichetta: voce ? 'Salva' : 'Aggiungi', onClick: salva },
      contenuto: h('div', { class: 'sp__foglio' },
        unita && h('div', {}, segmentato({
          opzioni: [{ valore: 'pezzi', etichetta: 'Pezzi' }, { valore: 'g', etichetta: ml ? 'Millilitri' : 'Grammi' }], valore: modo, blocco: true, etichetta: 'Unità di misura',
          onCambio: (v) => { modo = v; disegna(); },
        })),
        area, risultato,
        !voce && !ricorrente && h('div', { class: 'sp__check' }, h('span', { class: 'sp__check-etichetta' }, 'Sempre nella lista'),
          interruttore({ acceso: false, etichetta: 'Sempre nella lista', onCambio: (v) => { sempre = v; } }))),
    });
  }

  async function condividi() {
    const r = richiestaCorrente();
    const manuali = leggiSpesa(store).vociManuali;
    if (!r.pasti.length && !r.dolci.length && !manuali.length) { toast('Genera prima una lista.', { tipo: 'attenzione' }); return; }
    const lista = r.pasti.length || r.dolci.length ? generaSpesa(cat(), r) : { reparti: [], totaleVoci: 0 };
    const testo = testoWhatsApp(lista, { titolo: titoloLista(r) || 'voci aggiunte a mano', vociManuali: manuali, alimenti: cat().alimenti, reparti: cat().reparti, ordineReparti: r.ordineReparti });
    if (typeof navigator !== 'undefined' && navigator.share) {
      try { await navigator.share({ text: testo }); return; } catch (e) { if (e?.name === 'AbortError') return; }
    }
    window.open(linkWhatsApp(testo), '_blank', 'noopener');
  }

  /* ---------- Ordine delle corsie (F13c) ---------- */
  function ordineCorsie() {
    const leggiOrdine = () => ordinaReparti(cat().reparti, store.leggi('impostazioni', {})?.ordineReparti).map((r) => r.id);
    const salvaOrdine = (ids) => { store.scrivi('impostazioni', { ...store.leggi('impostazioni', {}), ordineReparti: ids }); disegnaCorpo(); };
    const contenuto = h('div', { class: 'sp__foglio' });
    const disegna = () => {
      const ordine = leggiOrdine();
      const sposta = (i, d) => { const n = [...ordine]; [n[i], n[i + d]] = [n[i + d], n[i]]; salvaOrdine(n); ui.rinfresca(contenuto, disegna); };
      contenuto.replaceChildren(
        h('p', { class: 'sp__nota' }, "Metti i reparti nell'ordine in cui li incontri al supermercato: la lista li seguirà."),
        h('ul', { class: 'md-lista' }, ordine.map((id, i) => {
          const nome = cat().reparti.find((r) => r.id === id)?.nome ?? id;
          return h('li', { class: 'md-voce sp__voce' },
            h('div', { class: 'md-voce__corpo' }, h('div', { class: 'md-voce__titolo' }, nome)),
            h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Sposta su ${nome}`, disabled: i === 0, onClick: () => sposta(i, -1) }, '↑'),
            h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Sposta giù ${nome}`, disabled: i === ordine.length - 1, onClick: () => sposta(i, 1) }, '↓'));
        })),
        h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: () => { salvaOrdine(null); ui.rinfresca(contenuto, disegna); } }, 'Ordine predefinito'));
    };
    disegna();
    apriFoglio({ titolo: 'Ordine delle corsie', contenuto });
  }

  /* ---------- Dispensa ---------- */
  function schedaDispensa() {
    const disp = leggiDispensa(store);
    const salva = (nuova) => { store.scrivi('dispensa', nuova); disegnaCorpo(); };
    const aggiungi = () => {
      const f = apriFoglio({
        titolo: 'Aggiungi alla dispensa',
        contenuto: selettoreAlimento({
          catalogo: cat(),
          onScelta: (a) => {
            f.chiudi();
            if (leggiDispensa(store).some((d) => d.alimentoId === a.id)) { toast('È già in dispensa.', { tipo: 'info' }); return; }
            salva([...leggiDispensa(store), { alimentoId: a.id, grammi: a.base ? 500 : 100 }]);
          },
        }),
      });
    };
    return h('div', { class: 'sp__sezione' },
      h('p', { class: 'sp__nota' }, 'Quello che hai già in casa viene sottratto dalla lista della spesa.'),
      disp.length
        ? h('ul', { class: 'md-lista' }, disp.map((d) => {
          const a = cat().alimenti.get(d.alimentoId);
          return h('li', { class: 'md-voce sp__voce sp__voce--disp' },
            h('div', { class: 'md-voce__corpo sp__disp-nome' }, h('div', { class: 'md-voce__titolo' }, a?.nome ?? d.alimentoId)),
            h('div', { class: 'sp__disp-controlli' }, campoGrammi({
              valore: d.grammi, passo: 50, ml: !!a?.ml,
              onCambio: (g) => store.scrivi('dispensa', leggiDispensa(store).map((x) => (x.alimentoId === d.alimentoId ? { ...x, grammi: g } : x))),
            }),
            h('button', {
              class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Rimuovi ${a?.nome ?? d.alimentoId}`,
              onClick: () => salva(leggiDispensa(store).filter((x) => x.alimentoId !== d.alimentoId)),
            }, icona('elimina'))));
        }))
        : vuoto({ icona: 'frigo', testo: 'La dispensa è vuota.' }),
      h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: aggiungi }, icona('aggiungi'), ' Aggiungi alimento'),
      disp.length > 0 && h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: scaricaDaDiario }, 'Scarica quanto ho mangiato'));
  }

  /** F13b: sottrae dalla dispensa i grammi dei pasti segnati come mangiati (fino a ieri), dopo un'anteprima. */
  function scaricaDaDiario() {
    const spesa = leggiSpesa(store);
    const intervallo = intervalloScarico(ctx.oggiISO(), spesa.ultimoScarico);
    if (!intervallo) { toast("Non c'è nulla da scaricare: l'ultimo scarico arriva già a ieri.", { tipo: 'info' }); return; }
    const consumi = consumiDaDiario(cat(), store.leggi('diario', {}), intervallo.dal, intervallo.al, (d) => opzioniVista(store, d));
    const { dispensa: nuova, scalati } = scaricaDispensa(leggiDispensa(store), consumi);
    const periodo = `${formattaData(intervallo.dal, 'giorno-mese')} – ${formattaData(intervallo.al, 'giorno-mese')}`;
    const nome = (id) => cat().alimenti.get(id)?.nome ?? id;
    const f = apriFoglio({
      titolo: 'Scarica dalla dispensa',
      contenuto: h('div', { class: 'sp__foglio' },
        h('p', { class: 'sp__nota' }, `Pasti segnati come mangiati dal ${periodo}.`),
        scalati.length
          ? h('ul', { class: 'md-lista' }, scalati.map((x) => h('li', { class: 'md-voce sp__voce' },
            h('div', { class: 'md-voce__corpo' }, h('div', { class: 'md-voce__titolo' }, nome(x.alimentoId))),
            h('span', { class: 'md-voce__fine' }, `−${formattaQuantita(x.grammi, { ml: !!cat().alimenti.get(x.alimentoId)?.ml })}`))))
          : h('p', {}, 'Niente da sottrarre: nessun alimento della dispensa compare nei pasti mangiati.'),
        h('div', { class: 'md-foglio__azioni' }, h('button', {
          class: 'md-btn md-btn--primario md-btn--blocco', type: 'button',
          onClick: () => {
            f.chiudi();
            ctx.annullabile(['dispensa', 'spesa'], () => {
              store.scrivi('dispensa', nuova);
              aggiornaSpesa((s) => ({ ...s, ultimoScarico: intervallo.al }));
            }, scalati.length ? `Dispensa scaricata (${scalati.length} ${scalati.length === 1 ? 'alimento' : 'alimenti'})` : 'Scarico registrato');
            disegnaCorpo();
          },
        }, scalati.length ? 'Scarica' : 'Segna come scaricato'))),
    });
  }

  /* ---------- Altro: voci ricorrenti, storico, condivisione ---------- */
  function schedaAltro() {
    return h('div', { class: 'sp__sezione' }, sezioneCondivisione(), sezioneStorico(), sezioneRicorrenti());
  }

  /* ---------- Condivisione con il papà (F19) ---------- */
  const datiLocali = () => ({ persone: leggiPersone(store), spesa: leggiSpesa(store), pianoSettimana: store.leggi('pianoSettimana', {}) });

  async function inviaPacchetto(comeFile = false) {
    const p = creaPacchetto(datiLocali(), { oggi: ctx.oggiISO() });
    if (!p.selezione.pasti.length && !p.selezione.giorni?.length && !p.vociManuali.length && !Object.keys(p.pianoSettimana).length) {
      toast('Scegli prima i giorni della spesa.', { tipo: 'attenzione' }); return;
    }
    try {
      if (comeFile) {
        const file = new File([JSON.stringify(p)], 'settimana-diet.json', { type: 'application/json' });
        if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Settimana Diet' }); return; }
        const url = URL.createObjectURL(file);
        const a = h('a', { href: url, download: 'settimana-diet.json' });
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
        return;
      }
      const link = linkPacchetto(location.origin + location.pathname, await codifica(p));
      const testo = `La settimana di Diet: apri il link dall'app per importarla.\n${link}`;
      if (navigator.share) { await navigator.share({ text: testo }); return; }
      await navigator.clipboard.writeText(testo);
      toast('Link copiato: incollalo in un messaggio.', { tipo: 'ok' });
    } catch (e) {
      if (e?.name === 'AbortError') return;
      toast('Non riesco a condividere il pacchetto.', { tipo: 'errore' });
    }
  }

  /** Anteprima di un pacchetto ricevuto: differenze, "cosa si mangia" e conferma (annullabile). */
  function anteprimaPacchetto(grezzo) {
    const v = validaPacchetto(grezzo);
    if (!v.ok) { toast(v.errore, { tipo: 'errore' }); return; }
    const pacchetto = v.pacchetto;
    const locale = datiLocali();
    const pasti = cosaSiMangia(cat(), pacchetto);
    const etichetta = (e) => (GIORNI.includes(e) ? NOMI_GIORNI[GIORNI.indexOf(e)] : formattaData(e, 'breve'));
    const f = apriFoglio({
      titolo: 'Importa la settimana',
      contenuto: h('div', { class: 'sp__foglio' },
        h('ul', { class: 'sp__differenze' }, differenze(locale, pacchetto).map((r) => h('li', {}, r))),
        pasti.length > 0 && h('section', { class: 'sp__reparto' }, h('h2', { class: 'sp__reparto-titolo' }, 'Cosa si mangia'),
          h('ul', { class: 'md-lista' }, pasti.map((r) => h('li', { class: 'md-voce sp__voce' },
            h('div', { class: 'md-voce__corpo' }, h('div', { class: 'md-voce__titolo' }, `${etichetta(r.etichetta)} · ${r.tipo}`),
              h('div', { class: 'md-voce__dettaglio' }, [r.pranzo && `Pranzo: ${r.pranzo}`, r.cena && `Cena: ${r.cena}`].filter(Boolean).join(' · ') || 'Nessun pasto scelto')))))),
        h('p', { class: 'sp__nota' }, 'Non vengono importati pesi, misure né diario. Puoi annullare subito dopo.'),
        h('div', { class: 'md-foglio__azioni' }, h('button', {
          class: 'md-btn md-btn--primario md-btn--blocco', type: 'button',
          onClick: () => {
            f.chiudi();
            ctx.annullabile(['spesa', 'persone', 'pianoSettimana'], () => {
              const nuovi = applicaPacchetto(locale, pacchetto);
              store.scrivi('persone', nuovi.persone);
              store.scrivi('spesa', nuovi.spesa);
              if (Object.keys(pacchetto.pianoSettimana).length) store.scrivi('pianoSettimana', nuovi.pianoSettimana);
              convertiSpesaVecchia(store, ctx.oggiISO()); // pacchetto di una versione precedente: i pasti passano nel piano
            }, 'Settimana importata');
            vaiA(pacchetto.selezione.pasti.length || pacchetto.selezione.giorni?.length ? 'lista' : 'altro');
          },
        }, 'Importa'))),
    });
  }

  function importaPacchetto() {
    const area = h('textarea', { class: 'md-campo sp__incolla', rows: '4', placeholder: 'Incolla qui il link o il codice ricevuto', 'aria-label': 'Link o codice del pacchetto' });
    const leggi = async (testo) => {
      try { const grezzo = await leggiTestoPacchetto(testo); f.chiudi(); anteprimaPacchetto(grezzo); } catch (e) { toast(e.message, { tipo: 'errore' }); }
    };
    const file = h('input', { class: 'sp__file', type: 'file', accept: '.json,application/json', 'aria-label': 'Scegli il file del pacchetto' });
    file.addEventListener('change', async () => { const fl = file.files?.[0]; if (fl && fl.size < 200000) leggi(await fl.text()); });
    const f = apriFoglio({
      titolo: 'Importa una settimana',
      contenuto: h('div', { class: 'sp__foglio' }, area,
        h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: () => leggi(area.value) }, 'Mostra anteprima'),
        h('label', { class: 'md-btn md-btn--secondario md-btn--blocco sp__scegli-file' }, 'Oppure scegli un file', file)),
    });
  }

  function sezioneCondivisione() {
    return h('section', { class: 'md-card sp__opzioni' },
      h('h2', { class: 'sp__reparto-titolo' }, 'Condividi con il papà'),
      h('p', { class: 'sp__nota' }, 'Manda la settimana (pasti scelti, ospiti, voci a mano) con un link: non contiene peso, misure né diario. Lui la apre nella sua app e vede l\'anteprima prima di importare.'),
      h('div', { class: 'sp__azioni' },
        h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: () => inviaPacchetto(false) }, icona('condividi'), ' Invia la settimana'),
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: importaPacchetto }, 'Importa'),
        h('button', { class: 'md-btn md-btn--fantasma', type: 'button', onClick: () => inviaPacchetto(true) }, 'Invia come file')));
  }

  const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  const euro = (x) => `${formattaNumero(x, 2)} €`;

  /** F14: spese chiuse, totali per mese, voci più frequenti e "ricompra come l'ultima volta". */
  function sezioneStorico() {
    const storico = store.leggi('storicoSpese', []);
    if (!Array.isArray(storico) || !storico.length) {
      return h('section', { class: 'md-card sp__opzioni' }, h('h2', { class: 'sp__reparto-titolo' }, 'Storico spese'),
        h('p', { class: 'sp__nota' }, 'Quando finisci la spesa, "Chiudi spesa" nella Lista la archivia qui: vedrai cosa hai comprato e quanto hai speso.'));
    }
    const nomeVoce = (v) => v.testo ?? cat().alimenti.get(v.alimentoId)?.nome ?? v.alimentoId;
    const mesi = totaliPerMese(storico).filter((m) => m.conTotale > 0);
    const freq = vociFrequenti(storico, 5);
    const ricompra = (voce) => {
      const sel = selezioneDaSpesa(voce);
      if (!sel) { toast('Questa spesa non ha una selezione da riusare.', { tipo: 'info' }); return; }
      const oggi = ctx.oggiISO();
      if (eSelezioneDalPiano(sel) && !sel.giorni.some((d) => d >= oggi)) { toast('I giorni di quella spesa sono passati: scegli i giorni nella scheda Pasti.', { tipo: 'info' }); return; }
      ctx.annullabile(['spesa', 'pianoSettimana'], () => {
        aggiornaSpesa((x) => ({ ...x, spuntati: [], selezione: { ...SELEZIONE_PREDEFINITA, ...sel, ...(eSelezioneDalPiano(sel) ? { giorni: sel.giorni.filter((d) => d >= oggi) } : {}) } }));
        convertiSpesaVecchia(store, oggi); // una selezione di prima (pasti per nome del giorno) passa nel piano della settimana
      }, 'Selezione ripresa dalla spesa del ' + formattaData(voce.data, 'giorno-mese'));
      vaiA('lista');
    };
    return h('section', { class: 'md-card sp__opzioni' },
      h('h2', { class: 'sp__reparto-titolo' }, 'Storico spese'),
      mesi.length > 0 && h('ul', { class: 'md-lista' }, mesi.map((m) => h('li', { class: 'md-voce sp__voce' },
        h('div', { class: 'md-voce__corpo' }, h('div', { class: 'md-voce__titolo' }, `${MESI[Number(m.mese.slice(5)) - 1]} ${m.mese.slice(0, 4)}`),
          h('div', { class: 'md-voce__dettaglio' }, `${m.spese} ${m.spese === 1 ? 'spesa' : 'spese'}`)),
        h('span', { class: 'md-voce__fine' }, euro(m.totale))))),
      h('ul', { class: 'md-lista' }, storico.slice(0, 6).map((v) => h('li', { class: 'md-voce sp__voce sp__voce--storico' },
        h('div', { class: 'md-voce__corpo' },
          h('div', { class: 'md-voce__titolo' }, formattaData(v.data, 'breve')),
          h('div', { class: 'md-voce__dettaglio' }, `${(() => { const n = v.voci.filter((x) => x.acquistato).length; return `${n} ${n === 1 ? 'voce acquistata' : 'voci acquistate'}`; })()}${Number.isFinite(v.totale) ? ' · ' + euro(v.totale) : ''}`)),
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => ricompra(v), 'aria-label': `Ricompra come il ${formattaData(v.data, 'giorno-mese')}` }, 'Ricompra')))),
      freq.length > 0 && h('p', { class: 'sp__nota' }, 'Più comprati: ' + freq.map((x) => `${nomeVoce(x)} (${x.volte})`).join(', ')));
  }

  /** F13d: voci sempre presenti in ogni nuova lista (latte, caffè…). */
  function sezioneRicorrenti() {
    const ric = leggiSpesa(store).ricorrenti ?? [];
    const aggiungi = () => apriAggiungi({ ricorrente: true });
    return h('section', { class: 'md-card sp__opzioni' },
      h('h2', { class: 'sp__reparto-titolo' }, 'Sempre nella lista'),
      h('p', { class: 'sp__nota' }, 'Queste voci entrano da sole in "Da aggiungere" a ogni nuova lista.'),
      ric.length ? h('ul', { class: 'md-lista' }, ric.map((x) => h('li', { class: 'md-voce sp__voce' },
        h('div', { class: 'md-voce__corpo' }, h('div', { class: 'md-voce__titolo' }, x.testo),
          eProdotto(x) ? h('div', { class: 'md-voce__dettaglio' }, descrizioneProdotto(x, cat().alimenti.get(x.alimentoId))) : null),
        h('button', {
          class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Rimuovi ${x.testo}`,
          onClick: () => { aggiornaSpesa((s) => ({ ...s, ricorrenti: (s.ricorrenti ?? []).filter((y) => y.id !== x.id) })); disegnaCorpo(); },
        }, icona('elimina'))))) : null,
      h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: aggiungi }, icona('aggiungi'), ' Aggiungi voce ricorrente'));
  }

  radice.append(disegnaSchede(), corpo);
  disegnaCorpo();
  // "Annulla" ripristina lo store senza passare da qui: la schermata si ridisegna da sola quando spesa o dispensa cambiano.
  const scollega = ['spesa', 'dispensa'].map((k) => store.ascolta(k, () => { if (radice.isConnected) disegnaCorpo(); }));
  // Link ricevuto: #/spesa/importa/<codice>. Si toglie il codice dall'indirizzo per non reimportare a ogni ricarica.
  if (rotta?.parametri?.[0] === 'importa' && rotta.parametri[1]) {
    const codice = rotta.parametri[1];
    try { history.replaceState(null, '', '#/spesa'); } catch { /* ignora */ }
    leggiTestoPacchetto(codice).then(anteprimaPacchetto).catch((e) => toast(e.message, { tipo: 'errore' }));
  }
  return () => { scollega.forEach((f) => f()); pulsanteAltro.remove(); sottoAperta?.foglio.chiudi(); };
}
