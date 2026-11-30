// Progressi (SPEC §6.5): grafici, tabella settimanale, suggerimento di aggiustamento, inserimento manuale.
import { graficoLinea, graficoBarre } from './grafico.js';
import { medieSettimanali, serie } from '../salute/medie.js';
import { suggerisciAggiustamento, TESTI_AGGIUSTAMENTO, forzaSettimana, conAderenza, TESTO_ADERENZA, effettoAggiustamento } from '../salute/aggiustamento.js';
import { statisticheSettimanali, aderenzaRecente, stimaFabbisogno, sintesiMisure } from './statistiche.js';
import { opzioniVista, effettoSullePorzioni } from '../oggi/opzioni.js';
import {
  leggiMantenimento, mantenimentoAttivo, kcalMantenimento, giorniRimasti, avviaMantenimento, terminaMantenimento,
  promemoriaMantenimento, rimandaPromemoria, giorniControllo, alternaGiornoControllo, azzeraControllo, GIORNI_CONTROLLO,
} from '../salute/mantenimento.js';
import { aggiungiGiorni, formattaData } from '../nucleo/date.js';
import { formattaNumero } from '../nucleo/numeri.js';
import { generaIcs, consegnaIcs } from './promemoria-ics.js';
import { ultimiSetteGiorni } from './sette-giorni.js';
import { grafico7 } from '../nucleo/grafico7.js';

export const titolo = 'Progressi';

const PERIODI = [
  { valore: '4', etichetta: '4 sett.', giorni: 28 },
  { valore: '12', etichetta: '12 sett.', giorni: 84 },
  { valore: 'tutto', etichetta: 'Tutto', giorni: null },
];
const MISURE_VUOTE = { giorni: {} };
let periodoScelto = '4'; // ricordato finché l'app resta aperta

