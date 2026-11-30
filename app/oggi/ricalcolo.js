// Ricalcolo dei pasti dopo uno sgarro (G1). Modulo puro: niente DOM, niente store.
//
// Quando un pasto supera il suo obiettivo (kcal o macro), si propone di ridurre un altro pasto tra pranzo e cena che non è
// ancora stato mangiato, così il giorno rientra negli obiettivi. Regole (DECISIONI.md punto 40):
//  - si riducono prima i grassi (ruolo D) e poi i carboidrati (ruolo A), a passi di 5 g;
//  - le proteine (B) non scendono mai sotto l'80% della quantità del piano; le verdure (C) non si toccano;
//  - nessuna voce va sotto 0; i pasti fissi (colazione, shake, caffè) e quelli già mangiati o saltati non si toccano;
//  - se l'eccesso non si assorbe tutto, la proposta riporta il residuo.
// Lavora sui totali reali del pasto (`totaliReali` di vistaGiorno: voci del pasto + fuori piano), qualunque sia l'origine
// delle voci (piano, "Modifica grammi", costruttore libero, dolci).
//
// API per altri pacchetti (G2 costruttore libero, G3 dolci):
//   vistaPianoPura(catalogo, diario, data, opzioni, slots)   vista senza le modifiche dei pasti `slots` (base per il limite sulle proteine)
//   pastoSupera(pasto)                                       { supera, eccesso }  eccesso rispetto all'obiettivo del pasto
//   proposteRicalcolo(vista, slot, { vistaPiano })           { successivo, precedente }  proposte possibili per un pasto in eccesso
//   proponiRicalcolo(vista, slot, direzione, { vistaPiano })  una proposta { daSlot, slot, modifiche, vociNuove, residuo, ... } o null
//   applicaRicalcolo(diario, data, proposta)                 nuovo diario (le voci del pasto ricalcolato, origine 'ricalcolo')
// Recupero del resto (G1b): quando dopo la proposta resta un residuo significativo (residuoSignificativo) lo si può distribuire:
//   proposteRecupero(contesto, proposta)                     { oggi, domani, giorni2 }  piani di recupero possibili (null se non c'è nulla da ridurre)
//   proponiRecupero(contesto, proposta, ambito)              un piano { giorni, scritture, residuo, completo, ... } o null; ambito 'oggi' | 'domani' | 'giorni2'
//   applicaRecupero(diario, piano)                           nuovo diario con tutte le scritture insieme (un solo Annulla per chi chiama)
//   proponiSoloRecupero(vista, slot)                         pseudo-proposta (nessun pasto di oggi da ridurre) da passare a proposteRecupero, o null
//   Il recupero su altri giorni è registrato nel diario del giorno dello sgarro (campo `recuperi`, vedi diario.js) e l'eccesso
//   di oggi si calcola al netto: dopo "Applica" l'avviso sparisce o mostra solo il residuo vero.
//   contesto = { catalogo, diario, data, opzioniDi(iso) }    opzioniDi(iso) = opzioni di vistaGiorno per quel giorno
// Dopo aver scritto un pasto o aggiunto voci basta richiamare queste funzioni sulla nuova vista: il ricalcolo scatta da solo.
import { arrotonda, zeroNutrienti } from '../nutrizione/calcolo.js';
import { SLOT } from '../nutrizione/giornata.js';
import { vistaGiorno, conVociPasto, conRecuperi, senzaRecuperiSpenti } from './diario.js';
import { aggiungiGiorni, giornoSettimana, GIORNI, NOMI_GIORNI } from '../nucleo/date.js';

export const PASSO_G = 5;
export const QUOTA_MIN_PROTEINE = 0.8;
export const SLOT_RICALCOLABILI = ['pranzo', 'cena'];
const CHIAVI = ['kcal', 'proteine', 'carboidrati', 'grassi'];
// Un pasto "supera" l'obiettivo oltre queste tolleranze (si evitano avvisi per differenze minime).
const SOGLIA_KCAL = { assoluta: 20, relativa: 0.05 };
const SOGLIA_MACRO = { assoluta: 4, relativa: 0.1 };
// Un passo si applica solo se il suo effetto non supera il doppio di ciò che resta da togliere (niente tagli eccessivi).
const FRAZIONE_PASSO = 0.5;
// Residuo sotto il quale l'eccesso conta come assorbito.
const RESIDUO_TRASCURABILE_KCAL = 20;
const MACRO_SOLO_G = 10;

