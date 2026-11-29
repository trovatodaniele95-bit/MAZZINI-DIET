// Implementazione di RIFERIMENTO (Tappa 0) degli algoritmi di SPEC.md, sezione 5.
// Serve SOLO a calcolare i risultati attesi dei casi di prova (SPEC.md, sezione 10).
// Uso:   node tests/fixtures/calcola-attesi.mjs          -> riscrive tests/fixtures/attesi.json
//        node tests/fixtures/calcola-attesi.mjs --check  -> verifica che attesi.json sia aggiornato
// Le tappe NON modificano questo file né i file *-prova.json / attesi.json.
// Il codice dell'app NON deve importare questo file: deve reimplementare gli algoritmi.
import { readFileSync, writeFileSync } from 'node:fs';

const DIR = new URL('./', import.meta.url);
const leggi = (n) => JSON.parse(readFileSync(new URL(n, DIR), 'utf8'));

// ---------- 5.1 numeri e nutrienti ----------
const NUTRIENTI = ['kcal', 'proteine', 'carboidrati', 'grassi', 'fibre'];
function arrotonda(x, d = 0) {
  const f = 10 ** d;
  const r = Math.round(x * f) / f;
  return Object.is(r, -0) ? 0 : r;
}
const zero = () => ({ kcal: 0, proteine: 0, carboidrati: 0, grassi: 0, fibre: 0 });
function nutrientiVoce(alimenti, voce) {
  if (voce.qb) return zero();
  const a = alimenti.get(voce.alimentoId);
  if (!a) throw new Error('Alimento sconosciuto: ' + voce.alimentoId);
  const n = zero();
  for (const k of NUTRIENTI) n[k] = (a.per100[k] * voce.grammi) / 100;
  return n;
}
function somma(lista) {
  const t = zero();
  for (const n of lista) for (const k of NUTRIENTI) t[k] += n[k];
  return t;
}
function arrotondaNutrienti(n) {
  return { kcal: arrotonda(n.kcal, 0), proteine: arrotonda(n.proteine, 1), carboidrati: arrotonda(n.carboidrati, 1), grassi: arrotonda(n.grassi, 1), fibre: arrotonda(n.fibre, 1) };
}
// Segnala valori attesi troppo vicini a una soglia di arrotondamento (ambigui per ordine di somma).
const ambigui = [];
function controllaAmbiguo(etichetta, n) {
  for (const k of NUTRIENTI) {
    const d = k === 'kcal' ? 0 : 1;
    const f = 10 ** d;
    const frac = Math.abs((n[k] * f) % 1);
    if (Math.abs(frac - 0.5) < 1e-6) ambigui.push(`${etichetta}.${k}=${n[k]}`);
  }
}
function calcolaVoci(alimenti, voci) {
  return voci.map((v) => ({ ...v, nome: alimenti.get(v.alimentoId).nome, nutrienti: nutrientiVoce(alimenti, v) }));
}

// ---------- catalogo ----------
function creaCatalogo() {
  const alimenti = new Map(leggi('alimenti-prova.json').map((a) => [a.id, a]));
  const ricette = new Map(leggi('ricette-prova.json').map((r) => [r.id, r]));
  return { alimenti, ricette, piano: leggi('piano-prova.json'), menu: leggi('menu-prova.json'), reparti: leggi('reparti-prova.json') };
}

