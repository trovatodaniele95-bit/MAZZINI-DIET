// Schermata Ricette: elenco, "cosa ho in frigo", dettaglio, editor (SPEC §6.3).
import { elencoFiltrato, normalizza } from './filtri.js';
import { PREFERITI_PREDEFINITO, normalizzaPreferiti, èRicettaPreferita, alternaRicetta } from './preferiti.js';
import { disegnaEditor, prendiBozza, RICETTE_UTENTE_PREDEFINITO, TAG_VOCABOLARIO, CUCINE, nuovoId } from './editor.js';
import { vociPasto } from '../nutrizione/pasti.js';
import { calcolaVoci, sommaNutrienti, arrotondaNutrienti } from '../nutrizione/calcolo.js';
import { conScelta, conVociPasto, vistaGiorno, vociPerse } from '../oggi/diario.js';
import { opzioniVista } from '../oggi/opzioni.js';
import { conPianoDaVista } from '../piano/settimana.js';
import { apriCucinaPer, quantePersone } from '../spesa/cucina-per-foglio.js';
import { formattaNumero, formattaMacro, formattaQuantita } from '../nucleo/numeri.js';

export const titolo = 'Ricette';

const CATEGORIE = [
  { valore: null, etichetta: 'Tutte' }, { valore: 'primi', etichetta: 'Primi' }, { valore: 'legumi', etichetta: 'Legumi' },
  { valore: 'secondi', etichetta: 'Secondi' }, { valore: 'veloci', etichetta: 'Veloci' }, { valore: 'menu', etichetta: 'Menù' },
];

// I filtri restano quando si torna all'elenco dal dettaglio.
const filtri = { testo: '', categoria: null, pasto: null, tag: null, cucina: null, preferite: false, recenti: false };

export async function monta(contenitore, ctx, rotta) {
  ctx.caricaStile(new URL('./ricette.css', import.meta.url));
  const [p1, p2] = rotta?.parametri ?? [];
  if (p1 === 'nuova') return montaEditor(contenitore, ctx, null);
  if (p1 && p2 === 'modifica') return montaEditor(contenitore, ctx, p1);
  if (p1) return montaDettaglio(contenitore, ctx, decodeURIComponent(p1));
  return montaElenco(contenitore, ctx);
}

/* ---------- Aiuti ---------- */
const leggiRU = (ctx) => ({ ...RICETTE_UTENTE_PREDEFINITO, ...ctx.store.leggi('ricette-utente', RICETTE_UTENTE_PREDEFINITO) });
const scriviRU = (ctx, ru) => ctx.store.scrivi('ricette-utente', ru);

function totaliVoci(catalogo, voci) {
  const vc = calcolaVoci(catalogo.alimenti, voci.map((v) => ({ alimentoId: v.alimentoId, grammi: v.grammi, qb: !!v.qb })));
  return arrotondaNutrienti(sommaNutrienti(vc.map((v) => v.nutrienti)));
}
const cacheTot = new WeakMap();
function totaliOFF(catalogo, r) {
  let t = cacheTot.get(r);
  if (!t) { t = totaliVoci(catalogo, r.ingredienti); cacheTot.set(r, t); }
  return t;
}

/* ---------- Elenco ---------- */
const PAGINA = 30; // ricette mostrate alla volta (U16)
let posizioneSalvata = null; // { y, mostrati }: scroll e lunghezza dell'elenco prima di aprire un dettaglio