const piu = (x) => Math.max(0, x);

/** Differenza positiva (reale − obiettivo del pasto) per kcal e macro. */
export function eccessoPasto(pasto) {
  const reali = pasto.totaliReali ?? pasto.totali;
  const out = {};
  for (const k of CHIAVI) out[k] = piu(reali[k] - (pasto.totaliPiano?.[k] ?? 0));
  return out;
}

/** { supera, eccesso }: il pasto (non saltato) supera il suo obiettivo di kcal o macro oltre la tolleranza. */
export function pastoSupera(pasto) {
  const eccesso = eccessoPasto(pasto);
  if (pasto.stato === 'saltato') return { supera: false, eccesso };
  const piano = pasto.totaliPiano ?? zeroNutrienti();
  const oltre = (k, s) => eccesso[k] > Math.max(s.assoluta, s.relativa * piano[k]);
  const supera = oltre('kcal', SOGLIA_KCAL) || oltre('grassi', SOGLIA_MACRO) || oltre('carboidrati', SOGLIA_MACRO) || oltre('proteine', SOGLIA_MACRO);
  return { supera, eccesso };
}

/** Vista del giorno senza le voci modificate dei pasti `slots`: sono le quantità del piano, base del limite sulle proteine. */
export function vistaPianoPura(catalogo, diario, data, opzioni, slots = SLOT_RICALCOLABILI) {
  let d = diario;
  for (const s of slots) if (d?.[data]?.pasti?.[s]?.voci) d = conVociPasto(d, data, s, null);
  return vistaGiorno(catalogo, d, data, opzioni);
}

/** Pasto di destinazione: il più vicino tra pranzo e cena nella direzione indicata, ancora "previsto". */
export function pastoDestinazione(vista, slot, direzione) {
  const idx = SLOT.indexOf(slot);
  const candidati = vista.pasti.filter((p) => SLOT_RICALCOLABILI.includes(p.slot) && p.slot !== slot && p.stato === 'previsto');
  const ordinati = direzione === 'precedente'
    ? candidati.filter((p) => SLOT.indexOf(p.slot) < idx).sort((a, b) => SLOT.indexOf(b.slot) - SLOT.indexOf(a.slot))
    : candidati.filter((p) => SLOT.indexOf(p.slot) > idx).sort((a, b) => SLOT.indexOf(a.slot) - SLOT.indexOf(b.slot));
  return ordinati[0] ?? null;
}

/**
 * Riduce le voci per togliere circa `kcalDaTogliere`. `voci` = voci del pasto (con `nutrienti`), `vociBase` = quelle del piano.
 * → { voci: nuove voci (senza quelle a 0), modifiche: [{ alimentoId, nome, ruolo, da, a }], tolte: nutrienti tolti }.
 * `massimo` (facoltativo): tetto alle kcal totali tolte, mai superato da un passo (limite del giorno futuro nel recupero del resto).
 * Funzione pura e riusabile: non conosce giorni né diario.
 */
export function riduciVoci(voci, vociBase, kcalDaTogliere, { massimo = Infinity } = {}) {
  const lavoro = voci.map((v) => {
    const g = Number(v.grammi) || 0;
    const perG = {};
    for (const k of CHIAVI) perG[k] = g > 0 && v.nutrienti ? (v.nutrienti[k] ?? 0) / g : 0;
    const base = vociBase?.find((b) => b.alimentoId === v.alimentoId && !b.qb);
    const pavimento = v.ruolo === 'B' ? Math.min(g, arrotonda((base?.grammi ?? g) * QUOTA_MIN_PROTEINE, 1)) : 0;
    return { v, da: g, g, perG, pavimento, riducibile: !v.qb && !v.diretto && g > 0 && ['D', 'A', 'B'].includes(v.ruolo) };
  });
  let resta = Math.max(0, kcalDaTogliere);
  let tolto = 0;
  for (const ruolo of ['D', 'A', 'B']) {
    for (;;) {
      let scelta = null;
      for (const x of lavoro) {
        if (!x.riducibile || x.v.ruolo !== ruolo || x.g - x.pavimento <= 1e-9) continue;
        const passo = Math.min(PASSO_G, x.g - x.pavimento);
        const effetto = passo * x.perG.kcal;
        if (effetto <= 0 || effetto * FRAZIONE_PASSO >= resta || tolto + effetto > massimo + 1e-9) continue;
        if (!scelta || (x.g - x.pavimento) * x.perG.kcal > (scelta.x.g - scelta.x.pavimento) * scelta.x.perG.kcal) scelta = { x, passo, effetto };
      }
      if (!scelta) break;
      scelta.x.g = arrotonda(scelta.x.g - scelta.passo, 1);
      resta -= scelta.effetto;
      tolto += scelta.effetto;
    }
  }
  const tolte = zeroNutrienti();
  const modifiche = [];
  for (const x of lavoro) {
    if (x.g === x.da) continue;
    for (const k of CHIAVI) tolte[k] += (x.da - x.g) * x.perG[k];
    modifiche.push({ alimentoId: x.v.alimentoId, nome: x.v.nome, ruolo: x.v.ruolo, da: x.da, a: x.g });
  }
  const nuove = lavoro.filter((x) => x.v.qb || x.g > 0).map((x) => ({
    alimentoId: x.v.alimentoId, grammi: x.g, ruolo: x.v.ruolo ?? 'extra', qb: !!x.v.qb, aggiuntaON: !!x.v.aggiuntaON,
  }));
  return { voci: nuove, modifiche, tolte };
}

