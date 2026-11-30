// Fogli (finestre dal basso) della schermata Oggi: grammi, ricetta, extra, frutto, fuori casa, copia giorno, settimana.
import { conVociPasto, conExtra, conStatoPasto, copiaGiorno, giornoHaDati } from './diario.js';
import { campoPorzione, passoPer } from './campo-porzione.js';
import { calcolaVoci, sommaNutrienti, arrotonda } from '../nutrizione/calcolo.js';
import { vociPasto } from '../nutrizione/pasti.js';
import { applicaRicalcolo, applicaRecupero, proposteRecupero, residuoSignificativo } from './ricalcolo.js';
import { opzioniVista } from './opzioni.js';
import { fasciaPiatto } from '../nutrizione/qualita.js';
import { frequenzeRicetta, contaSettimana, valutaSettimana, avvisiSettimana, ETICHETTE_FREQUENZE } from '../nutrizione/settimana.js';
import { PRESET_FUORI_CASA, extraFuoriCasa } from '../nutrizione/fuoricasa.js';
import { effettoCenaON } from '../nutrizione/cena-on.js';
import { formattaNumero, formattaMacro, formattaQuantita } from '../nucleo/numeri.js';
import { aggiungiGiorni, formattaData, lunediDi } from '../nucleo/date.js';
import { COLORE_STATO } from '../nucleo/ui.js';
import { normalizzaTesto } from '../nucleo/ui.js';
import { extraFuoriPiano, vociRicettaFuoriPiano } from '../nutrizione/fuoripiano.js';
import { elencoFiltrato } from '../ricette/filtri.js';
import { normalizzaPreferiti, alternaAlimento, ultimiAlimenti, scorciatoie } from '../ricette/preferiti.js';