const SETTIMANE_PERIODO = { 4: 4, 12: 12, tutto: 26 };
const intervalloKcal = (r) => `${formattaNumero(r[0])}–${formattaNumero(r[1])}`;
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
  const { h, icona, toast, conferma, segmentato, avviso, apriFoglio } = ctx.ui;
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
  const leggiMant = () => leggiMantenimento(store.leggi('mantenimento', null));
  const scriviMant = (m) => store.scrivi('mantenimento', m);
  /** Intervalli kcal di OFF e ON oggi, con aggiustamento e mantenimento; null se il catalogo non è caricato. */
  const obiettiviOggi = (imp) => {
    const piano = ctx.catalogo.piano;
    return piano?.obiettivi ? effettoAggiustamento(piano, imp.aggiustamentoKcal, 0, kcalMantenimento(leggiMant(), ctx.oggiISO())) : null;
  };

  async function applica(sug) {
    const imp = leggiImp();
    const oggi = ctx.oggiISO();
    const storico = Array.isArray(imp.storicoAggiustamenti) ? imp.storicoAggiustamenti : [];
    const gia = storico.some((s) => s.data === oggi);
    const piano = ctx.catalogo.piano;
    const e = piano?.obiettivi ? effettoAggiustamento(piano, imp.aggiustamentoKcal, sug.deltaKcal, kcalMantenimento(leggiMant(), oggi)) : null;
    let porzioni = '';
    try {
      const ef = effettoSullePorzioni(ctx.catalogo, store.leggi('diario', {}), oggi, opzioniVista(store, oggi), sug.deltaKcal);
      if (ef.modifiche.length) {
        const g = (x) => `${x.nome.toLowerCase()} ${SEGNO(x.a - x.da, 0)} g`;
        porzioni = ` Oggi, pranzo e cena: ${ef.modifiche.map(g).join(', ')}; giornata da ${formattaNumero(ef.kcalDa)} a ${formattaNumero(ef.kcalA)} kcal.`;
      }
    } catch (err) { console.error(err); }
    const testo = (e
      ? `Obiettivo giorno OFF da ${intervalloKcal(e.OFF.da)} a ${intervalloKcal(e.OFF.a)} kcal; giorno ON da ${intervalloKcal(e.ON.da)} a ${intervalloKcal(e.ON.a)} kcal.${porzioni} Applicare?`
      : `${sug.deltaKcal > 0 ? 'Aggiungere' : 'Togliere'} ${Math.abs(sug.deltaKcal)} kcal agli obiettivi giornalieri?`)
      + (gia ? ' Oggi hai già applicato un aggiustamento.' : '');
    if (!(await conferma(testo, { ok: `Applica ${SEGNO(sug.deltaKcal, 0)} kcal` }))) return;
    store.aggiorna('impostazioni', (i) => ({
      ...(i ?? {}),
      aggiustamentoKcal: (Number(i?.aggiustamentoKcal) || 0) + sug.deltaKcal,
      storicoAggiustamenti: [...(Array.isArray(i?.storicoAggiustamenti) ? i.storicoAggiustamenti : []), { data: oggi, codice: sug.codice, deltaKcal: sug.deltaKcal }],
    }), {});
    if (leggiMant().controllo.length) scriviMant(azzeraControllo(leggiMant()));
    toast(e ? `Nuovo obiettivo: OFF ${intervalloKcal(e.OFF.a)} · ON ${intervalloKcal(e.ON.a)} kcal` : `Obiettivi aggiornati di ${SEGNO(sug.deltaKcal, 0)} kcal`, {
      tipo: 'ok', durata: 7000, azione: { etichetta: 'Vedi Oggi', onClick: () => ctx.naviga('oggi') },
    });
  }

  /* ---------- Parti della schermata ---------- */
  function schedaGrafico(titoloG, nodo, nota) {
    return h('section', { class: 'md-card pr-scheda' },
      h('h2', { class: 'pr-scheda__titolo' }, titoloG),
      nodo ?? h('p', { class: 'md-secondario' }, 'Servono almeno 2 misure'),
      nota && h('p', { class: 'pr-nota' }, nota));
  }

  /** Grafico delle kcal degli ultimi 7 giorni (D3): linea, obiettivo tratteggiato, oggi evidenziato, triangolo sui giorni sopra l'obiettivo. */
  function schedaSetteGiorni(sett) {
    const { giorni, sintesi, sopra } = sett;
    const conDati = giorni.some((g) => g.valore !== null);
    const obiettivi = new Set(giorni.map((g) => g.obiettivo));
    const oggiG = giorni[giorni.length - 1];
    const nota = !conDati ? null : sopra.length
      ? h('p', { class: 'md-sopra pr-sopra' }, icona('attenzione'), h('span', {}, sopra.length === 1 ? "Sopra l'obiettivo un solo giorno: " : `Sopra l'obiettivo ${sopra.length} giorni: `,
        sopra.map((x, i) => [i > 0 && '; ', h('b', {}, `${x.nome}, ${formattaNumero(x.valore)} kcal (${SEGNO(x.eccesso, 0)})`)]), '.'))
      : h('p', { class: 'md-sopra pr-sopra pr-sopra--ok' }, icona('spunta'), h('span', {}, "Nessun giorno sopra l'obiettivo negli ultimi 7 giorni."));
    return h('section', { class: 'md-card pr-scheda pr-sette', 'aria-label': 'Kcal degli ultimi 7 giorni' },
      h('div', { class: 'pr-sette__testa' },
        h('h2', { class: 'pr-sette__titolo' }, 'Kcal al giorno'),
        h('span', { class: 'pr-sette__sub md-num' }, sintesi.mediaKcal === null ? 'ultimi 7 giorni' : `media ${formattaNumero(sintesi.mediaKcal)}`)),
      conDati
        ? [grafico7({ giorni, titolo: 'Kcal degli ultimi 7 giorni', unita: 'kcal' }),
          h('ul', { class: 'md-legenda' },
            h('li', {}, h('i', { class: 'md-legenda__tratto' }), obiettivi.size === 1 ? `obiettivo ${formattaNumero(oggiG.obiettivo)} kcal` : 'obiettivo del giorno'),
            oggiG.valore !== null && h('li', {}, h('b', { class: 'md-legenda__punto' }), `oggi ${formattaNumero(oggiG.valore)}`),
            h('li', {}, triangoloSvg(), "sopra l'obiettivo")),
          nota]
        : h('p', { class: 'md-secondario' }, 'Segna i pasti in Oggi: qui compaiono le kcal degli ultimi 7 giorni.'));
  }

  /** Riquadri sintetici dei 7 giorni: media kcal, giorni in linea, proteine, acqua. */
  function riquadri7(sintesi) {
    const riquadro = (etichetta, valore, nota) => h('div', { class: 'md-card pr-riquadro' },
      h('span', { class: 'pr-riquadro__etichetta' }, etichetta),
      h('span', { class: 'pr-riquadro__numero md-num' }, valore),
      h('small', { class: 'pr-riquadro__nota' }, nota));
    const vuoto = 'nessun giorno completo';
    return h('div', { class: 'pr-riquadri' },
      riquadro('Media kcal', sintesi.mediaKcal === null ? '–' : formattaNumero(sintesi.mediaKcal),
        sintesi.scostamento === null ? vuoto : `${SEGNO(sintesi.scostamento, 0)} kcal dall'obiettivo`),
      riquadro('Giorni in linea', sintesi.giorniCompleti ? `${sintesi.giorniInLinea} di ${sintesi.giorniCompleti}` : '–',
        sintesi.giorniCompleti ? 'kcal entro l\'intervallo (±5%)' : vuoto),
      riquadro('Proteine', sintesi.proteine === null ? '–' : `${formattaNumero(sintesi.proteine)} g`, 'media al giorno'),
      riquadro('Acqua', sintesi.acquaL === null ? '–' : `${formattaNumero(sintesi.acquaL, 1)} L`, 'media al giorno'));
  }

  const triangoloSvg = () => {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    for (const [k, v] of Object.entries({ class: 'md-legenda__triangolo', width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(k, String(v));
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', 'M7 1.5l6 10.5H1z');
    p.setAttribute('class', 'md-legenda__sopra');
    svg.append(p);
    return svg;
  };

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

    const stat = statisticheDi(periodo.valore, imp);
    const mant = leggiMant();
    const promemoria = promemoriaMantenimento(mant, { oggi, dataInizioPiano: imp.dataInizioPiano ?? null });
    const inEvidenza = mantenimentoAttivo(mant, oggi) || promemoria.dovuto;
    const cardMant = schedaMantenimento(mant, promemoria, imp, oggi);
    let sette = null;
    try {
      sette = ultimiSetteGiorni(ctx.catalogo, store.leggi('diario', {}), { oggi, opzioni: (d) => opzioniVista(store, d), acqua: store.leggi('acqua', {}) });
    } catch (e) { console.error(e); }

    return [
      sette && schedaSetteGiorni(sette),
      sette && riquadri7(sette.sintesi),
      h('div', { class: 'pr-testa' },
        segmentato({
          opzioni: PERIODI.map((p) => ({ valore: p.valore, etichetta: p.etichetta })), valore: periodoScelto, etichetta: 'Periodo',
          onCambio: (v) => { periodoScelto = v; ridisegna(); },
        }),
        h('a', { class: 'md-btn md-btn--secondario pr-importa', href: '#/importa' }, 'Importa da Salute')),
      nessunDato && avviso('info', 'Ancora nessuna misura. Inserisci il primo peso o importa i dati da Salute.'),
      rigaSintesi(sintesiMisure(misure, { da })),
      cardSuggerimento(misure, imp, oggi, stat, leggiMant()),
      inEvidenza && cardMant,
      schedaAlimentazione(stat, misure, imp),
      cartePeso,
      h('div', { class: 'pr-coppia' }, carteVita, carteGrasso),
      cartePassi,
      h('div', { class: 'pr-coppia' }, carteSonno, carteCal),
      !inEvidenza && cardMant,
      dettaglioSettimane(misure, da, stat),
      schedaCalendario(oggi),
      h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: apriInserimento }, '+ Inserisci misura'),
    ];
  }

  /** W20: promemoria ricorrenti come file .ics da aggiungere al Calendario di iOS (generato in locale). */
  function schedaCalendario(oggi) {
    const aggiungi = async () => {
      try {
        const esito = await consegnaIcs(generaIcs({ oggi }));
        if (esito === 'condiviso') toast('Scegli "Calendario" per aggiungere i promemoria', { tipo: 'ok' });
        else if (esito === 'scaricato') toast('File scaricato: aprilo per aggiungerlo al Calendario', { tipo: 'ok' });
      } catch (e) { toast(`Non riesco a preparare i promemoria: ${e.message}`, { tipo: 'errore' }); }
    };
    return h('section', { class: 'md-card pr-scheda pr-calendario', 'aria-label': 'Promemoria sul Calendario' },
      h('h2', { class: 'pr-scheda__titolo' }, 'Promemoria sul Calendario'),
      h('p', { class: 'md-secondario' }, 'Pesata ogni mattina, vita il lunedì, backup il primo del mese: il file si crea qui, sul telefono, e li aggiunge al Calendario con un avviso.'),
      h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: aggiungi }, 'Aggiungi promemoria al Calendario'));
  }

  function statisticheDi(periodoValore, imp) {
    try {
      return statisticheSettimanali(ctx.catalogo, store.leggi('diario', {}), {
        oggi: ctx.oggiISO(), settimane: SETTIMANE_PERIODO[periodoValore] ?? 4, opzioni: (d) => opzioniVista(store, d),
      });
    } catch (e) {
      console.error(e);
      return [];
    }
  }

  function rigaSintesi(sx) {
    const parti = [];
    if (sx.pesoMedio !== null) parti.push(`Peso medio ${formattaNumero(sx.pesoMedio, 1)} kg`);
    if (sx.variazioneSettimanale !== null) parti.push(`${SEGNO(sx.variazioneSettimanale, 2)} kg nell'ultima settimana`);
    if (sx.deltaVita !== null) parti.push(`vita ${SEGNO(sx.deltaVita, 1)} cm nel periodo`);
    if (!parti.length) return null;
    return h('p', { class: 'md-card pr-sintesi' }, parti.join(' · '));
  }

  function schedaAlimentazione(stat, misure, imp) {
    const conDati = stat.filter((w) => w.giorniRegistrati > 0);
    const ader = aderenzaRecente(stat);
    const conMedie = stat.filter((w) => w.medie);
    const grafico = conMedie.length >= 2
      ? graficoBarre({ serie: conMedie.map((w) => ({ data: w.inizio, valore: w.medie.kcal })), decimali: 0, etichetta: 'Kcal medie per settimana' })
      : null;
    const stima = stimaFabbisogno(stat, misure);
    const ult = [...stat].reverse().find((w) => w.medie);
    const ob = obiettiviOggi(imp);
    const giorni = (n) => `${n} ${n === 1 ? 'giorno' : 'giorni'}`;
    return h('section', { class: 'md-card pr-scheda pr-alim' },
      h('h2', { class: 'pr-scheda__titolo' }, 'Alimentazione e aderenza'),
      conDati.length === 0
        ? h('p', { class: 'md-secondario' }, 'Segna i pasti in Oggi: qui compaiono le kcal medie per settimana e quanto segui il piano.')
        : h('div', { class: 'pr-alim__testa' },
          h('div', { class: 'pr-alim__num' },
            h('span', { class: 'md-num pr-alim__valore' }, ader === null ? '–' : `${ader}%`),
            h('span', { class: 'md-secondario' }, 'aderenza al piano, ultime 2 settimane')),
          ult && h('div', { class: 'pr-alim__num' },
            h('span', { class: 'md-num pr-alim__valore' }, formattaNumero(ult.medie.kcal)),
            h('span', { class: 'md-secondario' }, `kcal medie, sett. del ${formattaData(ult.inizio, 'giorno-mese')} (${giorni(ult.giorniCompleti)})`))),
      ult && ob && h('p', { class: 'pr-nota' }, `Obiettivo: OFF ${intervalloKcal(ob.OFF.da)} · ON ${intervalloKcal(ob.ON.da)} kcal. Giorni nell'intervallo in quella settimana: ${ult.giorniInIntervallo} su ${ult.giorniCompleti}.`),
      grafico,
      stima && h('p', { class: 'pr-nota' }, `Stima del fabbisogno (indicativa): circa ${formattaNumero(stima.stima)} kcal al giorno, dalle ${formattaNumero(stima.kcalMedie)} kcal medie e dal peso medio ${SEGNO(stima.deltaPeso, 2)} kg (7.700 kcal per kg).`),
      conDati.length > 0 && ader === null && h('p', { class: 'pr-nota' }, 'Servono almeno 4 giorni registrati nelle ultime 2 settimane per misurare l\'aderenza.'),
      h('p', { class: 'pr-nota' }, 'Giorno registrato = almeno un pasto segnato "mangiato" o un extra. Le medie usano i giorni con tutti i pasti segnati; aderenza = pasti mangiati senza cambiare i grammi.'));
  }

  function schedaMantenimento(mant, promemoria, imp, oggi) {
    const attivo = mantenimentoAttivo(mant, oggi);
    const ob = obiettiviOggi(imp);
    const resta = giorniRimasti(mant, oggi);
    const avvia = (giorni, etichetta) => h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => {
      scriviMant(avviaMantenimento(mant, oggi, giorni));
      toast(`Mantenimento di ${etichetta} avviato`, { tipo: 'ok' });
    } }, etichetta);
    return h('section', { class: `md-card pr-scheda pr-mant${promemoria.dovuto ? ' pr-mant--promemoria' : ''}`, 'aria-label': 'Mantenimento' },
      h('h2', { class: 'pr-scheda__titolo' }, 'Mantenimento'),
      attivo
        ? h('p', {}, `In mantenimento fino a ${formattaData(mant.fino, 'breve')} (${resta} ${resta === 1 ? 'giorno' : 'giorni'}, oggi compreso): +${mant.kcal} kcal sull'obiettivo e sulle porzioni.`)
        : h('p', { class: 'md-secondario' }, promemoria.dovuto
          ? `Sono passate ${promemoria.settimane} settimane dall'${mant.storico.length ? 'ultimo mantenimento' : 'inizio del piano'}: valuta 1–2 settimane a +${mant.kcal} kcal.`
          : `Ogni 8–12 settimane il piano prevede 1–2 settimane a +${mant.kcal} kcal, senza toccare lo storico degli aggiustamenti.`),
      ob && h('p', { class: 'md-num pr-nota' }, `Obiettivo effettivo: OFF ${intervalloKcal(ob.OFF.da)} · ON ${intervalloKcal(ob.ON.da)} kcal`),
      attivo
        ? h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: async () => {
          if (await conferma('Terminare il mantenimento? L\'obiettivo torna al valore di prima.', { ok: 'Termina' })) scriviMant(terminaMantenimento(mant, oggi));
        } }, 'Termina il mantenimento')
        : h('div', { class: 'pr-azioni' }, avvia(7, '1 settimana'), avvia(14, '2 settimane'),
          promemoria.dovuto && h('button', { class: 'md-btn md-btn--fantasma', type: 'button', onClick: () => scriviMant(rimandaPromemoria(mant, oggi, 7)) }, 'Più tardi')));
  }

  function dettaglioSettimane(misure, da, stat) {
    const conDati = stat.filter((w) => w.giorniRegistrati > 0).reverse();
    const td = (t) => h('td', {}, t);
    const tabAlim = conDati.length
      ? h('div', { class: 'pr-tabella-blocco' },
        h('h4', { class: 'pr-sottotitolo' }, 'Alimentazione per settimana'),
        h('div', { class: 'pr-tabella-scroll' }, h('table', { class: 'pr-tabella' },
          h('thead', {}, h('tr', {}, ...['Sett.', 'Kcal', 'P', 'Reg.', 'ON', 'Aderenza'].map((t) => h('th', { scope: 'col' }, t)))),
          h('tbody', {}, conDati.map((w) => h('tr', {},
            h('th', { scope: 'row' }, formattaData(w.inizio, 'giorno-mese')),
            td(w.medie ? formattaNumero(w.medie.kcal) : '–'), td(w.medie ? formattaNumero(w.medie.proteine, 0) : '–'),
            td(String(w.giorniRegistrati)), td(String(w.giorniON)), td(w.aderenza === null ? '–' : `${w.aderenza}%`)))))))
      : null;
    return h('details', { class: 'md-card pr-dettagli' },
      h('summary', { class: 'pr-dettagli__titolo' }, 'Tabelle settimanali'),
      tabellaSettimanale(misure, da), tabAlim);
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
    return h('div', { class: 'pr-tabella-blocco' },
      h('h4', { class: 'pr-sottotitolo' }, 'Misure per settimana'),
      righe.length
        ? h('div', { class: 'pr-tabella-scroll' }, h('table', { class: 'pr-tabella' },
          h('thead', {}, h('tr', {}, ...['Sett.', 'Peso', 'Δ', 'Vita', 'Passi', 'Sonno'].map((t) => h('th', { scope: 'col' }, t)))),
          h('tbody', {}, corpo)))
        : h('p', { class: 'md-secondario' }, 'Nessuna settimana con misure nel periodo.'));
  }

  function cardSuggerimento(misure, imp, oggi, stat, mant) {
    const forzaSett = forzaSettimana(misure, oggi);
    const base = suggerisciAggiustamento(misure, { oggi, dataInizioPiano: imp.dataInizioPiano ?? null, forza: forzaSett });
    const inMant = mantenimentoAttivo(mant, oggi);
    const sug = conAderenza(base, aderenzaRecente(stat));
    const t = sug.aderenzaBassa ? TESTO_ADERENZA : TESTI_AGGIUSTAMENTO[sug.codice];
    const controllo = giorniControllo(mant, oggi);
    const serveControllo = !inMant && (base.codice === 'ricontrolla-poi-riduci' || sug.aderenzaBassa);
    const ob = obiettiviOggi(imp);
    const conAggiustamento = (Number(imp.aggiustamentoKcal) || 0) !== 0;
    const numeri = [];
    if (sug.pesoSettimanale !== null) numeri.push(`media 3 settimane ${SEGNO(sug.pesoSettimanale, 2)} kg/sett`);
    if (sug.deltaVita !== null) numeri.push(`vita ${SEGNO(sug.deltaVita, 1)} cm in 3 settimane`);
    const seg = segmentato({
      opzioni: [{ valore: 'su', etichetta: 'Su' }, { valore: 'stabile', etichetta: 'Stabile' }, { valore: 'giu', etichetta: 'Giù' }],
      valore: forzaSett, etichetta: 'Forza in palestra questa settimana',
      onCambio: (v) => { salvaMisura({ data: oggi, peso: null, vita: null, massaGrassa: null, forza: v, nota: '' }); },
    });
    const oggiControllato = controllo.includes(oggi);
    return h('section', { class: `md-card pr-suggerimento pr-suggerimento--${sug.codice}`, 'aria-live': 'polite' },
      h('p', { class: 'md-etichetta' }, 'Suggerimento'),
      h('h2', { class: 'pr-suggerimento__titolo' }, t.titolo),
      numeri.length > 0 && h('p', { class: 'md-num pr-suggerimento__numeri' }, numeri.join(' · ')),
      h('p', { class: 'md-secondario' }, t.dettaglio),
      sug.aderenzaBassa && h('p', { class: 'pr-nota' }, `Aderenza al piano: ${sug.aderenza}%. Il suggerimento sarebbe stato: ${TESTI_AGGIUSTAMENTO[base.codice].titolo.toLowerCase()}.`),
      !sug.aderenzaBassa && sug.aderenza !== null && h('p', { class: 'pr-nota' }, `Aderenza al piano nelle ultime 2 settimane: ${sug.aderenza}%.`),
      inMant && h('p', { class: 'pr-nota' }, 'Sei in mantenimento: il peso può salire, non applicare aggiustamenti finché non finisce.'),
      serveControllo && h('div', { class: 'pr-controllo' },
        h('p', { class: 'md-num' }, `Giorni di controllo con la bilancia: ${controllo.length}/${GIORNI_CONTROLLO}`),
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', 'aria-pressed': String(oggiControllato), onClick: () => scriviMant(alternaGiornoControllo(mant, oggi)) },
          oggiControllato ? 'Oggi pesato ✓ (tocca per togliere)' : 'Oggi ho pesato tutto'),
        controllo.length >= GIORNI_CONTROLLO && h('p', { class: 'pr-nota' }, 'Controllo completato: se il peso resta in salita, dopo il prossimo import puoi applicare la riduzione.')),
      h('div', { class: 'pr-forza' }, h('span', { class: 'pr-etichetta' }, 'Forza in palestra questa settimana'), seg),
      sug.deltaKcal !== 0 && !inMant && h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: () => applica(sug) },
        `Applica ${SEGNO(sug.deltaKcal, 0)} kcal`),
      (conAggiustamento || inMant) && ob && h('p', { class: 'md-num pr-nota pr-obiettivi' },
        `Obiettivi attuali: OFF ${intervalloKcal(ob.OFF.da)} · ON ${intervalloKcal(ob.ON.da)} kcal `,
        h('a', { href: '#/oggi' }, 'Vedi in Oggi')));
  }

  function ridisegna() { radice.replaceChildren(...disegna().filter(Boolean)); }
  ridisegna();
  const scollega = ['misure', 'impostazioni', 'mantenimento', 'diario', 'acqua'].map((k) => store.ascolta(k, ridisegna));
  return () => scollega.forEach((f) => f());
}