/**
 * Eccesso del pasto al netto di quanto già assorbito: dagli altri pasti ricalcolati dello stesso giorno e dai recuperi
 * su altri giorni (`vista.recuperate`). -> { netto, kcalDaTogliere } (netto: kcal e macro, scalati se c'è un recupero su altri giorni).
 */
function eccessoNetto(vista, sorgente, eccesso) {
  const assorbito = zeroNutrienti();
  for (const q of vista.pasti) {
    if (q.slot === sorgente.slot || q.stato === 'saltato' || q.origine !== 'ricalcolo') continue;
    for (const k of CHIAVI) assorbito[k] += piu((q.totaliPiano?.[k] ?? 0) - (q.totaliReali ?? q.totali)[k]);
  }
  const netto = {};
  for (const k of CHIAVI) netto[k] = piu(eccesso[k] - assorbito[k]);
  // Si guida con le kcal; l'eccesso di soli grassi o carboidrati (kcal nel piano) conta solo se è netto, oltre MACRO_SOLO_G,
  // così un residuo di pochi grammi che il pasto di destinazione non può recuperare non fa ripartire il ricalcolo.
  const soloMacro = (netto.grassi > MACRO_SOLO_G ? 9 * netto.grassi : 0) + (netto.carboidrati > MACRO_SOLO_G ? 4 * netto.carboidrati : 0);
  const lordo = Math.max(netto.kcal, soloMacro);
  const recuperate = vista.recuperate?.kcal ?? 0;
  const kcalDaTogliere = piu(lordo - recuperate);
  if (recuperate > 0) {
    const f = lordo > 0 ? kcalDaTogliere / lordo : 0;
    for (const k of CHIAVI) netto[k] *= f;
  }
  return { netto, kcalDaTogliere };
}

/**
 * Proposta di ricalcolo per il pasto in eccesso `slot`, riducendo il pasto "successivo" o "precedente" (pranzo/cena non ancora mangiati).
 * `vistaPiano` (facoltativa): vista senza modifiche (vistaPianoPura) per il limite sulle proteine; senza, vale la quantità attuale.
 * Restituisce null se il pasto non supera l'obiettivo, non c'è un pasto di destinazione o non c'è nulla da ridurre.
 * L'eccesso è quello del pasto meno quanto già tolto ad altri pasti con un ricalcolo precedente.
 * → { daSlot, slot, direzione, nome, eccesso, kcalDaTogliere, modifiche, vociNuove, pasto: {prima, dopo}, giorno: {prima, dopo, obiettivi}, residuo, completo }
 */