async function montaElenco(contenitore, ctx) {
  const { h, icona, apriFoglio, spunta } = ctx.ui;
  let frigo = null; // {disponibili: Set, maxMancanti}
  let mostrati = PAGINA;
  const radice = h('div', { class: 'ric md-pila' });
  contenitore.append(radice);

  const leggiPref = () => normalizzaPreferiti(ctx.store.leggi('preferiti', PREFERITI_PREDEFINITO));
  const campoCerca = h('input', { class: 'md-campo', type: 'search', placeholder: 'Cerca ricette o ingredienti', 'aria-label': 'Cerca ricette o ingredienti', value: filtri.testo, autocomplete: 'off', autocapitalize: 'none' });
  const zonaChip = h('div', { class: 'md-chip-gruppo ric-chip' });
  const zonaFiltri2 = h('div', { class: 'ric-filtri2' });
  const zonaRisultati = h('div', { class: 'md-pila' });

  campoCerca.addEventListener('input', () => { filtri.testo = campoCerca.value; disegnaRisultati(); });

  function chip(etichetta, attivo, onClick) {
    return h('button', { class: 'md-chip' + (attivo ? ' md-chip--attivo' : ''), type: 'button', 'aria-pressed': String(attivo), onClick }, etichetta);
  }
  const alterna = (chiave) => () => { filtri[chiave] = !filtri[chiave]; disegnaChip(); disegnaRisultati(); };
  function disegnaChip() {
    zonaChip.replaceChildren(...CATEGORIE.map((c) => chip(c.etichetta, filtri.categoria === c.valore, () => { filtri.categoria = c.valore; disegnaChip(); disegnaRisultati(); })),
      chip('Pranzo', filtri.pasto === 'pranzo', () => { filtri.pasto = filtri.pasto === 'pranzo' ? null : 'pranzo'; disegnaChip(); disegnaRisultati(); }),
      chip('Cena', filtri.pasto === 'cena', () => { filtri.pasto = filtri.pasto === 'cena' ? null : 'cena'; disegnaChip(); disegnaRisultati(); }),
      chip('★ Preferite', filtri.preferite, alterna('preferite')),
      chip('Recenti', filtri.recenti, alterna('recenti')));
  }
  function disegnaFiltri2() {
    const tutte = [...ctx.catalogo.ricette.values()];
    const tag = [...new Set([...TAG_VOCABOLARIO, ...tutte.flatMap((r) => r.tag ?? [])])].filter((t) => tutte.some((r) => (r.tag ?? []).includes(t)));
    const cucine = CUCINE.filter((c) => tutte.some((r) => r.cucina === c));
    const selTag = h('select', { class: 'md-campo', 'aria-label': 'Filtra per tag' }, h('option', { value: '' }, 'Tag: tutti'), tag.map((t) => h('option', { value: t, selected: filtri.tag === t }, t)));
    selTag.addEventListener('change', () => { filtri.tag = selTag.value || null; disegnaRisultati(); });
    const selCucina = h('select', { class: 'md-campo', 'aria-label': 'Filtra per cucina' }, h('option', { value: '' }, 'Cucina: tutte'), cucine.map((c) => h('option', { value: c, selected: filtri.cucina === c }, c)));
    selCucina.addEventListener('change', () => { filtri.cucina = selCucina.value || null; disegnaRisultati(); });
    zonaFiltri2.replaceChildren(selTag, selCucina);
  }

  function riga(r, mancanti, preferita) {
    const t = totaliOFF(ctx.catalogo, r);
    const nomi = (mancanti ?? []).map((id) => ctx.catalogo.alimenti.get(id)?.nome ?? id);
    return h('li', {}, h('a', { class: 'md-voce ric-voce', href: `#/ricette/${encodeURIComponent(r.id)}` },
      h('span', { class: 'md-voce__corpo' },
        h('span', { class: 'md-voce__titolo' }, preferita ? '★ ' : '', r.nome),
        h('span', { class: 'md-voce__dettaglio' }, `P ${formattaMacro(t.proteine)}${r.tempoMin ? ` · ${r.tempoMin} min` : ''}${(r.tag ?? []).length ? ` · ${r.tag.slice(0, 2).join(' · ')}` : ''}`),
        mancanti && mancanti.length > 0 && h('span', { class: 'ric-manca' }, `manca: ${nomi.join(', ')}`)),
      h('span', { class: 'md-voce__fine' }, `${formattaNumero(t.kcal)} kcal`)));
  }

  /** Elenco filtrato (testo, categoria, pasto, tag, cucina, preferite, recenti e, se attivo, frigo). */
  function calcolaElenco(fr = frigo) {
    return elencoFiltrato(ctx.catalogo, filtri, {
      preferiti: leggiPref().ricette, diario: ctx.store.leggi('diario', {}), frigo: fr,
    });
  }

  function descrizioneFiltri() {
    const d = [];
    if (filtri.testo.trim()) d.push(`"${filtri.testo.trim()}"`);
    if (filtri.categoria) d.push(CATEGORIE.find((c) => c.valore === filtri.categoria)?.etichetta ?? filtri.categoria);
    if (filtri.pasto) d.push(filtri.pasto === 'pranzo' ? 'Pranzo' : 'Cena');
    if (filtri.tag) d.push(filtri.tag);
    if (filtri.cucina) d.push(filtri.cucina);
    if (filtri.preferite) d.push('Preferite');
    if (filtri.recenti) d.push('Recenti');
    return d;
  }

  function togliFiltri() {
    Object.assign(filtri, { testo: '', categoria: null, pasto: null, tag: null, cucina: null, preferite: false, recenti: false });
    campoCerca.value = '';
    disegnaChip(); disegnaFiltri2(); disegnaRisultati();
  }

  function disegnaRisultati(azzera = true) {
    if (azzera) mostrati = PAGINA;
    const elenco = calcolaElenco();
    const pref = new Set(leggiPref().ricette);
    const attivi = descrizioneFiltri();
    const intestazione = [];
    if (frigo) {
      intestazione.push(h('div', { class: 'md-avviso md-avviso--info ric-frigo-barra' }, icona('frigo'),
        h('div', { class: 'ric-frigo-barra__testo' }, `Cosa ho in frigo: ${frigo.disponibili.size} ${frigo.disponibili.size === 1 ? 'alimento' : 'alimenti'}${frigo.maxMancanti ? ', anche con 1 mancante' : ''}`,
          attivi.length > 0 && h('span', { class: 'ric-frigo-barra__filtri' }, `Filtri attivi: ${attivi.join(' · ')}`)),
        attivi.length > 0 && h('button', { class: 'md-btn md-btn--fantasma', type: 'button', onClick: togliFiltri }, 'Togli filtri'),
        h('button', { class: 'md-btn md-btn--fantasma', type: 'button', onClick: () => foglioFrigo() }, 'Cambia'),
        h('button', { class: 'md-btn md-btn--fantasma', type: 'button', onClick: () => { frigo = null; disegnaRisultati(); } }, 'Esci')));
    }
    let corpo;
    if (elenco.length) {
      const visibili = elenco.slice(0, mostrati);
      corpo = [h('h2', { class: 'md-etichetta ric-conta' }, `${elenco.length} ${elenco.length === 1 ? 'ricetta' : 'ricette'}`), h('ul', { class: 'md-lista' }, visibili.map(({ r, mancanti }) => riga(r, mancanti, pref.has(r.id))))];
      if (elenco.length > visibili.length) {
        corpo.push(h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: () => { mostrati += PAGINA; disegnaRisultati(false); } },
          `Mostra altre (${elenco.length - visibili.length})`));
      }
    } else {
      const azioni = [];
      if (frigo && !frigo.maxMancanti) azioni.push(h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: () => { frigo = { ...frigo, maxMancanti: 1 }; disegnaRisultati(); } }, 'Ammetti 1 ingrediente mancante'));
      if (attivi.length) azioni.push(h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: togliFiltri }, 'Togli filtri'));
      corpo = [h('div', { class: 'md-vuoto' }, icona('ricette'),
        h('p', {}, frigo ? 'Nessuna ricetta con questi ingredienti.' : 'Nessuna ricetta trovata.'),
        attivi.length > 0 && h('p', { class: 'md-secondario' }, `Filtri attivi: ${attivi.join(' · ')}`),
        ...azioni)];
    }
    const nascoste = leggiRU(ctx).nascoste;
    zonaRisultati.replaceChildren(...[...intestazione, ...corpo,
      !frigo && nascoste.length > 0 && h('button', { class: 'md-btn md-btn--fantasma md-btn--blocco', type: 'button', onClick: foglioNascoste }, `Ricette nascoste (${nascoste.length})`)].filter(Boolean));
  }

  function foglioFrigo() {
    const dispensa = new Set(ctx.store.leggi('dispensa', []).filter((x) => x.grammi > 0).map((x) => x.alimentoId));
    const selezione = frigo ? new Set(frigo.disponibili) : dispensa;
    let maxMancanti = frigo ? frigo.maxMancanti : 0;
    const alimenti = [...ctx.catalogo.alimenti.values()].filter((a) => !a.base).sort((x, y) => x.nome.localeCompare(y.nome, 'it'));
    const campo = h('input', { class: 'md-campo', type: 'search', placeholder: 'Cerca un alimento…', 'aria-label': 'Cerca un alimento', autocomplete: 'off' });
    const lista = h('ul', { class: 'md-lista ric-frigo-lista' });
    const conta = h('p', { class: 'md-secondario' });
    const mostra = h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button' });
    const aggiornaConta = () => {
      conta.textContent = `${selezione.size} ${selezione.size === 1 ? 'alimento disponibile' : 'alimenti disponibili'}`;
      const n = calcolaElenco({ disponibili: selezione, maxMancanti }).length;
      mostra.textContent = n === 1 ? 'Mostra 1 ricetta' : `Mostra ${n} ricette`;
    };
    const disegna = () => {
      const q = normalizza(campo.value);
      const visibili = q
        ? alimenti.filter((a) => normalizza(a.nome).includes(q))
        : [...alimenti.filter((a) => selezione.has(a.id)), ...alimenti.filter((a) => !selezione.has(a.id))];
      lista.replaceChildren(...visibili.map((a) => h('li', {}, h('div', { class: 'md-voce' },
        spunta({ spuntato: selezione.has(a.id), etichetta: a.nome, onCambio: (v) => {
          if (v) selezione.add(a.id); else selezione.delete(a.id);
          campo.value = ''; // dopo ogni scelta si riparte dalla lista completa
          aggiornaConta();
          disegna();
        } }),
        h('span', { class: 'md-voce__corpo' }, h('span', { class: 'md-voce__titolo' }, a.nome))))));
      aggiornaConta();
    };
    campo.addEventListener('input', disegna);
    disegna();
    const sw = ctx.ui.interruttore({ acceso: maxMancanti === 1, etichetta: 'Anche con 1 ingrediente mancante', onCambio: (v) => {
      maxMancanti = v ? 1 : 0;
      aggiornaConta();
    } });
    const interruttore = h('div', { class: 'md-riga ric-interruttore' }, h('span', { class: 'ric-interruttore__testo' }, 'Anche con 1 ingrediente mancante'), sw);
    let foglio;
    mostra.addEventListener('click', () => {
      frigo = { disponibili: new Set(selezione), maxMancanti };
      foglio.chiudi(); disegnaRisultati();
    });
    const attivi = descrizioneFiltri();
    foglio = apriFoglio({
      titolo: 'Cosa ho in frigo',
      contenuto: h('div', { class: 'md-pila' },
        attivi.length > 0 && h('div', { class: 'md-avviso md-avviso--attenzione ric-frigo-filtri' },
          h('div', {}, `Restano attivi i filtri: ${attivi.join(' · ')}`),
          h('button', { class: 'md-btn md-btn--fantasma', type: 'button', onClick: () => { togliFiltri(); aggiornaConta(); } }, 'Togli filtri')),
        interruttore, campo, conta, lista, mostra),
    });
  }

  function foglioNascoste() {
    const ru = leggiRU(ctx);
    let foglio;
    const base = ctx.catalogo; // le nascoste non sono nel catalogo: si mostra l'id leggibile
    const lista = h('ul', { class: 'md-lista' }, ru.nascoste.map((id) => h('li', {}, h('div', { class: 'md-voce' },
      h('span', { class: 'md-voce__corpo' }, h('span', { class: 'md-voce__titolo' }, base.ricette.get(id)?.nome ?? id.replace(/-/g, ' '))),
      h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => {
        const r = leggiRU(ctx);
        scriviRU(ctx, { ...r, nascoste: r.nascoste.filter((x) => x !== id) });
        foglio.chiudi(); disegnaRisultati();
      } }, 'Ripristina')))));
    foglio = apriFoglio({ titolo: 'Ricette nascoste', contenuto: lista });
  }

  // Si ricorda scroll e lunghezza dell'elenco quando si apre un dettaglio, per ritrovarli al ritorno.
  zonaRisultati.addEventListener('click', (e) => {
    if (e.target.closest?.('a.ric-voce')) posizioneSalvata = { y: window.scrollY, mostrati };
  });

  radice.append(
    h('div', { class: 'ric-fisso' },
      h('div', { class: 'ric-cerca' }, campoCerca),
      zonaChip),
    zonaFiltri2,
    h('div', { class: 'md-riga ric-azioni' },
      h('button', { class: 'md-btn md-btn--secondario ric-azioni__frigo', type: 'button', onClick: foglioFrigo }, icona('frigo'), 'Cosa ho in frigo'),
      h('a', { class: 'md-btn md-btn--primario', href: '#/ricette/nuova' }, icona('aggiungi'), 'Nuova')),
    h('a', { class: 'md-btn md-btn--secondario md-btn--blocco ric-componi', href: '#/costruttore' }, icona('costruttore'), 'Componi un piatto'),
    zonaRisultati);
  disegnaChip();
  disegnaFiltri2();
  if (posizioneSalvata) {
    const { y, mostrati: m } = posizioneSalvata;
    posizioneSalvata = null;
    mostrati = Math.max(PAGINA, m);
    disegnaRisultati(false);
    window.scrollTo(0, y);
  } else disegnaRisultati();
}

