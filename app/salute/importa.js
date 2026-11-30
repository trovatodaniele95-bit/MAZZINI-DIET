// Import da Salute (SPEC §5.7). Modulo puro: nessun accesso a DOM o storage.
import { arrotonda } from '../nutrizione/calcolo.js';

const LB_IN_KG = 0.45359237;
const KJ_PER_KCAL = 4.184;
const RE_FASE_ESCLUSA = /letto|bed|sveglio|awake/i;
const TIPI_ALIAS = {
  peso: 'peso', massagrassa: 'massaGrassa', grasso: 'massaGrassa', grassocorporeo: 'massaGrassa',
  percentualegrassocorporeo: 'massaGrassa', passi: 'passi', energiaattiva: 'energiaAttiva',
  energiariposo: 'energiaRiposo', sonno: 'sonno',
  allenamento: 'allenamento', allenamenti: 'allenamento', workout: 'allenamento', attivita: 'allenamento',
};
const CONTEGGI = ['passi', 'energiaAttiva', 'energiaRiposo'];
export const MOTIVI_SCARTO = {
  tipo: 'tipo di dato sconosciuto',
  data: 'data non riconosciuta',
  valore: 'valore non numerico',
  intervallo: 'intervallo di sonno non valido',
  forma: 'voce non valida',
};

const NOMI_ALLENAMENTO = {
  running: 'corsa', run: 'corsa', corsa: 'corsa', walking: 'camminata', camminata: 'camminata', hiking: 'escursione',
  cycling: 'ciclismo', ciclismo: 'ciclismo', bici: 'ciclismo', swimming: 'nuoto', nuoto: 'nuoto', tennis: 'tennis',
  traditionalstrengthtraining: 'palestra', functionalstrengthtraining: 'palestra', strengthtraining: 'palestra',
  palestra: 'palestra', pesi: 'palestra', yoga: 'yoga', highintensityintervaltraining: 'hiit', hiit: 'hiit',
  soccer: 'calcio', calcio: 'calcio', basketball: 'basket', basket: 'basket', rowing: 'canottaggio',
  elliptical: 'ellittica', crosstraining: 'cross training', other: 'allenamento',
};

