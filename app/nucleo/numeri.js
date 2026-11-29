// Formattazione italiana dei numeri (SPEC §5.0). Modulo puro: niente DOM, niente Intl.
// Intl.NumberFormat('it-IT') non raggruppa i numeri di 4 cifre, quindi si implementa a mano.

/** Arrotonda a `d` decimali; -0 diventa 0. */
function arrotonda(x, d = 0) {
  const f = 10 ** d;
  const r = Math.round(x * f) / f;
  return r === 0 ? 0 : r;
}

/** formattaNumero(2475) = "2.475"; formattaNumero(49.8, 1) = "49,8"; formattaNumero(1234567.891, 2) = "1.234.567,89". */
export function formattaNumero(x, decimali = 0) {
  if (typeof x !== 'number' || !Number.isFinite(x)) return '–';
  const r = arrotonda(x, decimali);
  const negativo = r < 0;
  const [intero, dec] = Math.abs(r).toFixed(decimali).split('.');
  const gruppi = intero.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (negativo ? '-' : '') + gruppi + (dec ? ',' + dec : '');
}

/** Macro: un decimale, omesso se zero. formattaMacro(50) = "50"; formattaMacro(49.84) = "49,8". */
export function formattaMacro(x) {
  if (typeof x !== 'number' || !Number.isFinite(x)) return '–';
  const r = arrotonda(x, 1);
  return formattaNumero(r, Number.isInteger(r) ? 0 : 1);
}

/** formattaKcal(2475.4) = "2.475 kcal". */
export function formattaKcal(x) {
  return `${formattaNumero(arrotonda(x, 0))} kcal`;
}

/** Quantità: sotto 10 un decimale (se serve), da 10 in su interi. formattaQuantita(3.8) = "3,8 g"; (200, {ml: true}) = "200 ml". */
export function formattaQuantita(x, { ml = false } = {}) {
  const unita = ml ? 'ml' : 'g';
  if (typeof x !== 'number' || !Number.isFinite(x)) return `– ${unita}`;
  const r = Math.abs(x) < 10 ? arrotonda(x, 1) : arrotonda(x, 0);
  return `${formattaNumero(r, Number.isInteger(r) ? 0 : 1)} ${unita}`;
}
