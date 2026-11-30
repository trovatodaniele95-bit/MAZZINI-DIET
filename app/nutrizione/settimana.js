// Contatore settimanale di frequenze e limiti del piano (F1). Modulo puro: niente DOM, niente store.
//
// Riceve le viste dei giorni della settimana (vistaGiorno) e conta, tra pranzo e cena non saltati, i gruppi di proteina (`gruppoB`
// degli alimenti), le pizze, i limiti "massimo 1 a settimana" (tabella B) e, dagli extra preimpostati, spritz e dolci veri.
// Le frequenze del piano sono mostrate come INDICATORE (non come blocco): vedi docs/piano-sorgente.md §5 "Frequenze settimanali".

const GRUPPI = ['legumi', 'pesce-magro', 'pesce-grasso', 'pesce-scatola', 'carne-bianca', 'carne-rossa', 'uova', 'latticini', 'vegetale'];

/** Gruppi di proteina presenti in un elenco di voci [{ alimentoId, grammi, qb? }]. */
export function gruppiDelleVoci(catalogo, voci) {
  const g = new Set();
  for (const v of voci ?? []) {
    if (v.qb || !(v.grammi > 0)) continue;
    const a = catalogo.alimenti.get(v.alimentoId);
    if (a?.gruppoB) g.add(a.gruppoB);
  }
  return g;
}

/** Chiavi di frequenza (legumi, pesce, carneBianca…) toccate da un insieme di gruppi. */
function chiaviDiFrequenza(gruppi) {
  const k = new Set();
  if (gruppi.has('legumi')) k.add('legumi');
  if (gruppi.has('pesce-magro') || gruppi.has('pesce-grasso') || gruppi.has('pesce-scatola')) k.add('pesce');
  if (gruppi.has('pesce-grasso')) k.add('pesceGrasso');
  if (gruppi.has('carne-bianca')) k.add('carneBianca');
  if (gruppi.has('carne-rossa')) k.add('carneRossa');
  if (gruppi.has('uova')) k.add('uova');
  if (gruppi.has('latticini')) k.add('latticini');
  return k;
}

/** Frequenze che una ricetta del catalogo conta (per il badge "già fatto N volte" e l'ordinamento). */
export function frequenzeRicetta(catalogo, ricettaId) {
  const r = catalogo.ricette.get(ricettaId);
  if (!r) return new Set();
  return chiaviDiFrequenza(gruppiDelleVoci(catalogo, r.ingredienti));
}

export const ETICHETTE_FREQUENZE = {
  legumi: 'Legumi', pesce: 'Pesce', pesceGrasso: 'Pesce grasso', carneBianca: 'Carne bianca', carneRossa: 'Carne rossa',
  uova: 'Uova', latticini: 'Latticini', pizza: 'Pizza',
};
const ORDINE = ['legumi', 'pesce', 'pesceGrasso', 'carneBianca', 'carneRossa', 'uova', 'latticini', 'pizza'];

/**
 * contaSettimana(catalogo, viste) → { frequenze: {legumi, pesce, pesceGrasso, carneBianca, carneRossa, uova, latticini, pizza},
 *   gruppi: {<gruppoB>: n}, limiti: {<alimentoId>: n}, spritz, dolciVeri, pastiContati }.
 * `viste` = viste dei giorni da contare (di solito i 7 della settimana).
 */
