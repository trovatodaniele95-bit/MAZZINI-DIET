// Lettura dello scontrino da foto, sul telefono (pacchetto SC). Tesseract.js si scarica SOLO quando serve (alla prima foto),
// da jsDelivr con versione esatta; nessun servizio legge la foto e la foto non viene salvata.
// Cache (dopo il primo uso funziona offline):
//  - libreria, worker e core WASM: Cache API, cache "ocr-scontrino-v1" (nome senza il prefisso "md-": il service worker
//    cancella solo le cache "md-…" vecchie, questa resta). Ogni file è verificato con il suo SHA-256 prima di essere usato.
//  - dati della lingua italiana: li mette in cache Tesseract.js stesso (IndexedDB).
// Il service worker non intercetta le richieste verso altri domini, quindi la cache la gestisce questo modulo.

export const TESSERACT_VERSIONE = '5.1.1';
export const CORE_VERSIONE = '5.1.1';
export const LINGUA_PACCHETTO = '1.0.0'; // @tesseract.js-data/ita
export const NOME_CACHE_OCR = 'ocr-scontrino-v1';
const CDN = 'https://cdn.jsdelivr.net/npm';
const CHIAVE_PRONTO = 'scontrinoOcrPronto';

/** File da scaricare: indirizzo, SHA-256 atteso e peso approssimativo (per l'avanzamento). Il core con SIMD è quello usato sugli iPhone recenti. */
export const FILE_OCR = {
  libreria: { url: `${CDN}/tesseract.js@${TESSERACT_VERSIONE}/dist/tesseract.min.js`, sha256: 'a8e29918d098b2b06e1012bdaeffb4aec0445c5d5654709023e0bd1f442a80e8', byte: 66695 },
  worker: { url: `${CDN}/tesseract.js@${TESSERACT_VERSIONE}/dist/worker.min.js`, sha256: 'aca1229639fc9907d86f96e825955a2b7c5716d17f3bc3acd71f9c7ab66181fc', byte: 123724 },
  coreSimd: { url: `${CDN}/tesseract.js-core@${CORE_VERSIONE}/tesseract-core-simd-lstm.wasm.js`, sha256: 'ce20eda9533cbed1e6c2b4276fbae1e0adc61b6754b5513084be601787b457cf', byte: 3938657 },
  core: { url: `${CDN}/tesseract.js-core@${CORE_VERSIONE}/tesseract-core-lstm.wasm.js`, sha256: '8f04aa0cc81e7bde33f80e92fa01a7a665f0b4884d098acf5de9c7104a11dfaa', byte: 3938277 },
};
export const LINGUA_URL = `${CDN}/@tesseract.js-data/ita@${LINGUA_PACCHETTO}/4.0.0_best_int`;
const BYTE_LINGUA = 1660998;

/** Errore con un codice: 'offline' (serve la rete la prima volta), 'rete', 'integrita', 'non-supportato', 'annullato', 'lettura'. */
export class ErroreOcr extends Error {
  constructor(codice, messaggio) { super(messaggio); this.codice = codice; }
}

/** Il telefono supporta le istruzioni SIMD di WebAssembly? (verifica di un modulo minimo) */
export function haSimd() {
  try {
    return typeof WebAssembly === 'object' && WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
  } catch { return false; }
}

const esadecimale = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function sha256(byte) { return esadecimale(await crypto.subtle.digest('SHA-256', byte)); }

const apriCache = async () => { try { return await caches.open(NOME_CACHE_OCR); } catch { return null; } };

/** Lettura "a pezzi" di una risposta: segnala i byte ricevuti. */
async function leggiByte(risposta, onByte) {
  if (!risposta.body?.getReader) { const b = await risposta.arrayBuffer(); onByte?.(b.byteLength); return b; }
  const lettore = risposta.body.getReader();
  const pezzi = [];
  let tot = 0;
  for (;;) {
    const { done, value } = await lettore.read();
    if (done) break;
    pezzi.push(value); tot += value.length; onByte?.(value.length);
  }
  const out = new Uint8Array(tot);
  let o = 0;
  for (const p of pezzi) { out.set(p, o); o += p.length; }
  return out.buffer;
}

