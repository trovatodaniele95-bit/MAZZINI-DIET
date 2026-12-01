// Caffè uno alla volta (DECISIONI punto 54). Modulo puro: niente DOM, niente store.
//
// Nel diario del giorno il campo facoltativo `caffe` è l'elenco dei caffè bevuti: [{ ora: 'HH:MM' | null }]. Assente = nessuno,
// salvo nei dati vecchi, dove lo stato "mangiato" del pasto `caffe` vale "tutti quelli del piano bevuti".
// I caffè del piano sono quelli scritti nel nome del pasto fisso ("3 caffè (…)"): una dose = le voci del piano divise per quel numero,
// quindi i valori vengono sempre da piano e alimenti. Quelli oltre il piano sono un eccesso e entrano nel ricalcolo come ogni sgarro.

export const CAFFE_PREDEFINITI = 3;

/** Quanti caffè prevede il piano, letto dal nome del pasto fisso ("3 caffè (½ bustina di zucchero ciascuno)"). */
export function caffeDelPiano(nome) {
  const m = /(\d+)\s*caff/i.exec(String(nome ?? ''));
  return m ? Math.max(1, Number(m[1])) : CAFFE_PREDEFINITI;
}

/** Elenco dei caffè bevuti del giorno [{ ora }]; nei dati vecchi "mangiato" senza elenco = tutti quelli del piano. */
export function caffeBevuti(rec, n) {
  const lista = Array.isArray(rec?.caffe) ? rec.caffe.map((c) => ({ ora: typeof c?.ora === 'string' ? c.ora : null })) : [];
  if (rec?.pasti?.caffe?.stato === 'mangiato') while (lista.length < n) lista.push({ ora: null });
  return lista;
}

/** Nutrienti moltiplicati per f. */
export const scala = (nutrienti, f) => Object.fromEntries(Object.entries(nutrienti).map(([k, v]) => [k, v * f]));
