// Campo grammi con −/+ per il foglio "Modifica grammi" (U5): passo adattivo, ripetizione con pressione prolungata,
// tastiera decimale con tasto "Fine" (enterkeyhint). Non dipende dallo store.
import { h } from '../nucleo/ui.js';

const RITARDO_MS = 450;
const RIPETI_MS = 110;

/** Passo in grammi: unità (uova, frutti) → un'unità; verdure e bevande → 10; il resto → 5. */
export function passoPer(alimento) {
  if (!alimento) return 5;
  if (alimento.unita && !alimento.ml && alimento.unita.grammi > 0) return alimento.unita.grammi;
  if (alimento.categoria === 'C' || alimento.ml) return 10;
  return 5;
}

/** campoPorzione({ valore, passo, min = 0, ml, nome, onCambio }) → elemento .oggi-porzione. */
export function campoPorzione({ valore = 0, passo = 5, min = 0, max = 5000, ml = false, nome = '', onCambio } = {}) {
  let corrente = valore;
  const campo = h('input', {
    class: 'md-campo oggi-porzione__campo', type: 'text', inputmode: 'decimal', enterkeyhint: 'done',
    'aria-label': `${ml ? 'Millilitri' : 'Grammi'} di ${nome}`.trim(), value: String(corrente).replace('.', ','),
  });
  const imposta = (v, notifica = true) => {
    const n = Math.min(max, Math.max(min, Math.round(v * 10) / 10));
    corrente = n;
    campo.value = String(n).replace('.', ',');
    if (notifica) onCambio?.(n);
  };
  campo.addEventListener('change', () => {
    const n = parseFloat(campo.value.replace(',', '.'));
    if (Number.isFinite(n)) imposta(n); else imposta(corrente, false);
  });
  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') campo.blur(); });
  campo.addEventListener('focus', () => campo.select());

  let attesa = null; let ripeti = null; let toccato = false;
  const ferma = () => { clearTimeout(attesa); clearInterval(ripeti); attesa = ripeti = null; };
  const bottone = (testo, segno, etichetta) => {
    const b = h('button', { class: 'oggi-porzione__bottone', type: 'button', 'aria-label': etichetta }, testo);
    b.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      toccato = true;
      imposta(corrente + segno * passo);
      ferma();
      attesa = setTimeout(() => { ripeti = setInterval(() => imposta(corrente + segno * passo), RIPETI_MS); }, RITARDO_MS);
    });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, ferma);
    // Tastiera e tecnologie assistive: il click senza puntatore (detail 0) fa un solo passo.
    b.addEventListener('click', (e) => { if (!toccato || e.detail === 0) imposta(corrente + segno * passo); toccato = false; });
    return b;
  };
  return h('div', { class: 'oggi-porzione' },
    bottone('−', -1, `Meno ${passo} ${ml ? 'ml' : 'g'}`),
    campo,
    h('span', { class: 'oggi-porzione__unita' }, ml ? 'ml' : 'g'),
    bottone('+', 1, `Più ${passo} ${ml ? 'ml' : 'g'}`),
  );
}
