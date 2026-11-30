// Registro degli errori (F25): ultimi N errori, anche della sessione precedente, da copiare e incollare a Claude.
// Il backend è quello dello store (chiave interna `_errori`, esclusa dal backup).

export function creaRegistroErrori({ backend = globalThis.localStorage, prefisso = 'md1:', max = 20, adesso = () => new Date() } = {}) {
  const chiave = prefisso + '_errori';
  let voci = [];
  try {
    const g = backend?.getItem(chiave);
    if (g) { const v = JSON.parse(g); if (Array.isArray(v)) voci = v.slice(-max); }
  } catch { voci = []; }

  const salva = () => { try { backend?.setItem(chiave, JSON.stringify(voci)); } catch { /* spazio esaurito: resta in memoria */ } };
  const testoDi = (e) => {
    if (e instanceof Error) return e.stack ? String(e.stack).split('\n').slice(0, 4).join(' | ') : e.message;
    try { return typeof e === 'string' ? e : JSON.stringify(e); } catch { return String(e); }
  };

  function registra(errore, origine = 'errore') {
    const messaggio = String(testoDi(errore)).slice(0, 400);
    const ultimo = voci[voci.length - 1];
    if (ultimo && ultimo.messaggio === messaggio && ultimo.origine === origine) ultimo.n = (ultimo.n ?? 1) + 1;
    else voci.push({ ts: adesso().toISOString(), origine, messaggio, n: 1 });
    if (voci.length > max) voci = voci.slice(-max);
    salva();
  }

  function elenco() { return voci.map((v) => ({ ...v })); }
  function svuota() { voci = []; try { backend?.removeItem(chiave); } catch { /* ignora */ } }

  /** Testo da incollare: una riga per errore, il più recente per ultimo. */
  function testo(info = '') {
    const righe = voci.map((v) => `${v.ts} [${v.origine}]${v.n > 1 ? ` x${v.n}` : ''} ${v.messaggio}`);
    return [info, ...(righe.length ? righe : ['(nessun errore registrato)'])].filter(Boolean).join('\n');
  }

  /** Aggancia gli errori non gestiti e console.error. Da chiamare una volta sola. */
  function installa(finestra = globalThis.window, consoleDest = globalThis.console) {
    if (!finestra?.addEventListener) return;
    finestra.addEventListener('error', (e) => registra(e.error ?? e.message, 'errore'));
    finestra.addEventListener('unhandledrejection', (e) => registra(e.reason, 'promessa'));
    if (consoleDest?.error) {
      const originale = consoleDest.error.bind(consoleDest);
      let dentro = false;
      consoleDest.error = (...args) => {
        if (!dentro) { dentro = true; try { registra(args.map(testoDi).join(' '), 'console'); } finally { dentro = false; } }
        originale(...args);
      };
    }
  }

  return { registra, elenco, svuota, testo, installa };
}