export function proponiRicalcolo(vista, slot, direzione, { vistaPiano = null } = {}) {
  const sorgente = vista.pasti.find((p) => p.slot === slot);
  if (!sorgente) return null;
  const { supera, eccesso } = pastoSupera(sorgente);
  if (!supera) return null;
  const dest = pastoDestinazione(vista, slot, direzione);
  if (!dest) return null;
  const { netto, kcalDaTogliere } = eccessoNetto(vista, sorgente, eccesso);
  if (kcalDaTogliere < RESIDUO_TRASCURABILE_KCAL) return null;
  const base = vistaPiano?.pasti.find((p) => p.slot === dest.slot)?.voci ?? null;
  const r = riduciVoci(dest.voci, base, kcalDaTogliere);
  if (!r.modifiche.length) return null;
  const rimasto = {};
  for (const k of CHIAVI) rimasto[k] = arrotonda(piu(netto[k] - r.tolte[k]), k === 'kcal' ? 0 : 1);
  const residuoKcal = arrotonda(piu(kcalDaTogliere - r.tolte.kcal), 0);
  const destPrima = dest.totaliReali ?? dest.totali;
  const diff = (a, b) => { const o = {}; for (const k of CHIAVI) o[k] = a[k] - b[k]; return o; };
  const destDopo = diff(destPrima, r.tolte);
  const giornoPrima = vista.totali.proiezione;
  const giornoDopo = diff(giornoPrima, r.tolte);
  const tondo = (n) => ({ kcal: arrotonda(n.kcal, 0), proteine: arrotonda(n.proteine, 1), carboidrati: arrotonda(n.carboidrati, 1), grassi: arrotonda(n.grassi, 1) });
  return {
    daSlot: slot, slot: dest.slot, direzione, nome: dest.nome,
    eccesso: tondo(netto), kcalDaTogliere: arrotonda(kcalDaTogliere, 0),
    modifiche: r.modifiche, vociNuove: r.voci,
    pasto: { prima: tondo(destPrima), dopo: tondo(destDopo) },
    giorno: { prima: tondo(giornoPrima), dopo: tondo(giornoDopo), obiettivi: vista.obiettivi },
    residuo: { ...rimasto, kcal: residuoKcal },
    completo: residuoKcal < RESIDUO_TRASCURABILE_KCAL,
  };
}

/**
 * Pseudo-proposta per un pasto in eccesso quando oggi non c'è nessun pasto da ridurre (sgarro a cena con pranzo già mangiato,
 * sgarro nell'ultimo pasto del giorno): niente scrittura oggi, solo il residuo da recuperare su altri giorni (`slot` null).
 * Si passa a proposteRecupero/proponiRecupero (solo 'domani' e 'giorni2'). Null se il pasto non supera l'obiettivo o l'eccesso è assorbito.
 */
export function proponiSoloRecupero(vista, slot) {
  const sorgente = vista.pasti.find((p) => p.slot === slot);
  if (!sorgente) return null;
  const { supera, eccesso } = pastoSupera(sorgente);
  if (!supera) return null;
  const { netto, kcalDaTogliere } = eccessoNetto(vista, sorgente, eccesso);
  if (kcalDaTogliere < RESIDUO_TRASCURABILE_KCAL) return null;
  const prima = tondoNutr(vista.totali.proiezione);
  return {
    daSlot: slot, slot: null, direzione: null, nome: null,
    eccesso: tondoNutr(netto), kcalDaTogliere: arrotonda(kcalDaTogliere, 0),
    modifiche: [], vociNuove: null, pasto: null,
    giorno: { prima, dopo: prima, obiettivi: vista.obiettivi },
    residuo: { kcal: arrotonda(kcalDaTogliere, 0) }, completo: false,
  };
}

/** { successivo, precedente } per un pasto in eccesso: ciascuna è una proposta oppure null (azione non disponibile). */
export function proposteRicalcolo(vista, slot, opzioni = {}) {
  return { successivo: proponiRicalcolo(vista, slot, 'successivo', opzioni), precedente: proponiRicalcolo(vista, slot, 'precedente', opzioni) };
}

/** Scrive nel diario le voci ricalcolate del pasto di destinazione (origine 'ricalcolo'). Restituisce un nuovo diario. */
export function applicaRicalcolo(diario, data, proposta) {
  return conVociPasto(diario, data, proposta.slot, proposta.vociNuove, 'ricalcolo');
}

/* ---------- Recupero del resto su altri pasti o altri giorni (G1b) ---------- */

/** Un giorno futuro non scende sotto questa quota del limite basso del suo obiettivo kcal. */
export const QUOTA_MIN_KCAL_GIORNO = 0.85;
export const AMBITI_RECUPERO = ['oggi', 'domani', 'giorni2'];
const GIORNI_DOPO = { oggi: [], domani: [1], giorni2: [1, 2] };

