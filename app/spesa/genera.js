// Generazione della lista della spesa (SPEC §5.5). Modulo puro: nessun DOM, nessun accesso al dispositivo.
import { arrotonda } from '../nutrizione/calcolo.js';
import { porzioniAggiustate, ripartisciKcalExtra } from '../nutrizione/aggiustamento-porzioni.js';
import { vociPasto, vociFisso, vociDolce, SLOT_FISSI } from '../nutrizione/pasti.js';
import { limitaOspiti } from '../nucleo/migrazioni.js';
import { dolciDellaSelezione } from './dolci.js';

/** Persone di partenza (SPEC §4.8 'persone'): esattamente una principale. */
export const PERSONE_PREDEFINITE = [
  { id: 'daniele', nome: 'Daniele', principale: true },
  { id: 'papa', nome: 'Papà', principale: false },
];

/**
 * Fattore porzione di una persona (F12): moltiplica i grammi del piano di pranzi e cene.
 * Predefinito 1 (anche se manca o non è valido); limitato a 0,3–3.
 */
export function fattorePersona(p) {
  const f = Number(p?.fattore);
  return Number.isFinite(f) && f > 0 ? Math.min(3, Math.max(0.3, f)) : 1;
}

/** Somma dei fattori delle persone: il moltiplicatore di pranzi e cene (con fattori tutti 1 = numero di persone). */
export const moltiplicatorePersone = (persone) => persone.reduce((t, p) => t + fattorePersona(p), 0);

/** Ordina i reparti secondo un elenco di id (F13c): quelli non elencati restano in coda nell'ordine predefinito. */
export function ordinaReparti(reparti, ordine = null) {
  const base = [...reparti].sort((x, y) => x.ordine - y.ordine);
  if (!Array.isArray(ordine) || !ordine.length) return base;
  const pos = new Map(ordine.map((id, i) => [id, i]));
  return base.map((r, i) => ({ r, i })).sort((a, b) => (pos.get(a.r.id) ?? 1e6 + a.i) - (pos.get(b.r.id) ?? 1e6 + b.i)).map((x) => x.r);
}

/** Grammi della spesa: interi, oppure un decimale se < 10 g. */
function grammiSpesa(x) {
  return x < 10 ? arrotonda(x, 1) : arrotonda(x, 0);
}

/**
 * generaSpesa(catalogo, richiesta) → {reparti: [{id, nome, voci}], totaleVoci}
 * `giorno` è una chiave qualunque (nome del giorno 'lun'… nelle selezioni vecchie, data AAAA-MM-GG nella Spesa dal piano); `tipi` e `kcalExtra` usano la stessa chiave.
 * `richiesta.kcalExtra` = mappa giorno → kcal di mantenimento (entrano nelle porzioni come l'aggiustamento, W2).
 * Tutte le persone mangiano pranzi e cene; pasti fissi solo la persona principale.
 * Dolci (G3b): `richiesta.dolci` = [{ giorno, dolceId, persone }], un dolce per giorno con le persone che lo mangiano
 * (1 = solo la persona principale; le altre sono ospiti). Senza `dolci` vale il modo di prima: `includiDolce` + `dolceId`
 * per ogni giorno con pasti scelti, solo per la persona principale.
 * Ogni pasto scelto può avere `ospiti` (0–12): ognuno mangia una porzione del piano (fattore 1) di quel pasto, ingredienti
 * compresi tutti. Le voci con ospiti portano `grammiOspiti` (la parte dei grammi lordi che serve agli ospiti).
 * Il risultato porta anche una proprietà NON enumerabile `bevande` (Set di id di alimenti in ml),
 * usata da testoWhatsApp; non fa parte del contratto dei dati e non altera i confronti in profondità.
 */
