// Spesa (SPEC §6.4): seleziona i pasti, genera la lista per reparto, dispensa, persone, condivisione.
import { generaSpesa, pastiDiGiorniInteri, PERSONE_PREDEFINITE, fattorePersona, ordinaReparti } from './genera.js';
import { creaPacchetto, validaPacchetto, codifica, leggiTestoPacchetto, linkPacchetto, differenze, applicaPacchetto, cosaSiMangia } from './condivisione.js';
import { vociDaArchiviare, leggiImporto, archiviaSpesa, totaliPerMese, vociFrequenti, selezioneDaSpesa } from './storico.js';
import { intervalloScarico, consumiDaDiario, scaricaDispensa } from './dispensa.js';
import { testoWhatsApp, linkWhatsApp, descrizioneVoce } from './testo.js';
import { GIORNI, NOMI_GIORNI, formattaData, giornoSettimana } from '../nucleo/date.js';
import { opzioniVista } from '../oggi/opzioni.js';
import { kcalMantenimento } from '../salute/mantenimento.js';
import { iconaCasa, iconaAltro } from './icone.js';
import { SCORCIATOIE, dateScorciatoia, tipoPrevisto, selezioneDaDate, pastiDaSettimana } from './selezione.js';
import { formattaNumero, formattaQuantita } from '../nucleo/numeri.js';

export const titolo = 'Spesa';

const SELEZIONE_PREDEFINITA = {
  pasti: [], tipi: {}, persone: ['daniele', 'papa'], includiFissi: true, includiDolce: false, dolceId: 'crema-proteica',
};
const SPESA_PREDEFINITA = { selezione: SELEZIONE_PREDEFINITA, spuntati: [], vociManuali: [], ricorrenti: [], ultimoScarico: null };

const leggiSpesa = (store) => {
  const s = store.leggi('spesa', SPESA_PREDEFINITA);
  return { ...SPESA_PREDEFINITA, ...s, selezione: { ...SELEZIONE_PREDEFINITA, ...(s?.selezione ?? {}) } };
};
const leggiPersone = (store) => {
  const p = store.leggi('persone', PERSONE_PREDEFINITE);
  return Array.isArray(p) && p.length ? p : PERSONE_PREDEFINITE;
};
const leggiDispensa = (store) => {
  const d = store.leggi('dispensa', []);
  return Array.isArray(d) ? d : [];
};