/** Ci sono già libreria, worker e core in cache? (la lingua la tiene Tesseract.js: si sa dal marcatore salvato dopo la prima lettura) */
export async function ocrInCache() {
  try {
    const cache = await apriCache();
    if (!cache) return false;
    const core = haSimd() ? FILE_OCR.coreSimd : FILE_OCR.core;
    const trovati = await Promise.all([FILE_OCR.libreria, FILE_OCR.worker, core].map((f) => cache.match(f.url)));
    return trovati.every(Boolean) && localStorage.getItem(CHIAVE_PRONTO) === TESSERACT_VERSIONE;
  } catch { return false; }
}

/**
 * Un file dell'OCR: dalla cache se c'è, altrimenti dalla rete (poi in cache). Verifica l'SHA-256. → Blob con il tipo JavaScript.
 * `onByte(n)` riceve i byte scaricati dalla rete.
 */
async function file(f, { onByte, segnale } = {}) {
  const cache = await apriCache();
  let risposta = cache ? await cache.match(f.url) : null;
  let daRete = false;
  if (!risposta) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new ErroreOcr('offline', 'Serve la rete la prima volta.');
    try { risposta = await fetch(f.url, { signal: segnale, cache: 'force-cache' }); } catch (e) {
      if (segnale?.aborted) throw new ErroreOcr('annullato', 'Annullato.');
      throw new ErroreOcr('rete', 'Non riesco a scaricare il lettore di foto.');
    }
    if (!risposta.ok) throw new ErroreOcr('rete', 'Non riesco a scaricare il lettore di foto.');
    daRete = true;
  }
  const copia = daRete && cache ? risposta.clone() : null;
  let byte;
  try { byte = await leggiByte(risposta, daRete ? onByte : null); } catch (e) {
    if (segnale?.aborted) throw new ErroreOcr('annullato', 'Annullato.');
    throw new ErroreOcr('rete', 'Download interrotto.');
  }
  if ((await sha256(byte)) !== f.sha256) {
    if (!daRete && cache) await cache.delete(f.url);
    throw new ErroreOcr('integrita', 'Il file scaricato non è quello atteso.');
  }
  if (copia) { try { await cache.put(f.url, copia); } catch { /* cache piena o non disponibile: si usa comunque */ } }
  return new Blob([byte], { type: 'text/javascript' });
}

let motore = null; // { Tesseract, urlWorker, urlCore }

/**
 * Prepara il lettore (scarica se serve). `onAvanzamento({ fase, frazione })`: fase 'scarico' | 'avvio' | 'lettura', frazione 0–1.
 * → { Tesseract, workerPath, corePath }.
 */
async function preparaMotore({ onAvanzamento, segnale }) {
  if (motore) return motore;
  const core = haSimd() ? FILE_OCR.coreSimd : FILE_OCR.core;
  const elenco = [FILE_OCR.libreria, FILE_OCR.worker, core];
  const totale = elenco.reduce((t, f) => t + f.byte, 0) + BYTE_LINGUA;
  let ricevuti = 0;
  const onByte = (n) => { ricevuti += n; onAvanzamento?.({ fase: 'scarico', frazione: Math.min(0.99, ricevuti / totale) }); };
  const blob = {};
  for (const [nome, f] of [['libreria', FILE_OCR.libreria], ['worker', FILE_OCR.worker], ['core', core]]) blob[nome] = await file(f, { onByte, segnale });
  // La libreria è uno script classico che definisce `Tesseract`: la si esegue da un indirizzo blob (la CSP lo consente, vedi app/index.html).
  const urlLibreria = URL.createObjectURL(blob.libreria);
  try {
    await new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = urlLibreria; s.onload = ok; s.onerror = () => no(new ErroreOcr('non-supportato', 'Il lettore di foto non parte su questo telefono.'));
      document.head.append(s);
    });
  } finally { URL.revokeObjectURL(urlLibreria); }
  if (!globalThis.Tesseract?.createWorker) throw new ErroreOcr('non-supportato', 'Il lettore di foto non parte su questo telefono.');
  // Tesseract.js riconosce un file del core dall'estensione ".js" in fondo all'indirizzo: il frammento la fornisce.
  motore = { Tesseract: globalThis.Tesseract, workerPath: URL.createObjectURL(blob.worker), corePath: URL.createObjectURL(blob.core) + '#core.js' };
  return motore;
}