/* ---------- Dettaglio ---------- */
async function montaDettaglio(contenitore, ctx, id) {
  const { h, icona, toast, conferma, vuoto, avviso } = ctx.ui;
  const cat = ctx.catalogo;
  const r = cat.ricette.get(id);
  if (!r) {
    contenitore.append(vuoto({ icona: 'ricette', testo: 'Ricetta non trovata.', azione: { etichetta: 'Torna alle ricette', onClick: () => ctx.naviga('ricette') } }));
    return;
  }
  // Un solo titolo (A2): l'intestazione dice "Ricetta", il nome è l'h1 nel contenuto; "‹ Ricette" è l'unico Indietro.
  ctx.impostaTitolo?.('Ricetta');
  document.title = `${r.nome} · Diet`;
  ctx.impostaIndietro?.('#/ricette', 'Ricette');
  const ru = leggiRU(ctx);
  const èUtente = ru.aggiunte.some((x) => x.id === id);
  const èModificata = !!ru.modificate[id];

  const off = vociPasto(cat, id, { tipo: 'OFF', pasto: 'pranzo' });
  const onPranzo = vociPasto(cat, id, { tipo: 'ON', pasto: 'pranzo' });
  const onCena = vociPasto(cat, id, { tipo: 'ON', pasto: 'cena' });
  const tOff = totaliVoci(cat, off);
  const tOnP = totaliVoci(cat, onPranzo);
  const tOnC = totaliVoci(cat, onCena);
  const nomeAl = (aid) => cat.alimenti.get(aid)?.nome ?? aid;
  const ml = (aid) => !!cat.alimenti.get(aid)?.ml;
  const paneCena = onCena.find((v) => v.aggiuntaON);

  const kcalLinea = (etichetta, t) => h('div', { class: 'ric-kcal' },
    h('span', { class: 'md-etichetta' }, etichetta),
    h('span', { class: 'ric-kcal__n md-num' }, formattaNumero(t.kcal), h('small', {}, ' kcal')),
    h('span', { class: 'md-secondario md-num' }, `P ${formattaMacro(t.proteine)} · C ${formattaMacro(t.carboidrati)} · G ${formattaMacro(t.grassi)} · F ${formattaMacro(t.fibre)}`));

  const tabella = h('table', { class: 'ric-tabella' },
    h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Ingrediente'), h('th', { scope: 'col', class: 'ric-tabella__n' }, 'OFF'), h('th', { scope: 'col', class: 'ric-tabella__n' }, 'Pranzo ON'))),
    h('tbody', {},
      off.map((v, i) => {
        const on = onPranzo[i];
        const cambia = !v.qb && on.grammi !== v.grammi;
        return h('tr', {}, h('td', {}, nomeAl(v.alimentoId)),
          h('td', { class: 'ric-tabella__n md-num', 'data-et': 'OFF' }, v.qb ? 'q.b.' : formattaQuantita(v.grammi, { ml: ml(v.alimentoId) })),
          h('td', { class: 'ric-tabella__n md-num' + (cambia ? ' ric-tabella__cambia' : ''), 'data-et': 'Pranzo ON' }, v.qb ? 'q.b.' : formattaQuantita(on.grammi, { ml: ml(v.alimentoId) })));
      }),
      paneCena && h('tr', { class: 'ric-tabella__nota' }, h('td', { colspan: '3' }, `Cena ON: +${formattaQuantita(paneCena.grammi)} ${nomeAl(paneCena.alimentoId).toLowerCase()}`))));

  const usaOggi = async (slot) => {
    try {
      const oggi = ctx.oggiISO();
      const diario = ctx.store.leggi('diario', {});
      const op = opzioniVista(ctx.store, oggi);
      // Stessi valori che Oggi mostra: tipo e pizza possono venire dal piano della settimana o dai giorni ON abituali, non solo dal diario.
      const prima = vistaGiorno(cat, diario, oggi, op);
      let nuovo; let messaggio;
      if (prima.pizza && slot === 'pranzo') {
        // Giorno pizza: il pranzo diventa questa ricetta (voci del pasto), la pizza resta per cena.
        const voci = vociPasto(cat, id, { tipo: prima.tipo, pasto: 'pranzo' });
        nuovo = conVociPasto(diario, oggi, 'pranzo', voci, 'ricetta');
        messaggio = 'Impostata come pranzo di oggi; stasera resta la pizza';
        if (prima.pasti.find((p) => p.slot === 'pranzo')?.modificato
          && !(await conferma('I grammi modificati del pranzo tornano al piano. Continuare?', { ok: 'Continua' }))) return;
      } else {
        if (prima.pizza && !(await conferma('Stasera è prevista la pizza: vuoi sostituirla con questa ricetta?', { ok: 'Sostituisci' }))) return;
        nuovo = conScelta(diario, oggi, prima.pizza ? { cena: id, pizza: false } : { [slot]: id }, { tipo: prima.tipo, pizza: prima.pizza });
        messaggio = `Impostata come ${slot} di oggi`;
        const perse = vociPerse(prima, vistaGiorno(cat, nuovo, oggi, op));
        if (perse.length && !(await conferma(`I grammi modificati di ${perse.map((p) => p.nome.toLowerCase()).join(' e ')} tornano al piano. Continuare?`, { ok: 'Continua' }))) return;
      }
      const dopo = vistaGiorno(cat, nuovo, oggi, op);
      // Diario e piano della settimana restano allineati (come "Altra…" in Oggi): la Spesa "dalla settimana" vede la nuova ricetta.
      ctx.annullabile(['diario', 'pianoSettimana'], () => {
        ctx.store.scrivi('diario', nuovo);
        ctx.store.scrivi('pianoSettimana', conPianoDaVista(ctx.store.leggi('pianoSettimana', {}), dopo));
      }, messaggio);
      ctx.naviga('oggi');
    } catch (e) { toast(e.message, { tipo: 'errore' }); }
  };

  const duplica = () => {
    const copia = { ...structuredClone(r), id: nuovoId(r.nome, cat.ricette), nome: `${r.nome} (copia)`, fonte: 'utente' };
    if (copia.categoria === 'menu') copia.categoria = 'primi';
    const x = leggiRU(ctx);
    scriviRU(ctx, { ...x, aggiunte: [...x.aggiunte, copia] });
    toast('Ricetta duplicata', { tipo: 'ok' });
    ctx.naviga(`ricette/${encodeURIComponent(copia.id)}/modifica`);
  };

  const elimina = async () => {
    const sicuro = await conferma(èUtente ? `Eliminare "${r.nome}"? Non si può annullare.` : `Nascondere "${r.nome}"? Potrai ripristinarla dall'elenco.`,
      { ok: èUtente ? 'Elimina' : 'Nascondi', pericolo: èUtente });
    if (!sicuro) return;
    const x = leggiRU(ctx);
    if (èUtente) scriviRU(ctx, { ...x, aggiunte: x.aggiunte.filter((a) => a.id !== id) });
    else scriviRU(ctx, { ...x, nascoste: [...new Set([...x.nascoste, id])] });
    toast(èUtente ? 'Ricetta eliminata' : 'Ricetta nascosta', { tipo: 'ok' });
    ctx.naviga('ricette');
  };

  const ripristina = async () => {
    if (!(await conferma('Tornare alla versione originale della ricetta?', { ok: 'Ripristina' }))) return;
    const x = leggiRU(ctx);
    const { [id]: _, ...resto } = x.modificate;
    scriviRU(ctx, { ...x, modificate: resto });
    ctx.naviga(`ricette/${encodeURIComponent(id)}`);
    toast('Ricetta originale ripristinata', { tipo: 'ok' });
  };

  // F8: stella dei preferiti (si aggiorna sul posto)
  const stellaPreferita = h('button', { class: 'md-btn md-btn--fantasma md-btn--icona ric-stella', type: 'button' });
  const disegnaStella = () => {
    const sì = èRicettaPreferita(ctx.store.leggi('preferiti', PREFERITI_PREDEFINITO), id);
    stellaPreferita.textContent = sì ? '★' : '☆';
    stellaPreferita.setAttribute('aria-pressed', String(sì));
    stellaPreferita.setAttribute('aria-label', sì ? 'Togli dai preferiti' : 'Aggiungi ai preferiti');
  };
  stellaPreferita.addEventListener('click', () => {
    const nuovo = alternaRicetta(normalizzaPreferiti(ctx.store.leggi('preferiti', PREFERITI_PREDEFINITO)), id);
    ctx.store.scrivi('preferiti', nuovo);
    toast(nuovo.ricette.includes(id) ? 'Aggiunta ai preferiti' : 'Tolta dai preferiti', { tipo: 'ok', durata: 1500 });
    disegnaStella();
  });
  disegnaStella();

  contenitore.append(h('div', { class: 'ric-dettaglio md-pila' },
    h('div', { class: 'md-riga' },
      h('h1', { class: 'ric-dettaglio__titolo' }, r.nome),
      stellaPreferita),
    h('div', { class: 'md-chip-gruppo' },
      h('span', { class: 'md-badge' }, r.categoria),
      (r.pasti ?? []).map((p) => h('span', { class: 'md-badge' }, p)),
      r.tempoMin && h('span', { class: 'md-badge' }, `${r.tempoMin} min`),
      r.cucina && h('span', { class: 'md-badge' }, r.cucina),
      èUtente && h('span', { class: 'md-badge md-badge--on' }, 'tua'),
      èModificata && h('span', { class: 'md-badge md-badge--off' }, 'modificata')),
    h('section', { class: 'md-card md-pila' }, kcalLinea('OFF', tOff), kcalLinea('Pranzo ON', tOnP), kcalLinea('Cena ON', tOnC)),
    h('section', { class: 'md-card' }, h('h2', { class: 'md-card__titolo ric-ch' }, 'Ingredienti'), tabella),
    r.procedimento && h('section', { class: 'md-card' }, h('h2', { class: 'md-card__titolo ric-ch' }, 'Procedimento'), h('p', {}, r.procedimento)),
    (r.tag ?? []).length > 0 && h('div', { class: 'md-chip-gruppo' }, r.tag.map((t) => h('span', { class: 'md-chip' }, t))),
    r.nota && avviso('info', r.nota),
    h('div', { class: 'ric-dettaglio__azioni' },
      quantePersone(ctx) > 1 && h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => apriCucinaPer(ctx, { titolo: `Cucina per ${quantePersone(ctx)}`, varianti: [
        { chiave: 'off', etichetta: 'OFF', voci: off }, { chiave: 'onp', etichetta: 'Pranzo ON', voci: onPranzo }, { chiave: 'onc', etichetta: 'Cena ON', voci: onCena }] }) }, `Cucina per ${quantePersone(ctx)}`),
      (r.pasti ?? []).includes('pranzo') && h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: () => usaOggi('pranzo') }, 'Usa oggi a pranzo'),
      (r.pasti ?? []).includes('cena') && h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: () => usaOggi('cena') }, 'Usa oggi a cena'),
      h('a', { class: 'md-btn md-btn--secondario', href: `#/ricette/${encodeURIComponent(id)}/modifica` }, icona('modifica'), 'Modifica'),
      h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: duplica }, 'Duplica'),
      èModificata && h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: ripristina }, 'Ripristina originale'),
      (èUtente || r.categoria !== 'menu') && h('button', { class: 'md-btn md-btn--pericolo', type: 'button', onClick: elimina }, èUtente ? 'Elimina' : 'Nascondi'))));
}

