// Costruttore libero (G2): qualsiasi alimento e grammatura, avvisi del piano sempre visibili ma non bloccanti,
// piatti miei salvati e aggiunta del piatto a un pasto di un giorno. La logica è in regole.js e piatti.js; qui solo la schermata.
import { componiLibero, TESTI_AVVISI } from './regole.js';
import {
  CHIAVE_PIATTI, PIATTI_PREDEFINITO, NOMI_SLOT, SLOT_DIARIO, normalizzaPiatti, conPiatto, senzaPiatto, vociUsabili, vociDaRicetta, conPiattoLiberoNelGiorno,
} from './piatti.js';
import { vistaGiorno } from '../oggi/diario.js';
import { opzioniVista } from '../oggi/opzioni.js';
import { arrotondaNutrienti, calcolaVoci, sommaNutrienti } from '../nutrizione/calcolo.js';
import { formattaNumero, formattaMacro, formattaQuantita } from '../nucleo/numeri.js';
import { aggiungiGiorni, lunediDi, formattaData, NOMI_GIORNI } from '../nucleo/date.js';
import { elencoFiltrato } from '../ricette/filtri.js';

/**
 * Monta la modalità libera in `radice`. `barra` è la barra fissa del Costruttore (il totale resta in vista).
 * → { mostra() } da chiamare quando si passa a questa modalità.
 */