/** Foto ridotta a un canvas con il lato lungo al massimo di `lato` pixel (più veloce e meno memoria), con l'orientamento corretto. */
async function riduci(foto, lato = 2200) {
  let bitmap;
  try { bitmap = await createImageBitmap(foto, { imageOrientation: 'from-image' }); } catch {
    try { bitmap = await createImageBitmap(foto); } catch { throw new ErroreOcr('lettura', 'Non riesco ad aprire la foto.'); }
  }
  const k = Math.min(1, lato / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * k)); canvas.height = Math.max(1, Math.round(bitmap.height * k));
  const c = canvas.getContext('2d');
  c.filter = 'grayscale(1) contrast(1.25)';
  c.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return canvas;
}

const FASI = { 'loading tesseract core': 'avvio', 'initializing tesseract': 'avvio', 'initialized tesseract': 'avvio', 'loading language traineddata': 'lingua', 'loaded language traineddata': 'lingua', 'initializing api': 'avvio', 'initialized api': 'avvio', 'recognizing text': 'lettura' };

/**
 * Legge il testo di una foto. `annulla` è un oggetto { annulla() } riempito qui: chiamarlo ferma la lettura.
 * `onAvanzamento({ fase: 'scarico'|'avvio'|'lingua'|'lettura', frazione })`. → stringa con il testo letto.
 * Lancia ErroreOcr: se 'offline'/'rete'/'integrita'/'non-supportato' conviene proporre "Incolla il testo".
 */
export async function leggiFoto(foto, { onAvanzamento, annulla = {} } = {}) {
  const controllo = new AbortController();
  let worker = null;
  let fermato = false;
  annulla.annulla = () => { fermato = true; controllo.abort(); try { worker?.terminate(); } catch { /* già fermo */ } };
  const verifica = () => { if (fermato) throw new ErroreOcr('annullato', 'Annullato.'); };
  try {
    const m = await preparaMotore({ onAvanzamento, segnale: controllo.signal });
    verifica();
    onAvanzamento?.({ fase: 'avvio', frazione: 0 });
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (offline && localStorage.getItem(CHIAVE_PRONTO) !== TESSERACT_VERSIONE) throw new ErroreOcr('offline', 'Serve la rete la prima volta.');
    try {
      worker = await m.Tesseract.createWorker('ita', 1, {
        workerPath: m.workerPath, corePath: m.corePath, langPath: LINGUA_URL, gzip: true,
        logger: (x) => { const fase = FASI[x.status]; if (fase && !fermato) onAvanzamento?.({ fase, frazione: Number.isFinite(x.progress) ? x.progress : 0 }); },
      });
    } catch (e) {
      verifica();
      throw new ErroreOcr(offline ? 'offline' : 'non-supportato', 'Il lettore di foto non parte.');
    }
    verifica();
    const canvas = await riduci(foto);
    verifica();
    let esito;
    try { esito = await worker.recognize(canvas); } catch (e) { verifica(); throw new ErroreOcr('lettura', 'Non riesco a leggere questa foto.'); }
    verifica();
    try { localStorage.setItem(CHIAVE_PRONTO, TESSERACT_VERSIONE); } catch { /* ignora */ }
    canvas.width = canvas.height = 0;
    return String(esito?.data?.text ?? '');
  } finally {
    try { await worker?.terminate(); } catch { /* ignora */ }
  }
}
