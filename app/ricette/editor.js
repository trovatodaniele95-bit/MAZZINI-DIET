// Editor delle ricette dell'utente (SPEC §6.3). Salva in 'ricette-utente' (SPEC §4.8).
import { calcolaVoci, sommaNutrienti, arrotondaNutrienti } from '../nutrizione/calcolo.js';
import { formattaNumero, formattaMacro } from '../nucleo/numeri.js';

export const RICETTE_UTENTE_PREDEFINITO = { aggiunte: [], modificate: {}, nascoste: [] };
export const CATEGORIE_MODIFICABILI = [
  { valore: 'primi', etichetta: 'Primi' }, { valore: 'legumi', etichetta: 'Legumi' },
  { valore: 'secondi', etichetta: 'Secondi' }, { valore: 'veloci', etichetta: 'Veloci' },
];
export const CUCINE = ['italiana', 'mediterranea', 'greca', 'mediorientale', 'asiatica', 'indiana', 'messicana', 'altra'];
export const TAG_VOCABOLARIO = [
  'carne-bianca', 'carne-rossa', 'pesce-magro', 'pesce-grasso', 'pesce-scatola', 'uova', 'latticini', 'vegetale', 'legumi',
  'pasta', 'riso', 'cereali', 'pane', 'patate', 'gnocchi',
  'veloce', 'forno', 'padella', 'griglia', 'umido', 'zuppa', 'insalata', 'piatto-freddo', 'da-portare', 'piccante',
  'inverno', 'estate',
];

// Bozza passata da un'altra schermata (es. "Salva come ricetta" del Costruttore).
let bozzaInAttesa = null;
export function impostaBozza(ricetta) { bozzaInAttesa = ricetta; }
export function prendiBozza() { const b = bozzaInAttesa; bozzaInAttesa = null; return b; }

export const slug = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'ricetta';

export function nuovoId(nome, esistenti) {
  for (let i = 0; i < 50; i++) {
    const id = `utente-${slug(nome)}-${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`;
    if (!esistenti.has(id)) return id;
  }
  return `utente-${slug(nome)}-${Date.now() % 10000}`;
}

/** Ruolo proposto dalla categoria dell'alimento: A (solo se in tabella A), B, C, D → stesso ruolo; E/X → extra. */
export function ruoloProposto(catalogo, alimento) {
  const c = alimento.categoria;
  if (c === 'A') return catalogo.piano.tabelle.A.some((x) => x.alimentoId === alimento.id) ? 'A' : 'extra';
  if (c === 'B' || c === 'C' || c === 'D') return c;
  return 'extra';
}

/**
 * Disegna l'editor. `ricetta` = ricetta da modificare o bozza (senza id per una nuova).
 * `alSalvataggio(ricetta)` e `alAnnulla()` chiudono il flusso.
 */
