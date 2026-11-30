// Fogli (finestre dal basso) della schermata Oggi: grammi, ricetta, extra, frutto, fuori casa, copia giorno, settimana.
import { conVociPasto, conExtra, conStatoPasto, copiaGiorno, giornoHaDati } from './diario.js';
import { campoPorzione, passoPer } from './campo-porzione.js';
import { calcolaVoci, sommaNutrienti, arrotonda } from '../nutrizione/calcolo.js';
import { vociPasto } from '../nutrizione/pasti.js';
import { fasciaPiatto } from '../nutrizione/qualita.js';
import { frequenzeRicetta, contaSettimana, valutaSettimana, avvisiSettimana, ETICHETTE_FREQUENZE } from '../nutrizione/settimana.js';
import { PRESET_FUORI_CASA, extraFuoriCasa } from '../nutrizione/fuoricasa.js';
import { effettoCenaON } from '../nutrizione/cena-on.js';
import { formattaNumero, formattaMacro, formattaQuantita } from '../nucleo/numeri.js';
import { aggiungiGiorni, formattaData, lunediDi } from '../nucleo/date.js';
import { COLORE_STATO } from '../nucleo/ui.js';
import { elencoFiltrato } from '../ricette/filtri.js';
import { normalizzaPreferiti, alternaAlimento, ultimiAlimenti, scorciatoie } from '../ricette/preferiti.js';


export function creaFogli(api) {
  const { ctx, data } = api;
  const { h, icona, apriFoglio, selettoreAlimento, conferma } = ctx.ui;
  const nomeAlimento = (id) => ctx.catalogo.alimenti.get(id)?.nome ?? id;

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
      const campo = (etichetta, nome, obbligatorio) => h('label', { class: 'oggi-campo' }, h('span', {}, etichetta), h('input', { class: 'md-campo', name: nome, type: 'text', inputmode: 'decimal', enterkeyhint: 'done', required: obbligatorio, placeholder: obbligatorio ? 'obbligatorio' : 'facoltativo' }));
      const form = h('form', { class: 'md-pila' },
        h('p', {}, h('strong', {}, p.nome)),
        campo('Kcal', 'kcal', true), campo('Proteine (g)', 'proteine', false), campo('Carboidrati (g)', 'carboidrati', false), campo('Grassi (g)', 'grassi', false),
        p.sostituisce && h('label', { class: 'oggi-campo oggi-campo--riga' }, h('input', { type: 'checkbox', name: 'sostituisce', checked: true }), h('span', {}, 'Al posto della cena prevista')),
        h('div', { class: 'oggi-barra' },
          h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: elenco }, 'Indietro'),
          h('button', { class: 'md-btn md-btn--primario', type: 'submit' }, 'Aggiungi')));
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const f = new FormData(form);
        try {
          aggiungi(extraFuoriCasa(p.id, Object.fromEntries(['kcal', 'proteine', 'carboidrati', 'grassi'].map((k) => [k, f.get(k)])), { id: 'f' + Date.now().toString(36) }), f.get('sostituisce') ? 'cena' : null);
        } catch (er) { ctx.ui.toast(er.message, { tipo: 'errore' }); }
      });
      contenuto.replaceChildren(form);
      form.querySelector('input').focus();
    };
    elenco();
    foglio = apriFoglio({ titolo: 'Fuori casa', contenuto, fine: false });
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

  return { grammi, ricetta, frutto, extra, fuoriCasa, copia, settimana, altro };
}