export function generaSpesa(catalogo, richiesta) {
  const { pasti = [], tipi = {}, persone = [], giorni: giorniRichiesti = null, includiFissi = false, includiDolce = false, dolceId = null, dolci = null, dispensa = [], ordineReparti = null, aggiustamentoKcal = 0, kcalExtra = {}, cenaON = 'piano' } = richiesta;
  const acc = new Map();
  const aggiungi = (voce, molt, ospiti = 0) => {
    const e = acc.get(voce.alimentoId) ?? { lordo: 0, ospiti: 0, soloQb: true };
    if (!voce.qb) {
      e.lordo += voce.grammi * (molt + ospiti);
      e.ospiti += voce.grammi * ospiti;
      e.soloQb = false;
    }
    acc.set(voce.alimentoId, e);
  };

  // Moltiplicatori di pranzi e cene (F12). La persona principale segue il piano di Daniele: con un aggiustamento calorico
  // (F24) le sue porzioni A/D cambiano come in Oggi; le altre persone mangiano i grammi del piano per il loro fattore.
  const principale = persone.find((p) => p.principale);
  const moltPrincipale = principale ? fattorePersona(principale) : 0;
  const moltAltri = moltiplicatorePersone(persone) - moltPrincipale;
  // Giorno pizza (come in Oggi): pane ON non aggiunto a cena e nessun aggiustamento delle porzioni.
  const cenaPizza = catalogo.menu?.pizza?.cena;
  const giorniPizza = new Set(pasti.filter((s) => s.pasto === 'cena' && s.ricettaId === cenaPizza).map((s) => s.giorno));
  for (const sel of pasti) {
    const pizza = giorniPizza.has(sel.giorno);
    const ospiti = limitaOspiti(sel.ospiti);
    const tipo = tipi[sel.giorno] ?? 'OFF';
    // `sel.voci` (facoltativo): pasto con grammi già definiti (piatto composto o modificato in Oggi): si usano così, senza ricalcoli.
    const base = Array.isArray(sel.voci) ? sel.voci.map((v) => ({ ruolo: 'extra', qb: false, aggiuntaON: false, ...v }))
      : vociPasto(catalogo, sel.ricettaId, { tipo, pasto: sel.pasto, cenaON, senzaPaneON: pizza });
    // Come Oggi: aggiustamento + kcal del mantenimento di quel giorno (kcalExtra: { lun: 300, … }) → porzioni di pranzo e cena.
    const extra = pizza || Array.isArray(sel.voci) ? 0 : ripartisciKcalExtra((Number(aggiustamentoKcal) || 0) + (Number(kcalExtra?.[sel.giorno]) || 0))[sel.pasto] ?? 0;
    if (!extra || !moltPrincipale) {
      for (const v of base) aggiungi(v, moltAltri + moltPrincipale, ospiti);
      continue;
    }
    const agg = porzioniAggiustate({ slot: sel.pasto, voci: base }, extra, catalogo, catalogo.piano).voci;
    for (const v of base) if (moltAltri || ospiti) aggiungi(v, moltAltri, ospiti);
    for (const v of agg) aggiungi(v, moltPrincipale);
  }
  if (persone.some((p) => p.principale)) {
    // Con `giorni` (selezione dal piano) i pasti fissi valgono per ogni giorno scelto; altrimenti per i giorni con pasti.
    const giorni = Array.isArray(giorniRichiesti) ? giorniRichiesti : [...new Set(pasti.map((s) => s.giorno))];
    for (const g of giorni) {
      const tipo = tipi[g] ?? 'OFF';
      if (includiFissi) for (const slot of SLOT_FISSI) for (const v of vociFisso(catalogo, slot, tipo)) aggiungi(v, 1);
      if (!Array.isArray(dolci) && includiDolce && dolceId) for (const v of vociDolce(catalogo, dolceId)) aggiungi(v, 1);
    }
  }
  // Dolci giorno per giorno: ogni persona oltre la prima è un ospite (stessa porzione), anche per un giorno senza pasti scelti.
  if (Array.isArray(dolci)) {
    for (const d of dolciDellaSelezione({ dolci })) {
      for (const v of vociDolce(catalogo, d.dolceId)) aggiungi(v, 1, d.persone - 1);
    }
  }

  const inDisp = new Map(dispensa.map((d) => [d.alimentoId, d.grammi]));
  const voci = [];
  const bevande = new Set();
  for (const [id, e] of acc) {
    const a = catalogo.alimenti.get(id);
    if (!a) throw new Error('Alimento sconosciuto: ' + id);
    if (a.ml) bevande.add(id);
    if (e.soloQb) {
      voci.push({
        alimentoId: id, nome: a.nome, reparto: a.reparto, qb: true,
        grammiLordi: null, grammiDispensa: null, grammi: null, unita: null, confezioni: null,
        inDispensa: inDisp.has(id),
      });
      continue;
    }
    const disp = inDisp.get(id) ?? 0;
    const netto = Math.max(0, e.lordo - disp);
    let unita = null;
    if (a.unita && netto > 0) {
      const q = Math.ceil(netto / a.unita.grammi - 1e-9);
      unita = { n: q, nome: q === 1 ? a.unita.nome : a.unita.plurale };
    }
    const confezioni = a.confezione && netto > 0
      ? { n: Math.ceil(netto / a.confezione.grammi - 1e-9), nome: a.confezione.nome }
      : null;
    voci.push({
      alimentoId: id, nome: a.nome, reparto: a.reparto, qb: false,
      grammiLordi: grammiSpesa(e.lordo), grammiDispensa: disp, grammi: grammiSpesa(netto),
      unita, confezioni, inDispensa: e.lordo > 0 && netto === 0,
      ...(e.ospiti > 0 ? { grammiOspiti: grammiSpesa(e.ospiti) } : {}),
    });
  }

  const reparti = ordinaReparti(catalogo.reparti, ordineReparti)
    .map((r) => ({
      id: r.id, nome: r.nome,
      voci: voci.filter((v) => v.reparto === r.id).sort((x, y) => x.nome.localeCompare(y.nome, 'it')),
    }))
    .filter((r) => r.voci.length > 0);
  const risultato = { reparti, totaleVoci: voci.length };
  Object.defineProperty(risultato, 'bevande', { value: bevande, enumerable: false });
  return risultato;
}

