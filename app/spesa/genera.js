// Generazione della lista della spesa (SPEC §5.5). Modulo puro: nessun DOM, nessun accesso al dispositivo.
import { arrotonda } from '../nutrizione/calcolo.js';
import { vociPasto, vociFisso, vociDolce, SLOT_FISSI } from '../nutrizione/pasti.js';
import { GIORNI } from '../nucleo/date.js';

/** Persone di partenza (SPEC §4.8 'persone'): esattamente una principale. */
export const PERSONE_PREDEFINITE = [
  { id: 'daniele', nome: 'Daniele', principale: true },
  { id: 'papa', nome: 'Papà', principale: false },
];

/** Grammi della spesa: interi, oppure un decimale se < 10 g. */
function grammiSpesa(x) {
  return x < 10 ? arrotonda(x, 1) : arrotonda(x, 0);
}

/**
 * generaSpesa(catalogo, richiesta) → {reparti: [{id, nome, voci}], totaleVoci}
 * Tutte le persone mangiano pranzi e cene; pasti fissi e dolce solo la persona principale.
 * Il risultato porta anche una proprietà NON enumerabile `bevande` (Set di id di alimenti in ml),
 * usata da testoWhatsApp; non fa parte del contratto dei dati e non altera i confronti in profondità.
 */
export function generaSpesa(catalogo, richiesta) {
  const { pasti = [], tipi = {}, persone = [], includiFissi = false, includiDolce = false, dolceId = null, dispensa = [] } = richiesta;
  const acc = new Map();
  const aggiungi = (voce, molt) => {
    const e = acc.get(voce.alimentoId) ?? { lordo: 0, soloQb: true };
    if (!voce.qb) {
      e.lordo += voce.grammi * molt;
      e.soloQb = false;
    }
    acc.set(voce.alimentoId, e);
  };

  const n = persone.length;
  for (const sel of pasti) {
    const tipo = tipi[sel.giorno] ?? 'OFF';
    for (const v of vociPasto(catalogo, sel.ricettaId, { tipo, pasto: sel.pasto })) aggiungi(v, n);
  }
  if (persone.some((p) => p.principale)) {
    const giorni = GIORNI.filter((g) => pasti.some((s) => s.giorno === g));
    for (const g of giorni) {
      const tipo = tipi[g] ?? 'OFF';
      if (includiFissi) for (const slot of SLOT_FISSI) for (const v of vociFisso(catalogo, slot, tipo)) aggiungi(v, 1);
      if (includiDolce && dolceId) for (const v of vociDolce(catalogo, dolceId)) aggiungi(v, 1);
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
    });
  }

  const reparti = [...catalogo.reparti]
    .sort((x, y) => x.ordine - y.ordine)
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