export function montaLibero(radice, barra, ctx, { tipoIniziale = 'OFF', contesto = null } = {}) {
  const { h, icona, toast, segmentato, campoGrammi, avviso, conferma, apriFoglio, selettoreAlimento } = ctx.ui;
  const cat = ctx.catalogo;
  const oggi = ctx.oggiISO();
  const nome = (id) => cat.alimenti.get(id)?.nome ?? id;
  const stato = { pasto: contesto?.slot ?? 'pranzo', tipo: tipoIniziale, voci: [], piattoId: null, piattoNome: '' };

  const zonaComandi = h('div', {});
  const zonaPartenza = h('div', {});
  const zonaVoci = h('div', {});
  const zonaRisultato = h('div', { class: 'md-pila' });
  const zonaPiatti = h('div', {});
  radice.append(zonaComandi, zonaPartenza, zonaVoci, zonaRisultato, zonaPiatti);

  const leggiPiatti = () => normalizzaPiatti(ctx.store.leggi(CHIAVE_PIATTI, PIATTI_PREDEFINITO));
  const vociValide = () => stato.voci.filter((v) => v.grammi > 0);
  const totaliDi = (voci) => sommaNutrienti(calcolaVoci(cat.alimenti, voci.filter((v) => cat.alimenti.has(v.alimentoId)).map((v) => ({ ...v, ruolo: 'extra', qb: false, aggiuntaON: false }))).map((v) => v.nutrienti));

  /* ---------- Comandi: pasto di riferimento e tipo di giorno ---------- */
  function disegnaComandi() {
    const sel = h('select', { class: 'md-campo', 'aria-label': 'Pasto di riferimento per gli avvisi' },
      SLOT_DIARIO.map((s) => h('option', { value: s, selected: s === stato.pasto }, NOMI_SLOT[s])));
    sel.value = stato.pasto;
    sel.addEventListener('change', () => { stato.pasto = sel.value; ridisegnaRisultato(); });
    zonaComandi.replaceChildren(h('div', { class: 'cos-lib-comandi' },
      h('label', { class: 'cos-lib-pasto' }, h('span', { class: 'md-etichetta' }, 'Pasto'), sel),
      segmentato({ etichetta: 'Tipo di giorno', valore: stato.tipo, opzioni: [{ valore: 'OFF', etichetta: 'OFF' }, { valore: 'ON', etichetta: 'ON' }],
        onCambio: (v) => { stato.tipo = v; ridisegnaRisultato(); } })));
  }

  /* ---------- Da dove partire ---------- */
  function disegnaPartenza() {
    zonaPartenza.replaceChildren(h('div', { class: 'cos-azioni' },
      h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: aggiungiAlimento }, icona('aggiungi'), 'Aggiungi alimento'),
      h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: partiDaRicetta }, 'Parti da una ricetta')));
  }

  function aggiungiAlimento() {
    let foglio;
    const contenuto = h('div', { class: 'md-pila' },
      selettoreAlimento({
        catalogo: cat,
        onScelta: (a) => {
          stato.voci.push({ alimentoId: a.id, grammi: a.unita?.grammi ?? 100 });
          foglio.chiudi();
          ridisegnaVoci();
        },
      }));
    foglio = apriFoglio({ titolo: 'Aggiungi alimento', contenuto });
  }

  function partiDaRicetta() {
    let foglio;
    let testo = '';
    const campo = h('input', { class: 'md-campo', type: 'search', placeholder: 'Cerca una ricetta…', 'aria-label': 'Cerca una ricetta', autocomplete: 'off' });
    const lista = h('ul', { class: 'md-lista md-selettore__risultati' });
    const disegna = () => {
      const trovate = elencoFiltrato(cat, { testo }, {}).map((x) => x.r).slice(0, 30);
      lista.replaceChildren(...(trovate.length
        ? trovate.map((r) => h('li', {}, h('button', { class: 'md-voce', type: 'button', onClick: () => scegli(r) },
          h('span', { class: 'md-voce__corpo' }, h('span', { class: 'md-voce__titolo' }, r.nome)))))
        : [h('li', { class: 'md-voce md-secondario' }, 'Nessuna ricetta trovata')]));
    };
    const carica = (voci) => { stato.voci = voci; stato.piattoId = null; stato.piattoNome = ''; foglio.chiudi(); ridisegnaVoci(); };
    const scegli = async (r) => {
      if (vociValide().length && !(await conferma('Il piatto attuale sarà sostituito dagli ingredienti della ricetta.', { titolo: 'Partire dalla ricetta?', ok: 'Sostituisci' }))) return;
      try { carica(vociDaRicetta(cat, r.id, { tipo: stato.tipo, pasto: stato.pasto })); } catch (e) { toast(e.message, { tipo: 'errore' }); }
    };
    campo.addEventListener('input', () => { testo = campo.value; disegna(); });
    disegna();
    foglio = apriFoglio({ titolo: 'Parti da una ricetta', contenuto: h('div', { class: 'md-pila' }, campo, lista) });
  }

  /* ---------- Voci ---------- */
  function ridisegnaVoci() {
    zonaVoci.replaceChildren(h('section', { class: 'md-card cos-riga', 'aria-label': 'Alimenti del piatto' },
      h('div', { class: 'cos-riga__testa' }, h('h2', { class: 'md-etichetta' }, stato.piattoId ? `Modifica: ${stato.piattoNome}` : 'Alimenti del piatto')),
      stato.voci.length
        ? stato.voci.map((v, i) => {
          const a = cat.alimenti.get(v.alimentoId);
          const kcal = a ? (a.per100.kcal * v.grammi) / 100 : 0;
          return h('div', { class: 'cos-riga__scelta cos-riga__scelta--verdura cos-lib-voce' },
            h('div', { class: 'cos-lib-voce__nome' }, h('span', {}, nome(v.alimentoId)), h('span', { class: 'md-secondario md-num' }, `${formattaNumero(Math.round(kcal))} kcal`)),
            campoGrammi({ valore: v.grammi, passo: a?.unita && a.unita.grammi >= 10 ? 10 : 5, ml: !!a?.ml, onCambio: (g) => { stato.voci[i].grammi = g; ridisegnaRisultato(); } }),
            h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Togli ${nome(v.alimentoId)}`, onClick: () => { stato.voci.splice(i, 1); ridisegnaVoci(); } }, icona('elimina')));
        })
        : h('p', { class: 'md-secondario' }, 'Aggiungi gli alimenti del piatto con i grammi che vuoi: i valori si calcolano subito.')));
    ridisegnaRisultato();
  }

  /* ---------- Risultato, avvisi, azioni ---------- */
  function ridisegnaRisultato() {
    const r = componiLibero(cat, vociValide(), { tipo: stato.tipo, pasto: stato.pasto });
    const T = arrotondaNutrienti(r.totali);
    const ob = r.obiettivo;
    const nessuna = !vociValide().length;
    const ok = !!ob && ob.kcal === 'ok';
    const colore = nessuna || !ob ? 'var(--md-testo)' : ok ? 'var(--md-ok)' : 'var(--md-attenzione)';
    let confronto;
    if (ob) {
      const [kmin, kmax] = ob.fascia.kcal;
      const [pmin, pmax] = ob.fascia.proteine;
      const scarto = ob.kcal === 'ok' ? 'nell\'intervallo' : ob.kcal === 'sopra' ? `${formattaNumero(ob.scartoKcal)} kcal sopra` : `${formattaNumero(-ob.scartoKcal)} kcal sotto`;
      confronto = `Obiettivo ${NOMI_SLOT[stato.pasto].toLowerCase()}${stato.tipo === 'ON' ? ' ON' : ''}: ${kmin}–${kmax} kcal, proteine ${pmin}–${pmax} g. Sei ${scarto}.`;
    } else confronto = `Per ${NOMI_SLOT[stato.pasto].toLowerCase()} il piano non fissa un intervallo del piatto: nessun confronto.`;
    zonaRisultato.replaceChildren(
      h('section', { class: `md-card cos-risultato${ok ? ' md-card--attiva' : ''}`, 'aria-live': 'polite' },
        h('div', { class: 'cos-risultato__kcal' },
          h('span', { class: 'cos-risultato__numero md-num', style: `color:${colore}` }, formattaNumero(T.kcal)),
          h('span', { class: 'md-secondario' }, ' kcal')),
        h('div', { class: 'md-num cos-risultato__macro' }, `P ${formattaMacro(T.proteine)} · C ${formattaMacro(T.carboidrati)} · G ${formattaMacro(T.grassi)} · F ${formattaMacro(T.fibre)}`),
        !nessuna && h('p', { class: 'md-secondario cos-lib-confronto' }, confronto),
      ),
      ...r.avvisi.map((a) => avviso(a === 'senza-d-oltre' ? 'info' : 'attenzione', TESTI_AVVISI[a] ?? a)),
      ...(r.avvisi.length > 0 ? [h('p', { class: 'md-secondario' }, 'Gli avvisi non bloccano: puoi salvare e aggiungere il piatto comunque.')] : []),
      h('div', { class: 'cos-azioni' },
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', disabled: nessuna, onClick: salvaPiatto }, icona('aggiungi'), stato.piattoId ? 'Salva modifiche' : 'Salva come piatto mio'),
        stato.piattoId && h('button', { class: 'md-btn md-btn--secondario', type: 'button', disabled: nessuna, onClick: () => salvaPiatto(true) }, 'Salva come nuovo'),
        h('button', { class: 'md-btn md-btn--fantasma', type: 'button', disabled: nessuna && !stato.piattoId, onClick: svuota }, 'Svuota')));
    barra.replaceChildren(h('div', { class: 'cos-barra__dentro' },
      h('div', { class: 'cos-barra__totale', role: 'status', 'aria-live': 'polite' },
        h('span', { class: 'cos-barra__kcal md-num', style: `color:${colore}` }, formattaNumero(T.kcal), h('small', {}, ' kcal')),
        h('span', { class: 'cos-barra__stato md-num' }, nessuna ? 'Piatto vuoto' : `P ${formattaMacro(T.proteine)} g${r.avvisi.length ? ` · ${r.avvisi.length} ${r.avvisi.length === 1 ? 'avviso' : 'avvisi'}` : ''}`)),
      h('button', { class: 'md-btn md-btn--primario cos-barra__usa', type: 'button', disabled: nessuna, onClick: aggiungiAUnPasto }, 'Aggiungi a un pasto')));
  }

  async function svuota() {
    if (vociValide().length > 0 && !(await conferma('Il piatto in costruzione sarà svuotato.', { titolo: 'Svuotare il piatto?', ok: 'Svuota', pericolo: true }))) return;
    stato.voci = []; stato.piattoId = null; stato.piattoNome = '';
    ridisegnaVoci();
  }

  /* ---------- Piatti miei ---------- */
  function chiediNome(titolo, iniziale, onOk) {
    let foglio;
    const campo = h('input', { class: 'md-campo', type: 'text', maxlength: '60', value: iniziale, 'aria-label': 'Nome del piatto', autocomplete: 'off' });
    const errore = h('p', { class: 'md-campo-errore', role: 'alert', hidden: true });
    const conferma_ = () => {
      const esito = onOk(campo.value);
      if (esito?.errore) { errore.textContent = esito.errore; errore.hidden = false; return; }
      foglio.chiudi();
    };
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); conferma_(); } });
    foglio = apriFoglio({ titolo, contenuto: h('div', { class: 'md-pila' }, h('label', {}, 'Nome del piatto', campo), errore,
      h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: conferma_ }, 'Salva')) });
    campo.focus();
  }

  function salvaPiatto(comeNuovo = false) {
    const voci = vociValide().map((v) => ({ alimentoId: v.alimentoId, grammi: v.grammi }));
    const registra = (nomePiatto) => {
      const esito = conPiatto(leggiPiatti(), { id: comeNuovo === true ? null : stato.piattoId, nome: nomePiatto, voci });
      if (esito.errore) return esito;
      ctx.annullabile([CHIAVE_PIATTI], () => ctx.store.scrivi(CHIAVE_PIATTI, esito.piatti), `Piatto "${esito.piatto.nome}" salvato`);
      stato.piattoId = esito.piatto.id; stato.piattoNome = esito.piatto.nome;
      ridisegnaVoci(); ridisegnaPiatti();
      return {};
    };
    if (stato.piattoId && comeNuovo !== true) { registra(stato.piattoNome); return; }
    chiediNome('Salva come piatto mio', comeNuovo === true ? `${stato.piattoNome} (copia)` : '', registra);
  }

  function ridisegnaPiatti() {
    const piatti = leggiPiatti();
    zonaPiatti.replaceChildren(h('section', { class: 'md-card cos-riga', 'aria-label': 'I miei piatti' },
      h('div', { class: 'cos-riga__testa' }, h('h2', { class: 'md-etichetta' }, 'I miei piatti')),
      piatti.length
        ? piatti.map((p) => {
          const { voci, mancanti } = vociUsabili(cat, p);
          const T = arrotondaNutrienti(totaliDi(voci));
          return h('div', { class: 'cos-piatto' },
            h('div', { class: 'cos-piatto__testa' }, h('strong', {}, p.nome), h('span', { class: 'md-secondario md-num' }, `${formattaNumero(T.kcal)} kcal · P ${formattaMacro(T.proteine)} g`)),
            mancanti > 0 && h('p', { class: 'md-secondario' }, `${mancanti} ${mancanti === 1 ? 'alimento non è più disponibile' : 'alimenti non sono più disponibili'}.`),
            h('div', { class: 'cos-azioni' },
              h('button', { class: 'md-btn md-btn--primario', type: 'button', 'aria-label': `Usa ${p.nome}`, onClick: () => carica(p, false) }, 'Usa'),
              h('button', { class: 'md-btn md-btn--secondario', type: 'button', 'aria-label': `Modifica ${p.nome}`, onClick: () => carica(p, true) }, 'Modifica'),
              h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Elimina ${p.nome}`, onClick: () => elimina(p) }, icona('elimina'))));
        })
        : h('p', { class: 'md-secondario' }, 'Nessun piatto salvato: costruisci un piatto e scegli "Salva come piatto mio" per riusarlo.')));
  }

  async function carica(p, modifica) {
    if (vociValide().length && !(await conferma('Il piatto in costruzione sarà sostituito.', { titolo: `${modifica ? 'Modificare' : 'Usare'} "${p.nome}"?`, ok: 'Sostituisci' }))) return;
    stato.voci = vociUsabili(cat, p).voci.map((v) => ({ ...v }));
    stato.piattoId = modifica ? p.id : null;
    stato.piattoNome = modifica ? p.nome : '';
    ridisegnaVoci();
    window.scrollTo?.({ top: 0 });
  }

  function elimina(p) {
    ctx.annullabile([CHIAVE_PIATTI], () => ctx.store.scrivi(CHIAVE_PIATTI, senzaPiatto(leggiPiatti(), p.id)), `Piatto "${p.nome}" eliminato`);
    if (stato.piattoId === p.id) { stato.piattoId = null; stato.piattoNome = ''; ridisegnaVoci(); }
    ridisegnaPiatti();
  }

  /* ---------- Aggiungi a un pasto ---------- */
  function giorniSettimana() {
    const lun = lunediDi(oggi);
    return Array.from({ length: 7 }, (_, i) => aggiungiGiorni(lun, i));
  }

  function aggiungiAUnPasto() {
    const voci = vociValide();
    if (!voci.length) return;
    let giorno = contesto?.data ?? oggi;
    let slot = SLOT_DIARIO.includes(stato.pasto) ? stato.pasto : 'pranzo';
    let foglio;
    const nota = h('p', { class: 'md-secondario', 'aria-live': 'polite' });
    const aggiornaNota = () => {
      const v = vistaGiorno(cat, ctx.store.leggi('diario', {}), giorno, opzioniVista(ctx.store, giorno));
      const p = v.pasti.find((x) => x.slot === slot);
      nota.textContent = p ? `Sostituisce ${p.modificato ? 'il pasto già modificato' : 'il pasto del piano'}: ${p.nome}.` : '';
    };
    const giorniScelta = contesto ? [...new Set([...giorniSettimana(), contesto.data])].sort() : giorniSettimana();
    const selGiorno = h('select', { class: 'md-campo', 'aria-label': 'Giorno' }, giorniScelta.map((g) =>
      h('option', { value: g, selected: g === giorno }, `${g === oggi ? 'Oggi' : NOMI_GIORNI[(new Date(g + 'T12:00:00Z').getUTCDay() + 6) % 7]} · ${formattaData(g, 'breve')}`)));
    selGiorno.value = giorno;
    selGiorno.addEventListener('change', () => { giorno = selGiorno.value; aggiornaNota(); });
    const selSlot = h('select', { class: 'md-campo', 'aria-label': 'Pasto' }, SLOT_DIARIO.map((s) => h('option', { value: s, selected: s === slot }, NOMI_SLOT[s])));
    selSlot.value = slot;
    selSlot.addEventListener('change', () => { slot = selSlot.value; aggiornaNota(); });
    const T = arrotondaNutrienti(componiLibero(cat, voci, { tipo: stato.tipo, pasto: slot }).totali);
    const conferma_ = async () => {
      try {
        const diario = ctx.store.leggi('diario', {});
        const nuovo = conPiattoLiberoNelGiorno(cat, diario, giorno, slot, voci);
        const prima = vistaGiorno(cat, diario, giorno, opzioniVista(ctx.store, giorno)).pasti.find((x) => x.slot === slot);
        if (prima?.modificato && !(await conferma(`${NOMI_SLOT[slot]} ha già grammi modificati: sostituirli con questo piatto?`, { ok: 'Sostituisci' }))) return;
        ctx.annullabile(['diario'], () => ctx.store.scrivi('diario', nuovo), `Piatto aggiunto a ${NOMI_SLOT[slot].toLowerCase()}${giorno === oggi ? ' di oggi' : ` del ${formattaData(giorno, 'breve')}`}`);
        foglio.chiudi();
        if (contesto) ctx.naviga('settimana');
      } catch (e) { toast(e.message, { tipo: 'errore' }); }
    };
    aggiornaNota();
    foglio = apriFoglio({
      titolo: 'Aggiungi a un pasto',
      contenuto: h('div', { class: 'md-pila' },
        h('p', { class: 'md-num' }, `${formattaNumero(T.kcal)} kcal · P ${formattaMacro(T.proteine)} · C ${formattaMacro(T.carboidrati)} · G ${formattaMacro(T.grassi)}`),
        h('label', {}, 'Giorno', selGiorno), h('label', {}, 'Pasto', selSlot), nota,
        h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: conferma_ }, 'Aggiungi')),
    });
  }

  // "Annulla" riscrive lo store senza passare da qui: l'elenco si ridisegna da solo (e smette di ascoltare quando la schermata non c'è più).
  const smetti = ctx.store.ascolta(CHIAVE_PIATTI, () => { if (radice.isConnected) ridisegnaPiatti(); else smetti(); });
  disegnaComandi();
  disegnaPartenza();
  ridisegnaVoci();
  ridisegnaPiatti();
  return { mostra: ridisegnaRisultato };
}