// ---------- 5.2 scalatura ON e composizione dei pasti ----------
function fattoreON(piano, alimentoId) {
  const r = piano.tabelle.A.find((x) => x.alimentoId === alimentoId);
  return r ? r.on / r.off : 1;
}
function vociPasto(cat, ricettaId, { tipo, pasto, senzaPaneON = false }) {
  const r = cat.ricette.get(ricettaId);
  if (!r) throw new Error('Ricetta sconosciuta: ' + ricettaId);
  const voci = r.ingredienti.map((i) => {
    let g = i.grammi;
    if (tipo === 'ON' && pasto === 'pranzo' && i.ruolo === 'A' && !i.qb) {
      g = i.grammiON != null ? i.grammiON : arrotonda(i.grammi * fattoreON(cat.piano, i.alimentoId), 0);
    }
    return { alimentoId: i.alimentoId, grammi: g, ruolo: i.ruolo, qb: !!i.qb, aggiuntaON: false };
  });
  if (tipo === 'ON' && pasto === 'cena' && !senzaPaneON) {
    const p = cat.piano.regole.paneCenaON;
    voci.push({ alimentoId: p.alimentoId, grammi: p.grammi, ruolo: 'A', qb: false, aggiuntaON: true });
  }
  return voci;
}
function vociFisso(cat, slot, tipo) {
  const f = cat.piano.pastiFissi[slot];
  const base = f.voci.map((v) => ({ alimentoId: v.alimentoId, grammi: v.grammi, ruolo: 'fisso', qb: false, aggiuntaON: false }));
  const on = tipo === 'ON' ? (f.vociON || []).map((v) => ({ alimentoId: v.alimentoId, grammi: v.grammi, ruolo: 'fisso', qb: false, aggiuntaON: true })) : [];
  return base.concat(on);
}
function vociDolce(cat, dolceId) {
  const d = cat.piano.dolci.find((x) => x.id === dolceId);
  if (!d) throw new Error('Dolce sconosciuto: ' + dolceId);
  return d.voci.map((v) => ({ alimentoId: v.alimentoId, grammi: v.grammi, ruolo: 'dolce', qb: false, aggiuntaON: false }));
}
function pastoComposto(cat, slot, nome, voci, extra = {}) {
  const vc = calcolaVoci(cat.alimenti, voci);
  return { slot, nome, ...extra, voci: vc, totali: somma(vc.map((v) => v.nutrienti)) };
}
function componiGiorno(cat, { giorno, tipo, pranzoId, cenaId, dolceId, pizza = false }) {
  const pf = cat.piano.pastiFissi;
  const pasti = [];
  pasti.push(pastoComposto(cat, 'colazione', pf.colazione.nome, vociFisso(cat, 'colazione', tipo)));
  pasti.push(pastoComposto(cat, 'shakeLeggero', pf.shakeLeggero.nome, vociFisso(cat, 'shakeLeggero', tipo)));
  const pId = pizza ? cat.menu.pizza.pranzo : pranzoId;
  if (pId) pasti.push(pastoComposto(cat, 'pranzo', cat.ricette.get(pId).nome, vociPasto(cat, pId, { tipo, pasto: 'pranzo' }), { ricettaId: pId }));
  pasti.push(pastoComposto(cat, 'shakeClassico', pf.shakeClassico.nome, vociFisso(cat, 'shakeClassico', tipo)));
  const cId = pizza ? cat.menu.pizza.cena : cenaId;
  if (cId) pasti.push(pastoComposto(cat, 'cena', cat.ricette.get(cId).nome, vociPasto(cat, cId, { tipo, pasto: 'cena', senzaPaneON: pizza }), { ricettaId: cId }));
  if (dolceId) pasti.push(pastoComposto(cat, 'dolce', cat.piano.dolci.find((d) => d.id === dolceId).nome, vociDolce(cat, dolceId), { dolceId }));
  pasti.push(pastoComposto(cat, 'caffe', pf.caffe.nome, vociFisso(cat, 'caffe', tipo)));
  return { giorno, tipo, pizza, pasti, totali: somma(pasti.map((p) => p.totali)) };
}
function obiettiviDelGiorno(piano, tipo, aggiustamentoKcal = 0) {
  const o = piano.obiettivi[tipo];
  return { kcal: [o.kcal[0] + aggiustamentoKcal, o.kcal[1] + aggiustamentoKcal], proteine: [...o.proteine], carboidrati: o.carboidrati, grassi: o.grassi, fibreMin: o.fibreMin };
}
function confrontaObiettivi(totali, ob) {
  const t = arrotondaNutrienti(totali);
  const range = (v, [a, b]) => (v < a ? 'sotto' : v > b ? 'sopra' : 'ok');
  const circa = (v, x) => range(v, [arrotonda(x * 0.9, 1), arrotonda(x * 1.1, 1)]);
  return { kcal: range(t.kcal, ob.kcal), proteine: range(t.proteine, ob.proteine), carboidrati: circa(t.carboidrati, ob.carboidrati), grassi: circa(t.grassi, ob.grassi), fibre: t.fibre >= ob.fibreMin ? 'ok' : 'sotto' };
}

// ---------- 5.3 spesa ----------
const GIORNI = ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'];
function generaSpesa(cat, req) {
  const acc = new Map();
  const add = (v, molt) => {
    const e = acc.get(v.alimentoId) || { lordo: 0, soloQb: true };
    if (v.qb) { acc.set(v.alimentoId, e); return; }
    e.lordo += v.grammi * molt;
    e.soloQb = false;
    acc.set(v.alimentoId, e);
  };
  const nPersone = req.persone.length;
  for (const sel of req.pasti) {
    const tipo = (req.tipi && req.tipi[sel.giorno]) || 'OFF';
    for (const v of vociPasto(cat, sel.ricettaId, { tipo, pasto: sel.pasto })) add(v, nPersone);
  }
  if (req.persone.some((p) => p.principale)) {
    const giorni = GIORNI.filter((g) => req.pasti.some((s) => s.giorno === g));
    for (const g of giorni) {
      const tipo = (req.tipi && req.tipi[g]) || 'OFF';
      if (req.includiFissi) for (const slot of ['colazione', 'shakeLeggero', 'shakeClassico', 'caffe']) for (const v of vociFisso(cat, slot, tipo)) add(v, 1);
      if (req.includiDolce && req.dolceId) for (const v of vociDolce(cat, req.dolceId)) add(v, 1);
    }
  }
  const dispensa = new Map((req.dispensa || []).map((d) => [d.alimentoId, d.grammi]));
  const voci = [];
  for (const [id, e] of acc) {
    const a = cat.alimenti.get(id);
    const disp = dispensa.get(id) || 0;
    if (e.soloQb) {
      voci.push({ alimentoId: id, nome: a.nome, reparto: a.reparto, qb: true, grammiLordi: null, grammiDispensa: null, grammi: null, unita: null, confezioni: null, inDispensa: dispensa.has(id) });
      continue;
    }
    const netto = Math.max(0, e.lordo - disp);
    const grammi = netto < 10 ? arrotonda(netto, 1) : arrotonda(netto, 0);
    voci.push({
      alimentoId: id, nome: a.nome, reparto: a.reparto, qb: false,
      grammiLordi: e.lordo < 10 ? arrotonda(e.lordo, 1) : arrotonda(e.lordo, 0),
      grammiDispensa: disp, grammi,
      unita: a.unita && netto > 0 ? { n: Math.ceil(netto / a.unita.grammi - 1e-9), nome: Math.ceil(netto / a.unita.grammi - 1e-9) === 1 ? a.unita.nome : a.unita.plurale } : null,
      confezioni: a.confezione && netto > 0 ? { n: Math.ceil(netto / a.confezione.grammi - 1e-9), nome: a.confezione.nome } : null,
      inDispensa: e.lordo > 0 && netto === 0,
    });
  }
  const ordine = new Map(cat.reparti.map((r) => [r.id, r.ordine]));
  const reparti = cat.reparti
    .map((r) => ({ id: r.id, nome: r.nome, voci: voci.filter((v) => v.reparto === r.id).sort((x, y) => x.nome.localeCompare(y.nome, 'it')) }))
    .filter((r) => r.voci.length > 0)
    .sort((a, b) => ordine.get(a.id) - ordine.get(b.id));
  return { reparti, totaleVoci: voci.length };
}