export function contaSettimana(catalogo, viste) {
  const frequenze = Object.fromEntries(ORDINE.map((k) => [k, 0]));
  const gruppi = Object.fromEntries(GRUPPI.map((k) => [k, 0]));
  const limitiTabella = (catalogo.piano?.tabelle?.B ?? []).filter((b) => b.maxSettimana != null);
  const limiti = Object.fromEntries(limitiTabella.map((b) => [b.alimentoId, 0]));
  let spritz = 0; let dolciVeri = 0; let pastiContati = 0;
  for (const v of viste ?? []) {
    if (!v) continue;
    if (v.pizza) frequenze.pizza++;
    for (const e of v.extra ?? []) {
      if (e.preset === 'pizza') frequenze.pizza++;
      else if (e.preset === 'spritz') spritz++;
      else if (e.preset === 'dolce-vero') dolciVeri++;
    }
    for (const p of v.pasti ?? []) {
      if ((p.slot !== 'pranzo' && p.slot !== 'cena') || p.stato === 'saltato') continue;
      pastiContati++;
      const voci = p.voci.map((x) => ({ alimentoId: x.alimentoId, grammi: x.grammi, qb: x.qb }));
      const g = gruppiDelleVoci(catalogo, voci);
      for (const x of g) gruppi[x] = (gruppi[x] ?? 0) + 1;
      for (const k of chiaviDiFrequenza(g)) frequenze[k]++;
      for (const b of limitiTabella) if (voci.some((x) => x.alimentoId === b.alimentoId && x.grammi > 0)) limiti[b.alimentoId]++;
    }
  }
  return { frequenze, gruppi, limiti, spritz, dolciVeri, pastiContati };
}

function intervalloFrequenza(piano, chiave) {
  const f = piano?.regole?.frequenze?.[chiave];
  if (f == null) return null;
  return Array.isArray(f) ? [f[0], f[1]] : [f, f];
}

/**
 * Righe da mostrare: [{ id, etichetta, n, min, max, stato: 'sotto'|'ok'|'sopra' }].
 * 'sotto' = non ancora raggiunta (normale a inizio settimana); 'sopra' = oltre il numero del piano (indicativo).
 */
export function valutaSettimana(conteggi, piano) {
  const righe = [];
  for (const id of ORDINE) {
    const t = intervalloFrequenza(piano, id);
    if (!t) continue;
    const n = conteggi.frequenze[id] ?? 0;
    righe.push({ id, etichetta: ETICHETTE_FREQUENZE[id], n, min: t[0], max: t[1], stato: n < t[0] ? 'sotto' : n > t[1] ? 'sopra' : 'ok' });
  }
  return righe;
}

/** Testo compatto "legumi 3/4 · pesce 5/3 · …". */
export function testoSettimana(righe) {
  return righe.map((r) => `${r.etichetta.toLowerCase()} ${r.n}/${r.max}`).join(' · ');
}

/** Avvisi gialli: [{ id, testo }]. Informativi, mai bloccanti. */
export function avvisiSettimana(conteggi, catalogo) {
  const piano = catalogo.piano;
  const out = [];
  const maxPizza = intervalloFrequenza(piano, 'pizza')?.[1] ?? 1;
  if (conteggi.frequenze.pizza > maxPizza) {
    const n = conteggi.frequenze.pizza;
    out.push({ id: 'pizza', testo: `${n === 2 ? 'Seconda' : `${n}ª`} pizza della settimana: quella sera niente dolce.` });
  }
  for (const [id, n] of Object.entries(conteggi.limiti)) {
    const max = (piano.tabelle.B.find((b) => b.alimentoId === id)?.maxSettimana) ?? 1;
    if (n > max) out.push({ id, testo: `${catalogo.alimenti.get(id)?.nome ?? id}: massimo ${max} ${max === 1 ? 'volta' : 'volte'} a settimana (previsto ${n}).` });
  }
  if (conteggi.spritz > 2) out.push({ id: 'spritz', testo: `Spritz: ${conteggi.spritz} questa settimana, il piano ne ammette fino a 2. Togli il dolce o il pane della cena.` });
  else if (conteggi.spritz > 0) out.push({ id: 'spritz', testo: `Spritz: ${conteggi.spritz} su 2. Quando lo bevi togli il dolce o il pane della cena.` });
  if (conteggi.dolciVeri > 2) out.push({ id: 'dolce-vero', testo: `Dolci "veri": ${conteggi.dolciVeri} questa settimana, il piano indica 1–2.` });
  return out;
}
