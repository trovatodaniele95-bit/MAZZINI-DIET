// Alimenti dell'utente e codice a barre (F11). Modulo puro: validazione, id, unione al catalogo, lettura della risposta di
// Open Food Facts. Gli alimenti utente hanno lo stesso schema di app/dati/alimenti.json (id con prefisso "u-", campo `fonte`).
// I valori per 100 g sono DATI inseriti dall'utente o letti dall'etichetta: i totali li calcola solo app/nutrizione.

export const PREFISSO_ID = 'u-';
export const FONTE_ETICHETTA = 'etichetta';
export const FONTE_OFF = 'Open Food Facts';
export const URL_OFF = 'https://world.openfoodfacts.org/api/v2/product/';
export const CAMPI_NUTRIENTI = ['kcal', 'proteine', 'carboidrati', 'grassi', 'fibre'];

/** "12,5" | "12.5" | 12.5 → 12.5; vuoto/non numerico → null. */
export function leggiNumero(valore) {
  if (typeof valore === 'number') return Number.isFinite(valore) ? valore : null;
  const t = String(valore ?? '').trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Controlla un codice EAN-8/UPC-A/EAN-13/GTIN-14 (cifre e cifra di controllo). → { ok, ean?, motivo? } */
export function validaEAN(testo) {
  const ean = String(testo ?? '').replace(/[\s-]/g, '');
  if (!/^\d+$/.test(ean)) return { ok: false, motivo: 'Il codice deve avere solo cifre.' };
  if (![8, 12, 13, 14].includes(ean.length)) return { ok: false, motivo: 'Il codice a barre ha 8, 12, 13 o 14 cifre.' };
  const cifre = [...ean].map(Number);
  const controllo = cifre.pop();
  const somma = cifre.reverse().reduce((s, c, i) => s + c * (i % 2 === 0 ? 3 : 1), 0);
  if ((10 - (somma % 10)) % 10 !== controllo) return { ok: false, motivo: 'Cifra di controllo errata: controlla di aver digitato bene il codice.' };
  return { ok: true, ean };
}

function slug(nome) {
  return String(nome).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'alimento';
}

/** Id univoco `u-<nome>` (con suffisso numerico se serve) rispetto agli id già usati. */
export function nuovoIdAlimento(nome, idEsistenti = []) {
  const usati = new Set(idEsistenti);
  const base = PREFISSO_ID + slug(nome);
  if (!usati.has(base)) return base;
  for (let i = 2; i < 10000; i++) if (!usati.has(`${base}-${i}`)) return `${base}-${i}`;
  return `${base}-${Date.now()}`;
}

/**
 * Costruisce e valida un alimento utente dai campi del modulo.
 * campi: { nome, reparto, kcal, proteine, carboidrati, grassi, fibre, liquido, confezioneGrammi, ean, fonte, nota }
 * opzioni: { idEsistenti, id (modifica), repartiValidi: [id] }
 * → { ok, alimento?, errori: { campo: messaggio }, avvisi: [testo] }
 */
export function costruisciAlimento(campi, { idEsistenti = [], id = null, repartiValidi = null } = {}) {
  const errori = {};
  const avvisi = [];
  const nome = String(campi.nome ?? '').trim().replace(/\s+/g, ' ');
  if (!nome) errori.nome = 'Scrivi il nome.';
  else if (nome.length > 60) errori.nome = 'Massimo 60 caratteri.';
  if (repartiValidi && !repartiValidi.includes(campi.reparto)) errori.reparto = 'Scegli il reparto.';

  const per100 = {};
  const limiti = { kcal: 900, proteine: 100, carboidrati: 100, grassi: 100, fibre: 100 };
  for (const c of CAMPI_NUTRIENTI) {
    const v = leggiNumero(campi[c]);
    if (v === null) {
      if (c === 'fibre') per100[c] = 0; else errori[c] = 'Inserisci un numero (anche 0).';
    } else if (v < 0 || v > limiti[c]) errori[c] = `Valore tra 0 e ${limiti[c]}.`;
    else per100[c] = Math.round(v * 10) / 10;
  }
  if (!errori.proteine && !errori.carboidrati && !errori.grassi && per100.proteine + per100.carboidrati + per100.grassi > 100.5) {
    errori.grassi = 'Proteine, carboidrati e grassi insieme superano 100 g per 100 g.';
  }
  if (!Object.keys(errori).length) {
    const stima = 4 * per100.proteine + 4 * per100.carboidrati + 9 * per100.grassi;
    if (Math.abs(stima - per100.kcal) > Math.max(30, per100.kcal * 0.2)) {
      avvisi.push(`Le kcal (${per100.kcal}) non tornano con i macro (circa ${Math.round(stima)}): ricontrolla l'etichetta.`);
    }
  }
  let confezione = null;
  const gConf = leggiNumero(campi.confezioneGrammi);
  if (campi.confezioneGrammi !== undefined && String(campi.confezioneGrammi).trim() !== '') {
    if (gConf === null || gConf <= 0 || gConf > 10000) errori.confezioneGrammi = 'Peso della confezione non valido.';
    else confezione = { grammi: gConf, nome: `confezione da ${String(gConf).replace('.', ',')} ${campi.liquido ? 'ml' : 'g'}` };
  }
  let ean = null;
  if (String(campi.ean ?? '').trim() !== '') {
    const r = validaEAN(campi.ean);
    if (!r.ok) errori.ean = r.motivo; else ean = r.ean;
  }
  if (Object.keys(errori).length) return { ok: false, errori, avvisi };

  const fonte = campi.fonte === FONTE_OFF ? FONTE_OFF : FONTE_ETICHETTA;
  const alimento = {
    id: id ?? nuovoIdAlimento(nome, idEsistenti),
    nome, reparto: campi.reparto ?? 'altro', per100,
    categoria: 'U', gruppoB: null, senzaD: false, unita: null, confezione,
    ml: !!campi.liquido, base: false, tag: [], fonte,
    nota: String(campi.nota ?? '').trim().slice(0, 200) || (fonte === FONTE_OFF ? 'Valori da Open Food Facts, controllati dall\'utente' : 'Valori da etichetta, inseriti dall\'utente'),
  };
  if (ean) alimento.ean = ean;
  return { ok: true, alimento, errori: {}, avvisi };
}

const LIMITI_PER100 = { kcal: 900, proteine: 100, carboidrati: 100, grassi: 100, fibre: 100 };

/**
 * Controlla un alimento utente che arriva dallo store o da un backup (dati non fidati).
 * Valori per 100 g: numeri tra 0 e il limite (kcal 900, macro 100). `unita` e `confezione` restano solo con grammi > 0.
 * → l'alimento ripulito, oppure null se non è utilizzabile.
 */
export function alimentoUtenteValido(a) {
  if (!a || typeof a !== 'object' || typeof a.id !== 'string' || !a.id.startsWith(PREFISSO_ID)) return null;
  if (!a.per100 || typeof a.per100 !== 'object') return null;
  for (const c of CAMPI_NUTRIENTI) {
    const v = a.per100[c];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > LIMITI_PER100[c]) return null;
  }
  const grammiOk = (x) => x && typeof x === 'object' && typeof x.grammi === 'number' && Number.isFinite(x.grammi) && x.grammi > 0 && x.grammi <= 100000;
  return { ...a, unita: grammiOk(a.unita) ? a.unita : null, confezione: grammiOk(a.confezione) ? a.confezione : null };
}