export async function monta(contenitore, ctx, rotta = { parametri: [] }) {
  ctx.caricaStile(new URL('./spesa.css', import.meta.url));
  const { ui } = ctx;
  const { h, icona, toast, conferma, segmentato, campoGrammi, apriFoglio, selettoreAlimento, vuoto } = ui;
  const { store } = ctx;
  const cat = () => ctx.catalogo;

  let scheda = leggiSpesa(store).selezione.pasti.length ? 'lista' : 'seleziona';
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
    sottoAperta?.ridisegna(); // il foglio "Persone" / "Altro" aperto riflette subito le modifiche
  }
  /* "Persone" e "Altro" non sono sezioni di navigazione (A14): si aprono in un foglio dal pulsante "Altro" dell'intestazione. */
  let sottoAperta = null;
  function apriSotto(titolo, costruisci) {
    const contenuto = h('div', { class: 'sp__sotto' });
    const ridisegna = () => ui.rinfresca(contenuto, () => contenuto.replaceChildren(costruisci()));
    contenuto.replaceChildren(costruisci());
    const foglio = apriFoglio({ titolo, contenuto, fine: true, alChiudere: () => { if (sottoAperta?.foglio === foglio) sottoAperta = null; } });
    sottoAperta = { foglio, ridisegna };
  }
  function apriMenuAltro() {
    const voce = (titolo, dettaglio, onClick) => h('button', { class: 'md-btn md-btn--secondario md-btn--blocco sp__menu-voce', type: 'button', onClick }, h('span', { class: 'sp__menu-titolo' }, titolo), h('span', { class: 'sp__menu-dettaglio' }, dettaglio));
    const menu = h('div', { class: 'sp__foglio' },
      voce('Persone', 'Chi mangia e quanto', () => { f.chiudi(); apriSotto('Persone', schedaPersone); }),
      voce('Condivisione e storico', 'Invia la settimana, spese passate, voci ricorrenti', () => { f.chiudi(); apriSotto('Condivisione e storico', schedaAltro); }));
    const f = apriFoglio({ titolo: 'Spesa', contenuto: menu, fine: 'Chiudi' });
  }
  const pulsanteAltro = h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', id: 'sp-altro', 'aria-label': 'Altro: persone, condivisione e storico', onClick: apriMenuAltro }, iconaAltro());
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
    const persone = leggiPersone(store);
    if (!cat().menu?.giorni?.length) return vuoto({ icona: 'info', testo: 'Il menù non è disponibile.' });
    const scelto = (g, pasto) => sel.pasti.find((p) => p.giorno === g && p.pasto === pasto);

    const impostaPasto = (g, pasto, ricettaId) => aggiornaSel((s) => {
      const altri = s.pasti.filter((p) => !(p.giorno === g && p.pasto === pasto));
      const attuale = s.pasti.find((p) => p.giorno === g && p.pasto === pasto);
      s.pasti = ricettaId && attuale?.ricettaId !== ricettaId ? [...altri, { giorno: g, pasto, ricettaId }] : altri;
      return s;
    });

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
                s.pasti = intero ? resto : [...resto, ...pastiDiGiorniInteri(cat(), [g], 0)];
                return s;
              });
              disegnaCorpo();
            },
          }, 'Giorno intero')),
        h('div', { class: 'sp__pasti' },
          h('span', { class: 'sp__etichetta' }, 'Pranzo'), h('div', { class: 'sp__ab-gruppo' }, bottoniAB('pranzo')),
          h('span', { class: 'sp__etichetta' }, 'Cena'), h('div', { class: 'sp__ab-gruppo' }, bottoniAB('cena'))),
        (pr || ce) && h('p', { class: 'sp__nomi' },
          [pr, ce].filter(Boolean).map((p) => cat().ricette.get(p.ricettaId)?.nome ?? p.ricettaId).join(' · ')));
    });

    const principale = persone.find((p) => p.principale);
    const check = (testo, attivo, onCambio, extra) => h('label', { class: 'sp__check' },
      h('input', { type: 'checkbox', checked: attivo, onChange: (e) => onCambio(e.target.checked) }), h('span', {}, testo), extra);
    const dolci = cat().piano?.dolci ?? [];
    const selDolce = h('select', {
      class: 'md-campo sp__dolce', 'aria-label': 'Dolce', disabled: !sel.includiDolce,
      onChange: (e) => aggiornaSel((s) => ({ ...s, dolceId: e.target.value })),
    }, dolci.map((d) => h('option', { value: d.id, selected: d.id === sel.dolceId }, d.nome)));

    const datiGiorni = () => ({
      diario: store.leggi('diario', {}), pianoSettimana: store.leggi('pianoSettimana', {}), giorniOnAbituali: store.leggi('giorniOnAbituali', null),
    });
    const applicaScorciatoia = (date, opzione = 0) => {
      const dati = datiGiorni();
      const { pasti, tipi } = selezioneDaDate(cat(), date, (d) => tipoPrevisto(d, dati), opzione);
      aggiornaSel((s) => ({ ...s, pasti, tipi: { ...s.tipi, ...tipi } }));
      disegnaCorpo();
    };
    const dallaSettimana = pastiDaSettimana({ catalogo: cat(), pianoSettimana: store.leggi('pianoSettimana', {}), giorniOnAbituali: store.leggi('giorniOnAbituali', null), date: dateScorciatoia(ctx.oggiISO(), 'settimana') });
    const scorciatoie = h('div', { class: 'sp__scorciatoie', role: 'group', 'aria-label': 'Scelta rapida dei giorni' },
      SCORCIATOIE.map((c) => h('button', {
        class: 'md-chip sp__scorc', type: 'button', onClick: () => applicaScorciatoia(dateScorciatoia(ctx.oggiISO(), c.id)),
      }, c.etichetta)),
      dallaSettimana && h('button', {
        class: 'md-chip sp__scorc', type: 'button',
        onClick: () => { aggiornaSel((s) => ({ ...s, pasti: dallaSettimana.pasti, tipi: { ...s.tipi, ...dallaSettimana.tipi } })); disegnaCorpo(); },
      }, 'Dalla settimana'),
      sel.pasti.length > 0 && h('button', {
        class: 'md-chip sp__scorc sp__scorc--azzera', type: 'button',
        onClick: () => { aggiornaSel((s) => ({ ...s, pasti: [] })); disegnaCorpo(); },
      }, 'Azzera'));

    const giorniScelti = new Set(sel.pasti.map((p) => p.giorno)).size;
    const attive = persone.filter((p) => sel.persone.includes(p.id));
    const etichettaGenera = giorniScelti
      ? `Genera lista (${giorniScelti} ${giorniScelti === 1 ? 'giorno' : 'giorni'}, ${attive.length} ${attive.length === 1 ? 'persona' : 'persone'})`
      : 'Genera lista';

    return h('div', { class: 'sp__sezione' },
      h('h2', { class: 'sp__reparto-titolo' }, 'Giorni e pasti'),
      scorciatoie,
      ...righe,
      h('h2', { class: 'sp__reparto-titolo' }, 'Opzioni della lista'),
      h('div', { class: 'md-card sp__opzioni' },
        check(`Pasti fissi di ${principale?.nome ?? 'chi segue il piano'} (colazione, shake, caffè)`, sel.includiFissi,
          (v) => aggiornaSel((s) => ({ ...s, includiFissi: v }))),
        h('div', { class: 'sp__riga' },
          check('Dolce', sel.includiDolce, (v) => { aggiornaSel((s) => ({ ...s, includiDolce: v })); selDolce.disabled = !v; }),
          selDolce),
        h('div', { class: 'sp__persone' },
          h('span', { class: 'sp__etichetta' }, 'Persone'),
          persone.map((p) => check(p.nome, sel.persone.includes(p.id), (v) => aggiornaSel((s) => ({
            ...s, persone: v ? [...new Set([...s.persone, p.id])] : s.persone.filter((x) => x !== p.id),
          })))))),
      h('div', { class: 'sp__barra-fissa' },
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
    const persone = leggiPersone(store).filter((p) => sel.persone.includes(p.id));
    return {
      pasti: sel.pasti.filter((p) => cat().ricette.has(p.ricettaId)), tipi: sel.tipi, persone,
      includiFissi: sel.includiFissi, includiDolce: sel.includiDolce, dolceId: sel.dolceId,
      dispensa: leggiDispensa(store), ordineReparti: store.leggi('impostazioni', {})?.ordineReparti ?? null,
      aggiustamentoKcal: Number(store.leggi('impostazioni', {})?.aggiustamentoKcal) || 0,
      kcalExtra: kcalExtraSettimana(),
      cenaON: store.leggi('impostazioni', {})?.cenaON === 'scalata' ? 'scalata' : 'piano',
    };
  }

  function genera() {
    const r = richiestaCorrente();
    if (!r.pasti.length) { toast('Scegli almeno un pasto.', { tipo: 'attenzione' }); return; }
    if (!r.persone.length) { toast('Scegli almeno una persona.', { tipo: 'attenzione' }); return; }
    const lista = generaSpesa(cat(), r);
    const ids = new Set(lista.reparti.flatMap((x) => x.voci.map((v) => v.alimentoId)));
    aggiornaSpesa((s) => {
      // F13d: le voci ricorrenti (latte, caffè…) entrano da sole nelle voci a mano e ripartono non spuntate.
      const ric = s.ricorrenti ?? [];
      const manuali = [...s.vociManuali.filter((m) => !m.ricorrente || ric.some((x) => x.id === m.id)),
        ...ric.filter((x) => !s.vociManuali.some((m) => m.id === x.id)).map((x) => ({ id: x.id, testo: x.testo, reparto: 'altro', ricorrente: true }))];
      return { ...s, vociManuali: manuali, spuntati: s.spuntati.filter((id) => (ids.has(id) || manuali.some((m) => m.id === id)) && !ric.some((x) => x.id === id)) };
    });
    vaiA('lista');
  }

  /* ---------- Lista ---------- */
  function titoloLista(r) {
    const giorni = GIORNI.filter((g) => r.pasti.some((p) => p.giorno === g));
    const nomi = giorni.map((g) => g.charAt(0).toUpperCase() + g.slice(1)).join(', ');
    return `${nomi} · ${r.persone.length} ${r.persone.length === 1 ? 'persona' : 'persone'}`;
  }

  function dettaglioVoce(v) {
    if (v.qb) return h('span', {}, 'q.b.');
    const ml = !!cat().alimenti.get(v.alimentoId)?.ml;
    if (v.grammiDispensa > 0 && !v.inDispensa) {
      return h('span', {}, h('s', { class: 'sp__lordi' }, formattaQuantita(v.grammiLordi, { ml })), ' ',
        descrizioneVoce(v, ml));
    }
    return h('span', {}, descrizioneVoce(v, ml));
  }

  function schedaLista() {
    const spesa = leggiSpesa(store);
    const r = richiestaCorrente();
    const manuali = spesa.vociManuali;
    const spuntati = new Set(spesa.spuntati);
    const alternaSpunta = (id) => {
      aggiornaSpesa((s) => ({ ...s, spuntati: s.spuntati.includes(id) ? s.spuntati.filter((x) => x !== id) : [...s.spuntati, id] }));
      disegnaCorpo();
    };
    /** U8: tutta la riga è il pulsante (≥ 56 px); la casella è solo l'indicatore. U19: icona casa per la dispensa. */
    const riga = (id, nome, dettaglio, { dispensa = false, elimina = null } = {}) => {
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
        elimina && h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Elimina ${nome}`, onClick: elimina }, icona('elimina')));
    };

    const vediManuali = () => manuali.length
      ? h('section', { class: 'sp__reparto' }, h('h2', { class: 'sp__reparto-titolo' }, 'Da aggiungere'),
        h('ul', { class: 'md-lista' }, manuali.map((m) => riga(m.id, m.testo, '', {
          elimina: () => { aggiornaSpesa((s) => ({ ...s, vociManuali: s.vociManuali.filter((x) => x.id !== m.id), spuntati: s.spuntati.filter((x) => x !== m.id) })); disegnaCorpo(); },
        }))))
      : null;

    const azioni = h('div', { class: 'sp__azioni' },
      h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: aggiungiManuale }, icona('aggiungi'), ' Voce a mano'),
      h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: ordineCorsie }, icona('filtro'), ' Ordine corsie'));

    let lista = null;
    if (r.pasti.length && r.persone.length) {
      try { lista = generaSpesa(cat(), r); } catch (e) { console.error(e); }
    }
    if (!lista || !lista.totaleVoci) {
      return h('div', { class: 'sp__sezione' },
        vuoto({ icona: 'spesa', testo: 'Nessuna lista. Scegli i pasti e genera la lista.', azione: { etichetta: 'Vai a Seleziona', onClick: () => vaiA('seleziona') } }),
        vediManuali(), azioni);
    }
    const chiudiSpesa = h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: () => chiudiLaSpesa(lista, r) }, 'Chiudi spesa');
    const daComprare = lista.reparti.flatMap((x) => x.voci).filter((v) => !v.inDispensa);
    const fatti = daComprare.filter((v) => spuntati.has(v.alimentoId)).length;
    const testata = h('div', { class: 'sp__testata' },
      h('div', { class: 'sp__testata-testo' },
        h('strong', { class: 'sp__avanzamento', 'aria-live': 'polite' }, `${fatti}/${daComprare.length} acquistati`),
        h('span', { class: 'sp__riepilogo' }, titoloLista(r))),
      h('button', { class: 'md-btn md-btn--primario md-btn--icona', type: 'button', 'aria-label': 'Condividi su WhatsApp', onClick: condividi }, icona('condividi')));
    return h('div', { class: 'sp__sezione' },
      testata,
      lista.reparti.map((rep) => {
        const ordinate = [
          ...rep.voci.filter((v) => !v.inDispensa && !spuntati.has(v.alimentoId)),
          ...rep.voci.filter((v) => !v.inDispensa && spuntati.has(v.alimentoId)),
          ...rep.voci.filter((v) => v.inDispensa)];
        return h('section', { class: 'sp__reparto' },
          h('h2', { class: 'sp__reparto-titolo' }, rep.nome),
          h('ul', { class: 'md-lista' }, ordinate.map((v) => v.inDispensa
            ? riga(v.alimentoId, v.nome, 'già in dispensa', { dispensa: true })
            : riga(v.alimentoId, v.nome, dettaglioVoce(v)))));
      }),
      vediManuali(), azioni, chiudiSpesa);
  }

  /** F14: archivia la lista (id e grammi, totale facoltativo) e riparte da una lista vuota. Annullabile. */
  function chiudiLaSpesa(lista, r) {
    const spesa = leggiSpesa(store);
    const voci = vociDaArchiviare(lista, spesa.vociManuali, spesa.spuntati);
    const campo = h('input', { class: 'md-campo', type: 'text', inputmode: 'decimal', placeholder: 'Totale dello scontrino (facoltativo)', 'aria-label': 'Totale in euro' });
    const conferma = () => {
      f.chiudi();
      const totale = leggiImporto(campo.value);
      ctx.annullabile(['storicoSpese', 'spesa'], () => {
        store.scrivi('storicoSpese', archiviaSpesa(store.leggi('storicoSpese', []), { data: ctx.oggiISO(), voci, totale, selezione: spesa.selezione }));
        aggiornaSpesa((x) => ({ ...x, spuntati: [], vociManuali: [], selezione: { ...x.selezione, pasti: [] } }));
      }, 'Spesa archiviata nello storico');
      disegnaCorpo();
    };
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') conferma(); });
    const fatte = voci.filter((v) => v.acquistato).length;
    const f = apriFoglio({
      titolo: 'Chiudi spesa',
      contenuto: h('div', { class: 'sp__foglio' },
        h('p', { class: 'sp__nota' }, `${titoloLista(r)}: ${fatte} voci su ${voci.length} acquistate. La lista viene archiviata e svuotata.`),
        campo,
        h('div', { class: 'md-foglio__azioni' }, h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: conferma }, 'Chiudi e archivia'))),
    });
  }

  function aggiungiManuale() {
    const campo = h('input', { class: 'md-campo', type: 'text', placeholder: 'Es. Detersivo piatti', 'aria-label': 'Voce a mano', autofocus: true, maxlength: '80' });
    const salva = () => {
      const testo = campo.value.trim();
      if (!testo) return;
      const id = 'm-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      aggiornaSpesa((s) => ({ ...s, vociManuali: [...s.vociManuali, { id, testo, reparto: 'altro' }] }));
      f.chiudi();
      disegnaCorpo();
    };
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') salva(); });
    const f = apriFoglio({
      titolo: 'Voce a mano',
      contenuto: h('div', { class: 'sp__foglio' }, campo,
        h('div', { class: 'md-foglio__azioni' }, h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: salva }, 'Aggiungi'))),
    });
  }

  async function condividi() {
    const r = richiestaCorrente();
    if (!r.pasti.length || !r.persone.length) { toast('Genera prima una lista.', { tipo: 'attenzione' }); return; }
    const lista = generaSpesa(cat(), r);
    const testo = testoWhatsApp(lista, { titolo: titoloLista(r), vociManuali: leggiSpesa(store).vociManuali, alimenti: cat().alimenti });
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

  /* ---------- Persone ---------- */
  function schedaPersone() {
    const persone = leggiPersone(store);
    const salva = (nuove) => {
      store.scrivi('persone', nuove);
      aggiornaSel((s) => ({ ...s, persone: s.persone.filter((id) => nuove.some((p) => p.id === id)) }));
      disegnaCorpo();
    };
    const nomeFoglio = (titoloF, iniziale, onOk) => {
      const campo = h('input', { class: 'md-campo', type: 'text', value: iniziale, 'aria-label': 'Nome', autofocus: true, maxlength: '40' });
      const ok = () => { const n = campo.value.trim(); if (!n) return; f.chiudi(); onOk(n); };
      campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
      const f = apriFoglio({
        titolo: titoloF,
        contenuto: h('div', { class: 'sp__foglio' }, campo,
          h('div', { class: 'md-foglio__azioni' }, h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: ok }, 'Salva'))),
      });
    };
    /** F12: porzione relativa (×0,8, ×1, ×1,2…): − e + a passi di 0,1. */
    const fattoreControllo = (p, onCambio) => {
      const f = fattorePersona(p);
      const cambia = (d) => onCambio(Math.min(2.5, Math.max(0.5, Math.round((f + d) * 10) / 10)));
      return h('div', { class: 'sp__fattore', role: 'group', 'aria-label': `Porzione di ${p.nome}` },
        h('button', { class: 'md-btn md-btn--secondario md-btn--icona', type: 'button', 'aria-label': `Porzione di ${p.nome}: meno`, onClick: () => cambia(-0.1) }, '−'),
        h('span', { class: 'sp__fattore-valore', 'aria-live': 'polite' }, `×${formattaNumero(f, 1)}`),
        h('button', { class: 'md-btn md-btn--secondario md-btn--icona', type: 'button', 'aria-label': `Porzione di ${p.nome}: più`, onClick: () => cambia(0.1) }, '+'));
    };
    const idNuovo = (nome) => {
      const base = nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'persona';
      let id = base; let i = 2;
      while (persone.some((p) => p.id === id)) id = `${base}-${i++}`;
      return id;
    };
    return h('div', { class: 'sp__sezione' },
      h('p', { class: 'sp__nota' }, 'Le persone selezionate mangiano pranzi e cene; la porzione (×1 = come il piano) si regola con − e +. Pasti fissi e dolce sono solo della persona principale.'),
      h('ul', { class: 'md-lista' }, persone.map((p) => h('li', { class: 'md-voce sp__voce sp__voce--persona' },
        h('button', {
          class: 'md-spunta', type: 'button', role: 'radio', 'aria-checked': String(p.principale), 'aria-label': `${p.nome}: persona principale`,
          onClick: () => salva(persone.map((x) => ({ ...x, principale: x.id === p.id }))),
        }, icona('spunta')),
        h('div', { class: 'md-voce__corpo' }, h('div', { class: 'md-voce__titolo' }, p.nome),
          p.principale && h('div', { class: 'md-voce__dettaglio' }, 'Principale')),
        fattoreControllo(p, (f) => salva(persone.map((x) => (x.id === p.id ? { ...x, fattore: f } : x)))),
        h('button', {
          class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Rinomina ${p.nome}`,
          onClick: () => nomeFoglio('Rinomina', p.nome, (n) => salva(persone.map((x) => (x.id === p.id ? { ...x, nome: n } : x)))),
        }, icona('modifica')),
        !p.principale && h('button', {
          class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Rimuovi ${p.nome}`,
          onClick: async () => { if (await conferma(`Rimuovere ${p.nome}?`, { ok: 'Rimuovi', pericolo: true })) salva(persone.filter((x) => x.id !== p.id)); },
        }, icona('elimina'))))),
      h('button', {
        class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button',
        onClick: () => nomeFoglio('Nuova persona', '', (n) => {
          const nuova = { id: idNuovo(n), nome: n, principale: false };
          salva([...persone, nuova]);
          aggiornaSel((s) => ({ ...s, persone: [...s.persone, nuova.id] }));
        }),
      }, icona('aggiungi'), ' Aggiungi persona'));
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
      h('p', { class: 'sp__nota' }, 'Manda la settimana (pasti scelti, persone, voci a mano) con un link: non contiene peso, misure né diario. Lui la apre nella sua app e vede l\'anteprima prima di importare.'),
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
    const aggiungi = () => {
      const campo = h('input', { class: 'md-campo', type: 'text', placeholder: 'Es. Latte', 'aria-label': 'Voce ricorrente', maxlength: '80' });
      const salva = () => {
        const testo = campo.value.trim();
        if (!testo) return;
        f.chiudi();
        aggiornaSpesa((s) => ({ ...s, ricorrenti: [...(s.ricorrenti ?? []), { id: 'r-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), testo }] }));
        disegnaCorpo();
      };
      campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') salva(); });
      const f = apriFoglio({
        titolo: 'Voce ricorrente',
        contenuto: h('div', { class: 'sp__foglio' }, campo,
          h('div', { class: 'md-foglio__azioni' }, h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: salva }, 'Aggiungi'))),
      });
    };
    return h('section', { class: 'md-card sp__opzioni' },
      h('h2', { class: 'sp__reparto-titolo' }, 'Sempre nella lista'),
      h('p', { class: 'sp__nota' }, 'Queste voci entrano da sole in "Da aggiungere" a ogni nuova lista.'),
      ric.length ? h('ul', { class: 'md-lista' }, ric.map((x) => h('li', { class: 'md-voce sp__voce' },
        h('div', { class: 'md-voce__corpo' }, h('div', { class: 'md-voce__titolo' }, x.testo)),
        h('button', {
          class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Rimuovi ${x.testo}`,
          onClick: () => { aggiornaSpesa((s) => ({ ...s, ricorrenti: (s.ricorrenti ?? []).filter((y) => y.id !== x.id) })); disegnaCorpo(); },
        }, icona('elimina'))))) : null,
      h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: aggiungi }, icona('aggiungi'), ' Aggiungi voce ricorrente'));
  }

  radice.append(disegnaSchede(), corpo);
  disegnaCorpo();
  // Link ricevuto: #/spesa/importa/<codice>. Si toglie il codice dall'indirizzo per non reimportare a ogni ricarica.
  if (rotta?.parametri?.[0] === 'importa' && rotta.parametri[1]) {
    const codice = rotta.parametri[1];
    try { history.replaceState(null, '', '#/spesa'); } catch { /* ignora */ }
    leggiTestoPacchetto(codice).then(anteprimaPacchetto).catch((e) => toast(e.message, { tipo: 'errore' }));
  }
  return () => { pulsanteAltro.remove(); sottoAperta?.foglio.chiudi(); };
}
