// Vista del giorno e aggiornamenti del diario (SPEC §5.10). Modulo puro: niente DOM, niente store.
import { calcolaVoci, sommaNutrienti, arrotonda } from '../nutrizione/calcolo.js';
import { componiGiorno, sceltePredefinite, SLOT } from '../nutrizione/giornata.js';
import { vociDolce } from '../nutrizione/pasti.js';
import { obiettiviDelGiorno, confrontaObiettivi } from '../nutrizione/obiettivi.js';
import { porzioniAggiustate, ripartisciKcalExtra } from '../nutrizione/aggiustamento-porzioni.js';
import { giornoSettimana } from '../nucleo/date.js';
import { vocePiano, tipoAbituale } from '../piano/settimana.js';
import { caffeDelPiano, caffeBevuti, scala } from './caffe.js';

const conRuolo = (voci) => voci.map((v) => ({ ruolo: 'extra', qb: false, aggiuntaON: false, ...v }));

/** "Piatto composto: pasta, tonno, ceci": i tre ingredienti principali per grammi (senza q.b.). */
export function nomePiattoComposto(voci, catalogo) {
  const nomi = [];
  for (const v of [...voci].filter((x) => !x.qb && x.grammi > 0).sort((a, b) => b.grammi - a.grammi)) {
    const n = String(catalogo.alimenti.get(v.alimentoId)?.nome ?? '').replace(/\s*[(,].*$/, '').trim().toLowerCase();
    if (n && !nomi.includes(n)) nomi.push(n);
    if (nomi.length === 3) break;
  }
  return nomi.length ? `Piatto composto: ${nomi.join(', ')}` : 'Piatto composto';
}

/**
 * Vista di un giorno: pasti composti dal piano, grammi modificati, stati, extra, totali e confronto con gli obiettivi.
 * Opzioni (tutte facoltative; senza, il comportamento è quello di sempre):
 * - aggiustamentoKcal: sposta l'intervallo obiettivo; con `aggiustaPorzioni` entra anche nelle porzioni di pranzo e cena (F24).
 * - kcalObiettivoExtra: kcal da sommare agli obiettivi (mantenimento, F20).
 * - kcalPorzioniExtra: kcal che, come l'aggiustamento, entrano anche nelle porzioni di pranzo e cena (mantenimento, W2).
 * - pianoSettimana, giorniOnAbituali: valori predefiniti del giorno quando il diario non ha una scelta esplicita (F5, F6).
 * - cenaON: 'piano' | 'scalata' (F3).
 * Fuori casa (S2): un pranzo o una cena che il piano della settimana segna in `fuori` non è una ricetta da mangiare in casa:
 * il pasto ha `fuori: true`, lo stato è "saltato" (non conta nei totali, nella spesa, nei ricalcoli né nello scarico della dispensa) e le
 * sue kcal reali sono solo quelle delle voci fuori piano di quel pasto (`totaliReali`). Non vale nel giorno pizza.
 * Caffè (punto 54): il pasto `caffe` ha `caffe` = { piano, bevuti, nelPiano, extra, ore, unita, vociUnita }; i bevuti oltre il piano
 * sono un eccesso (`totaliReali` del pasto, proiezione e mangiato); quelli del piano non ancora bevuti restano da bere.
 */
export function vistaGiorno(catalogo, diario, dataISO, {
  aggiustamentoKcal = 0, kcalObiettivoExtra = 0, kcalPorzioniExtra = 0, pianoSettimana = null, giorniOnAbituali = null, aggiustaPorzioni = false, cenaON = 'piano',
} = {}) {
  const giorno = giornoSettimana(dataISO);
  const rec = diario?.[dataISO] ?? {};
  const pg = vocePiano(pianoSettimana, dataISO);
  const tipo = rec.tipo ?? pg?.tipo ?? tipoAbituale(giorniOnAbituali, dataISO);
  const origineTipo = rec.tipo ? 'diario' : pg?.tipo ? 'piano' : tipo === 'ON' ? 'abituale' : 'predefinito';
  const dalPiano = {};
  if (pg?.pranzo) dalPiano.pranzo = pg.pranzo;
  if (pg?.cena) dalPiano.cena = pg.cena;
  if (pg && pg.dolce !== undefined) dalPiano.dolce = pg.dolce;
  const scelte = { ...sceltePredefinite(catalogo, giorno), ...dalPiano, ...rec.scelte };
  // Dolce giorno per giorno (G3b): diario > piano della settimana > dolce predefinito.
  const origineDolce = rec.scelte?.dolce !== undefined ? 'diario' : pg && pg.dolce !== undefined ? 'piano' : 'predefinito';
  // Ricette o dolci che non esistono più (ricetta dell'utente eliminata, ricetta nascosta) non bloccano il giorno.
  const opzioniMenu = catalogo.menu.giorni.find((x) => x.giorno === giorno) ?? {};
  for (const slot of ['pranzo', 'cena']) {
    if (scelte[slot] && !catalogo.ricette.has(scelte[slot])) {
      scelte[slot] = (opzioniMenu[slot] ?? []).find((id) => catalogo.ricette.has(id)) ?? null;
    }
  }
  if (scelte.dolce && !catalogo.piano.dolci.some((d) => d.id === scelte.dolce)) scelte.dolce = null;
  const pizzaVoluta = rec.pizza !== undefined ? !!rec.pizza : !!pg?.pizza;
  const pizza = pizzaVoluta && catalogo.ricette.has(catalogo.menu.pizza.pranzo) && catalogo.ricette.has(catalogo.menu.pizza.cena);
  const comp = componiGiorno(catalogo, { giorno, tipo, pranzoId: scelte.pranzo, cenaId: scelte.cena, dolceId: scelte.dolce, pizza, cenaON });

  const extraKcal = aggiustaPorzioni && !pizza ? ripartisciKcalExtra(aggiustamentoKcal + kcalPorzioniExtra) : { pranzo: 0, cena: 0 };
  const fuoriSlot = pizza ? [] : (pg?.fuori ?? []);
  const pasti = comp.pasti.map((p0) => {
    const o = rec.pasti?.[p0.slot] ?? {};
    const fuori = fuoriSlot.includes(p0.slot);
    const p = !o.voci && extraKcal[p0.slot] ? porzioniAggiustate(p0, extraKcal[p0.slot], catalogo, catalogo.piano) : p0;
    const voci = o.voci ? calcolaVoci(catalogo.alimenti, conRuolo(o.voci)) : p.voci;
    // Piatto composto nel Costruttore (o libero): non è più la ricetta del piano, quindi non ne porta il nome.
    const composto = !!o.voci && /^costruttore/.test(o.origine ?? '') && (p.slot === 'pranzo' || p.slot === 'cena');
    const nome = composto ? (typeof o.nome === 'string' && o.nome.trim() ? o.nome.trim() : nomePiattoComposto(voci, catalogo)) : p.nome;
    return {
      slot: p.slot, nome, composto, ricettaId: p.ricettaId ?? null, dolceId: p.dolceId ?? null,
      fuori, stato: fuori ? 'saltato' : (o.stato ?? 'previsto'), modificato: !!o.voci, origine: o.voci ? (o.origine ?? 'manuale') : 'piano', motivo: o.voci ? (o.motivo ?? null) : null,
      voci, totali: sommaNutrienti(voci.map((v) => v.nutrienti)), totaliPiano: p.totali, adeguamento: o.voci ? null : (p.adeguamento ?? null),
    };
  });
  const extra = (rec.extra ?? []).map((e) => {
    const voci = calcolaVoci(catalogo.alimenti, conRuolo(e.voci));
    return { id: e.id, nome: e.nome, preset: e.preset ?? null, origine: e.origine ?? null, slot: e.slot ?? null, voci, totali: sommaNutrienti(voci.map((v) => v.nutrienti)) };
  });
  // Voci fuori piano (G1): gli extra con `slot` appartengono a quel pasto. `totali` resta quello delle voci del pasto;
  // `totaliReali` = pasto + fuori piano: è il valore da confrontare con l'obiettivo del pasto, qualunque sia l'origine delle voci.
  for (const p of pasti) {
    p.fuoriPiano = extra.filter((e) => e.slot === p.slot);
    p.totaliReali = p.fuori ? sommaNutrienti(p.fuoriPiano.map((e) => e.totali))
      : p.fuoriPiano.length ? sommaNutrienti([p.totali, ...p.fuoriPiano.map((e) => e.totali)]) : p.totali;
  }
  const totExtra = extra.map((e) => e.totali);
  // Caffè uno alla volta: bevuti, quota del piano e eccesso. Senza dati nuovi i totali restano quelli di sempre.
  const cp = pasti.find((p) => p.slot === 'caffe');
  const daCaffe = { mangiato: [], proiezione: [] };
  if (cp) {
    const n = caffeDelPiano(cp.nome);
    const ore = caffeBevuti(rec, n);
    const bevuti = ore.length;
    const nelPiano = Math.min(bevuti, n);
    const oltre = Math.max(0, bevuti - n);
    if (cp.stato !== 'saltato' && bevuti >= n) cp.stato = 'mangiato';
    const unita = scala(cp.totali, 1 / n);
    const vociUnita = calcolaVoci(catalogo.alimenti, conRuolo(cp.voci.map((x) => ({ alimentoId: x.alimentoId, grammi: x.grammi / n, ruolo: x.ruolo, qb: x.qb }))));
    const totaliOltre = scala(cp.totali, oltre / n);
    cp.caffe = { piano: n, bevuti, nelPiano, extra: oltre, ore: ore.map((c) => c.ora), unita, vociUnita, totaliExtra: totaliOltre };
    if (oltre) { cp.totaliReali = sommaNutrienti([cp.totaliReali, totaliOltre]); daCaffe.mangiato.push(totaliOltre); daCaffe.proiezione.push(totaliOltre); }
    if (cp.stato !== 'mangiato' && nelPiano > 0) {
      const quota = scala(cp.totali, nelPiano / n);
      daCaffe.mangiato.push(quota);
      if (cp.stato === 'saltato') daCaffe.proiezione.push(quota);
    }
  }
  const mangiato = sommaNutrienti(pasti.filter((p) => p.stato === 'mangiato').map((p) => p.totali).concat(totExtra, daCaffe.mangiato));
  const proiezione = sommaNutrienti(pasti.filter((p) => p.stato !== 'saltato').map((p) => p.totali).concat(totExtra, daCaffe.proiezione));
  const piano = sommaNutrienti(pasti.map((p) => p.totaliPiano));
  const obiettivi = obiettiviDelGiorno(catalogo.piano, tipo, aggiustamentoKcal + kcalObiettivoExtra);
  const pr = pasti.find((p) => p.slot === 'pranzo');
  const ce = pasti.find((p) => p.slot === 'cena');
  const soglia = catalogo.piano.regole.fruttaSeEntrambiSotto;
  const suggerisciFrutta = !!pr && !!ce && pr.stato !== 'saltato' && ce.stato !== 'saltato'
    && arrotonda(pr.totali.kcal, 0) < soglia && arrotonda(ce.totali.kcal, 0) < soglia;
  return {
    data: dataISO, giorno, tipo, origineTipo, origineDolce, pizza, scelte, pasti, extra,
    recuperate: recuperiAttivi(diario, dataISO),
    totali: { mangiato, proiezione, piano },
    obiettivi, confronto: confrontaObiettivi(proiezione, obiettivi), suggerisciFrutta,
  };
}

/**
 * Recuperi su altri giorni (G1c): `diario[data].recuperi` = [{ data, slot, kcal }], kcal tolte a pranzo/cena di un altro giorno
 * per compensare uno sgarro di `data`. Un recupero conta solo finché quel pasto è ancora ricalcolato (origine 'ricalcolo'):
 * con "Ripristina" o un cambio di scelta la quota torna non recuperata. Campo facoltativo: i dati vecchi non lo hanno.
 * -> { kcal, date: [iso...] }
 */
export function recuperiAttivi(diario, dataISO) {
  const attivi = (diario?.[dataISO]?.recuperi ?? []).filter((r) => r.kcal > 0 && diario?.[r.data]?.pasti?.[r.slot]?.voci && diario[r.data].pasti[r.slot].origine === 'ricalcolo');
  return { kcal: attivi.reduce((s, r) => s + r.kcal, 0), date: [...new Set(attivi.map((r) => r.data))].sort() };
}

/** Toglie da ogni giorno i recuperi il cui pasto non è più ricalcolato (così non rivivono se il pasto viene ricalcolato di nuovo). */
export function senzaRecuperiSpenti(diario) {
  let d = diario;
  for (const [giorno, rec] of Object.entries(diario ?? {})) {
    if (!rec?.recuperi) continue;
    const vivi = rec.recuperi.filter((r) => recuperiAttivi({ ...diario, [giorno]: { recuperi: [r] } }, giorno).kcal > 0);
    if (vivi.length === rec.recuperi.length) continue;
    const nuovo = { ...rec };
    if (vivi.length) nuovo.recuperi = vivi; else delete nuovo.recuperi;
    d = { ...d, [giorno]: nuovo };
  }
  return d;
}

/** Aggiunge al giorno `data` i recuperi [{ data, slot, kcal }] (si sommano a quelli già presenti per lo stesso pasto). */
export function conRecuperi(diario, data, voci) {
  if (!voci.length) return diario;
  return conGiorno(diario, data, (rec) => {
    const lista = (rec.recuperi ?? []).map((r) => ({ ...r }));
    for (const v of voci) {
      const e = lista.find((r) => r.data === v.data && r.slot === v.slot);
      if (e) e.kcal += v.kcal; else lista.push({ data: v.data, slot: v.slot, kcal: v.kcal });
    }
    rec.recuperi = lista;
    return rec;
  });
}

/** kcal di un dolce del piano (calcolate dal codice sulle sue voci). */
export function kcalDolce(catalogo, dolceId) {
  const voci = calcolaVoci(catalogo.alimenti, vociDolce(catalogo, dolceId));
  return arrotonda(sommaNutrienti(voci.map((v) => v.nutrienti)).kcal, 0);
}

/**
 * Dolci tra cui scegliere per un giorno (G3b): tutti quelli del piano, in un giorno pizza solo `menu.pizza.dolciAmmessi`
 * (più quello già scelto, per non nasconderlo). → [{ id, nome, kcal }] (il "Nessun dolce" lo aggiunge l'interfaccia).
 */
export function dolciSceglibili(catalogo, { pizza = false, corrente = null } = {}) {
  const ammessi = catalogo.menu?.pizza?.dolciAmmessi ?? [];
  return catalogo.piano.dolci
    .filter((d) => !pizza || ammessi.includes(d.id) || d.id === corrente)
    .map((d) => ({ id: d.id, nome: d.nome, kcal: kcalDolce(catalogo, d.id) }));
}

/** Testo di un'opzione del selettore: "Nome · 171 kcal". */
export const etichettaDolce = (d) => `${d.nome} · ${d.kcal} kcal`;

/** Primo pasto ancora "previsto" nell'ordine della giornata, oppure null (striscia "Prossimo pasto", U2). */
export function prossimoPasto(vista) {
  const ordine = (p) => SLOT.indexOf(p.slot);
  // I caffè si bevono durante tutta la giornata: non sono mai "il prossimo pasto".
  return [...vista.pasti].filter((p) => p.stato === 'previsto' && p.slot !== 'caffe' && !p.fuori).sort((a, b) => ordine(a) - ordine(b))[0] ?? null;
}

/** Pasti dei quali un cambio di scelta cancella le voci modificate (U6): confronto tra due viste dello stesso giorno. */
export function vociPerse(prima, dopo) {
  return prima.pasti.filter((p) => p.modificato && !dopo.pasti.find((q) => q.slot === p.slot)?.modificato);
}

/* ---------- Aggiornamenti: restituiscono un nuovo diario, senza mutare l'input ---------- */

function conGiorno(diario, data, fn) {
  const vecchio = diario?.[data] ?? {};
  return { ...diario, [data]: fn({ ...vecchio, pasti: { ...vecchio.pasti }, scelte: vecchio.scelte ? { ...vecchio.scelte } : undefined }) };
}

function pulisci(rec) {
  if (rec.scelte === undefined) delete rec.scelte;
  if (!Object.keys(rec.pasti ?? {}).length) delete rec.pasti;
  return rec;
}

/** stato ∈ 'previsto' | 'mangiato' | 'saltato'. */
export function conStatoPasto(diario, data, slot, stato) {
  return conGiorno(diario, data, (rec) => {
    rec.pasti[slot] = { ...rec.pasti[slot], stato };
    return pulisci(rec);
  });
}

/**
 * Un caffè in più (`{ aggiungi: 'HH:MM' | null }`) o uno in meno (`{ togli: true }`, l'ultimo). `n` = caffè del piano.
 * Lo stato del pasto `caffe` segue da solo: "mangiato" quando i bevuti sono almeno `n`, altrimenti "previsto".
 * I dati vecchi (pasto "mangiato" senza elenco) valgono n bevuti e diventano un elenco al primo cambio.
 */
export function conCaffe(diario, data, n, { aggiungi, togli } = {}) {
  return conGiorno(diario, data, (rec) => {
    const lista = caffeBevuti(rec, n);
    if (togli) lista.pop(); else lista.push({ ora: aggiungi ?? null });
    if (lista.length) rec.caffe = lista; else delete rec.caffe;
    const p = { ...rec.pasti.caffe };
    if (lista.length >= n) p.stato = 'mangiato'; else delete p.stato;
    if (Object.keys(p).length) rec.pasti.caffe = p; else delete rec.pasti.caffe;
    return pulisci(rec);
  });
}

/** Imposta lo stesso stato a più pasti in una volta ("Segna tutto come mangiato", U2). */
export function conStatoTutti(diario, data, slots, stato) {
  return conGiorno(diario, data, (rec) => {
    for (const slot of slots) rec.pasti[slot] = { ...rec.pasti[slot], stato };
    return pulisci(rec);
  });
}

/**
 * voci = null → torna alle voci del piano. origine ∈ 'piano' | 'costruttore' | 'ricetta' | 'manuale' | 'ricalcolo'.
 * `motivo` (facoltativo, testo): perché le voci sono cambiate, per esempio "recupero di lunedì" nei giorni futuri.
 */
export function conVociPasto(diario, data, slot, voci, origine = 'manuale', motivo = undefined) {
  return conGiorno(diario, data, (rec) => {
    const p = { ...rec.pasti[slot] };
    if (voci === null || voci === undefined) {
      delete p.voci;
      delete p.origine;
      delete p.motivo;
    } else {
      p.voci = voci.map((v) => {
        const o = { alimentoId: v.alimentoId, grammi: v.grammi, ruolo: v.ruolo ?? 'extra' };
        if (v.qb) o.qb = true;
        if (v.aggiuntaON) o.aggiuntaON = true;
        return o;
      });
      p.origine = origine;
      if (motivo) p.motivo = motivo; else delete p.motivo;
    }
    if (Object.keys(p).length) rec.pasti[slot] = p; else delete rec.pasti[slot];
    return pulisci(rec);
  });
}

const TUTTI_GLI_SLOT = ['colazione', 'shakeLeggero', 'pranzo', 'shakeClassico', 'cena', 'dolce', 'caffe'];

/**
 * Cambia tipo, pizza, pranzo, cena o dolce; cancella le voci modificate degli slot interessati.
 * `corrente` ({ tipo, pizza }, facoltativo) = valori effettivi quando il diario non ha ancora una scelta esplicita (ON abituale, piano).
 */
export function conScelta(diario, data, { tipo, pizza, pranzo, cena, dolce } = {}, corrente = {}) {
  return conGiorno(diario, data, (rec) => {
    const azzera = (slots) => {
      for (const s of slots) {
        if (!rec.pasti[s]) continue;
        const { voci, origine, motivo, ...resto } = rec.pasti[s];
        if (Object.keys(resto).length) rec.pasti[s] = resto; else delete rec.pasti[s];
      }
    };
    if (tipo !== undefined) { if (tipo !== (rec.tipo ?? corrente.tipo ?? 'OFF')) azzera(TUTTI_GLI_SLOT); rec.tipo = tipo; }
    if (pizza !== undefined) { if (pizza !== (rec.pizza !== undefined ? !!rec.pizza : !!corrente.pizza)) azzera(['pranzo', 'cena']); rec.pizza = pizza; }
    const scelte = { ...rec.scelte };
    if (pranzo !== undefined) { if (pranzo !== scelte.pranzo) azzera(['pranzo']); scelte.pranzo = pranzo; }
    if (cena !== undefined) { if (cena !== scelte.cena) azzera(['cena']); scelte.cena = cena; }
    if (dolce !== undefined) { if (dolce !== scelte.dolce) azzera(['dolce']); scelte.dolce = dolce; }
    if (Object.keys(scelte).length) rec.scelte = scelte;
    return pulisci(rec);
  });
}

/** Sostituisce l'elenco degli extra del giorno ({id, nome, voci, preset?, origine?}). Le voci dirette (fuori casa) si conservano. */
export function conExtra(diario, data, extra) {
  return conGiorno(diario, data, (rec) => {
    rec.extra = extra.map((e) => {
      const o = {
        id: e.id, nome: e.nome,
        voci: e.voci.map((v) => (v.diretto ? { diretto: { ...v.diretto }, nome: v.nome, grammi: v.grammi ?? 0 } : { alimentoId: v.alimentoId, grammi: v.grammi })),
      };
      if (e.preset) o.preset = e.preset;
      if (e.origine) o.origine = e.origine;
      if (e.slot) o.slot = e.slot;
      return o;
    });
    return pulisci(rec);
  });
}

/**
 * Copia un giorno su un altro (F9): tipo, pizza, scelte, grammi modificati e extra, tutti i pasti tornano "previsto".
 * Il giorno di destinazione viene sostituito. Se il giorno di origine non ha dati, il diario resta invariato.
 */
export function copiaGiorno(diario, da, a) {
  const src = diario?.[da];
  if (!src || da === a) return diario;
  const rec = {};
  if (src.tipo) rec.tipo = src.tipo;
  if (src.pizza !== undefined) rec.pizza = src.pizza;
  if (src.scelte) rec.scelte = structuredClone(src.scelte);
  const pasti = {};
  for (const [slot, p] of Object.entries(src.pasti ?? {})) {
    if (p?.voci) pasti[slot] = { voci: structuredClone(p.voci), origine: p.origine ?? 'manuale' };
  }
  if (Object.keys(pasti).length) rec.pasti = pasti;
  if (src.extra?.length) rec.extra = src.extra.map((e, i) => ({ ...structuredClone(e), id: `c${Date.now().toString(36)}${i}` }));
  return { ...diario, [a]: rec };
}

/** Il giorno ha qualcosa che una copia sovrascriverebbe? */
export function giornoHaDati(diario, data) {
  const r = diario?.[data];
  return !!r && Object.keys(r).length > 0;
}

const TOLLERANZA_KCAL = 0.05;

/** Stato delle kcal con tolleranza ±5 %: l'ambra compare solo oltre la soglia (U27). */
export function statoKcalConSoglia(kcal, [min, max]) {
  if (kcal < min * (1 - TOLLERANZA_KCAL)) return 'sotto';
  if (kcal > max * (1 + TOLLERANZA_KCAL)) return 'sopra';
  return kcal >= min && kcal <= max ? 'ok' : 'vicino';
}