/** Catalogo base più gli alimenti utente. Le voci non valide (valori negativi o non numerici…) o con id già presente sono ignorate. */
export function unisciAlimentiUtente(base, utente = []) {
  if (!Array.isArray(utente) || !utente.length) return base;
  const ids = new Set(base.map((a) => a.id));
  const out = [...base];
  for (const grezzo of utente) {
    const a = alimentoUtenteValido(grezzo);
    if (!a || ids.has(a.id)) continue;
    ids.add(a.id);
    out.push({ categoria: 'U', gruppoB: null, senzaD: false, ml: false, base: false, tag: [], reparto: 'altro', ...a, nome: String(a.nome ?? a.id) });
  }
  return out;
}

/** Dove è usato un alimento (per impedire di eliminarlo): { diario: giorni, dispensa, ricette, totale }. */
export function usiAlimento(id, { diario = {}, dispensa = [], ricetteUtente = {} } = {}) {
  const chiave = `"${id}"`;
  const dentro = (v) => JSON.stringify(v ?? null).includes(chiave);
  const giorni = Object.values(diario ?? {}).filter(dentro).length;
  const inDispensa = (dispensa ?? []).some((d) => d?.alimentoId === id);
  const ricette = (ricetteUtente?.aggiunte ?? []).filter(dentro).length + Object.values(ricetteUtente?.modificate ?? {}).filter(dentro).length;
  return { diario: giorni, dispensa: inDispensa, ricette, totale: giorni + (inDispensa ? 1 : 0) + ricette };
}

