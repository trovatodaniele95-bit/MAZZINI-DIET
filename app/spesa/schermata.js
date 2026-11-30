// Spesa (SPEC §6.4): seleziona i pasti (con gli ospiti di ciascuno), genera la lista per reparto, dispensa, condivisione.
import { generaSpesa, pastiDiGiorniInteri, PERSONE_PREDEFINITE, ordinaReparti, eProdotto, nuovoProdotto, repartiConProdotti, MAX_GRAMMI_PRODOTTO } from './genera.js';
import { dolciDaDate, dolciDellaSelezione, impostaDolce, impostaPersoneDolce, limitaPersone, testoPersone, MAX_PERSONE_DOLCE } from './dolci.js';
import { vistaGiorno, dolciSceglibili, etichettaDolce } from '../oggi/diario.js';
import { MAX_OSPITI, ospitiDi, ospitiMassimi, testoOspiti, totaleOspiti, impostaOspiti, conservaOspiti, selezioneConOspiti } from './ospiti.js';
import { creaPacchetto, validaPacchetto, codifica, leggiTestoPacchetto, linkPacchetto, differenze, applicaPacchetto, cosaSiMangia } from './condivisione.js';
import { vociDaArchiviare, leggiImporto, archiviaSpesa, totaliPerMese, vociFrequenti, selezioneDaSpesa } from './storico.js';
import { intervalloScarico, consumiDaDiario, scaricaDispensa, vociPerDispensa, sommaInDispensa } from './dispensa.js';
import { testoWhatsApp, linkWhatsApp, descrizioneVoce, descrizioneProdotto } from './testo.js';
import { GIORNI, NOMI_GIORNI, formattaData, giornoSettimana } from '../nucleo/date.js';
import { opzioniVista } from '../oggi/opzioni.js';
import { kcalMantenimento } from '../salute/mantenimento.js';
import { iconaCasa, iconaAltro } from './icone.js';
import { SCORCIATOIE, dateScorciatoia, tipoPrevisto, selezioneDaDate, pastiDaSettimana } from './selezione.js';
import { formattaNumero, formattaQuantita } from '../nucleo/numeri.js';

export const titolo = 'Spesa';

const SELEZIONE_PREDEFINITA = {
  pasti: [], tipi: {}, persone: ['daniele'], includiFissi: true, dolci: [],
};
const SPESA_PREDEFINITA = { selezione: SELEZIONE_PREDEFINITA, spuntati: [], vociManuali: [], ricorrenti: [], ultimoScarico: null };

const leggiPersone = (store) => {
  const p = store.leggi('persone', PERSONE_PREDEFINITE);
  return Array.isArray(p) && p.length ? p : PERSONE_PREDEFINITE;
};
/** La spesa salvata; una selezione ancora con le "persone scelte" (dati non migrati) diventa subito ospiti per pasto. */
const leggiSpesa = (store) => {
  const s = store.leggi('spesa', SPESA_PREDEFINITA);
  const grezza = { ...SELEZIONE_PREDEFINITA, ...(s?.selezione ?? {}) };
  const conOspiti = Array.isArray(grezza.persone) && grezza.persone.length <= 1 ? grezza : selezioneConOspiti(grezza, leggiPersone(store));
  // Una selezione vecchia con un solo dolce per tutti i giorni (includiDolce, dolceId) diventa un dolce per ciascun giorno scelto.
  const { includiDolce, dolceId, ...resto } = conOspiti;
  void includiDolce; void dolceId;
  const selezione = { ...resto, dolci: dolciDellaSelezione(conOspiti) };
  return { ...SPESA_PREDEFINITA, ...s, selezione };
};
const leggiDispensa = (store) => {
  const d = store.leggi('dispensa', []);
  return Array.isArray(d) ? d : [];
};