// ---------- 5.4 costruttore ----------
function componiPiatto(cat, { a = null, b = null, c = [], d = null, tipo = 'OFF', pasto = 'pranzo', parmigiano = false }) {
  const piano = cat.piano;
  const avvisi = [];
  const voci = [];
  const bEntry = b ? piano.tabelle.B.find((x) => x.alimentoId === b) : null;
  const bAlim = b ? cat.alimenti.get(b) : null;
  const legumi = !!bAlim && bAlim.gruppoB === 'legumi';
  if (a) {
    const aE = piano.tabelle.A.find((x) => x.alimentoId === a);
    let g;
    if (legumi) g = tipo === 'ON' && pasto === 'pranzo' ? arrotonda((aE.legumi * aE.on) / aE.off, 0) : aE.legumi;
    else g = tipo === 'ON' && pasto === 'pranzo' ? aE.on : aE.off;
    voci.push({ alimentoId: a, grammi: g, ruolo: 'A', qb: false, aggiuntaON: false });
  }
  if (bEntry) {
    voci.push({ alimentoId: b, grammi: bEntry.grammi, ruolo: 'B', qb: false, aggiuntaON: false });
    for (const x of bEntry.extra || []) voci.push({ alimentoId: x.alimentoId, grammi: x.grammi, ruolo: 'B', qb: false, aggiuntaON: false });
    if (bEntry.maxSettimana) avvisi.push('max-settimana');
  }
  let totC = 0;
  for (const v of c) { voci.push({ alimentoId: v.alimentoId, grammi: v.grammi, ruolo: 'C', qb: false, aggiuntaON: false }); totC += v.grammi; }
  if (totC < piano.tabelle.C.minimoPasto) avvisi.push('c-sotto-minimo');
  for (const m of piano.tabelle.C.massimi) {
    const v = c.find((x) => x.alimentoId === m.alimentoId);
    if (v && v.grammi > m.grammi) avvisi.push('c-sopra-massimo');
  }
  const senzaD = !!bAlim && bAlim.senzaD;
  if (d) {
    if (senzaD) avvisi.push('senza-d');
    else voci.push({ alimentoId: d, grammi: piano.tabelle.D.find((x) => x.alimentoId === d).grammi, ruolo: 'D', qb: false, aggiuntaON: false });
  } else if (legumi) avvisi.push('manca-d');
  if (legumi || parmigiano) {
    const p = piano.regole.parmigianoPrimo;
    voci.push({ alimentoId: p.alimentoId, grammi: p.grammi, ruolo: 'extra', qb: false, aggiuntaON: false });
  }
  if (tipo === 'ON' && pasto === 'cena') {
    const p = piano.regole.paneCenaON;
    voci.push({ alimentoId: p.alimentoId, grammi: p.grammi, ruolo: 'A', qb: false, aggiuntaON: true });
  }
  const vc = calcolaVoci(cat.alimenti, voci);
  const totali = somma(vc.map((v) => v.nutrienti));
  const k = arrotonda(totali.kcal, 0);
  const [kmin, kmax] = piano.regole.pranzoCenaKcal;
  if (k < kmin) avvisi.push('kcal-sotto');
  if (k > kmax) avvisi.push('kcal-sopra');
  return { voci: vc, totali, avvisi };
}

// ---------- 5.5 cosa ho in frigo ----------
function cosaHoInFrigo(cat, disponibili, { maxMancanti = 0, ricette = null } = {}) {
  const disp = new Set(disponibili);
  const out = [];
  for (const r of ricette || cat.ricette.values()) {
    const ids = [...new Set(r.ingredienti.map((i) => i.alimentoId))].filter((id) => !cat.alimenti.get(id).base);
    const mancanti = ids.filter((id) => !disp.has(id));
    if (mancanti.length <= maxMancanti) out.push({ ricettaId: r.id, nome: r.nome, mancanti });
  }
  return out.sort((x, y) => x.mancanti.length - y.mancanti.length || x.nome.localeCompare(y.nome, 'it')).map(({ ricettaId, mancanti }) => ({ ricettaId, mancanti }));
}