/** Nome dell'allenamento in italiano minuscolo: "HKWorkoutActivityTypeRunning" → "corsa"; sconosciuto → testo ripulito. */
export function nomeAllenamento(valore) {
  const grezzo = String(valore ?? '').trim();
  if (!grezzo) return 'allenamento';
  const k = chiaveNome(grezzo).replace(/^hkworkoutactivitytype/, '');
  return NOMI_ALLENAMENTO[k] ?? (grezzo.replace(/^HKWorkoutActivityType/, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().slice(0, 40) || 'allenamento');
}

const chiaveNome = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

/** Converte un numero scritto all'italiana o all'inglese. `conteggio`: un punto/virgola + 3 cifre è un separatore di migliaia. */
function normalizzaNumero(s, conteggio) {
  let x = s.replace(/[\s'’\u00a0\u202f]/g, '');
  const p = x.lastIndexOf('.');
  const v = x.lastIndexOf(',');
  if (p >= 0 && v >= 0) {
    const dec = p > v ? '.' : ',';
    x = x.split(dec === '.' ? ',' : '.').join('');
    if (dec === ',') x = x.replace(',', '.');
  } else if (v >= 0) {
    x = conteggio && /^[-+]?\d{1,3}(,\d{3})+$/.test(x) ? x.replace(/,/g, '') : x.replace(',', '.');
  } else if (p >= 0) {
    if ((x.match(/\./g) ?? []).length > 1 || (conteggio && /^[-+]?\d{1,3}\.\d{3}$/.test(x))) x = x.replace(/\./g, '');
  }
  return Number(x);
}

/** Legge un valore (numero o testo con virgola/unità, es. "82,4 kg", "8.432") → {n, unita}. */
function leggiValore(v, tipo) {
  if (typeof v === 'number') return { n: v, unita: '' };
  if (typeof v !== 'string') return { n: NaN, unita: '' };
  const m = v.trim().match(/^([-+]?\s*\d[\d.,'’\s\u00a0\u202f]*)\s*([A-Za-zµ%°].*)?$/);
  if (!m) return { n: NaN, unita: '' };
  return { n: normalizzaNumero(m[1].replace(/^([-+])\s+/, '$1'), CONTEGGI.includes(tipo)), unita: (m[2] ?? '').trim() };
}

const normUnita = (u) => String(u ?? '').toLowerCase().replace(/[.\s]/g, '');

/** Durata ("7 h 30 min", "7:30", "450 min", "7,5 ore", 450) → millisecondi, oppure null. Un numero nudo vale minuti. */
function leggiDurata(d) {
  if (typeof d === 'number') return Number.isFinite(d) && d > 0 ? d * 60000 : null;
  if (typeof d !== 'string' || !d.trim()) return null;
  const s = d.trim().toLowerCase();
  let m = s.match(/^(\d{1,3}):(\d{2})(?::(\d{2}))?$/);
  if (m) return ((+m[1]) * 3600 + (+m[2]) * 60 + (+(m[3] ?? 0))) * 1000;
  let tot = 0;
  let trovato = false;
  for (const g of s.matchAll(/(\d+(?:[.,]\d+)?)\s*(ore|ora|h|minuti|minuto|min|m|secondi|secondo|sec|s)\b/g)) {
    const n = Number(g[1].replace(',', '.'));
    const u = g[2];
    tot += n * (/^(ore|ora|h)$/.test(u) ? 3600 : /^(minuti|minuto|min|m)$/.test(u) ? 60 : 1) * 1000;
    trovato = true;
  }
  if (trovato) return tot;
  m = s.match(/^\d+(?:[.,]\d+)?$/);
  return m ? Number(s.replace(',', '.')) * 60000 : null;
}

const due = (n) => String(n).padStart(2, '0');

/**
 * Legge una data: ISO (con o senza secondi, fuso, "T" o spazio, anche solo giorno) o italiana breve
 * ("28/11/2026, 07:12", "28/11/26 07:12:30"). → {iso, ms, giorno, fuso, muro} oppure null.
 * `iso` è la forma canonica AAAA-MM-GGThh:mm[:ss][fuso]; `muro` = ora "a muro" in ms (come se fosse UTC).
 */
function leggiData(testo) {
  if (typeof testo !== 'string') return null;
  const s = testo.trim();
  let a;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ]+(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i);
  if (m) a = { y: +m[1], mo: +m[2], d: +m[3], h: +(m[4] ?? 0), mi: +(m[5] ?? 0), s: m[6], z: m[7] };
  else {
    m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?:(?:,|\s)+(?:alle(?:\s+ore)?\s+)?(\d{1,2})[:.](\d{2})(?::(\d{2}))?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i);
    if (!m) return null;
    a = { y: m[3].length === 2 ? 2000 + +m[3] : +m[3], mo: +m[2], d: +m[1], h: +(m[4] ?? 0), mi: +(m[5] ?? 0), s: m[6], z: m[7] };
  }
  const muro = Date.UTC(a.y, a.mo - 1, a.d, a.h, a.mi, +(a.s ?? 0));
  const w = new Date(muro);
  if (a.mo < 1 || a.mo > 12 || a.h > 23 || a.mi > 59 || +(a.s ?? 0) > 59
    || w.getUTCDate() !== a.d || w.getUTCMonth() !== a.mo - 1) return null;
  let fuso = '';
  if (a.z) {
    fuso = /^z$/i.test(a.z) ? 'Z' : a.z.length === 3 ? `${a.z}:00` : a.z.includes(':') ? a.z : `${a.z.slice(0, 3)}:${a.z.slice(3)}`;
  }
  const iso = `${a.y}-${due(a.mo)}-${due(a.d)}T${due(a.h)}:${due(a.mi)}${a.s !== undefined ? ':' + a.s : ''}${fuso}`;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return { iso, ms, giorno: iso.slice(0, 10), fuso, muro };
}

/** Decodifica il frammento `#/importa/<payload>`. */
export function decodificaFrammento(payload) {
  return decodeURIComponent(payload);
}

/** Ripara le imperfezioni tipiche del testo prodotto da Comandi: virgole in eccesso, a capo, oggetti senza virgola, virgolette tipografiche. */
function ripara(s) {
  return s
    .replace(/[“”„]/g, '"')
    .replace(/[\u0000-\u001f\u2028\u2029]/g, ' ')
    .replace(/("valore"\s*:\s*)(-?\d+),(\d+)(?=\s*[,}])/g, '$1$2.$3')
    .replace(/\}\s*\{/g, '},{')
    .replace(/,(\s*,)+/g, ',')
    .replace(/([[{])\s*,/g, '$1')
    .replace(/,\s*([\]}])/g, '$1');
}

function provaJson(s) {
  try { return { ok: true, dati: JSON.parse(s) }; } catch { return { ok: false }; }
}

const ERR_FORMATO = 'Il testo non è un JSON valido: copia di nuovo i dati dal Comando rapido "Mazzini Salute".';

/** Legge il testo del Comando rapido (involucro, array di campioni, anche con testo attorno o virgole in eccesso). Lancia Error leggibile. */
function leggiCampioni(testo) {
  let s = String(testo ?? '').replace(/^\uFEFF/, '').trim();
  if (!s) throw new Error('Il testo è vuoto, non è un JSON valido: incolla i dati copiati dal Comando rapido "Mazzini Salute".');
  if (!/[{[]/.test(s) && /%7B|%5B/i.test(s)) { try { s = decodeURIComponent(s); } catch { /* resta com'è */ } }
  let dati;
  const diretto = provaJson(s);
  if (diretto.ok) dati = diretto.dati;
  else {
    const r = ripara(s);
    const iO = r.indexOf('{');
    const iA = r.indexOf('[');
    const jO = r.lastIndexOf('}');
    const jA = r.lastIndexOf(']');
    const oggetto = iO >= 0 && jO > iO ? r.slice(iO, jO + 1) : null;
    const array = iA >= 0 && jA > iA ? r.slice(iA, jA + 1) : null;
    const candidati = [r, ...(iA >= 0 && (iO < 0 || iA < iO) ? [array, oggetto] : [oggetto, array])];
    let trovato = null;
    for (const c of candidati) {
      if (!c) continue;
      const p = provaJson(ripara(c));
      if (p.ok && p.dati && typeof p.dati === 'object' && (Array.isArray(p.dati) || 'campioni' in p.dati || 'tipo' in p.dati)) { trovato = p; break; }
      if (p.ok && !trovato) trovato = p;
    }
    if (!trovato) {
      const apre = (r.match(/[{[]/g) ?? []).length;
      const chiude = (r.match(/[}\]]/g) ?? []).length;
      if (apre > chiude) throw new Error('Il testo sembra interrotto a metà (non è un JSON valido): ricopia i dati dal Comando rapido "Mazzini Salute" senza tagliarli.');
      throw new Error(ERR_FORMATO);
    }
    dati = trovato.dati;
  }
  if (dati && typeof dati === 'object' && !Array.isArray(dati) && !('campioni' in dati) && 'tipo' in dati) dati = [dati];
  const campioni = Array.isArray(dati) ? dati : dati?.campioni;
  if (!Array.isArray(campioni)) {
    throw new Error('Nel testo non ci sono campioni da importare: manca l\'elenco "campioni".');
  }
  if (!campioni.length) {
    throw new Error('L\'elenco dei campioni è vuoto: il Comando non ha trovato dati in Salute. Controlla i permessi (Salute → Privacy → App → Comandi Rapidi) e che Fitbit e le bilance abbiano sincronizzato.');
  }
  return campioni;
}

/**
 * analizzaSalute(testo, {fontiAttivita}) → {giorni, scartati, duplicati, motivi, ignorati, senzaFonte}
 *   motivi: {codice: n} (vedi MOTIVI_SCARTO); ignorati: {n, fonti: [nomi]} campioni di attività/sonno di una fonte non attiva;
 *   senzaFonte: campioni di attività/sonno con fonte vuota, usati solo nei giorni senza dati dalla fonte attiva.
 */
export function analizzaSalute(testo, { fontiAttivita = ['fitbit', 'google'] } = {}) {
  const campioni = leggiCampioni(testo);
  const fonti = (fontiAttivita ?? []).map(chiaveNome).filter(Boolean);
  const daFonte = (f) => fonti.some((x) => f.includes(x));

  let scartati = 0;
  let duplicati = 0;
  const motivi = {};
  const scarta = (codice) => { scartati++; motivi[codice] = (motivi[codice] ?? 0) + 1; };
  const ignorati = { n: 0, fonti: new Set() };
  let senzaFonte = 0;
  const visti = new Set();
  const ultimi = { peso: new Map(), massaGrassa: new Map() }; // giorno → {v, t, ts, fonte}
  const somme = { passi: new Map(), energiaAttiva: new Map(), energiaRiposo: new Map() };
  const sommeSenza = { passi: new Map(), energiaAttiva: new Map(), energiaRiposo: new Map() };
  const intervalli = new Map(); // giorno → [[a, b]]
  const intervalliSenza = new Map();
  const allen = new Map(); // giorno → [{a, b, nome}]
  const allenSenza = new Map();

  for (const c of campioni) {
    if (!c || typeof c !== 'object' || Array.isArray(c)) { scarta('forma'); continue; }
    const tipo = TIPI_ALIAS[chiaveNome(c.tipo)];
    if (!tipo) { scarta('tipo'); continue; }
    const fonteGrezza = String(c.fonte ?? c.sorgente ?? c.origine ?? c.source ?? '').trim();
    const fonte = chiaveNome(fonteGrezza);
    const inizio = leggiData(c.inizio);
    let fine = leggiData(c.fine);
    if (!inizio || (c.fine !== undefined && c.fine !== '' && !fine)) { scarta('data'); continue; }
    if (!fine && tipo !== 'sonno') fine = inizio;

    if (tipo === 'allenamento') {
      let b = fine;
      if (!b || b.ms === inizio.ms) {
        const dur = leggiDurata(c.durata ?? c.durataMin ?? c.durataMinuti);
        if (dur) b = leggiData(new Date(inizio.muro + dur).toISOString().slice(0, 19) + inizio.fuso);
      }
      if (!b || b.ms <= inizio.ms) { scarta(b ? 'intervallo' : 'data'); continue; }
      const nome = nomeAllenamento(c.valore ?? c.nome ?? c.attivita);
      const chiave = `allenamento|${inizio.ms}|${b.ms}|${fonte}|${nome}`;
      if (visti.has(chiave)) { duplicati++; continue; }
      visti.add(chiave);
      const vuota = fonte === '';
      if (!vuota && !daFonte(fonte)) { ignorati.n++; ignorati.fonti.add(fonteGrezza); continue; }
      const mappa = vuota ? allenSenza : allen;
      if (vuota) senzaFonte++;
      if (!mappa.has(inizio.giorno)) mappa.set(inizio.giorno, []);
      mappa.get(inizio.giorno).push({ a: inizio.ms, b: b.ms, nome });
      continue;
    }

    if (tipo === 'sonno') {
      const fase = String(c.valore ?? '');
      if (RE_FASE_ESCLUSA.test(fase) || (typeof c.valore === 'number' && (c.valore === 0 || c.valore === 2))) continue;
      let b = fine;
      if (!b || b.ms === inizio.ms) { // fine mancante o uguale all'inizio: prova con la durata
        const dur = leggiDurata(c.durata ?? c.durataMin ?? c.durataMinuti);
        if (dur) b = leggiData(new Date(inizio.muro + dur).toISOString().slice(0, 19) + inizio.fuso);
      }
      if (!b) { scarta('data'); continue; }
      if (b.ms < inizio.ms) { scarta('intervallo'); continue; }
      const chiave = `sonno|${inizio.ms}|${b.ms}|${fonte}|${chiaveNome(fase)}`;
      if (visti.has(chiave)) { duplicati++; continue; }
      visti.add(chiave);
      const vuota = fonte === '';
      if (!vuota && !daFonte(fonte)) { ignorati.n++; ignorati.fonti.add(fonteGrezza); continue; }
      const mappa = vuota ? intervalliSenza : intervalli;
      if (vuota) senzaFonte++;
      if (!mappa.has(b.giorno)) mappa.set(b.giorno, []);
      mappa.get(b.giorno).push([inizio.ms, b.ms]);
      continue;
    }

    const { n, unita: unitaTesto } = leggiValore(c.valore, tipo);
    if (!Number.isFinite(n)) { scarta('valore'); continue; }
    let v = n;
    const chiave = `${tipo}|${inizio.ms}|${fine.ms}|${fonte}|${n}`;
    if (visti.has(chiave)) { duplicati++; continue; }
    visti.add(chiave);
    const giorno = inizio.giorno;
    const unita = normUnita(unitaTesto || c.unita);

    if (tipo === 'peso' || tipo === 'massaGrassa') {
      if (tipo === 'peso') {
        if (/^(lb|lbs|libbre|libbra|pounds?)$/.test(unita)) v *= LB_IN_KG;
        else if (/^(g|gr|grammi|grammo)$/.test(unita)) v /= 1000;
      } else if (v <= 1) v *= 100;
      if (!(v > 0)) { scarta('valore'); continue; }
      const precedente = ultimi[tipo].get(giorno);
      if (!precedente || inizio.ms >= precedente.t) ultimi[tipo].set(giorno, { v, t: inizio.ms, ts: inizio.iso, fonte: fonteGrezza });
      continue;
    }

    // passi, energiaAttiva, energiaRiposo: solo dalla fonte attività (o senza fonte, se manca altro)
    const vuota = fonte === '';
    if (!vuota && !daFonte(fonte)) { ignorati.n++; ignorati.fonti.add(fonteGrezza); continue; }
    if (tipo !== 'passi' && /^(kj|chilojoule|kilojoule)$/.test(unita)) v /= KJ_PER_KCAL;
    const mappa = vuota ? sommeSenza[tipo] : somme[tipo];
    if (vuota) senzaFonte++;
    mappa.set(giorno, (mappa.get(giorno) ?? 0) + v);
  }

  const giorni = {};
  const voce = (g) => (giorni[g] ??= {});
  for (const [g, p] of ultimi.peso) {
    Object.assign(voce(g), { peso: arrotonda(p.v, 2), pesoTs: p.ts, pesoFonte: String(p.fonte ?? '') });
  }
  for (const [g, p] of ultimi.massaGrassa) {
    Object.assign(voce(g), { massaGrassa: arrotonda(p.v, 1), massaGrassaTs: p.ts });
  }
  for (const campo of Object.keys(somme)) {
    for (const [g, s] of sommeSenza[campo]) if (!somme[campo].has(g)) somme[campo].set(g, s);
    for (const [g, s] of somme[campo]) voce(g)[campo] = arrotonda(s, 0);
  }
  for (const [g, l] of intervalliSenza) if (!intervalli.has(g)) intervalli.set(g, l);
  for (const [g, lista] of intervalli) {
    const ord = [...lista].sort((x, y) => x[0] - y[0]);
    let totale = 0;
    let [ca, cb] = ord[0];
    for (const [a, b] of ord.slice(1)) {
      if (a <= cb) cb = Math.max(cb, b);
      else { totale += cb - ca; [ca, cb] = [a, b]; }
    }
    totale += cb - ca;
    voce(g).sonnoMin = Math.round(totale / 60000);
  }

  for (const [g, l] of allenSenza) if (!allen.has(g)) allen.set(g, l);
  const allenamenti = {};
  for (const g of [...allen.keys()].sort()) {
    const ord = [...allen.get(g)].sort((x, y) => x.a - y.a);
    let totale = 0;
    let [ca, cb] = [ord[0].a, ord[0].b];
    for (const w of ord.slice(1)) {
      if (w.a <= cb) cb = Math.max(cb, w.b);
      else { totale += cb - ca; [ca, cb] = [w.a, w.b]; }
    }
    totale += cb - ca;
    allenamenti[g] = { minuti: Math.round(totale / 60000), tipi: [...new Set(ord.map((w) => w.nome))] };
  }

  const ordinati = {};
  for (const g of Object.keys(giorni).sort()) ordinati[g] = giorni[g];
  return { giorni: ordinati, allenamenti, scartati, duplicati, motivi, ignorati: { n: ignorati.n, fonti: [...ignorati.fonti] }, senzaFonte };
}

/** importaSalute(testo, {fontiAttivita}) → {giorni: {data: MisuraImportata}, scartati} (SPEC §5.7) */
export function importaSalute(testo, opzioni) {
  const { giorni, scartati } = analizzaSalute(testo, opzioni);
  return { giorni, scartati };
}

/**
 * unisciAllenamenti(esistenti, nuovi) → nuova mappa {AAAA-MM-GG: {minuti, tipi}}. Per ogni giorno tiene i minuti maggiori
 * (rifare l'import non somma due volte) e l'unione dei tipi. Non modifica gli input.
 */
export function unisciAllenamenti(esistenti, nuovi) {
  const r = structuredClone(esistenti ?? {});
  for (const [g, n] of Object.entries(nuovi ?? {})) {
    const e = r[g];
    r[g] = e ? { minuti: Math.max(Number(e.minuti) || 0, n.minuti), tipi: [...new Set([...(e.tipi ?? []), ...n.tipi])] } : { minuti: n.minuti, tipi: [...n.tipi] };
  }
  return Object.fromEntries(Object.entries(r).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** unisciMisure(esistenti, importate) → nuove misure {giorni}. Non modifica gli input. */
export function unisciMisure(esistenti, importate) {
  const risultato = { ...structuredClone(esistenti ?? {}), giorni: structuredClone(esistenti?.giorni ?? {}) };
  const imp = importate?.giorni ?? importate ?? {};
  for (const [g, nuovo] of Object.entries(imp)) {
    const es = (risultato.giorni[g] ??= {});
    for (const [campo, ts, extra] of [['peso', 'pesoTs', ['pesoFonte']], ['massaGrassa', 'massaGrassaTs', []]]) {
      if (nuovo[campo] === undefined) continue;
      const sostituisci = es[campo] === undefined || !es[ts] || !(Date.parse(nuovo[ts]) < Date.parse(es[ts]));
      if (sostituisci) {
        es[campo] = nuovo[campo];
        es[ts] = nuovo[ts];
        for (const e of extra) if (nuovo[e] !== undefined) es[e] = nuovo[e];
      }
    }
    for (const campo of ['passi', 'energiaAttiva', 'energiaRiposo', 'sonnoMin']) {
      if (nuovo[campo] === undefined) continue;
      es[campo] = es[campo] === undefined ? nuovo[campo] : Math.max(es[campo], nuovo[campo]);
    }
  }
  return risultato;
}