/** Il residuo della proposta è oltre la soglia usata da pastoSupera per le kcal (20 kcal o 5% dell'obiettivo del pasto in eccesso)? */
export function residuoSignificativo(vista, proposta) {
  if (!proposta) return false;
  const sorgente = vista.pasti.find((p) => p.slot === proposta.daSlot);
  const soglia = Math.max(SOGLIA_KCAL.assoluta, SOGLIA_KCAL.relativa * (sorgente?.totaliPiano?.kcal ?? 0));
  return proposta.residuo.kcal > soglia;
}

const tondoNutr = (n) => ({ kcal: arrotonda(n.kcal, 0), proteine: arrotonda(n.proteine, 1), carboidrati: arrotonda(n.carboidrati, 1), grassi: arrotonda(n.grassi, 1) });
const menoNutr = (a, b) => { const o = {}; for (const k of CHIAVI) o[k] = a[k] - b[k]; return o; };

/**
 * Riduce più pasti in ordine per togliere `kcal`: ogni pasto prova a prendere una quota uguale del resto e quanto non riesce a
 * togliere passa al successivo. `massimo` = tetto alle kcal tolte in tutto. → { pasti: [{ slot, nome, modifiche, vociNuove, prima, dopo }], tolte }.
 */
function distribuisciSuPasti(pasti, vistaPiano, kcal, massimo = Infinity) {
  const tolte = zeroNutrienti();
  const out = [];
  pasti.forEach((p, i) => {
    const resto = kcal - tolte.kcal;
    const quota = i === pasti.length - 1 ? resto : resto / (pasti.length - i);
    const base = vistaPiano?.pasti.find((q) => q.slot === p.slot)?.voci ?? null;
    const r = riduciVoci(p.voci, base, quota, { massimo: massimo - tolte.kcal });
    if (!r.modifiche.length) return;
    for (const k of CHIAVI) tolte[k] += r.tolte[k];
    const prima = p.totaliReali ?? p.totali;
    out.push({ slot: p.slot, nome: p.nome, modifiche: r.modifiche, vociNuove: r.voci, prima: tondoNutr(prima), dopo: tondoNutr(menoNutr(prima, r.tolte)) });
  });
  return { pasti: out, tolte };
}

const pastiRicalcolabili = (vista, escludi = []) => vista.pasti
  .filter((p) => SLOT_RICALCOLABILI.includes(p.slot) && p.stato === 'previsto' && !escludi.includes(p.slot))
  .sort((a, b) => SLOT.indexOf(a.slot) - SLOT.indexOf(b.slot));

/** "recupero di lunedì": il motivo scritto nei pasti dei giorni successivi. */
export function motivoRecupero(dataISO) {
  return `recupero di ${NOMI_GIORNI[GIORNI.indexOf(giornoSettimana(dataISO))].toLowerCase()}`;
}

/**
 * Piano di recupero del residuo di `proposta` (da proponiRicalcolo) su altri pasti o altri giorni.
 *  - 'oggi': gli altri pranzo/cena di oggi non mangiati né saltati (oltre a quello già ridotto dalla proposta);
 *  - 'domani': pranzo e cena di domani; 'giorni2': pranzi e cene dei 2 giorni successivi, metà del residuo per giorno.
 * Stesse regole del ricalcolo (grassi, poi carboidrati, passi di 5 g, proteine >= 80% del piano, verdure intatte); in più un giorno futuro
 * non scende sotto QUOTA_MIN_KCAL_GIORNO (85%) del limite basso del suo obiettivo kcal: se non basta, il residuo resta.
 * Include la riduzione della proposta stessa, così `scritture` contiene tutto ciò che "Applica" scrive.
 * -> { ambito, motivo, kcalDaTogliere, giorni: [{ data, oggi, pasti: [{ slot, nome, modifiche, vociNuove, prima, dopo }], giorno: { prima, dopo, obiettivi, minimoKcal } }],
 *     scritture: [{ data, slot, vociNuove, motivo }], residuo: { kcal }, completo, recuperate } oppure null se non cambia nulla.
 */