// ---------- 5.6 import da Salute ----------
const TIPI = new Set(['peso', 'massaGrassa', 'passi', 'energiaAttiva', 'energiaRiposo', 'sonno']);
const RE_DATA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const num = (v) => (typeof v === 'number' ? v : parseFloat(String(v).trim().replace(',', '.')));
const daFonteAttivita = (fonte, fonti) => fonti.some((f) => String(fonte || '').toLowerCase().includes(f.toLowerCase()));
function importaSalute(testo, { fontiAttivita = ['fitbit', 'google'] } = {}) {
  const dati = JSON.parse(String(testo).replace(/^﻿/, '').trim());
  const campioni = Array.isArray(dati) ? dati : dati.campioni;
  const giorni = {};
  const g = (d) => (giorni[d] = giorni[d] || {});
  let scartati = 0;
  const sonnoIntervalli = {};
  campioni.forEach((c, indice) => {
    if (!TIPI.has(c.tipo) || !RE_DATA.test(c.inizio || '') || !RE_DATA.test(c.fine || '')) { scartati++; return; }
    if (c.tipo === 'sonno') {
      if (!daFonteAttivita(c.fonte, fontiAttivita)) return;
      if (/letto|bed|sveglio|awake/i.test(String(c.valore))) return;
      const giorno = c.fine.slice(0, 10);
      (sonnoIntervalli[giorno] = sonnoIntervalli[giorno] || []).push([Date.parse(c.inizio), Date.parse(c.fine)]);
      return;
    }
    let v = num(c.valore);
    if (!Number.isFinite(v)) { scartati++; return; }
    const giorno = c.inizio.slice(0, 10);
    const unita = String(c.unita || '').toLowerCase();
    if (c.tipo === 'peso' || c.tipo === 'massaGrassa') {
      if (c.tipo === 'peso' && (unita === 'lb' || unita === 'lbs')) v = v * 0.45359237;
      if (c.tipo === 'massaGrassa' && v <= 1) v = v * 100;
      const ts = Date.parse(c.inizio);
      const prec = g(giorno)[c.tipo];
      if (!prec || ts >= prec._ts) g(giorno)[c.tipo] = { valore: v, ts: c.inizio, fonte: c.fonte || '', _ts: ts, _i: indice };
      return;
    }
    if (!daFonteAttivita(c.fonte, fontiAttivita)) return;
    if ((c.tipo === 'energiaAttiva' || c.tipo === 'energiaRiposo') && unita === 'kj') v = v / 4.184;
    g(giorno)[c.tipo] = (g(giorno)[c.tipo] || 0) + v;
  });
  for (const [giorno, iv] of Object.entries(sonnoIntervalli)) {
    iv.sort((a, b) => a[0] - b[0]);
    let tot = 0, [s, e] = iv[0];
    for (const [a, b] of iv.slice(1)) { if (a <= e) e = Math.max(e, b); else { tot += e - s; [s, e] = [a, b]; } }
    tot += e - s;
    g(giorno).sonnoMin = Math.round(tot / 60000);
  }
  const out = {};
  for (const d of Object.keys(giorni).sort()) {
    const x = giorni[d];
    const r = {};
    if (x.peso) { r.peso = arrotonda(x.peso.valore, 2); r.pesoTs = x.peso.ts; r.pesoFonte = x.peso.fonte; }
    if (x.massaGrassa) { r.massaGrassa = arrotonda(x.massaGrassa.valore, 1); r.massaGrassaTs = x.massaGrassa.ts; }
    if (x.passi != null) r.passi = Math.round(x.passi);
    if (x.energiaAttiva != null) r.energiaAttiva = Math.round(x.energiaAttiva);
    if (x.energiaRiposo != null) r.energiaRiposo = Math.round(x.energiaRiposo);
    if (x.sonnoMin != null) r.sonnoMin = x.sonnoMin;
    out[d] = r;
  }
  return { giorni: out, scartati };
}
function unisciMisure(esistenti, importate) {
  const giorni = structuredClone((esistenti && esistenti.giorni) || {});
  for (const [d, imp] of Object.entries(importate.giorni)) {
    const cur = (giorni[d] = giorni[d] || {});
    if (imp.peso != null && (cur.peso == null || !cur.pesoTs || Date.parse(imp.pesoTs) >= Date.parse(cur.pesoTs))) { cur.peso = imp.peso; cur.pesoTs = imp.pesoTs; cur.pesoFonte = imp.pesoFonte; }
    if (imp.massaGrassa != null && (cur.massaGrassa == null || !cur.massaGrassaTs || Date.parse(imp.massaGrassaTs) >= Date.parse(cur.massaGrassaTs))) { cur.massaGrassa = imp.massaGrassa; cur.massaGrassaTs = imp.massaGrassaTs; }
    for (const k of ['passi', 'energiaAttiva', 'energiaRiposo', 'sonnoMin']) if (imp[k] != null) cur[k] = cur[k] != null ? Math.max(cur[k], imp[k]) : imp[k];
  }
  return { giorni };
}