export function disegnaEditor(contenitore, ctx, { ricetta, esistente, alSalvataggio, alAnnulla }) {
  const { h, icona, campoGrammi, selettoreAlimento, apriFoglio, avviso, toast } = ctx.ui;
  const cat = ctx.catalogo;
  const bozza = structuredClone(ricetta);
  bozza.ingredienti ??= [];
  bozza.tag ??= [];
  bozza.pasti ??= ['pranzo'];
  const alimento = (id) => cat.alimenti.get(id);
  const categorie = esistente && !CATEGORIE_MODIFICABILI.some((c) => c.valore === bozza.categoria)
    ? [...CATEGORIE_MODIFICABILI, { valore: bozza.categoria, etichetta: bozza.categoria === 'menu' ? 'Menù' : bozza.categoria }]
    : CATEGORIE_MODIFICABILI;
  if (!bozza.categoria) bozza.categoria = 'primi';
  if (!bozza.cucina) bozza.cucina = 'italiana';

  const zonaIngredienti = h('div', { class: 'md-pila' });
  const zonaMacro = h('div', {});
  const errore = h('p', { class: 'md-campo-errore', role: 'alert', hidden: true });

  function macro() {
    const voci = calcolaVoci(cat.alimenti, bozza.ingredienti.filter((i) => alimento(i.alimentoId)).map((i) => ({ alimentoId: i.alimentoId, grammi: i.grammi, qb: !!i.qb })));
    const t = arrotondaNutrienti(sommaNutrienti(voci.map((v) => v.nutrienti)));
    zonaMacro.replaceChildren(h('div', { class: 'md-card ric-macro', 'aria-live': 'polite' },
      h('span', { class: 'ric-macro__kcal md-num' }, formattaNumero(t.kcal), h('small', {}, ' kcal')),
      h('span', { class: 'md-num md-secondario' }, `P ${formattaMacro(t.proteine)} · C ${formattaMacro(t.carboidrati)} · G ${formattaMacro(t.grassi)} · F ${formattaMacro(t.fibre)}`)));
  }

  function disegnaIngredienti() {
    zonaIngredienti.replaceChildren(...bozza.ingredienti.map((ing, i) => {
      const a = alimento(ing.alimentoId);
      const ruolo = h('select', { class: 'md-campo ric-ing__ruolo', 'aria-label': `Ruolo di ${a?.nome ?? ing.alimentoId}` },
        ['A', 'B', 'C', 'D', 'extra'].map((r) => h('option', { value: r, selected: ing.ruolo === r }, r === 'extra' ? 'extra' : r)));
      ruolo.addEventListener('change', () => { ing.ruolo = ruolo.value; });
      const qb = h('button', { class: 'md-chip' + (ing.qb ? ' md-chip--attivo' : ''), type: 'button', 'aria-pressed': String(!!ing.qb), onClick: () => {
        ing.qb = !ing.qb;
        if (ing.qb) ing.grammi = 0; else if (!ing.grammi) ing.grammi = 10;
        disegnaIngredienti(); macro();
      } }, 'q.b.');
      return h('div', { class: 'md-card ric-ing' },
        h('div', { class: 'md-riga md-riga--spazio' },
          h('strong', {}, a?.nome ?? ing.alimentoId),
          h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Rimuovi ${a?.nome ?? ing.alimentoId}`, onClick: () => { bozza.ingredienti.splice(i, 1); disegnaIngredienti(); macro(); } }, icona('elimina'))),
        h('div', { class: 'ric-ing__riga' },
          ing.qb ? h('span', { class: 'md-secondario' }, 'quanto basta') : campoGrammi({ valore: ing.grammi, passo: ing.grammi < 20 ? 1 : 5, ml: !!a?.ml, onCambio: (g) => { ing.grammi = g; macro(); } }),
          qb, ruolo));
    }));
    if (!bozza.ingredienti.length) zonaIngredienti.append(h('p', { class: 'md-secondario' }, 'Nessun ingrediente: aggiungine almeno uno.'));
  }

  function aggiungiIngrediente() {
    let foglio;
    foglio = apriFoglio({
      titolo: 'Aggiungi ingrediente',
      contenuto: selettoreAlimento({
        catalogo: cat,
        onScelta: (a) => {
          bozza.ingredienti.push({ alimentoId: a.id, grammi: a.unita?.grammi ?? 100, ruolo: ruoloProposto(cat, a) });
          foglio.chiudi(); disegnaIngredienti(); macro();
        },
      }),
    });
  }

  const campoNome = h('input', { class: 'md-campo', type: 'text', value: bozza.nome ?? '', placeholder: 'Es. Pasta e zucchine', autocomplete: 'off', 'aria-label': 'Nome della ricetta' });
  campoNome.addEventListener('input', () => { bozza.nome = campoNome.value; });
  // Nome proposto (es. da "Salva come ricetta"): selezionato al focus, si sovrascrive scrivendo.
  campoNome.addEventListener('focus', () => { if (!esistente && campoNome.value) campoNome.select(); });
  const selCategoria = h('select', { class: 'md-campo', 'aria-label': 'Categoria' }, categorie.map((c) => h('option', { value: c.valore, selected: c.valore === bozza.categoria }, c.etichetta)));
  selCategoria.addEventListener('change', () => { bozza.categoria = selCategoria.value; });
  const selCucina = h('select', { class: 'md-campo', 'aria-label': 'Cucina' }, CUCINE.map((c) => h('option', { value: c, selected: c === bozza.cucina }, c)));
  selCucina.addEventListener('change', () => { bozza.cucina = selCucina.value; });
  const campoTempo = h('input', { class: 'md-campo', type: 'number', inputmode: 'numeric', min: '1', value: bozza.tempoMin ?? '', 'aria-label': 'Tempo in minuti' });
  campoTempo.addEventListener('input', () => { bozza.tempoMin = parseInt(campoTempo.value, 10) || null; });
  const campoProc = h('textarea', { class: 'md-campo', rows: '4', placeholder: 'Procedimento (2–4 frasi)', 'aria-label': 'Procedimento' }, bozza.procedimento ?? '');
  campoProc.addEventListener('input', () => { bozza.procedimento = campoProc.value; });

  const chipPasto = (p, etichetta) => {
    const b = h('button', { class: 'md-chip', type: 'button', onClick: () => {
      const i = bozza.pasti.indexOf(p);
      if (i >= 0) { if (bozza.pasti.length > 1) bozza.pasti.splice(i, 1); } else bozza.pasti.push(p);
      agg();
    } }, etichetta);
    const agg = () => { b.className = 'md-chip' + (bozza.pasti.includes(p) ? ' md-chip--attivo' : ''); b.setAttribute('aria-pressed', String(bozza.pasti.includes(p))); };
    agg();
    return b;
  };
  const chipTag = (t) => {
    const b = h('button', { class: 'md-chip', type: 'button', onClick: () => {
      const i = bozza.tag.indexOf(t);
      if (i >= 0) bozza.tag.splice(i, 1); else bozza.tag.push(t);
      agg();
    } }, t);
    const agg = () => { b.className = 'md-chip' + (bozza.tag.includes(t) ? ' md-chip--attivo' : ''); b.setAttribute('aria-pressed', String(bozza.tag.includes(t))); };
    agg();
    return b;
  };
  // Tag già presenti ma fuori vocabolario (ricette importate): restano selezionabili.
  const tuttiITag = [...new Set([...TAG_VOCABOLARIO, ...bozza.tag])];

  function salva() {
    const nome = (bozza.nome ?? '').trim();
    const problemi = [];
    if (!nome) problemi.push('Scrivi il nome della ricetta.');
    if (!bozza.ingredienti.length) problemi.push('Aggiungi almeno un ingrediente.');
    if (bozza.ingredienti.some((i) => !i.qb && !(i.grammi > 0))) problemi.push('Ogni ingrediente ha bisogno dei grammi (o di q.b.).');
    const tabA = new Set(cat.piano.tabelle.A.map((x) => x.alimentoId));
    const fuoriA = bozza.ingredienti.find((i) => i.ruolo === 'A' && !tabA.has(i.alimentoId));
    if (fuoriA) problemi.push(`${alimento(fuoriA.alimentoId)?.nome ?? fuoriA.alimentoId}: il ruolo A è solo per i carboidrati della tabella A. Scegli un altro ruolo.`);
    if (problemi.length) { errore.textContent = problemi.join(' '); errore.hidden = false; errore.scrollIntoView({ block: 'nearest' }); return; }
    errore.hidden = true;
    const risultato = {
      ...bozza, nome,
      ingredienti: bozza.ingredienti.map((i) => {
        const o = { alimentoId: i.alimentoId, grammi: i.qb ? 0 : i.grammi, ruolo: i.ruolo };
        if (i.qb) o.qb = true;
        if (i.grammiON != null) o.grammiON = i.grammiON;
        return o;
      }),
      procedimento: (bozza.procedimento ?? '').trim(),
      tag: bozza.tag,
      tempoMin: bozza.tempoMin ?? null,
      nota: bozza.nota ?? '',
    };
    if (!risultato.id) { risultato.id = nuovoId(nome, cat.ricette); risultato.fonte = 'utente'; }
    try { alSalvataggio(risultato); } catch (e) { toast(e.message, { tipo: 'errore' }); }
  }

  disegnaIngredienti();
  macro();
  contenitore.append(h('div', { class: 'ric-editor md-pila' },
    h('div', { class: 'md-campo-gruppo' }, h('label', {}, 'Nome'), campoNome),
    h('div', { class: 'md-campo-gruppo' }, h('label', {}, 'Categoria'), selCategoria),
    h('div', { class: 'md-campo-gruppo' }, h('label', {}, 'Per quale pasto'), h('div', { class: 'md-chip-gruppo' }, chipPasto('pranzo', 'Pranzo'), chipPasto('cena', 'Cena'))),
    h('div', { class: 'md-etichetta' }, 'Ingredienti (grammi a crudo, giorno OFF)'),
    zonaIngredienti,
    h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: aggiungiIngrediente }, icona('aggiungi'), 'Aggiungi ingrediente'),
    zonaMacro,
    h('div', { class: 'md-campo-gruppo' }, h('label', {}, 'Procedimento'), campoProc),
    h('div', { class: 'md-campo-gruppo' }, h('label', {}, 'Tag'), h('div', { class: 'md-chip-gruppo' }, tuttiITag.map(chipTag))),
    h('div', { class: 'ric-editor__due' },
      h('div', { class: 'md-campo-gruppo' }, h('label', {}, 'Cucina'), selCucina),
      h('div', { class: 'md-campo-gruppo' }, h('label', {}, 'Tempo (min)'), campoTempo)),
    errore,
    h('div', { class: 'md-foglio__azioni' },
      h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: alAnnulla }, 'Annulla'),
      h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: salva }, 'Salva ricetta')),
    avviso('info', 'I grammi sono quelli del giorno OFF: nei giorni ON il carboidrato A si scala da solo.')));
}