/* ---------- Editor (nuova / modifica) ---------- */
async function montaEditor(contenitore, ctx, id) {
  const { h, icona, toast, vuoto } = ctx.ui;
  const cat = ctx.catalogo;
  let ricetta;
  let esistente = false;
  if (id) {
    id = decodeURIComponent(id);
    ricetta = cat.ricette.get(id);
    if (!ricetta) {
      contenitore.append(vuoto({ icona: 'ricette', testo: 'Ricetta non trovata.', azione: { etichetta: 'Torna alle ricette', onClick: () => ctx.naviga('ricette') } }));
      return;
    }
    esistente = true;
  } else {
    ricetta = prendiBozza() ?? { nome: '', categoria: 'primi', pasti: ['pranzo'], ingredienti: [], procedimento: '', tag: [], cucina: 'italiana', tempoMin: 20 };
  }
  ctx.impostaTitolo?.('Ricetta');
  document.title = `${id ? 'Modifica ricetta' : 'Nuova ricetta'} · Diet`;
  ctx.impostaIndietro?.(id ? `#/ricette/${encodeURIComponent(id)}` : '#/ricette', id ? 'Ricetta' : 'Ricette');
  contenitore.append(h('div', { class: 'md-riga ric-editor__testa' },
    h('h1', {}, esistente ? 'Modifica ricetta' : 'Nuova ricetta')));
  disegnaEditor(contenitore, ctx, {
    ricetta, esistente,
    alAnnulla: () => ctx.naviga(id ? `ricette/${encodeURIComponent(id)}` : 'ricette'),
    alSalvataggio: (r) => {
      const ru = leggiRU(ctx);
      const aggiunte = [...ru.aggiunte];
      const modificate = { ...ru.modificate };
      const pos = aggiunte.findIndex((x) => x.id === r.id);
      if (pos >= 0) aggiunte[pos] = r;
      else if (esistente) modificate[r.id] = r;
      else aggiunte.push(r);
      scriviRU(ctx, { ...ru, aggiunte, modificate });
      toast('Ricetta salvata', { tipo: 'ok' });
      ctx.naviga(`ricette/${encodeURIComponent(r.id)}`);
    },
  });
}