export function creaFogli(api) {
  const { ctx, data } = api;
  const { h, icona, apriFoglio, selettoreAlimento, conferma } = ctx.ui;
  const nomeAlimento = (id) => ctx.catalogo.alimenti.get(id)?.nome ?? id;
  /** Campo di testo del foglio: kcal e macro (tastiera decimale) o nome. Condiviso da "Fuori casa" e "Fuori piano". */
  const campoModulo = (etichetta, nome, { obbligatorio = false, valore = '', testo = false } = {}) => h('label', { class: 'oggi-campo' }, h('span', {}, etichetta),
    h('input', { class: 'md-campo', name: nome, type: 'text', inputmode: testo ? 'text' : 'decimal', enterkeyhint: 'done', required: obbligatorio, value: valore, placeholder: obbligatorio ? 'obbligatorio' : 'facoltativo', autocomplete: 'off' }));
  const campiStima = (v = {}) => [campoModulo('Kcal', 'kcal', { obbligatorio: true, valore: v.kcal ?? '' }), campoModulo('Proteine (g)', 'proteine', { valore: v.proteine ?? '' }),
    campoModulo('Carboidrati (g)', 'carboidrati', { valore: v.carboidrati ?? '' }), campoModulo('Grassi (g)', 'grassi', { valore: v.grassi ?? '' })];
  const leggiStima = (form) => { const f = new FormData(form); return Object.fromEntries(['kcal', 'proteine', 'carboidrati', 'grassi'].map((k) => [k, f.get(k)])); };
  const valoreStima = (n) => (n ? String(Math.round(n * 10) / 10).replace('.', ',') : '');

  /* ---------- Modifica grammi (U5) ---------- */
  function grammi(pasto) {
    let voci = pasto.voci.map((v) => ({ alimentoId: v.alimentoId, grammi: v.grammi, ruolo: v.ruolo, qb: !!v.qb, aggiuntaON: !!v.aggiuntaON }));
    const lista = h('div', { class: 'oggi-modifica' });
    const totale = h('p', { class: 'oggi-modifica__totale md-num', 'aria-live': 'polite' });
    let foglio;
    const aggiornaTotale = () => {
      const t = sommaNutrienti(calcolaVoci(ctx.catalogo.alimenti, voci).map((v) => v.nutrienti));
      totale.textContent = `Totale ${formattaNumero(arrotonda(t.kcal))} kcal · P ${formattaMacro(arrotonda(t.proteine, 1))} g · C ${formattaMacro(arrotonda(t.carboidrati, 1))} g · G ${formattaMacro(arrotonda(t.grassi, 1))} g`;
    };
    const rimuovi = (i) => h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Rimuovi ${nomeAlimento(voci[i].alimentoId)}`, onClick: () => { voci.splice(i, 1); ridisegna(); } }, icona('elimina'));
    const ridisegna = () => {
      lista.replaceChildren(...voci.map((v, i) => {
        const a = ctx.catalogo.alimenti.get(v.alimentoId);
        if (v.qb) {
          return h('div', { class: 'oggi-modifica__riga' }, h('div', { class: 'oggi-modifica__nome' }, nomeAlimento(v.alimentoId), h('span', { class: 'md-secondario' }, ' q.b.')), rimuovi(i));
        }
        const passo = passoPer(a);
        return h('div', { class: 'oggi-modifica__riga' },
          h('div', { class: 'oggi-modifica__nome' }, nomeAlimento(v.alimentoId), passo > 10 && h('span', { class: 'md-secondario' }, ` · passo ${a.unita.nome}`)),
          h('div', { class: 'oggi-modifica__comandi' },
            campoPorzione({ valore: v.grammi, passo, ml: !!a?.ml, nome: nomeAlimento(v.alimentoId), onCambio: (g) => { voci[i].grammi = g; aggiornaTotale(); } }),
            rimuovi(i)));
      }));
      aggiornaTotale();
    };
    ridisegna();
    const cerca = h('div', {}, selettoreAlimento({
      catalogo: ctx.catalogo,
      onScelta: (a) => { voci.push({ alimentoId: a.id, grammi: a.unita?.grammi ?? 100, ruolo: 'extra', qb: false, aggiuntaON: false }); cerca.hidden = true; ridisegna(); },
    }));
    cerca.hidden = true;
    const contenuto = h('div', { class: 'md-pila' },
      totale, lista,
      h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: () => { cerca.hidden = !cerca.hidden; } }, icona('aggiungi'), 'Aggiungi alimento'),
      cerca,
      h('div', { class: 'oggi-barra' },
        pasto.modificato && h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => { api.applica((d) => conVociPasto(d, data, pasto.slot, null), 'Grammi ripristinati al piano'); foglio.chiudi(); } }, 'Ripristina piano'),
        h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: () => {
          const valide = voci.filter((v) => v.qb || v.grammi > 0);
          api.applica((d) => conVociPasto(d, data, pasto.slot, valide, 'manuale'), `${pasto.nome}: grammi salvati`);
          foglio.chiudi();
        } }, 'Salva')),
    );
    foglio = apriFoglio({ titolo: `Modifica ${pasto.nome}`, contenuto, fine: false });
  }

  /* ---------- Scelta di una ricetta (U14, F1) ---------- */
  function ricetta(slot, vista) {
    const tipo = vista.tipo;
    const pref = normalizzaPreferiti(ctx.store.leggi('preferiti', null)).ricette;
    const diario = ctx.store.leggi('diario', {});
    const dispensa = ctx.store.leggi('dispensa', []).map((x) => x.alimentoId);
    const filtri = { testo: '', pasto: slot, preferite: false, recenti: false };
    let veloci = false; let frigo = false;
    const cons = contaSettimana(ctx.catalogo, api.vistaSettimana());
    const righe = valutaSettimana(cons, ctx.catalogo.piano);
    const stato = new Map(righe.map((r) => [r.id, r]));
    const fascia = fasciaPiatto(ctx.catalogo, tipo, slot);
    const bersaglio = (fascia.kcal[0] + fascia.kcal[1]) / 2;
    const cache = new Map();
    const info = (r) => {
      if (!cache.has(r.id)) {
        const t = sommaNutrienti(calcolaVoci(ctx.catalogo.alimenti, vociPasto(ctx.catalogo, r.id, { tipo, pasto: slot, cenaON: api.opzioni().cenaON })).map((v) => v.nutrienti));
        cache.set(r.id, { kcal: arrotonda(t.kcal, 0), p: arrotonda(t.proteine, 1), freq: [...frequenzeRicetta(ctx.catalogo, r.id)] });
      }
      return cache.get(r.id);
    };
    const punteggio = (r) => {
      const i = info(r);
      let s = Math.abs(i.kcal - bersaglio);
      for (const f of i.freq) { const st = stato.get(f)?.stato; if (st === 'sopra' || (st === 'ok' && f !== 'uova')) s += 80; else if (st === 'sotto') s -= 40; }
      if (pref.includes(r.id)) s -= 60;
      return s;
    };
    const campo = h('input', { class: 'md-campo', type: 'search', placeholder: 'Cerca una ricetta…', 'aria-label': 'Cerca una ricetta', autocomplete: 'off', enterkeyhint: 'search' });
    const lista = h('ul', { class: 'md-lista' });
    const chipBox = h('div', { class: 'md-chip-gruppo oggi-chip' });
    let foglio;
    const chip = (testo, attivo, onClick) => h('button', { class: `md-chip${attivo ? ' md-chip--attivo' : ''}`, type: 'button', 'aria-pressed': String(attivo), onClick }, testo);
    const disegnaChip = () => chipBox.replaceChildren(
      chip('Preferite', filtri.preferite, () => { filtri.preferite = !filtri.preferite; disegnaChip(); disegnaLista(); }),
      chip('Recenti', filtri.recenti, () => { filtri.recenti = !filtri.recenti; disegnaChip(); disegnaLista(); }),
      chip('Veloci', veloci, () => { veloci = !veloci; disegnaChip(); disegnaLista(); }),
      chip('Con ciò che ho', frigo, () => { frigo = !frigo; disegnaChip(); disegnaLista(); }));
    const disegnaLista = () => {
      filtri.testo = campo.value;
      let el = elencoFiltrato(ctx.catalogo, filtri, { preferiti: pref, diario, frigo: frigo ? { disponibili: dispensa, maxMancanti: 1 } : null }).map((x) => x.r);
      if (veloci) el = el.filter((r) => (r.tempoMin ?? 99) <= 20);
      if (!filtri.recenti && !frigo) el = el.sort((a, b) => punteggio(a) - punteggio(b));
      const trovate = el.slice(0, 60);
      lista.replaceChildren(...(trovate.length ? trovate.map((r) => {
        const i = info(r);
        const gia = i.freq.filter((f) => (stato.get(f)?.n ?? 0) > 0 && f !== 'pesceGrasso').map((f) => `${ETICHETTE_FREQUENZE[f].toLowerCase()} ${stato.get(f).n}/${stato.get(f).max}`);
        return h('li', {}, h('button', { class: 'md-voce oggi-ricetta', type: 'button', onClick: () => {
          api.cambiaScelta({ [slot]: r.id }, `${slot === 'pranzo' ? 'Pranzo' : 'Cena'}: ${r.nome}`);
          foglio.chiudi();
        } },
        h('span', { class: 'md-voce__corpo' },
          h('span', { class: 'md-voce__titolo' }, pref.includes(r.id) ? '★ ' : '', r.nome),
          h('span', { class: 'md-voce__dettaglio' }, `${r.categoria}${r.tempoMin ? ` · ${r.tempoMin} min` : ''}`),
          gia.length > 0 && h('span', { class: 'md-voce__dettaglio oggi-ricetta__gia' }, `Questa settimana: ${gia.join(' · ')}`)),
        h('span', { class: 'md-voce__fine oggi-ricetta__num' }, h('strong', {}, `${formattaNumero(i.kcal)} kcal`), h('span', {}, `P ${formattaMacro(i.p)} g`))));
      }) : [h('li', { class: 'md-voce md-secondario' }, 'Nessuna ricetta trovata')]));
    };
    campo.addEventListener('input', disegnaLista);
    disegnaChip(); disegnaLista();
    foglio = apriFoglio({ titolo: slot === 'pranzo' ? 'Scegli il pranzo' : 'Scegli la cena', contenuto: h('div', { class: 'md-pila' }, campo, chipBox, h('p', { class: 'md-secondario oggi-nota' }, `Obiettivo del piatto: circa ${fascia.kcal[0]}–${fascia.kcal[1]} kcal. In cima ciò che serve alla settimana.`), lista) });
  }

  /* ---------- Frutto (tabella E) ---------- */
  function frutto() {
    const E = ctx.catalogo.piano.tabelle.E;
    let foglio;
    const contenuto = h('ul', { class: 'md-lista' }, E.map((f) => h('li', {},
      h('button', { class: 'md-voce', type: 'button', onClick: () => {
        api.aggiungiExtra({ nome: 'Frutta', voci: [{ alimentoId: f.alimentoId, grammi: f.grammi }] });
        foglio.chiudi();
      } }, h('span', { class: 'md-voce__corpo' }, h('span', { class: 'md-voce__titolo' }, nomeAlimento(f.alimentoId))),
      h('span', { class: 'md-voce__fine' }, formattaQuantita(f.grammi, { ml: !!ctx.catalogo.alimenti.get(f.alimentoId)?.ml }))))));
    foglio = apriFoglio({ titolo: 'Scegli il frutto (tabella E)', contenuto });
  }

  /* ---------- Extra con preferiti e ultimi usati (F8) ---------- */
  function extra() {
    let foglio;
    const quantita = (id, g) => formattaQuantita(g, { ml: !!ctx.catalogo.alimenti.get(id)?.ml });
    const pref = normalizzaPreferiti(ctx.store.leggi('preferiti', null));
    const rapide = scorciatoie(pref, ultimiAlimenti(ctx.store.leggi('diario', {}), { max: 10, filtro: (id) => ctx.catalogo.alimenti.has(id) }), { max: 6, filtro: (id) => ctx.catalogo.alimenti.has(id) })
      .map((s) => ({ ...s, grammi: s.grammi ?? ctx.catalogo.alimenti.get(s.alimentoId).unita?.grammi ?? 100 }));
    const scelta = (a, g0) => {
      let g = g0 ?? a.unita?.grammi ?? 100;
      let preferito = pref.alimenti.some((x) => x.alimentoId === a.id);
      const stella = h('button', { class: 'md-btn md-btn--secondario', type: 'button', 'aria-pressed': String(preferito), onClick: () => {
        const nuovo = alternaAlimento(ctx.store.leggi('preferiti', null), a.id, g);
        ctx.store.scrivi('preferiti', nuovo);
        preferito = !preferito; stella.setAttribute('aria-pressed', String(preferito)); stella.textContent = preferito ? '★ Preferito' : '☆ Aggiungi ai preferiti';
      } }, preferito ? '★ Preferito' : '☆ Aggiungi ai preferiti');
      contenuto.replaceChildren(
        h('p', {}, h('strong', {}, a.nome)),
        campoPorzione({ valore: g, passo: passoPer(a), ml: !!a.ml, nome: a.nome, onCambio: (x) => { g = x; } }),
        stella,
        h('div', { class: 'oggi-barra' },
          h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => foglio.chiudi() }, 'Annulla'),
          h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: () => {
            if (g > 0) api.aggiungiExtra({ nome: a.nome, voci: [{ alimentoId: a.id, grammi: g }] });
            foglio.chiudi();
          } }, 'Aggiungi')));
    };
    const contenuto = h('div', { class: 'md-pila' },
      rapide.length > 0 && h('div', { class: 'md-pila oggi-rapide' },
        h('h3', { class: 'oggi-sezione' }, 'Preferiti e ultimi usati'),
        h('div', { class: 'md-chip-gruppo' }, rapide.map((s) => h('button', { class: 'md-chip', type: 'button', 'aria-label': `Aggiungi ${nomeAlimento(s.alimentoId)} ${quantita(s.alimentoId, s.grammi)}`, onClick: () => {
          api.aggiungiExtra({ nome: nomeAlimento(s.alimentoId), voci: [{ alimentoId: s.alimentoId, grammi: s.grammi }] });
          foglio.chiudi();
        } }, s.preferito ? '★ ' : '', `${nomeAlimento(s.alimentoId)} ${quantita(s.alimentoId, s.grammi)}`)))),
      selettoreAlimento({ catalogo: ctx.catalogo, onScelta: (a) => scelta(a, null) }));
    foglio = apriFoglio({ titolo: 'Aggiungi alimento extra', contenuto, fine: false });
  }

  /* ---------- Fuori casa (F10) ---------- */
  function fuoriCasa() {
    let foglio;
    const contenuto = h('div', { class: 'md-pila' });
    const aggiungi = (extraFC, sostituisce) => {
      api.applica((d) => {
        let nd = conExtra(d, data, [...(d[data]?.extra ?? []), extraFC]);
        if (sostituisce) nd = conStatoPasto(nd, data, sostituisce, 'saltato');
        return nd;
      }, `${extraFC.nome} aggiunto${sostituisce ? ' al posto della cena' : ''}${extraFC.preset === 'spritz' ? '. Togli il dolce o il pane della cena' : ''}`);
      foglio.chiudi();
    };
    const elenco = () => contenuto.replaceChildren(h('ul', { class: 'md-lista' }, PRESET_FUORI_CASA.map((p) => h('li', {},
      h('button', { class: 'md-voce', type: 'button', onClick: () => (p.chiediKcal ? modulo(p) : aggiungi(extraFuoriCasa(p.id, null, { id: 'f' + Date.now().toString(36) }), p.id === 'pizza' ? 'cena' : null)) },
        h('span', { class: 'md-voce__corpo' }, h('span', { class: 'md-voce__titolo' }, p.nome), h('span', { class: 'md-voce__dettaglio' }, p.dettaglio)))))));
    const modulo = (p) => {
      const form = h('form', { class: 'md-pila' },
        h('p', {}, h('strong', {}, p.nome)),
        ...campiStima(),
        p.sostituisce && h('label', { class: 'oggi-campo oggi-campo--riga' }, h('input', { type: 'checkbox', name: 'sostituisce', checked: true }), h('span', {}, 'Al posto della cena prevista')),
        h('div', { class: 'oggi-barra' },
          h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: elenco }, 'Indietro'),
          h('button', { class: 'md-btn md-btn--primario', type: 'submit' }, 'Aggiungi')));
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const f = new FormData(form);
        try {
          aggiungi(extraFuoriCasa(p.id, leggiStima(form), { id: 'f' + Date.now().toString(36) }), f.get('sostituisce') ? 'cena' : null);
        } catch (er) { ctx.ui.toast(er.message, { tipo: 'errore' }); }
      });
      contenuto.replaceChildren(form);
      form.querySelector('input').focus();
    };
    elenco();
    foglio = apriFoglio({ titolo: 'Fuori casa', contenuto, fine: false });
  }

  /* ---------- Fuori piano (G1): alimento, ricetta o voce rapida in un pasto ---------- */
  const NOMI = { colazione: 'colazione', shakeLeggero: 'shake leggero', pranzo: 'pranzo', shakeClassico: 'shake classico', cena: 'cena', dolce: 'dolce', caffe: 'caffè' };
  const maiuscola = (t) => t[0].toUpperCase() + t.slice(1);
  /** fuoriPiano(slot, tipo, esistente?): senza `esistente` aggiunge una voce al pasto, con `esistente` (extra della vista) la modifica. */
  function fuoriPiano(slot, tipo, esistente = null) {
    let foglio;
    const contenuto = h('div', { class: 'md-pila' });
    const salva = (e) => {
      api.applica((d) => {
        const lista = d[data]?.extra ?? [];
        return conExtra(d, data, esistente ? lista.map((x) => (x.id === esistente.id ? e : x)) : [...lista, e]);
      }, esistente ? `${e.nome} modificato` : `${e.nome} aggiunto a ${NOMI[slot]} (fuori piano)`);
      foglio.chiudi();
    };
    const tenta = (fn) => { try { salva(fn()); } catch (er) { ctx.ui.toast(er.message, { tipo: 'errore' }); } };
    const barra = (indietro, etichetta, onClick) => h('div', { class: 'oggi-barra' },
      h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: indietro }, 'Indietro'),
      h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick }, etichetta));
    const soloIndietro = (indietro) => h('div', { class: 'oggi-barra' }, h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: indietro }, 'Indietro'));

    const menu = () => {
      const voce = (titolo, dettaglio, apri) => h('li', {}, h('button', { class: 'md-voce', type: 'button', onClick: apri },
        h('span', { class: 'md-voce__corpo' }, h('span', { class: 'md-voce__titolo' }, titolo), h('span', { class: 'md-voce__dettaglio' }, dettaglio))));
      contenuto.replaceChildren(
        h('p', { class: 'md-secondario oggi-nota' }, `Quello che hai mangiato oltre il piano: si somma a ${NOMI[slot]} e ai totali del giorno.`),
        h('ul', { class: 'md-lista' },
          voce('Alimento', 'Dal database o tra i tuoi alimenti, con i grammi', () => cercaAlimento()),
          voce('Ricetta', "Una ricetta dell'app, in una o più porzioni", () => cercaRicetta()),
          voce('Voce rapida', 'Scrivi tu nome, kcal e macro', () => rapida({}))));
    };

    const cercaAlimento = () => {
      contenuto.replaceChildren(h('p', {}, h('strong', {}, "Scegli l'alimento")),
        selettoreAlimento({ catalogo: ctx.catalogo, onScelta: (a) => porzione(a) }), soloIndietro(menu));
    };
    const porzione = (a) => {
      let g = a.unita?.grammi ?? 100;
      contenuto.replaceChildren(h('p', {}, h('strong', {}, a.nome)),
        campoPorzione({ valore: g, passo: passoPer(a), ml: !!a.ml, nome: a.nome, onCambio: (x) => { g = x; } }),
        barra(cercaAlimento, 'Aggiungi', () => tenta(() => extraFuoriPiano(slot, { nome: a.nome, voci: [{ alimentoId: a.id, grammi: g }] }))));
    };

    const cercaRicetta = () => {
      const campo = h('input', { class: 'md-campo', type: 'search', placeholder: 'Cerca una ricetta…', 'aria-label': 'Cerca una ricetta', autocomplete: 'off', enterkeyhint: 'search' });
      const lista = h('ul', { class: 'md-lista' });
      const tutte = [...ctx.catalogo.ricette.values()].map((r) => ({ r, chiave: normalizzaTesto(r.nome) })).sort((x, y) => x.chiave.localeCompare(y.chiave, 'it'));
      const disegna = () => {
        const q = normalizzaTesto(campo.value);
        const trovate = tutte.filter((x) => !q || x.chiave.includes(q)).slice(0, 40);
        lista.replaceChildren(...(trovate.length ? trovate.map(({ r }) => {
          const t = sommaNutrienti(calcolaVoci(ctx.catalogo.alimenti, vociPasto(ctx.catalogo, r.id, { tipo, pasto: slot })).map((v) => v.nutrienti));
          return h('li', {}, h('button', { class: 'md-voce', type: 'button', onClick: () => porzioneRicetta(r) },
            h('span', { class: 'md-voce__corpo' }, h('span', { class: 'md-voce__titolo' }, r.nome), h('span', { class: 'md-voce__dettaglio' }, r.categoria ?? '')),
            h('span', { class: 'md-voce__fine oggi-ricetta__num' }, h('strong', {}, `${formattaNumero(arrotonda(t.kcal, 0))} kcal`), h('span', {}, 'a porzione'))));
        }) : [h('li', { class: 'md-voce md-secondario' }, 'Nessuna ricetta trovata')]));
      };
      campo.addEventListener('input', disegna);
      disegna();
      contenuto.replaceChildren(h('p', {}, h('strong', {}, 'Scegli la ricetta')), campo, lista, soloIndietro(menu));
    };
    const porzioneRicetta = (r) => {
      const base = vociPasto(ctx.catalogo, r.id, { tipo, pasto: slot });
      let fattore = 1;
      const riga = h('p', { class: 'md-num', 'aria-live': 'polite' });
      const chipBox = h('div', { class: 'md-chip-gruppo' });
      const aggiorna = () => {
        const voci = vociRicettaFuoriPiano(base, fattore);
        const t = sommaNutrienti(calcolaVoci(ctx.catalogo.alimenti, voci).map((v) => v.nutrienti));
        riga.textContent = `${formattaNumero(arrotonda(t.kcal, 0))} kcal · P ${formattaMacro(arrotonda(t.proteine, 1))} g · C ${formattaMacro(arrotonda(t.carboidrati, 1))} g · G ${formattaMacro(arrotonda(t.grassi, 1))} g`;
        chipBox.replaceChildren(...[[0.5, '½ porzione'], [1, '1 porzione'], [1.5, '1½ porzioni'], [2, '2 porzioni']].map(([f, et]) => h('button', {
          class: `md-chip${fattore === f ? ' md-chip--attivo' : ''}`, type: 'button', 'aria-pressed': String(fattore === f), onClick: () => { fattore = f; aggiorna(); } }, et)));
      };
      aggiorna();
      contenuto.replaceChildren(h('p', {}, h('strong', {}, r.nome)), chipBox, riga,
        barra(cercaRicetta, 'Aggiungi', () => tenta(() => extraFuoriPiano(slot, { nome: r.nome, voci: vociRicettaFuoriPiano(base, fattore) }))));
    };

    const rapida = (v) => {
      const form = h('form', { class: 'md-pila' },
        campoModulo('Nome', 'nome', { obbligatorio: true, valore: v.nome ?? '', testo: true }),
        ...campiStima(v),
        h('div', { class: 'oggi-barra' },
          h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: esistente ? () => foglio.chiudi() : menu }, esistente ? 'Annulla' : 'Indietro'),
          h('button', { class: 'md-btn md-btn--primario', type: 'submit' }, esistente ? 'Salva' : 'Aggiungi')));
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        tenta(() => extraFuoriPiano(slot, { id: esistente?.id, nome: new FormData(form).get('nome'), stima: leggiStima(form) }));
      });
      contenuto.replaceChildren(form);
      form.querySelector('input').focus();
    };

    // Modifica di una voce con alimenti: i grammi di ciascuno.
    const modificaGrammi = () => {
      const voci = esistente.voci.map((x) => ({ alimentoId: x.alimentoId, grammi: x.grammi }));
      contenuto.replaceChildren(h('p', {}, h('strong', {}, esistente.nome)),
        ...voci.map((x, i) => {
          const a = ctx.catalogo.alimenti.get(x.alimentoId);
          return h('div', { class: 'oggi-modifica__riga' }, h('div', { class: 'oggi-modifica__nome' }, nomeAlimento(x.alimentoId)),
            h('div', { class: 'oggi-modifica__comandi' }, campoPorzione({ valore: x.grammi, passo: passoPer(a), ml: !!a?.ml, nome: nomeAlimento(x.alimentoId), onCambio: (g) => { voci[i].grammi = g; } })));
        }),
        h('div', { class: 'oggi-barra' },
          h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => foglio.chiudi() }, 'Annulla'),
          h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: () => tenta(() => extraFuoriPiano(slot, { id: esistente.id, nome: esistente.nome, voci })) }, 'Salva')));
    };

    if (!esistente) menu();
    else if (esistente.voci.some((x) => x.alimentoId)) modificaGrammi();
    else {
      const d = esistente.voci[0]?.nutrienti ?? {};
      rapida({ nome: esistente.nome, kcal: valoreStima(d.kcal), proteine: valoreStima(d.proteine), carboidrati: valoreStima(d.carboidrati), grassi: valoreStima(d.grassi) });
    }
    foglio = apriFoglio({ titolo: esistente ? `Modifica ${esistente.nome}` : `Fuori piano: ${NOMI[slot]}`, contenuto, fine: false });
  }

  /* ---------- Ricalcolo di un altro pasto: anteprima e applicazione (G1), con recupero del resto (G1b) ---------- */
  /** `vista` (facoltativa) = vista del giorno: con un residuo significativo l'anteprima offre "Recupera il resto" su altri pasti o giorni. */
  function ricalcolo(proposta, { vista = null, ambito: ambitoIniziale = null } = {}) {
    let foglio;
    const soloFuturi = !proposta.slot; // nessun pasto di oggi da ridurre: solo recupero su altri giorni (G1c)
    let ambito = ambitoIniziale; // null = solo il pasto della proposta
    const kcal = (n) => `${formattaNumero(n)} kcal`;
    const destinazione = soloFuturi ? '' : maiuscola(NOMI[proposta.slot]);
    const ml = (id) => !!ctx.catalogo.alimenti.get(id)?.ml;
    const riga = (etichetta, prima, dopo, unita, obiettivo) => h('li', { class: 'oggi-ricalcolo__riga' },
      h('span', {}, etichetta), h('span', { class: 'md-num' }, `${formattaMacro(prima)} → ${formattaMacro(dopo)} ${unita}`), obiettivo && h('span', { class: 'md-secondario md-num' }, obiettivo));
    const totaliGiorno = (G) => h('ul', { class: 'oggi-ricalcolo__lista' },
      riga('Kcal', G.prima.kcal, G.dopo.kcal, 'kcal', `obiettivo ${formattaNumero(G.obiettivi.kcal[0])}–${formattaNumero(G.obiettivi.kcal[1])}`),
      riga('Proteine', G.prima.proteine, G.dopo.proteine, 'g', `obiettivo ${G.obiettivi.proteine[0]}–${G.obiettivi.proteine[1]} g`),
      riga('Carboidrati', G.prima.carboidrati, G.dopo.carboidrati, 'g', `circa ${G.obiettivi.carboidrati} g`),
      riga('Grassi', G.prima.grassi, G.dopo.grassi, 'g', `circa ${G.obiettivi.grassi} g`));
    const sezionePasto = (p) => [
      h('h3', { class: 'oggi-sezione' }, `${maiuscola(NOMI[p.slot])}: cosa cambia`),
      h('ul', { class: 'oggi-ricalcolo__lista' },
        p.modifiche.map((m) => h('li', { class: 'oggi-ricalcolo__riga' }, h('span', {}, m.nome), h('span', { class: 'md-num' }, `${formattaQuantita(m.da, { ml: ml(m.alimentoId) })} → ${formattaQuantita(m.a, { ml: ml(m.alimentoId) })}`))),
        riga(maiuscola(NOMI[p.slot]), p.prima.kcal, p.dopo.kcal, 'kcal'))];
    const significativo = !!vista && residuoSignificativo(vista, proposta);
    const diario = ctx.store.leggi('diario', {});
    const piani = significativo ? proposteRecupero({ catalogo: ctx.catalogo, diario, data, opzioniDi: (iso) => opzioniVista(ctx.store, iso) }, proposta) : {};
    const ETICHETTE = { oggi: 'Anche sugli altri pasti di oggi', domani: 'Domani', giorni2: 'Nei prossimi 2 giorni' };
    const opzioniRecupero = ['oggi', 'domani', 'giorni2'].filter((a) => piani[a]);
    if (soloFuturi && !piani[ambito]) ambito = opzioniRecupero[0] ?? null;
    const contenuto = h('div', { class: 'md-pila oggi-ricalcolo' });
    const disegna = () => {
      const piano = ambito ? piani[ambito] : null;
      const residuo = piano ? piano.residuo.kcal : proposta.residuo.kcal;
      const completo = piano ? piano.completo : proposta.completo;
      const futuri = !!piano && piano.giorni.some((g) => !g.oggi);
      const corpo = [
        h('p', {}, soloFuturi
          ? `${maiuscola(NOMI[proposta.daSlot])} supera l'obiettivo di circa ${kcal(proposta.kcalDaTogliere)}. Oggi non c'è un altro pasto da ridurre: recupero nei prossimi giorni.`
          : `${maiuscola(NOMI[proposta.daSlot])} supera l'obiettivo di circa ${kcal(proposta.kcalDaTogliere)}. Per rientrare nei valori della giornata riduco ${proposta.direzione === 'precedente' ? 'il pasto precedente' : 'il pasto successivo'}: ${NOMI[proposta.slot]}.`),
        opzioniRecupero.length > 0 && h('div', { class: 'md-pila oggi-recupero' },
          h('h3', { class: 'oggi-sezione' }, soloFuturi ? 'Recupera' : 'Recupera il resto'),
          h('p', { class: 'md-secondario' }, soloFuturi ? `Da recuperare circa ${kcal(proposta.residuo.kcal)}.` : `Con questo pasto restano circa ${kcal(proposta.residuo.kcal)} in più. Puoi recuperarli anche altrove.`),
          h('div', { class: 'md-chip-gruppo', role: 'group', 'aria-label': 'Recupera il resto' },
            [...(soloFuturi ? [] : [[null, 'Solo questo pasto']]), ...opzioniRecupero.map((a) => [a, ETICHETTE[a]])].map(([a, et]) => h('button', {
              class: `md-chip${ambito === a ? ' md-chip--attivo' : ''}`, type: 'button', 'aria-pressed': String(ambito === a), 'data-recupero': a ?? 'solo',
              onClick: () => { ambito = a; disegna(); } }, et)))),
      ];
      if (!piano) {
        corpo.push(...sezionePasto({ slot: proposta.slot, modifiche: proposta.modifiche, prima: proposta.pasto.prima, dopo: proposta.pasto.dopo }),
          h('h3', { class: 'oggi-sezione' }, 'Totali del giorno'), totaliGiorno(proposta.giorno));
      } else {
        for (const g of piano.giorni) {
          corpo.push(h('h2', { class: 'oggi-ricalcolo__giorno' }, g.oggi ? `Oggi · ${formattaData(g.data, 'lungo').replace(/ \d{4}$/, '')}` : formattaData(g.data, 'lungo').replace(/ \d{4}$/, '')));
          for (const p of g.pasti) corpo.push(...sezionePasto(p));
          corpo.push(h('h3', { class: 'oggi-sezione' }, 'Totali del giorno'), totaliGiorno(g.giorno),
            g.giorno.minimoKcal != null && h('p', { class: 'md-secondario' }, `Non scende sotto ${kcal(g.giorno.minimoKcal)} (85% dell'obiettivo).`));
        }
      }
      if (!completo) {
        corpo.push(h('div', { class: 'md-avviso md-avviso--attenzione', 'data-residuo': Math.round(residuo) }, icona('info'),
          h('div', {}, `Non riesco a recuperare tutto: restano circa ${kcal(residuo)} in più. Le proteine non scendono sotto l'80% del piano, le verdure restano come sono${futuri ? " e un giorno successivo non scende sotto l'85% del suo obiettivo" : ''}.`)));
      }
      corpo.push(h('div', { class: 'oggi-barra' },
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => foglio.chiudi() }, 'Annulla'),
        h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: () => {
          if (piano) api.applica((d) => applicaRecupero(d, piano), soloFuturi ? 'Recupero applicato ai prossimi giorni' : `${destinazione} e altri pasti ricalcolati`);
          else api.applica((d) => applicaRicalcolo(d, data, proposta), `${destinazione} ricalcolata`);
          foglio.chiudi();
        } }, 'Applica')));
      contenuto.replaceChildren(...corpo.filter(Boolean));
    };
    disegna();
    foglio = apriFoglio({ titolo: soloFuturi ? 'Recupera nei prossimi giorni' : `Ricalcola ${proposta.direzione === 'precedente' ? 'il pasto precedente' : 'il pasto successivo'}`, contenuto, fine: false });
  }

  /* ---------- Copia da un altro giorno (F9) ---------- */
  function copia() {
    let foglio;
    const prova = async (da) => {
      const diario = ctx.store.leggi('diario', {});
      if (!diario[da] || !Object.keys(diario[da]).length) { ctx.ui.toast(`${formattaData(da)}: nessun dato da copiare`, { tipo: 'attenzione' }); return; }
      if (giornoHaDati(diario, data) && !(await conferma(`${formattaData(data)} ha già dei dati: li sostituisco con quelli di ${formattaData(da)}?`, { ok: 'Sostituisci' }))) return;
      api.applica((d) => copiaGiorno(d, da, data), `Copiato da ${formattaData(da)}`);
      foglio.chiudi();
    };
    const voce = (testo, da) => h('li', {}, h('button', { class: 'md-voce', type: 'button', onClick: () => prova(da) }, h('span', { class: 'md-voce__corpo' }, h('span', { class: 'md-voce__titolo' }, testo), h('span', { class: 'md-voce__dettaglio' }, formattaData(da, 'lungo')))));
    const scelta = h('input', { class: 'md-campo', type: 'date', 'aria-label': 'Altra data', max: aggiungiGiorni(data, -1) });
    scelta.addEventListener('change', () => { if (scelta.value) prova(scelta.value); });
    foglio = apriFoglio({ titolo: 'Copia da…', contenuto: h('div', { class: 'md-pila' },
      h('p', { class: 'md-secondario' }, 'Copia tipo ON/OFF, scelte, grammi modificati ed extra. I pasti tornano "previsto".'),
      h('ul', { class: 'md-lista' }, voce('Ieri', aggiungiGiorni(data, -1)), voce('7 giorni fa', aggiungiGiorni(data, -7))),
      h('label', { class: 'oggi-campo' }, h('span', {}, 'Un altro giorno'), scelta)) });
  }

  /* ---------- Settimana: frequenze, limiti, cena ON (F1, F3) ---------- */
  function settimana() {
    const viste = api.vistaSettimana();
    const cons = contaSettimana(ctx.catalogo, viste);
    const righe = valutaSettimana(cons, ctx.catalogo.piano);
    const avvisi = avvisiSettimana(cons, ctx.catalogo);
    const lun = lunediDi(data);
    let foglio;
    const effetto = effettoCenaON(ctx.catalogo);
    const scalata = api.opzioni().cenaON === 'scalata';
    const imposta = (v) => ctx.annullabile(['impostazioni'], () => ctx.store.scrivi('impostazioni', { ...ctx.store.leggi('impostazioni', {}), cenaON: v }), v === 'scalata' ? 'Cena ON: carboidrato scalato' : 'Cena ON: 30 g di pane (piano)');
    const contenuto = h('div', { class: 'md-pila' },
      h('p', { class: 'md-secondario' }, `Settimana dal ${formattaData(lun)}: pasti previsti o mangiati (i saltati non contano). Gli indicatori non sono blocchi.`),
      h('ul', { class: 'oggi-freq' }, righe.map((r) => h('li', { class: 'oggi-freq__riga' },
        h('span', {}, r.etichetta),
        h('span', { class: 'md-num', style: `color:${COLORE_STATO[r.stato]}` }, `${r.n}/${r.min === r.max ? r.max : `${r.min}–${r.max}`}`),
        h('span', { class: 'md-secondario' }, r.stato === 'sopra' ? 'oltre il piano' : r.stato === 'ok' ? 'nel piano' : 'da fare')))),
      avvisi.map((a) => h('div', { class: 'md-avviso md-avviso--attenzione' }, icona('info'), h('div', {}, a.testo))),
      h('a', { class: 'md-btn md-btn--secondario md-btn--blocco', href: '#/oggi/settimana', onClick: () => foglio.chiudi() }, 'Pianifica la settimana'),
      h('details', { class: 'oggi-cenaon' }, h('summary', {}, 'Cena nei giorni ON (opzione)'),
        h('p', { class: 'md-secondario' }, `Nel piano la cena ON aggiunge solo 30 g di pane. Con l'opzione "scalata" il carboidrato della cena segue la tabella A come a pranzo. Effetto sulla settimana ON (menù di base, crema proteica): da ${formattaNumero(effetto.piano.kcalMedie)} a circa ${formattaNumero(effetto.scalata.kcalMedie)} kcal; combinazioni sotto il minimo da ${effetto.piano.sotto} a ${effetto.scalata.sotto} su ${effetto.piano.combinazioni}. È una personalizzazione fuori dal piano e cambia le quantità della spesa.`),
        h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', 'aria-pressed': String(scalata), onClick: () => { imposta(scalata ? 'piano' : 'scalata'); foglio.chiudi(); } }, scalata ? 'Torna al piano (30 g di pane)' : 'Usa la cena ON scalata')));
    foglio = apriFoglio({ titolo: 'Frequenze della settimana', contenuto });
  }

  /* ---------- Altro: azioni secondarie del giorno (A6) ---------- */
  function altro() {
    let foglio;
    const voce = (testo, dettaglio, apri) => h('li', {}, h('button', { class: 'md-voce', type: 'button', onClick: () => { foglio.chiudi(); apri(); } },
      h('span', { class: 'md-voce__corpo' }, h('span', { class: 'md-voce__titolo' }, testo), h('span', { class: 'md-voce__dettaglio' }, dettaglio))));
    foglio = apriFoglio({ titolo: 'Altro', contenuto: h('ul', { class: 'md-lista' },
      voce('Copia da…', 'Riprendi i pasti di un altro giorno', copia),
      voce('Fuori casa', 'Aggiungi un pasto o una bevanda fuori casa', fuoriCasa)) });
  }

  return { grammi, ricetta, frutto, extra, fuoriCasa, fuoriPiano, ricalcolo, copia, settimana, altro };
}
