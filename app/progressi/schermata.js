// Progressi (SPEC §6.5): grafici, tabella settimanale, suggerimento di aggiustamento, inserimento manuale.
import { graficoLinea, graficoBarre } from './grafico.js';
import { medieSettimanali, serie } from '../salute/medie.js';
import { suggerisciAggiustamento, TESTI_AGGIUSTAMENTO } from '../salute/aggiustamento.js';
import { aggiungiGiorni, formattaData } from '../nucleo/date.js';
import { formattaNumero } from '../nucleo/numeri.js';

export const titolo = 'Progressi';

const PERIODI = [
  { valore: '4', etichetta: '4 sett.', giorni: 28 },
  { valore: '12', etichetta: '12 sett.', giorni: 84 },
  { valore: 'tutto', etichetta: 'Tutto', giorni: null },
];
const MISURE_VUOTE = { giorni: {} };
let periodoScelto = '4'; // ricordato finché l'app resta aperta

const SEGNO = (x, dec) => (x > 0 ? '+' : x < 0 ? '−' : '') + formattaNumero(Math.abs(x), dec);

/** Istante locale con fuso, es. 2026-11-28T07:12:00+01:00. */
function istanteLocale(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  const segno = off >= 0 ? '+' : '-';
  const o = Math.abs(off);
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${segno}${p(Math.floor(o / 60))}:${p(o % 60)}`;
}

const leggiNumero = (testo) => {
  const t = String(testo ?? '').trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};

export async function monta(contenitore, ctx) {
  ctx.caricaStile(new URL('./progressi.css', import.meta.url));
  const { h, toast, conferma, segmentato, avviso, apriFoglio } = ctx.ui;
  const { store } = ctx;
  const radice = h('div', { class: 'pr' });
  contenitore.append(radice);

  const leggiMisure = () => {
    const m = store.leggi('misure', MISURE_VUOTE);
    return m && typeof m === 'object' && m.giorni ? m : MISURE_VUOTE;
  };
  const leggiImp = () => store.leggi('impostazioni', {});

  /* ---------- Salvataggio di una misura manuale ---------- */
  function salvaMisura({ data, peso, vita, massaGrassa, forza, nota }) {
    store.aggiorna('misure', (m) => {
      const nuovo = { ...(m ?? {}), giorni: { ...(m?.giorni ?? {}) } };
      const g = { ...(nuovo.giorni[data] ?? {}) };
      const ora = istanteLocale();
      if (peso !== null) Object.assign(g, { peso: Math.round(peso * 100) / 100, pesoTs: ora, pesoFonte: 'manuale' });
      if (massaGrassa !== null) Object.assign(g, { massaGrassa: Math.round(massaGrassa * 10) / 10, massaGrassaTs: ora });
      if (vita !== null) g.vita = Math.round(vita * 10) / 10;
      if (forza) g.forza = forza;
      if (nota) g.nota = nota;
      nuovo.giorni[data] = g;
      return nuovo;
    }, MISURE_VUOTE);
  }

  /* ---------- Foglio: inserisci misura ---------- */
  function apriInserimento() {
    let forza = null;
    const campo = (id, etichetta, attr = {}) => {
      const input = h('input', { class: 'md-campo', id, inputmode: 'decimal', autocomplete: 'off', ...attr });
      return { input, riga: h('div', { class: 'md-campo-gruppo' }, h('label', { for: id }, etichetta), input) };
    };
    const data = h('input', { class: 'md-campo', id: 'pr-data', type: 'date', value: ctx.oggiISO(), max: ctx.oggiISO() });
    const peso = campo('pr-peso', 'Peso (kg)', { placeholder: 'es. 70,4' });
    const vita = campo('pr-vita', 'Vita (cm)', { placeholder: 'es. 80,5' });
    const grasso = campo('pr-grasso', 'Massa grassa (%)', { placeholder: 'es. 21,5' });
    const nota = h('input', { class: 'md-campo', id: 'pr-nota', type: 'text', maxlength: '200', autocomplete: 'off' });
    const errore = h('p', { class: 'md-campo-errore', role: 'alert', hidden: true });

    const seg = segmentato({
      opzioni: [{ valore: 'su', etichetta: 'Su' }, { valore: 'stabile', etichetta: 'Stabile' }, { valore: 'giu', etichetta: 'Giù' }],
      valore: null, blocco: true, etichetta: 'Forza in palestra', onCambio: (v) => { forza = v; },
    });

    let foglio;
    const salva = () => {
      const p = leggiNumero(peso.input.value);
      const v = leggiNumero(vita.input.value);
      const g = leggiNumero(grasso.input.value);
      const intervalli = [[p, 20, 300, 'Il peso'], [v, 30, 250, 'La vita'], [g, 1, 70, 'La massa grassa']];
      let msg = '';
      for (const [x, min, max, nome] of intervalli) {
        if (x !== null && (Number.isNaN(x) || x < min || x > max)) { msg = `${nome} deve essere un numero tra ${min} e ${max}.`; break; }
      }
      if (!msg && !/^\d{4}-\d{2}-\d{2}$/.test(data.value)) msg = 'Scegli una data.';
      if (!msg && p === null && v === null && g === null && !forza && !nota.value.trim()) msg = 'Inserisci almeno un valore.';
      errore.hidden = !msg;
      errore.textContent = msg;
      if (msg) return;
      salvaMisura({ data: data.value, peso: p, vita: v, massaGrassa: g, forza, nota: nota.value.trim() });
      foglio.chiudi();
      toast('Misura salvata', { tipo: 'ok' });
    };

    const contenuto = h('div', { class: 'pr-form' },
      h('div', { class: 'md-campo-gruppo' }, h('label', { for: 'pr-data' }, 'Data'), data),
      peso.riga, vita.riga, grasso.riga,
      h('div', { class: 'md-campo-gruppo' }, h('span', { class: 'pr-etichetta' }, 'Forza in palestra (di solito il lunedì)'), seg),
      h('div', { class: 'md-campo-gruppo' }, h('label', { for: 'pr-nota' }, 'Nota'), nota),
      errore,
      h('div', { class: 'md-foglio__azioni' },
        h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: salva }, 'Salva')),
    );
    foglio = apriFoglio({ titolo: 'Inserisci misura', contenuto });
  }

  /* ---------- Applica il suggerimento ---------- */
  async function applica(sug) {
    const imp = leggiImp();
    const oggi = ctx.oggiISO();
    const storico = Array.isArray(imp.storicoAggiustamenti) ? imp.storicoAggiustamenti : [];
    const gia = storico.some((s) => s.data === oggi);
    const testo = `${sug.deltaKcal > 0 ? 'Aggiungere' : 'Togliere'} ${Math.abs(sug.deltaKcal)} kcal agli obiettivi giornalieri?`
      + (gia ? ' Oggi hai già applicato un aggiustamento.' : '');
    if (!(await conferma(testo, { ok: 'Applica' }))) return;
    store.aggiorna('impostazioni', (i) => ({
      ...(i ?? {}),
      aggiustamentoKcal: (Number(i?.aggiustamentoKcal) || 0) + sug.deltaKcal,
      storicoAggiustamenti: [...(Array.isArray(i?.storicoAggiustamenti) ? i.storicoAggiustamenti : []), { data: oggi, codice: sug.codice, deltaKcal: sug.deltaKcal }],
    }), {});
    toast(`Obiettivi aggiornati di ${SEGNO(sug.deltaKcal, 0)} kcal`, { tipo: 'ok' });
  }

  /* ---------- Parti della schermata ---------- */
  function schedaGrafico(titoloG, nodo, nota) {
    return h('section', { class: 'md-card pr-scheda' },
      h('h3', { class: 'pr-scheda__titolo' }, titoloG),
      nodo ?? h('p', { class: 'md-secondario' }, 'Servono almeno 2 misure'),
      nota && h('p', { class: 'pr-nota' }, nota));
  }

  function disegna() {
    const misure = leggiMisure();
    const oggi = ctx.oggiISO();
    const imp = leggiImp();
    const periodo = PERIODI.find((p) => p.valore === periodoScelto) ?? PERIODI[0];
    const da = periodo.giorni ? aggiungiGiorni(oggi, -periodo.giorni + 1) : null;
    const nessunDato = Object.keys(misure.giorni).length === 0;

    // serie derivata: calorie bruciate = attiva + riposo (solo attiva se manca il riposo)
    const derivata = { giorni: {} };
    let soloAttive = true;
    for (const [d, m] of Object.entries(misure.giorni)) {
      if (typeof m.energiaAttiva === 'number') {
        derivata.giorni[d] = { bruciate: m.energiaAttiva + (typeof m.energiaRiposo === 'number' ? m.energiaRiposo : 0) };
        if (typeof m.energiaRiposo === 'number') soloAttive = false;
      }
    }
    const conOre = { giorni: Object.fromEntries(Object.entries(misure.giorni).map(([d, m]) => [d, { sonnoOre: typeof m.sonnoMin === 'number' ? m.sonnoMin / 60 : undefined }])) };

    const ordina = (a, b) => (a < b ? -1 : 1);
    const sPeso = serie(misure, 'peso', { da });
    const mediePeso = medieSettimanali(misure, 'peso')
      .map((s) => ({ data: aggiungiGiorni(s.inizio, 3), valore: s.media }))
      .filter((p) => sPeso.length >= 2 && p.data >= sPeso[0].data && p.data <= sPeso[sPeso.length - 1].data);
    const grafico = (s, fn) => (s.length >= 2 ? fn(s) : null);

    const cartePeso = schedaGrafico('Peso (kg)',
      grafico(sPeso, (s) => graficoLinea({ serie: s, media: mediePeso, decimali: 1, etichetta: 'Peso in kg, punti giornalieri e media settimanale' })),
      sPeso.length >= 2 && mediePeso.length >= 2 ? 'Punti: pesate; linea: media settimanale.' : null);
    const carteVita = schedaGrafico('Vita (cm)', grafico(serie(misure, 'vita', { da }), (s) => graficoLinea({ serie: s, decimali: 1, etichetta: 'Vita in centimetri' })));
    const carteGrasso = schedaGrafico('Massa grassa (%)', grafico(serie(misure, 'massaGrassa', { da }), (s) => graficoLinea({ serie: s, decimali: 1, etichetta: 'Massa grassa in percentuale' })));
    const cartePassi = schedaGrafico('Passi', grafico(serie(misure, 'passi', { da }), (s) => graficoBarre({ serie: s, decimali: 0, etichetta: 'Passi al giorno' })));
    const carteSonno = schedaGrafico('Sonno (h)', grafico(serie(conOre, 'sonnoOre', { da }), (s) => graficoBarre({ serie: s, decimali: 1, etichetta: 'Ore di sonno' })));
    const carteCal = schedaGrafico(soloAttive && Object.keys(derivata.giorni).length ? 'Calorie bruciate (attive)' : 'Calorie bruciate',
      grafico(serie(derivata, 'bruciate', { da }), (s) => graficoBarre({ serie: s, decimali: 0, etichetta: 'Calorie bruciate al giorno' })));

    return [
      h('div', { class: 'pr-testa' },
        segmentato({
          opzioni: PERIODI.map((p) => ({ valore: p.valore, etichetta: p.etichetta })), valore: periodoScelto, etichetta: 'Periodo',
          onCambio: (v) => { periodoScelto = v; ridisegna(); },
        }),
        h('a', { class: 'md-btn md-btn--secondario', href: '#/importa' }, 'Importa da Salute')),
      nessunDato && avviso('info', 'Ancora nessuna misura. Inserisci il primo peso o importa i dati da Salute.'),
      cartePeso,
      h('div', { class: 'pr-coppia' }, carteVita, carteGrasso),
      cartePassi,
      h('div', { class: 'pr-coppia' }, carteSonno, carteCal),
      tabellaSettimanale(misure, da),
      cardSuggerimento(misure, imp, oggi),
      h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: apriInserimento }, '+ Inserisci misura'),
    ];
  }

  function tabellaSettimanale(misure, da) {
    const campi = { peso: 'peso', vita: 'vita', passi: 'passi', sonnoMin: 'sonnoMin' };
    const per = Object.fromEntries(Object.entries(campi).map(([k, c]) => [k, new Map(medieSettimanali(misure, c).map((s) => [s.settimana, s]))]));
    const chiavi = new Map();
    for (const k of Object.keys(per)) for (const [c, s] of per[k]) chiavi.set(c, s.inizio);
    const ordinate = [...chiavi.entries()].sort((a, b) => (a[1] < b[1] ? -1 : 1));
    const righe = ordinate.map(([chiave, inizio], i) => {
      const prec = i > 0 ? per.peso.get(ordinate[i - 1][0]) : null;
      const p = per.peso.get(chiave);
      return { chiave, inizio, peso: p?.media, delta: p && prec ? p.media - prec.media : null, vita: per.vita.get(chiave)?.media, passi: per.passi.get(chiave)?.media, sonno: per.sonnoMin.get(chiave)?.media };
    }).filter((r) => !da || aggiungiGiorni(r.inizio, 6) >= da).reverse();

    const cella = (v, dec, fn = (x) => x) => (typeof v === 'number' ? formattaNumero(fn(v), dec) : '–');
    const corpo = righe.map((r) => h('tr', {},
      h('th', { scope: 'row' }, formattaData(r.inizio, 'giorno-mese')),
      h('td', {}, cella(r.peso, 1)),
      h('td', {}, r.delta === null ? '–' : SEGNO(Math.round(r.delta * 100) / 100, 2)),
      h('td', {}, cella(r.vita, 1)),
      h('td', {}, cella(r.passi, 0)),
      h('td', {}, cella(r.sonno, 1, (x) => x / 60))));
    return h('section', { class: 'md-card pr-scheda' },
      h('h3', { class: 'pr-scheda__titolo' }, 'Settimane'),
      righe.length
        ? h('div', { class: 'pr-tabella-scroll' }, h('table', { class: 'pr-tabella' },
          h('thead', {}, h('tr', {}, ...['Settimana dal', 'Peso medio', 'Δ', 'Vita', 'Passi medi', 'Sonno medio'].map((t) => h('th', { scope: 'col' }, t)))),
          h('tbody', {}, corpo)))
        : h('p', { class: 'md-secondario' }, 'Nessuna settimana con misure nel periodo.'));
  }

  function cardSuggerimento(misure, imp, oggi) {
    const giornoOggi = misure.giorni?.[oggi] ?? {};
    const sug = suggerisciAggiustamento(misure, { oggi, dataInizioPiano: imp.dataInizioPiano ?? null, forza: giornoOggi.forza ?? null });
    const t = TESTI_AGGIUSTAMENTO[sug.codice];
    const numeri = [];
    if (sug.pesoSettimanale !== null) numeri.push(`${SEGNO(sug.pesoSettimanale, 2)} kg/sett`);
    if (sug.deltaVita !== null) numeri.push(`vita ${SEGNO(sug.deltaVita, 1)} cm`);
    const seg = segmentato({
      opzioni: [{ valore: 'su', etichetta: 'Su' }, { valore: 'stabile', etichetta: 'Stabile' }, { valore: 'giu', etichetta: 'Giù' }],
      valore: giornoOggi.forza ?? null, etichetta: 'Forza in palestra',
      onCambio: (v) => { salvaMisura({ data: oggi, peso: null, vita: null, massaGrassa: null, forza: v, nota: '' }); },
    });
    return h('section', { class: `md-card pr-suggerimento pr-suggerimento--${sug.codice}`, 'aria-live': 'polite' },
      h('p', { class: 'md-etichetta' }, 'Suggerimento'),
      h('h3', { class: 'pr-suggerimento__titolo' }, t.titolo),
      numeri.length > 0 && h('p', { class: 'md-num pr-suggerimento__numeri' }, numeri.join(' · ')),
      h('p', { class: 'md-secondario' }, t.dettaglio),
      h('div', { class: 'pr-forza' }, h('span', { class: 'pr-etichetta' }, 'Forza'), seg),
      sug.deltaKcal !== 0 && h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: () => applica(sug) },
        `Applica ${SEGNO(sug.deltaKcal, 0)} kcal`));
  }

  function ridisegna() { radice.replaceChildren(...disegna().filter(Boolean)); }
  ridisegna();
  const scollega = [store.ascolta('misure', ridisegna), store.ascolta('impostazioni', ridisegna)];
  return () => scollega.forEach((f) => f());
}