/** Pranzo e cena (opzione 0 = A, 1 = B) dei giorni indicati. */
export function pastiDiGiorniInteri(catalogo, giorni, opzione = 0) {
  const out = [];
  for (const g of giorni) {
    const riga = catalogo.menu.giorni.find((x) => x.giorno === g);
    if (!riga) continue;
    out.push({ giorno: g, pasto: 'pranzo', ricettaId: riga.pranzo[opzione] });
    out.push({ giorno: g, pasto: 'cena', ricettaId: riga.cena[opzione] });
  }
  return out;
}

/* ---------- Prodotti dal database nella lista ---------- */
/** Limite dei grammi di un prodotto aggiunto a mano (anche per il pacchetto di condivisione). */
export const MAX_GRAMMI_PRODOTTO = 100000;

/** Una voce a mano è un prodotto del database se porta `alimentoId` e grammi validi (le voci di solo testo no). */
export const eProdotto = (m) => typeof m?.alimentoId === 'string' && m.alimentoId.length > 0
  && Number.isFinite(m?.grammi) && m.grammi > 0 && m.grammi <= MAX_GRAMMI_PRODOTTO;

/** Voce a mano per un alimento del database: `testo` resta il nome (le versioni vecchie la leggono come voce di testo). */
export function nuovoProdotto(alimento, grammi, { id, ricorrente = false } = {}) {
  return {
    id, testo: alimento.nome ?? alimento.id, reparto: alimento.reparto ?? 'altro',
    alimentoId: alimento.id, grammi: Math.min(MAX_GRAMMI_PRODOTTO, Math.max(0.1, arrotonda(grammi, 1))),
    ...(ricorrente ? { ricorrente: true } : {}),
  };
}

/**
 * Distribuisce lista e voci a mano nei reparti: i prodotti del database (alimento presente nel catalogo) vanno nel reparto
 * del loro alimento, insieme alle voci della lista; le voci di solo testo (e i prodotti di un alimento sconosciuto) restano a parte.
 * → { reparti: [{ id, nome, voci, prodotti }], testi: [voce a mano] }; i reparti vuoti non compaiono.
 */
export function repartiConProdotti(lista, vociManuali, catalogo, ordineReparti = null) {
  const prodotti = [];
  const testi = [];
  for (const m of vociManuali ?? []) (eProdotto(m) && catalogo.alimenti.get(m.alimentoId) ? prodotti : testi).push(m);
  const dellaLista = new Map((lista?.reparti ?? []).map((r) => [r.id, r.voci]));
  const reparti = ordinaReparti(catalogo.reparti, ordineReparti).map((r) => ({
    id: r.id, nome: r.nome, voci: dellaLista.get(r.id) ?? [],
    prodotti: prodotti.filter((m) => catalogo.alimenti.get(m.alimentoId).reparto === r.id),
  })).filter((r) => r.voci.length || r.prodotti.length);
  return { reparti, testi };
}