// ---------- 5.7 medie settimanali e aggiustamento ----------
const DAY = 86400000;
const toUTC = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const fromUTC = (ms) => new Date(ms).toISOString().slice(0, 10);
const aggiungiGiorni = (iso, n) => fromUTC(toUTC(iso) + n * DAY);
function lunediDi(iso) { const dow = (new Date(toUTC(iso)).getUTCDay() + 6) % 7; return aggiungiGiorni(iso, -dow); }
function settimanaISO(iso) {
  const lun = lunediDi(iso);
  const gio = aggiungiGiorni(lun, 3);
  const anno = +gio.slice(0, 4);
  const settimana = Math.floor((toUTC(gio) - Date.UTC(anno, 0, 1)) / DAY / 7) + 1;
  return { anno, settimana, chiave: `${anno}-W${String(settimana).padStart(2, '0')}`, inizio: lun };
}
function medieSettimanali(misure, campo) {
  const gruppi = new Map();
  for (const d of Object.keys(misure.giorni).sort()) {
    const v = misure.giorni[d][campo];
    if (v == null) continue;
    const s = settimanaISO(d);
    const e = gruppi.get(s.chiave) || { settimana: s.chiave, inizio: s.inizio, somma: 0, n: 0 };
    e.somma += v; e.n++;
    gruppi.set(s.chiave, e);
  }
  return [...gruppi.values()].map((e) => ({ settimana: e.settimana, inizio: e.inizio, media: e.somma / e.n, n: e.n }));
}
function suggerisciAggiustamento(misure, { oggi, dataInizioPiano = null, forza = null }) {
  const lun = lunediDi(oggi);
  const W = [-21, -14, -7].map((o) => aggiungiGiorni(lun, o));
  const fine = aggiungiGiorni(lun, -1);
  const base = { deltaKcal: 0, pesoSettimanale: null, deltaVita: null, medie: null, forza: null };
  if (dataInizioPiano && dataInizioPiano > W[0]) return { ...base, codice: 'dati-insufficienti' };
  const giorni = misure.giorni;
  const medie = [];
  for (const w of W) {
    const vals = [];
    for (let i = 0; i < 7; i++) { const d = aggiungiGiorni(w, i); if (giorni[d] && giorni[d].peso != null) vals.push(giorni[d].peso); }
    if (vals.length < 2) return { ...base, codice: 'dati-insufficienti' };
    medie.push(vals.reduce((a, b) => a + b, 0) / vals.length);
  }
  const dsett = (medie[2] - medie[0]) / 2;
  const nellaFinestra = Object.keys(giorni).filter((d) => d >= W[0] && d <= fine).sort();
  const vite = nellaFinestra.filter((d) => giorni[d].vita != null);
  const dv = vite.length >= 2 ? giorni[vite[vite.length - 1]].vita - giorni[vite[0]].vita : null;
  let f = forza;
  if (f == null) { const fz = nellaFinestra.filter((d) => giorni[d].forza != null); f = fz.length ? giorni[fz[fz.length - 1]].forza : null; }
  const peso = dsett < -0.5 ? 'veloce' : dsett < -0.1 ? 'lento' : dsett <= 0.1 ? 'stabile' : 'salita';
  const vita = dv == null ? 'sconosciuta' : dv <= -0.5 ? 'calo' : dv < 0.5 ? 'ferma' : 'salita';
  let codice;
  if (f === 'giu' || peso === 'veloce') codice = 'aumenta';
  else if (peso === 'salita') codice = 'ricontrolla-poi-riduci';
  else if (peso === 'lento') codice = vita === 'calo' ? 'perfetto' : 'continua';
  else codice = vita === 'calo' ? 'ricomposizione' : vita === 'sconosciuta' ? 'dati-insufficienti' : 'riduci';
  const deltaKcal = { aumenta: 150, riduci: -150, 'ricontrolla-poi-riduci': -150 }[codice] || 0;
  return { codice, deltaKcal, pesoSettimanale: arrotonda(dsett, 2), deltaVita: dv == null ? null : arrotonda(dv, 1), medie: medie.map((m) => arrotonda(m, 2)), forza: f };
}
// Scenari: pesi lun/mer/ven delle 3 settimane complete prima di lunedì 2026-11-30.
function scenario(pesi, vite = [], forze = []) {
  const giorni = {};
  const settimane = ['2026-11-09', '2026-11-16', '2026-11-23'];
  pesi.forEach((tre, w) => tre.forEach((p, i) => { if (p != null) { const d = aggiungiGiorni(settimane[w], [0, 2, 4][i]); giorni[d] = { ...(giorni[d] || {}), peso: p }; } }));
  for (const [d, v] of vite) giorni[d] = { ...(giorni[d] || {}), vita: v };
  for (const [d, v] of forze) giorni[d] = { ...(giorni[d] || {}), forza: v };
  return { giorni };
}
const VITA_CALO = [['2026-11-09', 69], ['2026-11-16', 68.6], ['2026-11-23', 68.2]];
const VITA_FERMA = [['2026-11-09', 69], ['2026-11-16', 69.1], ['2026-11-23', 69.1]];
const SCENARI = [
  { id: 'perfetto', misure: scenario([[70.1, 70, 69.9], [69.8, 69.75, 69.7], [69.6, 69.5, 69.4]], VITA_CALO), opzioni: {} },
  { id: 'ricomposizione', misure: scenario([[70, 70.1, 70], [70.1, 70, 70], [70.1, 70.1, 70.1]], VITA_CALO), opzioni: {} },
  { id: 'aumenta-peso-veloce', misure: scenario([[70.1, 70, 69.9], [69.4, 69.3, 69.2], [68.7, 68.6, 68.5]], VITA_CALO), opzioni: {} },
  { id: 'aumenta-forza-giu', misure: scenario([[70.1, 70, 69.9], [69.8, 69.75, 69.7], [69.6, 69.5, 69.4]], VITA_CALO, [['2026-11-27', 'giu']]), opzioni: {} },
  { id: 'riduci', misure: scenario([[70, 70.1, 70], [70.1, 70, 70], [70.1, 70.1, 70.1]], VITA_FERMA), opzioni: {} },
  { id: 'ricontrolla', misure: scenario([[70, 70, 70], [70.3, 70.3, 70.3], [70.6, 70.6, 70.6]], VITA_FERMA), opzioni: {} },
  { id: 'continua', misure: scenario([[70.1, 70, 69.9], [69.8, 69.75, 69.7], [69.6, 69.5, 69.4]], VITA_FERMA), opzioni: {} },
  { id: 'insufficienti-pesi', misure: scenario([[70.1, 70, 69.9], [69.8, null, null], [69.6, 69.5, 69.4]], VITA_CALO), opzioni: {} },
  { id: 'insufficienti-inizio', misure: scenario([[70.1, 70, 69.9], [69.8, 69.75, 69.7], [69.6, 69.5, 69.4]], VITA_CALO), opzioni: { dataInizioPiano: '2026-11-12' } },
  { id: 'stabile-senza-vita', misure: scenario([[70, 70.1, 70], [70.1, 70, 70], [70.1, 70.1, 70.1]], []), opzioni: {} },
];

// ---------- costruzione dei casi ----------
const cat = creaCatalogo();
const out = { generatoDa: 'tests/fixtures/calcola-attesi.mjs', regoleArrotondamento: 'kcal intere; proteine, carboidrati, grassi, fibre a 0,1 g; spesa: grammi interi (0,1 g se < 10 g); peso a 0,01 kg; massa grassa a 0,1 %', casi: {} };
const vociSemplici = (voci) => voci.map((v) => ({ alimentoId: v.alimentoId, grammi: v.grammi, ruolo: v.ruolo, aggiuntaON: v.aggiuntaON }));
const pastoAtteso = (p) => { controllaAmbiguo(p.slot, p.totali); return { slot: p.slot, ...(p.ricettaId ? { ricettaId: p.ricettaId } : {}), voci: vociSemplici(p.voci), totali: arrotondaNutrienti(p.totali) }; };