export function proponiRecupero({ catalogo, diario, data, opzioniDi = () => ({}) }, proposta, ambito) {
  if (!proposta || !AMBITI_RECUPERO.includes(ambito)) return null;
  const soloFuturi = !proposta.slot; // nessun pasto di oggi da ridurre
  if (soloFuturi && ambito === 'oggi') return null;
  const vOggi = vistaGiorno(catalogo, diario, data, opzioniDi(data));
  const motivo = motivoRecupero(data);
  let resto = proposta.residuo.kcal;
  const giorni = [];
  const scritture = soloFuturi ? [] : [{ data, slot: proposta.slot, vociNuove: proposta.vociNuove, motivo: null }];
  // Oggi: il pasto già ridotto dalla proposta + eventuali altri pasti.
  const oggiPasti = soloFuturi ? [] : [{ slot: proposta.slot, nome: proposta.nome, modifiche: proposta.modifiche, vociNuove: proposta.vociNuove, prima: proposta.pasto.prima, dopo: proposta.pasto.dopo }];
  const toltoOggi = zeroNutrienti();
  for (const k of CHIAVI) toltoOggi[k] = proposta.giorno.prima[k] - proposta.giorno.dopo[k];
  if (ambito === 'oggi') {
    const altri = pastiRicalcolabili(vOggi, [proposta.daSlot, proposta.slot]);
    const r = distribuisciSuPasti(altri, vistaPianoPura(catalogo, diario, data, opzioniDi(data)), resto);
    for (const p of r.pasti) { oggiPasti.push(p); scritture.push({ data, slot: p.slot, vociNuove: p.vociNuove, motivo: null }); }
    for (const k of CHIAVI) toltoOggi[k] += r.tolte[k];
    resto -= r.tolte.kcal;
  }
  if (!soloFuturi) giorni.push({ data, oggi: true, pasti: oggiPasti,
    giorno: { prima: proposta.giorno.prima, dopo: tondoNutr(menoNutr(vOggi.totali.proiezione, toltoOggi)), obiettivi: vOggi.obiettivi, minimoKcal: null } });
  // Giorni successivi: metà del residuo iniziale per giorno.
  const offset = GIORNI_DOPO[ambito];
  const quota = proposta.residuo.kcal / (offset.length || 1);
  for (const n of offset) {
    const iso = aggiungiGiorni(data, n);
    const op = opzioniDi(iso);
    const v = vistaGiorno(catalogo, diario, iso, op);
    const minimo = QUOTA_MIN_KCAL_GIORNO * v.obiettivi.kcal[0];
    const massimo = Math.max(0, v.totali.proiezione.kcal - minimo);
    const r = distribuisciSuPasti(pastiRicalcolabili(v), vistaPianoPura(catalogo, diario, iso, op), Math.min(quota, resto), massimo);
    resto -= r.tolte.kcal;
    if (!r.pasti.length) continue;
    for (const p of r.pasti) scritture.push({ data: iso, slot: p.slot, vociNuove: p.vociNuove, motivo, kcal: arrotonda(p.prima.kcal - p.dopo.kcal, 0) });
    giorni.push({ data: iso, oggi: false, pasti: r.pasti,
      giorno: { prima: tondoNutr(v.totali.proiezione), dopo: tondoNutr(menoNutr(v.totali.proiezione, r.tolte)), obiettivi: v.obiettivi, minimoKcal: arrotonda(minimo, 0) } });
  }
  if (scritture.length === (soloFuturi ? 0 : 1)) return null;
  const residuoKcal = arrotonda(piu(resto), 0);
  return {
    ambito, motivo, data, kcalDaTogliere: proposta.kcalDaTogliere, giorni, scritture,
    residuo: { kcal: residuoKcal }, completo: residuoKcal < RESIDUO_TRASCURABILE_KCAL,
    recuperate: arrotonda(proposta.residuo.kcal - piu(resto), 0),
  };
}

/** { oggi, domani, giorni2 }: ogni valore è un piano di recupero oppure null (scelta non disponibile). */
export function proposteRecupero(contesto, proposta) {
  return Object.fromEntries(AMBITI_RECUPERO.map((a) => [a, proponiRecupero(contesto, proposta, a)]));
}

/**
 * Scrive tutte le riduzioni del piano insieme (origine 'ricalcolo'; i giorni successivi con il motivo) e registra nel diario del
 * giorno dello sgarro quante kcal sono state recuperate su altri giorni (campo `recuperi`). Restituisce un nuovo diario.
 */
export function applicaRecupero(diario, piano) {
  let d = senzaRecuperiSpenti(diario);
  for (const s of piano.scritture) d = conVociPasto(d, s.data, s.slot, s.vociNuove, 'ricalcolo', s.motivo ?? undefined);
  const altri = piano.scritture.filter((s) => s.data !== piano.data && s.kcal > 0).map((s) => ({ data: s.data, slot: s.slot, kcal: s.kcal }));
  return conRecuperi(d, piano.data, altri);
}