export async function monta(contenitore, ctx, rotta = { parametri: [] }) {
  ctx.caricaStile(new URL('./spesa.css', import.meta.url));
  const { ui } = ctx;
  const { h, icona, toast, conferma, segmentato, campoGrammi, apriFoglio, selettoreAlimento, vuoto, interruttore } = ui;
  const { store } = ctx;
  const cat = () => ctx.catalogo;

  let scheda = leggiSpesa(store).selezione.pasti.length || leggiSpesa(store).selezione.dolci.length ? 'lista' : 'seleziona';
  const radice = h('div', { class: 'sp' });
  const corpo = h('div', { class: 'sp__corpo' });
  contenitore.append(radice);

  /* ---------- Salvataggi ---------- */
  const aggiornaSpesa = (fn) => store.scrivi('spesa', fn(leggiSpesa(store)));
  const aggiornaSel = (fn) => aggiornaSpesa((s) => ({ ...s, selezione: fn({ ...s.selezione }) }));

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
      voce('Ospiti su più pasti', 'Aggiungi persone a una serie di pasti', () => { f.chiudi(); apriOspitiMultipli(); }),
      voce('Condivisione e storico', 'Invia la settimana, spese passate, voci ricorrenti', () => { f.chiudi(); apriSotto('Condivisione e storico', schedaAltro); })));
    const f = apriFoglio({ titolo: 'Spesa', contenuto: menu, fine: 'Chiudi' });
  }
  const pulsanteAltro = h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', id: 'sp-altro', 'aria-label': 'Altro: ospiti, condivisione e storico', onClick: apriMenuAltro }, iconaAltro());
  document.getElementById('md-header-azioni')?.prepend(pulsanteAltro);
  /** Passa a un'altra scheda aggiornando anche il controllo segmentato. */
  function vaiA(nuova) {
    sottoAperta?.foglio.chiudi();
    scheda = nuova;
    radice.replaceChildren(disegnaSchede(), corpo);
    disegnaCorpo(true);
  }

  /* ---------- Seleziona ---------- */
  const trovaRiga = (g) => cat().menu?.giorni?.find((x) => x.giorno === g);
  const ricettaDi = (g, pasto, opz) => trovaRiga(g)?.[pasto]?.[opz];
  const opzioniPasto = (g, pasto) => (trovaRiga(g)?.[pasto] ?? []).length;

  function schedaSeleziona() {
    const spesa = leggiSpesa(store);
    const sel = spesa.selezione;
    if (!cat().menu?.giorni?.length) return vuoto({ icona: 'info', testo: 'Il menù non è disponibile.' });
    const scelto = (g, pasto) => sel.pasti.find((p) => p.giorno === g && p.pasto === pasto);

    const impostaPasto = (g, pasto, ricettaId) => aggiornaSel((s) => {
      const altri = s.pasti.filter((p) => !(p.giorno === g && p.pasto === pasto));
      const attuale = s.pasti.find((p) => p.giorno === g && p.pasto === pasto);
      s.pasti = ricettaId && attuale?.ricettaId !== ricettaId ? [...altri, { giorno: g, pasto, ricettaId, ...(ospitiDi(attuale) ? { ospiti: ospitiDi(attuale) } : {}) }] : altri;
      return s;
    });

    /** Ospiti di un pasto scelto: "Aggiungi persona", poi − N ospiti + (0–12). Ogni ospite mangia una porzione come la tua. */
    const rigaOspiti = (g, pasto, i, scelta) => h('div', { class: 'sp__ospiti-riga' },
      controlloOspiti({
        n: ospitiDi(scelta), focus: `ospiti-${g}-${pasto}`, nome: `${pasto} di ${NOMI_GIORNI[i].toLowerCase()}`,
        onCambio: (n) => { aggiornaSel((x) => ({ ...x, pasti: impostaOspiti(x.pasti, [{ giorno: g, pasto }], n) })); disegnaCorpo(); },
      }));

    /** Dolce del giorno: interruttore, scelta tra tutti i dolci con le kcal e quante persone lo mangiano (1 = solo tu). */
    const dolceDi = (g) => sel.dolci.find((d) => d.giorno === g);
    // Dolce di una data: diario > piano della settimana > predefinito; null = "Nessun dolce" quel giorno.
    const dolceDellaData = (iso) => vistaGiorno(cat(), store.leggi('diario', {}), iso, opzioniVista(store, iso)).scelte.dolce ?? null;
    const dolcePrevisto = (g) => {
      const iso = dateScorciatoia(ctx.oggiISO(), 'settimana').find((d) => giornoSettimana(d) === g);
      return (iso ? dolceDellaData(iso) : null) ?? (cat().piano.dolci.find((d) => d.predefinito) ?? cat().piano.dolci[0])?.id ?? null;
    };
    const rigaDolce = (g, i) => {
      const d = dolceDi(g);
      const nome = NOMI_GIORNI[i].toLowerCase();
      const interruttore = h('button', {
        class: 'md-chip sp__dolce-chip' + (d ? ' md-chip--attivo' : ''), type: 'button', 'aria-pressed': String(!!d), 'aria-label': `Dolce di ${nome}`,
        onClick: () => { aggiornaSel((s) => ({ ...s, dolci: impostaDolce(dolciDellaSelezione(s), g, d ? null : dolcePrevisto(g)) })); disegnaCorpo(); },
      }, 'Dolce');
      if (!d) return h('div', { class: 'sp__dolce-riga' }, interruttore);
      const scelta = h('select', {
        class: 'md-campo sp__dolce', 'aria-label': `Dolce di ${nome}`,
        onChange: (e) => { aggiornaSel((s) => ({ ...s, dolci: impostaDolce(dolciDellaSelezione(s), g, e.target.value) })); disegnaCorpo(); },
      }, dolciSceglibili(cat()).map((x) => h('option', { value: x.id, selected: x.id === d.dolceId }, etichettaDolce(x))));
      const cambiaPersone = (n) => { aggiornaSel((s) => ({ ...s, dolci: impostaPersoneDolce(dolciDellaSelezione(s), g, n) })); disegnaCorpo(); };
      return h('div', { class: 'sp__dolce-riga' }, interruttore, scelta,
        h('div', { class: 'sp__ospiti sp__dolce-persone', role: 'group', 'aria-label': `Persone per il dolce di ${nome}` },
          h('button', { class: 'md-btn md-btn--secondario md-btn--icona', type: 'button', 'aria-label': 'Una persona in meno', disabled: d.persone <= 1, onClick: () => cambiaPersone(d.persone - 1) }, '−'),
          h('span', { class: 'sp__ospiti-valore', 'aria-live': 'polite' }, testoPersone(d.persone)),
          h('button', { class: 'md-btn md-btn--secondario md-btn--icona', type: 'button', 'aria-label': 'Una persona in più', disabled: d.persone >= MAX_PERSONE_DOLCE, onClick: () => cambiaPersone(d.persone + 1) }, '+')));
    };

    const righe = GIORNI.map((g, i) => {
      const pr = scelto(g, 'pranzo');
      const ce = scelto(g, 'cena');
      const intero = !!pr && !!ce;
      const bottoniAB = (pasto) => [0, 1].filter((o) => o < opzioniPasto(g, pasto)).map((o) => {
        const attivo = scelto(g, pasto)?.ricettaId === ricettaDi(g, pasto, o);
        return h('button', {
          class: 'md-chip sp__ab' + (attivo ? ' md-chip--attivo' : ''), type: 'button', 'aria-pressed': String(attivo),
          'aria-label': `${NOMI_GIORNI[i]}, ${pasto}, opzione ${o ? 'B' : 'A'}`,
          onClick: () => { impostaPasto(g, pasto, ricettaDi(g, pasto, o)); disegnaCorpo(); },
        }, o ? 'B' : 'A');
      });
      return h('div', { class: 'md-card sp__giorno' },
        h('div', { class: 'sp__giorno-testa' },
          h('strong', {}, NOMI_GIORNI[i]),
          segmentato({
            opzioni: [{ valore: 'OFF', etichetta: 'OFF' }, { valore: 'ON', etichetta: 'ON' }],
            valore: sel.tipi[g] ?? 'OFF', etichetta: `Tipo di giorno, ${NOMI_GIORNI[i]}`,
            onCambio: (v) => aggiornaSel((s) => ({ ...s, tipi: { ...s.tipi, [g]: v } })),
          }),
          h('button', {
            class: 'md-chip' + (intero ? ' md-chip--attivo' : ''), type: 'button', 'aria-pressed': String(intero),
            onClick: () => {
              aggiornaSel((s) => {
                const resto = s.pasti.filter((p) => p.giorno !== g);
                s.pasti = intero ? resto : [...resto, ...conservaOspiti(pastiDiGiorniInteri(cat(), [g], 0), s.pasti)];
                return s;
              });
              disegnaCorpo();
            },
          }, 'Giorno intero')),
        h('div', { class: 'sp__pasti' },
          h('span', { class: 'sp__etichetta' }, 'Pranzo'), h('div', { class: 'sp__ab-gruppo' }, bottoniAB('pranzo')),
          pr && rigaOspiti(g, 'pranzo', i, pr),
          h('span', { class: 'sp__etichetta' }, 'Cena'), h('div', { class: 'sp__ab-gruppo' }, bottoniAB('cena')),
          ce && rigaOspiti(g, 'cena', i, ce)),
        rigaDolce(g, i),
        (pr || ce) && h('p', { class: 'sp__nomi' },
          [pr, ce].filter(Boolean).map((p) => cat().ricette.get(p.ricettaId)?.nome ?? p.ricettaId).join(' · ')));
    });

    const principale = leggiPersone(store).find((p) => p.principale);
    const check = (testo, attivo, onCambio, extra) => h('div', { class: 'sp__check' },
      h('span', { class: 'sp__check-etichetta' }, testo, extra), ui.interruttore({ acceso: attivo, etichetta: testo, onCambio }));
    const datiGiorni = () => ({
      diario: store.leggi('diario', {}), pianoSettimana: store.leggi('pianoSettimana', {}), giorniOnAbituali: store.leggi('giorniOnAbituali', null),
    });
    const applicaScorciatoia = (date, opzione = 0) => {
      const dati = datiGiorni();
      const { pasti, tipi } = selezioneDaDate(cat(), date, (d) => tipoPrevisto(d, dati), opzione);
      const dolci = dolciDaDate(date, pasti.map((p) => p.giorno), dolceDellaData);
      aggiornaSel((s) => ({ ...s, pasti: conservaOspiti(pasti, s.pasti), tipi: { ...s.tipi, ...tipi }, dolci }));
      disegnaCorpo();
    };
    const dallaSettimana = pastiDaSettimana({ catalogo: cat(), pianoSettimana: store.leggi('pianoSettimana', {}), giorniOnAbituali: store.leggi('giorniOnAbituali', null), date: dateScorciatoia(ctx.oggiISO(), 'settimana') });
    const scorciatoie = h('div', { class: 'sp__scorciatoie', role: 'group', 'aria-label': 'Scelta rapida dei giorni' },
      SCORCIATOIE.map((c) => h('button', {
        class: 'md-chip sp__scorc', type: 'button', onClick: () => applicaScorciatoia(dateScorciatoia(ctx.oggiISO(), c.id)),
      }, c.etichetta)),
      dallaSettimana && h('button', {
        class: 'md-chip sp__scorc', type: 'button',
        onClick: () => {
          const dolci = dolciDaDate(dateScorciatoia(ctx.oggiISO(), 'settimana'), dallaSettimana.pasti.map((p) => p.giorno), dolceDellaData);
          aggiornaSel((s) => ({ ...s, pasti: conservaOspiti(dallaSettimana.pasti, s.pasti), tipi: { ...s.tipi, ...dallaSettimana.tipi }, dolci })); disegnaCorpo();
        },
      }, 'Dalla settimana'),
      sel.pasti.length > 0 && h('button', { class: 'md-chip sp__scorc', type: 'button', onClick: apriOspitiMultipli }, 'Ospiti su più pasti'),
      (sel.pasti.length > 0 || sel.dolci.length > 0) && h('button', {
        class: 'md-chip sp__scorc sp__scorc--azzera', type: 'button',
        onClick: () => { aggiornaSel((s) => ({ ...s, pasti: [], dolci: [] })); disegnaCorpo(); },
      }, 'Azzera'));

    const giorniScelti = new Set([...sel.pasti.map((p) => p.giorno), ...sel.dolci.map((d) => d.giorno)]).size;
    const conOspiti = totaleOspiti(sel.pasti) > 0;
    const etichettaGenera = giorniScelti
      ? `Genera lista (${giorniScelti} ${giorniScelti === 1 ? 'giorno' : 'giorni'}${conOspiti ? ', con ospiti' : ''})`
      : 'Genera lista';

    return h('div', { class: 'sp__sezione' },
      h('h2', { class: 'sp__reparto-titolo' }, 'Giorni e pasti'),
      scorciatoie,
      ...righe,
      h('h2', { class: 'sp__reparto-titolo' }, 'Opzioni della lista'),
      h('div', { class: 'md-card sp__opzioni' },
        check(`Pasti fissi di ${principale?.nome ?? 'chi segue il piano'} (colazione, shake, caffè)`, sel.includiFissi,
          (v) => aggiornaSel((s) => ({ ...s, includiFissi: v })))),
      h('div', { class: 'md-vetro sp__barra-fissa' },
        h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: genera }, etichettaGenera)));
  }

  /** Mantenimento per giorno della settimana (lun…dom) nei prossimi 7 giorni: entra nelle porzioni come in Oggi (W2). */
  function kcalExtraSettimana() {
    const mant = store.leggi('mantenimento', null);
    const out = {};
    for (const d of dateScorciatoia(ctx.oggiISO(), 'settimana')) out[giornoSettimana(d)] = kcalMantenimento(mant, d);
    return out;
  }

  function richiestaCorrente() {
    const sel = leggiSpesa(store).selezione;
    // Chi mangia è sempre la persona principale; gli altri sono gli ospiti di ogni pasto (`ospiti` in `sel.pasti`).
    const tutte = leggiPersone(store);
    const persone = [tutte.find((p) => p.principale) ?? tutte[0]];
    return {
      pasti: sel.pasti.filter((p) => cat().ricette.has(p.ricettaId)), tipi: sel.tipi, persone,
      includiFissi: sel.includiFissi, dolci: sel.dolci.filter((d) => cat().piano.dolci.some((x) => x.id === d.dolceId)),
      dispensa: leggiDispensa(store), ordineReparti: store.leggi('impostazioni', {})?.ordineReparti ?? null,
      aggiustamentoKcal: Number(store.leggi('impostazioni', {})?.aggiustamentoKcal) || 0,
      kcalExtra: kcalExtraSettimana(),
      cenaON: store.leggi('impostazioni', {})?.cenaON === 'scalata' ? 'scalata' : 'piano',
    };
  }

  function genera() {
    const r = richiestaCorrente();
    if (!r.pasti.length && !r.dolci.length) { toast('Scegli almeno un pasto o un dolce.', { tipo: 'attenzione' }); return; }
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
    const giorni = GIORNI.filter((g) => r.pasti.some((p) => p.giorno === g) || r.dolci.some((d) => d.giorno === g));
    const nomi = giorni.map((g) => g.charAt(0).toUpperCase() + g.slice(1)).join(', ');
    const n = totaleOspiti(r.pasti);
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
      h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: ordineCorsie }, icona('filtro'), ' Ordine corsie'));

    let lista = null;
    if (r.pasti.length || r.dolci.length) {
      try { lista = generaSpesa(cat(), r); } catch (e) { console.error(e); }
    }
    if ((!lista || !lista.totaleVoci) && !manuali.length) {
      return h('div', { class: 'sp__sezione' },
        vuoto({ icona: 'spesa', testo: 'Nessuna lista. Scegli i pasti e genera la lista, oppure aggiungi un prodotto.', azione: { etichetta: 'Vai a Seleziona', onClick: () => vaiA('seleziona') } }),
        azioni);
    }
    // Prodotti del database: stanno nel reparto del loro alimento, insieme alle voci della lista; le voci di solo testo in "Da aggiungere".
    const { reparti, testi } = repartiConProdotti(lista, manuali, cat(), ordineReparti);
    const chiudiSpesa = h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: () => chiudiLaSpesa(lista, r) }, 'Chiudi spesa');
    const daComprare = [...reparti.flatMap((x) => x.voci).filter((v) => !v.inDispensa).map((v) => v.alimentoId), ...reparti.flatMap((x) => x.prodotti.map((m) => m.id))];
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
          ...rep.voci.filter((v) => !v.inDispensa && !spuntati.has(v.alimentoId)).map((v) => ({ v })),
          ...rep.prodotti.filter((m) => !spuntati.has(m.id)).map((m) => ({ m })),
          ...rep.voci.filter((v) => !v.inDispensa && spuntati.has(v.alimentoId)).map((v) => ({ v })),
          ...rep.prodotti.filter((m) => spuntati.has(m.id)).map((m) => ({ m })),
          ...rep.voci.filter((v) => v.inDispensa).map((v) => ({ v }))];
        return h('section', { class: 'sp__reparto' },
          h('h2', { class: 'sp__reparto-titolo' }, rep.nome),
          h('ul', { class: 'md-lista' }, righe.map(({ v, m }) => (m ? rigaProdotto(m) : v.inDispensa
            ? riga(v.alimentoId, v.nome, 'già in dispensa', { dispensa: true })
            : riga(v.alimentoId, v.nome, dettaglioVoce(v))))));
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
    const righe = vociPerDispensa(lista, spesa.vociManuali, spesa.spuntati, cat());
    const campo = h('input', { class: 'md-campo', type: 'text', inputmode: 'decimal', placeholder: 'Totale dello scontrino (facoltativo)', 'aria-label': 'Totale in euro' });
    const conferma = () => {
      f.chiudi();
      const totale = leggiImporto(campo.value);
      const { dispensa: nuova, aggiunti } = sommaInDispensa(leggiDispensa(store), righe);
      ctx.annullabile(['storicoSpese', 'spesa', 'dispensa'], () => {
        store.scrivi('storicoSpese', archiviaSpesa(store.leggi('storicoSpese', []), { data: ctx.oggiISO(), voci, totale, selezione: spesa.selezione }));
        if (aggiunti.length) store.scrivi('dispensa', nuova);
        aggiornaSpesa((x) => ({ ...x, spuntati: [], vociManuali: [], selezione: { ...x.selezione, pasti: [], dolci: [] } }));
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
        h('p', { class: 'sp__nota' }, `${titoloLista(r) || 'Voci aggiunte a mano'}: ${fatte} voci su ${voci.length} acquistate. La lista viene archiviata e svuotata.`),
        righe.length
          ? h('section', { class: 'sp__reparto' }, h('h2', { class: 'sp__reparto-titolo' }, 'Metti in dispensa'),
            h('p', { class: 'sp__nota' }, 'Le voci che hai spuntato: i grammi si sommano a quelli già in dispensa. Togli quelle che non vuoi.'),
            h('ul', { class: 'md-lista' }, righeDispensa))
          : h('p', { class: 'sp__nota' }, 'Nessuna voce spuntata con un alimento: la dispensa resta com\'è.'),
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

  /* ---------- Ospiti ---------- */
  /**
   * Controllo degli ospiti di un pasto: "Aggiungi persona" a 0, poi − N ospiti + (0–12). Pulsanti da 44 px.
   * `soloContatore`: sempre il contatore (anche a 0), per il foglio degli ospiti su più pasti.
   */
  function controlloOspiti({ n, onCambio, focus, nome, soloContatore = false }) {
    const cambia = (d) => onCambio(Math.min(MAX_OSPITI, Math.max(0, n + d)));
    if (n === 0 && !soloContatore) {
      return h('button', {
        class: 'md-btn md-btn--secondario sp__ospiti-aggiungi', type: 'button', 'data-focus': focus,
        'aria-label': `Aggiungi persona, ${nome}`, onClick: () => cambia(1),
      }, icona('aggiungi'), ' Aggiungi persona');
    }
    return h('div', { class: 'sp__ospiti', role: 'group', 'aria-label': `Ospiti, ${nome}` },
      h('button', { class: 'md-btn md-btn--secondario md-btn--icona', type: 'button', 'data-focus': focus + '-meno', 'aria-label': 'Togli un ospite', disabled: n <= 0, onClick: () => cambia(-1) }, '−'),
      h('span', { class: 'sp__ospiti-valore', 'aria-live': 'polite' }, testoOspiti(n)),
      h('button', { class: 'md-btn md-btn--secondario md-btn--icona', type: 'button', 'data-focus': focus, 'aria-label': 'Aggiungi un ospite', disabled: n >= MAX_OSPITI, onClick: () => cambia(1) }, '+'));
  }

  /** Foglio "Ospiti su più pasti": caselle sui pasti scelti, un contatore, "Applica" (il numero sostituisce quello di ciascun pasto). */
  function apriOspitiMultipli() {
    const pasti = leggiSpesa(store).selezione.pasti;
    const chiave = (p) => `${p.giorno}-${p.pasto}`;
    const ordinati = GIORNI.flatMap((g) => ['pranzo', 'cena'].map((pasto) => pasti.find((p) => p.giorno === g && p.pasto === pasto)).filter(Boolean));
    if (!ordinati.length) { toast('Scegli prima i pasti: gli ospiti si aggiungono ai pasti scelti.', { tipo: 'info' }); return; }
    const scelti = new Set();
    let n = Math.max(1, ospitiMassimi(ordinati));
    let toccato = false;
    const contatore = h('div', { class: 'sp__ospiti-multi' });
    const disegnaContatore = (conFocus = false) => {
      contatore.replaceChildren(controlloOspiti({
        n, soloContatore: true, focus: 'ospiti-multi', nome: 'pasti spuntati',
        onCambio: (x) => { n = x; toccato = true; disegnaContatore(true); },
      }));
      if (conFocus) contatore.querySelector('[data-focus="ospiti-multi"]')?.focus();
    };
    disegnaContatore();
    const stato = h('p', { class: 'sp__nota', 'aria-live': 'polite' });
    const tutti = h('input', { type: 'checkbox', 'aria-label': 'Tutti i pasti' });
    const aggiornaStato = () => {
      stato.textContent = scelti.size ? `${scelti.size} ${scelti.size === 1 ? 'pasto spuntato' : 'pasti spuntati'}` : 'Spunta i pasti a cui aggiungere gli ospiti.';
    };
    aggiornaStato();
    const caselle = ordinati.map((p) => {
      const input = h('input', {
        type: 'checkbox',
        onChange: (e) => {
          toccato = true;
          if (e.target.checked) scelti.add(chiave(p)); else scelti.delete(chiave(p));
          tutti.checked = scelti.size === ordinati.length;
          aggiornaStato();
        },
      });
      const attuali = ospitiDi(p);
      return h('label', { class: 'sp__check sp__check--pasto' }, input,
        h('span', { class: 'sp__check-testo' },
          h('strong', {}, `${NOMI_GIORNI[GIORNI.indexOf(p.giorno)]} · ${p.pasto === 'pranzo' ? 'pranzo' : 'cena'}`),
          h('span', { class: 'sp__nota' }, (cat().ricette.get(p.ricettaId)?.nome ?? p.ricettaId) + (attuali ? ` · ora ${testoOspiti(attuali)}` : ''))));
    });
    tutti.addEventListener('change', () => {
      toccato = true;
      scelti.clear();
      if (tutti.checked) for (const p of ordinati) scelti.add(chiave(p));
      for (const [i, c] of caselle.entries()) c.querySelector('input').checked = scelti.has(chiave(ordinati[i]));
      aggiornaStato();
    });
    const applica = ({ chiudi }) => {
      if (!scelti.size) { toast('Spunta almeno un pasto.', { tipo: 'attenzione' }); return; }
      const chiavi = ordinati.filter((p) => scelti.has(chiave(p))).map((p) => ({ giorno: p.giorno, pasto: p.pasto }));
      aggiornaSel((x) => ({ ...x, pasti: impostaOspiti(x.pasti, chiavi, n) }));
      chiudi();
      disegnaCorpo();
      const su = `${chiavi.length} ${chiavi.length === 1 ? 'pasto' : 'pasti'}`;
      toast(n > 0 ? `${testoOspiti(n)} su ${su}` : `Ospiti tolti da ${su}`, { tipo: 'ok' });
    };
    apriFoglio({
      titolo: 'Ospiti su più pasti',
      azione: { etichetta: 'Applica', onClick: applica },
      daSalvare: () => toccato,
      contenuto: h('div', { class: 'sp__foglio' },
        h('p', { class: 'sp__nota' }, 'Ogni ospite mangia una porzione come la tua. Il numero scelto sostituisce quello già presente sui pasti spuntati (0 li toglie).'),
        contatore, stato,
        h('label', { class: 'sp__check' }, tutti, h('span', {}, 'Tutti i pasti')),
        h('div', { class: 'sp__pasti-elenco' }, caselle)),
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
    if (!p.selezione.pasti.length && !p.vociManuali.length && !Object.keys(p.pianoSettimana).length) {
      toast('Scegli prima i pasti della settimana.', { tipo: 'attenzione' }); return;
    }
    try {
      if (comeFile) {
        const file = new File([JSON.stringify(p)], 'settimana-mazzini.json', { type: 'application/json' });
        if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Settimana Mazzini Diet' }); return; }
        const url = URL.createObjectURL(file);
        const a = h('a', { href: url, download: 'settimana-mazzini.json' });
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
        return;
      }
      const link = linkPacchetto(location.origin + location.pathname, await codifica(p));
      const testo = `La settimana di Mazzini Diet: apri il link dall'app per importarla.\n${link}`;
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
            }, 'Settimana importata');
            vaiA(pacchetto.selezione.pasti.length ? 'lista' : 'altro');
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
      ctx.annullabile(['spesa'], () => aggiornaSpesa((x) => ({ ...x, spuntati: [], selezione: { ...SELEZIONE_PREDEFINITA, ...sel } })), 'Selezione ripresa dalla spesa del ' + formattaData(voce.data, 'giorno-mese'));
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
          h('div', { class: 'md-voce__dettaglio' }, `${v.voci.filter((x) => x.acquistato).length} voci acquistate${Number.isFinite(v.totale) ? ' · ' + euro(v.totale) : ''}`)),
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