// C1 macro di una ricetta OFF
{
  const v = calcolaVoci(cat.alimenti, vociPasto(cat, 'prova-pasta-pollo', { tipo: 'OFF', pasto: 'pranzo' }));
  const t = somma(v.map((x) => x.nutrienti)); controllaAmbiguo('C1', t);
  out.casi.C1_ricettaOFF = { input: { ricettaId: 'prova-pasta-pollo', tipo: 'OFF', pasto: 'pranzo' }, voci: vociSemplici(v), perVoce: v.map((x) => ({ alimentoId: x.alimentoId, nutrienti: arrotondaNutrienti(x.nutrienti) })), totali: arrotondaNutrienti(t) };
}
// C2 scalatura ON
{
  const casi = [
    { ricettaId: 'prova-pasta-pollo', tipo: 'ON', pasto: 'pranzo' },
    { ricettaId: 'prova-ceci-pasta', tipo: 'ON', pasto: 'pranzo' },
    { ricettaId: 'prova-salmone-patate', tipo: 'ON', pasto: 'pranzo' },
    { ricettaId: 'prova-salmone-patate', tipo: 'ON', pasto: 'cena' },
    { ricettaId: 'prova-merluzzo-pane', tipo: 'OFF', pasto: 'cena' },
  ];
  out.casi.C2_scalaturaON = casi.map((c) => {
    const v = calcolaVoci(cat.alimenti, vociPasto(cat, c.ricettaId, c));
    const t = somma(v.map((x) => x.nutrienti)); controllaAmbiguo('C2', t);
    return { input: c, voci: vociSemplici(v), totali: arrotondaNutrienti(t) };
  });
}
// C3 totali di una giornata ON
{
  const input = { giorno: 'lun', tipo: 'ON', pranzoId: 'prova-pasta-pollo', cenaId: 'prova-salmone-patate', dolceId: 'crema-proteica', pizza: false };
  const g = componiGiorno(cat, input); controllaAmbiguo('C3', g.totali);
  const ob = obiettiviDelGiorno(cat.piano, 'ON', 0);
  out.casi.C3_giornataON = { input, pasti: g.pasti.map(pastoAtteso), totali: arrotondaNutrienti(g.totali), obiettivi: ob, confronto: confrontaObiettivi(g.totali, ob) };
  const ob2 = obiettiviDelGiorno(cat.piano, 'ON', 150);
  out.casi.C3b_giornataON_aggiustamento150 = { input: { ...input, aggiustamentoKcal: 150 }, obiettivi: ob2, confronto: confrontaObiettivi(g.totali, ob2) };
}
// C3c giornata OFF con pizza, senza dolce
{
  const input = { giorno: 'mar', tipo: 'OFF', pranzoId: 'prova-ceci-pasta', cenaId: 'prova-merluzzo-pane', dolceId: null, pizza: true };
  const g = componiGiorno(cat, input); controllaAmbiguo('C3c', g.totali);
  const ob = obiettiviDelGiorno(cat.piano, 'OFF', 0);
  out.casi.C3c_giornataPizzaOFF = { input, pasti: g.pasti.map(pastoAtteso), totali: arrotondaNutrienti(g.totali), confronto: confrontaObiettivi(g.totali, ob) };
}
// C4 spesa: 3 giorni interi per 2 persone
{
  const req = {
    pasti: [
      { giorno: 'lun', pasto: 'pranzo', ricettaId: 'prova-pasta-pollo' }, { giorno: 'lun', pasto: 'cena', ricettaId: 'prova-salmone-patate' },
      { giorno: 'mar', pasto: 'pranzo', ricettaId: 'prova-ceci-pasta' }, { giorno: 'mar', pasto: 'cena', ricettaId: 'prova-merluzzo-pane' },
      { giorno: 'mer', pasto: 'pranzo', ricettaId: 'prova-riso-pollo' }, { giorno: 'mer', pasto: 'cena', ricettaId: 'prova-frittata' },
    ],
    tipi: { lun: 'ON', mar: 'OFF', mer: 'ON' },
    persone: [{ id: 'daniele', nome: 'Daniele', principale: true }, { id: 'papa', nome: 'Papà', principale: false }],
    includiFissi: true, includiDolce: true, dolceId: 'crema-proteica',
    dispensa: [{ alimentoId: 'olio-evo', grammi: 20 }, { alimentoId: 'pasta-semola', grammi: 100 }, { alimentoId: 'sale', grammi: 500 }],
  };
  out.casi.C4_spesa3giorni2persone = { input: req, atteso: generaSpesa(cat, req) };
}
// C5 spesa: un pranzo singolo per 3 persone (pasti fissi e dolce disattivati)
{
  const req = {
    pasti: [{ giorno: 'lun', pasto: 'pranzo', ricettaId: 'prova-pasta-pollo' }],
    tipi: { lun: 'OFF' },
    persone: [{ id: 'daniele', nome: 'Daniele', principale: true }, { id: 'papa', nome: 'Papà', principale: false }, { id: 'ospite', nome: 'Ospite', principale: false }],
    includiFissi: false, includiDolce: false, dolceId: null, dispensa: [],
  };
  out.casi.C5_pranzoSingolo3persone = { input: req, atteso: generaSpesa(cat, req) };
  const req2 = { ...req, includiFissi: true };
  out.casi.C5b_pranzoSingolo3persone_conFissi = { input: req2, atteso: generaSpesa(cat, req2) };
}
// C6 costruttore
{
  const casi = [
    { id: 'pasta-pollo-pranzo-OFF', input: { a: 'pasta-semola', b: 'petto-pollo', c: [{ alimentoId: 'zucchine', grammi: 250 }], d: 'olio-evo', tipo: 'OFF', pasto: 'pranzo', parmigiano: true } },
    { id: 'pasta-pollo-pranzo-ON', input: { a: 'pasta-semola', b: 'petto-pollo', c: [{ alimentoId: 'zucchine', grammi: 250 }], d: 'olio-evo', tipo: 'ON', pasto: 'pranzo', parmigiano: true } },
    { id: 'legumi-pranzo-OFF', input: { a: 'pasta-semola', b: 'ceci-scatola', c: [{ alimentoId: 'spinaci', grammi: 250 }], d: 'olio-evo', tipo: 'OFF', pasto: 'pranzo', parmigiano: false } },
    { id: 'legumi-pranzo-ON-senza-D', input: { a: 'pasta-semola', b: 'ceci-scatola', c: [{ alimentoId: 'spinaci', grammi: 250 }], d: null, tipo: 'ON', pasto: 'pranzo', parmigiano: false } },
    { id: 'salmone-cena-ON-senzaD', input: { a: 'patate', b: 'salmone', c: [{ alimentoId: 'spinaci', grammi: 200 }], d: 'olio-evo', tipo: 'ON', pasto: 'cena', parmigiano: false } },
    { id: 'uova-cena-OFF', input: { a: 'pane-integrale', b: 'uovo', c: [{ alimentoId: 'zucchine', grammi: 300 }], d: null, tipo: 'OFF', pasto: 'cena', parmigiano: false } },
  ];
  out.casi.C6_costruttore = casi.map((c) => { const r = componiPiatto(cat, c.input); controllaAmbiguo('C6', r.totali); return { id: c.id, input: c.input, voci: vociSemplici(r.voci), totali: arrotondaNutrienti(r.totali), avvisi: r.avvisi }; });
}
// C7 import da Salute + unione con misure esistenti
{
  const testo = readFileSync(new URL('salute-prova.json', DIR), 'utf8');
  const imp = importaSalute(testo, { fontiAttivita: ['fitbit', 'google'] });
  out.casi.C7_importaSalute = { input: { file: 'salute-prova.json', fontiAttivita: ['fitbit', 'google'] }, atteso: imp };
  out.casi.C7b_unisciMisure = { input: { esistenti: 'misure-esistenti-prova.json', importate: 'risultato di C7' }, atteso: unisciMisure(leggi('misure-esistenti-prova.json'), imp) };
}
// C8 medie settimanali e aggiustamento
{
  out.casi.C8_settimanaISO = ['2026-11-23', '2026-11-29', '2026-11-30', '2026-01-01', '2025-12-29', '2027-01-03'].map((d) => ({ data: d, atteso: settimanaISO(d) }));
  const s0 = SCENARI[0].misure;
  out.casi.C8_medieSettimanali = { input: { scenario: 'perfetto', campo: 'peso' }, atteso: medieSettimanali(s0, 'peso').map((m) => ({ ...m, media: arrotonda(m.media, 2) })) };
  out.casi.C8_aggiustamento = SCENARI.map((s) => ({ id: s.id, input: { misure: s.misure, oggi: '2026-11-30', ...s.opzioni }, atteso: suggerisciAggiustamento(s.misure, { oggi: '2026-11-30', ...s.opzioni }) }));
}
// C9 cosa ho in frigo (solo ricette non "menu")
{
  const ricette = [...cat.ricette.values()].filter((r) => r.categoria !== 'menu');
  const disp = ['pasta-semola', 'petto-pollo', 'zucchine', 'parmigiano', 'aglio', 'ceci-scatola', 'spinaci', 'merluzzo'];
  out.casi.C9_frigo = [
    { input: { disponibili: disp, maxMancanti: 0 }, atteso: cosaHoInFrigo(cat, disp, { maxMancanti: 0, ricette }) },
    { input: { disponibili: disp, maxMancanti: 1 }, atteso: cosaHoInFrigo(cat, disp, { maxMancanti: 1, ricette }) },
  ];
}
// C10 dati di ingresso per il prompt di Claude (dalla giornata C3, tutti i pasti "mangiato")
{
  const g = componiGiorno(cat, out.casi.C3_giornataON.input);
  out.casi.C10_datiPrompt = {
    profilo: { nome: 'Daniele' },
    data: '2026-11-30', tipo: 'ON',
    pasti: g.pasti.map((p) => ({ slot: p.slot, nome: p.nome, stato: 'mangiato', totali: arrotondaNutrienti(p.totali), voci: p.voci.filter((v) => !v.qb).map((v) => ({ nome: v.nome, grammi: v.grammi })) })),
    totaliMangiato: arrotondaNutrienti(g.totali), totaliPrevisto: arrotondaNutrienti(g.totali),
    obiettivi: obiettiviDelGiorno(cat.piano, 'ON', 0),
    misure: {
      peso: [{ data: '2026-11-28', valore: 70.4 }, { data: '2026-11-29', valore: 71.0 }],
      vita: [{ data: '2026-11-23', valore: 80.2 }],
      passi: [{ data: '2026-11-28', valore: 5200 }, { data: '2026-11-29', valore: 6300 }],
      sonnoMin: [{ data: '2026-11-29', valore: 435 }],
      massaGrassa: [{ data: '2026-11-28', valore: 21.5 }],
      mediaPesoSettimana: 70.7,
    },
    suggerimento: { codice: 'perfetto', titolo: 'Perfetto: non cambiare nulla' },
    domanda: 'Va bene così o devo cambiare qualcosa a cena?',
  };
}