/**
 * Estrae i valori per 100 g da una risposta di Open Food Facts (api v2). → { nome, marca, per100, mancanti }
 * `mancanti` elenca i nutrienti assenti (restano null: l'utente li compila a mano).
 */
export function parsaProdottoOFF(json) {
  const p = json?.product;
  if (!p || json.status === 0) return null;
  const n = p.nutriments ?? {};
  const num = (k) => { const v = leggiNumero(n[k]); return v === null ? null : v; };
  let kcal = num('energy-kcal_100g');
  if (kcal === null) { const kj = num('energy_100g'); kcal = kj === null ? null : Math.round(kj / 4.184); }
  const per100 = {
    kcal, proteine: num('proteins_100g'), carboidrati: num('carbohydrates_100g'), grassi: num('fat_100g'), fibre: num('fiber_100g'),
  };
  const mancanti = CAMPI_NUTRIENTI.filter((c) => per100[c] === null && c !== 'fibre');
  const marca = String(p.brands ?? '').split(',')[0].trim();
  const nome = String(p.product_name_it || p.product_name || '').trim();
  return { nome, marca, per100, mancanti };
}

/**
 * Cerca un prodotto su Open Food Facts SOLO su richiesta dell'utente. La richiesta contiene solo il codice a barre.
 * → { stato: 'ok'|'non-trovato'|'offline'|'errore'|'codice-errato', prodotto?, messaggio }
 */
export async function cercaProdottoOFF(testoEan, { fetchFn = globalThis.fetch?.bind(globalThis), online = () => globalThis.navigator?.onLine !== false, timeoutMs = 8000 } = {}) {
  const v = validaEAN(testoEan);
  if (!v.ok) return { stato: 'codice-errato', messaggio: v.motivo };
  if (!online() || !fetchFn) return { stato: 'offline', messaggio: 'Sei offline: inserisci i valori a mano dall\'etichetta.' };
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const campi = 'product_name,product_name_it,brands,nutriments';
    const r = await fetchFn(`${URL_OFF}${v.ean}.json?fields=${campi}`, { signal: ctrl?.signal, headers: { Accept: 'application/json' } });
    if (r.status === 404) return { stato: 'non-trovato', messaggio: 'Prodotto non trovato su Open Food Facts: inserisci i valori a mano.' };
    if (!r.ok) return { stato: 'errore', messaggio: `Open Food Facts non risponde (${r.status}). Riprova più tardi o inserisci i valori a mano.` };
    const prodotto = parsaProdottoOFF(await r.json());
    if (!prodotto) return { stato: 'non-trovato', messaggio: 'Prodotto non trovato su Open Food Facts: inserisci i valori a mano.' };
    return { stato: 'ok', prodotto, messaggio: prodotto.mancanti.length ? 'Alcuni valori mancano: completali a mano.' : 'Valori trovati: controllali con l\'etichetta prima di salvare.' };
  } catch (e) {
    if (e?.name === 'AbortError') return { stato: 'errore', messaggio: 'Open Food Facts ci mette troppo. Riprova o inserisci i valori a mano.' };
    return { stato: 'offline', messaggio: 'Non riesco a collegarmi a Open Food Facts: inserisci i valori a mano.' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