// C11 vista del giorno con diario (pasti mangiati, grammi modificati, pasto saltato, extra)
{
  const NOMI = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
  const giornoSettimana = (iso) => NOMI[new Date(toUTC(iso)).getUTCDay()];
  function sceltePredefinite(c, giorno) {
    const m = c.menu.giorni.find((x) => x.giorno === giorno);
    return { pranzo: m.pranzo[0], cena: m.cena[0], dolce: c.piano.dolci.find((d) => d.predefinito).id };
  }
  function vistaGiorno(c, diario, dataISO, { aggiustamentoKcal = 0 } = {}) {
    const giorno = giornoSettimana(dataISO);
    const rec = diario[dataISO] || {};
    const tipo = rec.tipo || 'OFF';
    const pizza = !!rec.pizza;
    const scelte = { ...sceltePredefinite(c, giorno), ...(rec.scelte || {}) };
    const comp = componiGiorno(c, { giorno, tipo, pranzoId: scelte.pranzo, cenaId: scelte.cena, dolceId: scelte.dolce, pizza });
    const pasti = comp.pasti.map((p) => {
      const o = (rec.pasti && rec.pasti[p.slot]) || {};
      const voci = o.voci ? calcolaVoci(c.alimenti, o.voci.map((v) => ({ ruolo: 'extra', qb: false, aggiuntaON: false, ...v }))) : p.voci;
      return { slot: p.slot, stato: o.stato || 'previsto', modificato: !!o.voci, voci, totali: somma(voci.map((v) => v.nutrienti)), totaliPiano: p.totali };
    });
    const extra = (rec.extra || []).map((e) => { const voci = calcolaVoci(c.alimenti, e.voci.map((v) => ({ ruolo: 'extra', qb: false, aggiuntaON: false, ...v }))); return { id: e.id, nome: e.nome, voci, totali: somma(voci.map((v) => v.nutrienti)) }; });
    const totExtra = extra.map((e) => e.totali);
    const mangiato = somma(pasti.filter((p) => p.stato === 'mangiato').map((p) => p.totali).concat(totExtra));
    const proiezione = somma(pasti.filter((p) => p.stato !== 'saltato').map((p) => p.totali).concat(totExtra));
    const obiettivi = obiettiviDelGiorno(c.piano, tipo, aggiustamentoKcal);
    const pr = pasti.find((p) => p.slot === 'pranzo');
    const ce = pasti.find((p) => p.slot === 'cena');
    const soglia = c.piano.regole.fruttaSeEntrambiSotto;
    const suggerisciFrutta = !!pr && !!ce && pr.stato !== 'saltato' && ce.stato !== 'saltato' && arrotonda(pr.totali.kcal, 0) < soglia && arrotonda(ce.totali.kcal, 0) < soglia;
    return { data: dataISO, giorno, tipo, pizza, scelte, pasti, extra, totali: { mangiato, proiezione, piano: comp.totali }, obiettivi, confronto: confrontaObiettivi(proiezione, obiettivi), suggerisciFrutta };
  }
  const diario = {
    '2026-11-30': {
      tipo: 'ON', pizza: false,
      scelte: { pranzo: 'prova-pasta-pollo', cena: 'prova-salmone-patate', dolce: 'crema-proteica' },
      pasti: {
        colazione: { stato: 'mangiato' },
        shakeLeggero: { stato: 'mangiato' },
        pranzo: { stato: 'mangiato', voci: [
          { alimentoId: 'pasta-semola', grammi: 100, ruolo: 'A' }, { alimentoId: 'petto-pollo', grammi: 150, ruolo: 'B' },
          { alimentoId: 'zucchine', grammi: 250, ruolo: 'C' }, { alimentoId: 'olio-evo', grammi: 10, ruolo: 'D' }, { alimentoId: 'parmigiano', grammi: 10, ruolo: 'extra' } ] },
        cena: { stato: 'saltato' },
      },
      extra: [{ id: 'x1', nome: 'Spuntino', voci: [{ alimentoId: 'banana', grammi: 120 }] }],
    },
  };
  const vista = (d, data, opz) => {
    const v = vistaGiorno(cat, d, data, opz);
    for (const k of ['mangiato', 'proiezione', 'piano']) controllaAmbiguo('C11.' + k, v.totali[k]);
    return {
      giorno: v.giorno, tipo: v.tipo, pizza: v.pizza, scelte: v.scelte,
      pasti: v.pasti.map((p) => ({ slot: p.slot, stato: p.stato, modificato: p.modificato, totali: arrotondaNutrienti(p.totali) })),
      extra: v.extra.map((e) => ({ id: e.id, totali: arrotondaNutrienti(e.totali) })),
      totali: { mangiato: arrotondaNutrienti(v.totali.mangiato), proiezione: arrotondaNutrienti(v.totali.proiezione), piano: arrotondaNutrienti(v.totali.piano) },
      obiettivi: v.obiettivi, confronto: v.confronto, suggerisciFrutta: v.suggerisciFrutta,
    };
  };
  out.casi.C11_vistaGiorno = [
    { id: 'diario-compilato', input: { diario, data: '2026-11-30', aggiustamentoKcal: 0 }, atteso: vista(diario, '2026-11-30', {}) },
    { id: 'giorno-vuoto-mercoledi', input: { diario: {}, data: '2026-12-02', aggiustamentoKcal: -150 }, atteso: vista({}, '2026-12-02', { aggiustamentoKcal: -150 }) },
  ];
}

if (ambigui.length) { console.error('ATTENZIONE valori sulla soglia di arrotondamento:', ambigui); process.exitCode = 2; }
const json = JSON.stringify(out, null, 2) + '\n';
const dest = new URL('attesi.json', DIR);
if (process.argv.includes('--check')) {
  const cur = readFileSync(dest, 'utf8');
  if (cur !== json) { console.error('attesi.json NON aggiornato'); process.exit(1); }
  console.log('attesi.json aggiornato');
} else {
  writeFileSync(dest, json);
  console.log('Scritto', dest.pathname);
}
