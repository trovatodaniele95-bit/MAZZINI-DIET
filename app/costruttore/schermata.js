// Schermata Costruttore di piatti (SPEC §6.2).
import { componiPiatto, nomePredefinito, TESTI_AVVISI } from './regole.js';
import { montaLibero } from './libero.js';
import { conVociPasto, vistaGiorno } from '../oggi/diario.js';
import { opzioniVista } from '../oggi/opzioni.js';
import { formattaData } from '../nucleo/date.js';
import { arrotondaNutrienti } from '../nutrizione/calcolo.js';
import { formattaNumero, formattaMacro, formattaQuantita } from '../nucleo/numeri.js';
import { impostaBozza } from '../ricette/editor.js';
import { PREFERITI_PREDEFINITO, normalizzaPreferiti, èAlimentoPreferito, alternaAlimento, ultimiAlimenti, scorciatoie } from '../ricette/preferiti.js';

export const titolo = 'Costruttore';

const NOMI_GRUPPO_B = {
  'carne-bianca': 'Carne bianca', 'carne-rossa': 'Carne rossa', 'pesce-magro': 'Pesce magro', 'pesce-grasso': 'Pesce grasso',
  'pesce-scatola': 'Pesce in scatola', uova: 'Uova', latticini: 'Latticini', vegetale: 'Proteine vegetali', legumi: 'Legumi',
};

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;

/**
 * `#/costruttore` (da Ricette): il piatto si usa oggi. `#/costruttore/AAAA-MM-GG/pranzo|cena` (da un pasto della Settimana, S1):
 * il piatto si usa in quel giorno e pasto e, salvato, si torna alla Settimana.
 */
export async function monta(contenitore, ctx, rotta) {
  ctx.caricaStile(new URL('./costruttore.css', import.meta.url));
  const { h, icona, toast, segmentato, campoGrammi, avviso, conferma } = ctx.ui;
  const cat = ctx.catalogo;
  const t = cat.piano.tabelle;
  const alimento = (id) => cat.alimenti.get(id);
  const nome = (id) => alimento(id)?.nome ?? id;
  const oggi = ctx.oggiISO();
  const [pData, pSlot] = rotta?.parametri ?? [];
  const contesto = RE_DATA.test(pData ?? '') && pData >= oggi && ['pranzo', 'cena'].includes(pSlot) ? { data: pData, slot: pSlot } : null;
  const giornoUso = contesto?.data ?? oggi;
  const quando = contesto ? `del ${formattaData(giornoUso, 'giorno-mese')}` : 'oggi';
  const tipoOggi = vistaGiorno(ctx.catalogo, ctx.store.leggi('diario', {}), giornoUso, opzioniVista(ctx.store, giornoUso)).tipo;
  if (contesto) { ctx.impostaTitolo?.('Componi un piatto'); ctx.impostaIndietro?.('#/settimana', 'Settimana'); }

  if (!t) {
    contenitore.append(avviso('errore', 'Piano non disponibile.'));
    return;
  }

  const verdure = [...cat.alimenti.values()].filter((a) => a.categoria === 'C').sort((x, y) => x.nome.localeCompare(y.nome, 'it'));
  const primaVerdura = verdure.find((a) => a.id === 'zucchine') ?? verdure[0];
  const stato = {
    pasto: contesto?.slot ?? 'pranzo', tipo: tipoOggi,
    a: t.A[0]?.alimentoId ?? null,
    b: t.B[0]?.alimentoId ?? null,
    c: primaVerdura ? [{ alimentoId: primaVerdura.id, grammi: 250 }] : [],
    d: t.D.find((x) => x.alimentoId === 'olio-evo')?.alimentoId ?? t.D[0]?.alimentoId ?? null,
    parmigiano: false,
  };

  const radice = h('div', { class: 'cos md-pila' });
  contenitore.append(radice);
  const zonaA = h('div', {});
  const zonaB = h('div', {});
  const zonaC = h('div', {});
  const zonaD = h('div', {});
  const zonaParm = h('div', {});
  const zonaRisultato = h('div', { class: 'md-pila' });
  const zonaBarra = h('div', { class: 'cos-barra' });
  // La barra fissa cresce col testo ingrandito: se ne misura l'altezza reale perché non copra la fine della pagina.
  const misuraBarra = () => radice.style.setProperty('--cos-barra-h', `${Math.ceil(zonaBarra.getBoundingClientRect().height)}px`);
  if (typeof ResizeObserver === 'function') new ResizeObserver(misuraBarra).observe(zonaBarra);
  const grammiA = h('span', { class: 'cos-riga__g md-num' });
  const grammiB = h('span', { class: 'cos-riga__g md-num' });
  const grammiD = h('span', { class: 'cos-riga__g md-num' });

  const selettore = (etichetta, opzioni, valore, onCambio, { vuoto = null, disattivato = false } = {}) => {
    const s = h('select', { class: 'md-campo', 'aria-label': etichetta, disabled: disattivato });
    if (vuoto) s.append(h('option', { value: '' }, vuoto));
    for (const o of opzioni) {
      if (o.gruppo) s.append(h('optgroup', { label: o.gruppo }, o.voci.map((x) => h('option', { value: x.valore, selected: x.valore === valore }, x.etichetta))));
      else s.append(h('option', { value: o.valore, selected: o.valore === valore }, o.etichetta));
    }
    s.value = valore ?? '';
    s.addEventListener('change', () => onCambio(s.value || null));
    return s;
  };

  const riga = (lettera, etichetta, ...figli) => h('div', { class: 'md-card cos-riga' },
    h('div', { class: 'cos-riga__testa' }, h('span', { class: 'cos-riga__lettera' }, lettera), h('h2', { class: 'md-etichetta' }, etichetta)),
    ...figli);

  // F8: preferiti (stella) e ultimi usati (dal diario, nessuna scrittura) come scorciatoie a un tocco.
  const leggiPref = () => normalizzaPreferiti(ctx.store.leggi('preferiti', PREFERITI_PREDEFINITO));
  const stella = (id, grammi, rinfresca) => {
    const attiva = èAlimentoPreferito(leggiPref(), id);
    return h('button', {
      class: 'md-btn md-btn--fantasma md-btn--icona cos-stella', type: 'button', 'aria-pressed': String(attiva),
      'aria-label': attiva ? `Togli ${nome(id)} dai preferiti` : `Aggiungi ${nome(id)} ai preferiti`,
      onClick: () => {
        ctx.store.scrivi('preferiti', alternaAlimento(leggiPref(), id, grammi));
        rinfresca();
      },
    }, attiva ? '★' : '☆');
  };
  const chipScorciatoie = (ammessi, escludi, onScegli) => {
    const lista = scorciatoie(leggiPref(), ultimiAlimenti(ctx.store.leggi('diario', {}), { filtro: (id) => ammessi.has(id) }), { max: 5, filtro: (id) => ammessi.has(id) })
      .filter((x) => !escludi.has(x.alimentoId));
    if (!lista.length) return null;
    return h('div', { class: 'cos-scorciatoie', role: 'group', 'aria-label': 'Preferiti e recenti' },
      lista.map((x) => h('button', { class: 'md-chip', type: 'button', onClick: () => onScegli(x) }, (x.preferito ? '★ ' : '') + nome(x.alimentoId))));
  };
  const idB = new Set(t.B.map((x) => x.alimentoId));
  const idVerdure = new Set(verdure.map((a) => a.id));

  function disegnaScelte() {
    // A
    zonaA.replaceChildren(riga('A', 'Carboidrato', h('div', { class: 'cos-riga__scelta' },
      selettore('Carboidrato', t.A.map((x) => ({ valore: x.alimentoId, etichetta: nome(x.alimentoId) })), stato.a, (v) => { stato.a = v; ricalcola(); }), grammiA)));
    // B raggruppate per gruppo
    const gruppi = new Map();
    for (const x of t.B) {
      const g = alimento(x.alimentoId)?.gruppoB ?? 'altro';
      if (!gruppi.has(g)) gruppi.set(g, []);
      gruppi.get(g).push(x);
    }
    const opzioniB = [...gruppi].map(([g, voci]) => ({
      gruppo: NOMI_GRUPPO_B[g] ?? 'Altro',
      voci: voci.map((x) => ({ valore: x.alimentoId, etichetta: nome(x.alimentoId) + (alimento(x.alimentoId)?.senzaD ? ' (senza D)' : '') })),
    }));
    zonaB.replaceChildren(riga('B', 'Proteina',
      chipScorciatoie(idB, new Set([stato.b]), (x) => { stato.b = x.alimentoId; disegnaScelte(); ricalcola(); }),
      h('div', { class: 'cos-riga__scelta' },
        selettore('Proteina', opzioniB, stato.b, (v) => { stato.b = v; disegnaScelte(); ricalcola(); }),
        stato.b && stella(stato.b, null, disegnaScelte), grammiB)));
    disegnaC();
    disegnaD();
    disegnaParmigiano();
  }

  function disegnaC() {
    zonaC.replaceChildren(riga('C', 'Verdure',
      chipScorciatoie(idVerdure, new Set(stato.c.map((x) => x.alimentoId)), (x) => { stato.c.push({ alimentoId: x.alimentoId, grammi: x.grammi ?? 100 }); disegnaC(); ricalcola(); }),
      ...stato.c.map((x, i) => h('div', { class: 'cos-riga__scelta cos-riga__scelta--verdura' },
      selettore('Verdura', verdure.map((a) => ({ valore: a.id, etichetta: a.nome })), x.alimentoId, (v) => { stato.c[i].alimentoId = v; disegnaC(); ricalcola(); }),
      campoGrammi({ valore: x.grammi, passo: 10, ml: !!alimento(x.alimentoId)?.ml, onCambio: (g) => { stato.c[i].grammi = g; ricalcola(); } }),
      stella(x.alimentoId, x.grammi, disegnaC),
      h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': 'Togli verdura', onClick: () => { stato.c.splice(i, 1); disegnaC(); ricalcola(); } }, icona('elimina')))),
    h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: () => {
      const usate = new Set(stato.c.map((x) => x.alimentoId));
      const prossima = verdure.find((a) => !usate.has(a.id)) ?? verdure[0];
      stato.c.push({ alimentoId: prossima.id, grammi: 100 });
      disegnaC(); ricalcola();
    } }, icona('aggiungi'), 'Aggiungi verdura')));
  }

  const bSenzaD = () => !!alimento(stato.b)?.senzaD;
  const bLegumi = () => alimento(stato.b)?.gruppoB === 'legumi';

  function disegnaD() {
    zonaD.replaceChildren(riga('D', 'Grasso', h('div', { class: 'cos-riga__scelta' },
      selettore('Grasso', t.D.map((x) => ({ valore: x.alimentoId, etichetta: nome(x.alimentoId) })), bSenzaD() ? null : stato.d, (v) => { stato.d = v; ricalcola(); },
        { vuoto: 'Nessuno', disattivato: bSenzaD() }), grammiD)));
  }

  function disegnaParmigiano() {
    const p = cat.piano.regole.parmigianoPrimo;
    const forzato = bLegumi();
    const attivo = forzato || stato.parmigiano;
    const sw = ctx.ui.interruttore({ acceso: attivo, etichetta: `${nome(p.alimentoId)} sul primo`, onCambio: () => { stato.parmigiano = !stato.parmigiano; disegnaParmigiano(); ricalcola(); } });
    sw.disabled = forzato;
    zonaParm.replaceChildren(h('div', { class: 'cos-parm' },
      h('span', { class: 'cos-parm__testo' }, `${nome(p.alimentoId)} sul primo (${formattaQuantita(p.grammi)})`, forzato && h('span', { class: 'md-secondario' }, ' · sempre con i legumi')), sw));
  }

  function calcola() {
    return componiPiatto(cat, {
      a: stato.a, b: stato.b, c: stato.c.filter((x) => x.grammi > 0), d: stato.d, tipo: stato.tipo, pasto: stato.pasto, parmigiano: stato.parmigiano,
    });
  }

  function ricalcola() {
    let r;
    try { r = calcola(); } catch (e) { zonaRisultato.replaceChildren(avviso('errore', e.message)); return; }
    const voce = (ruolo) => r.voci.find((v) => v.ruolo === ruolo && !v.aggiuntaON);
    const mostra = (el, v) => { el.textContent = v ? formattaQuantita(v.grammi, { ml: !!alimento(v.alimentoId)?.ml }) : '—'; };
    mostra(grammiA, voce('A'));
    mostra(grammiB, voce('B'));
    mostra(grammiD, voce('D'));

    const T = arrotondaNutrienti(r.totali);
    const [kmin, kmax] = cat.piano.regole.pranzoCenaKcal;
    const [pmin, pmax] = cat.piano.regole.pranzoCenaProteine;
    const kcalOk = T.kcal >= kmin && T.kcal <= kmax;
    const protOk = T.proteine >= pmin && T.proteine <= pmax;
    const statoKcal = kcalOk ? 'in intervallo' : (T.kcal < kmin ? 'sotto' : 'sopra');
    zonaRisultato.replaceChildren(
      h('section', { class: `md-card cos-risultato${kcalOk ? ' md-card--attiva' : ''}`, 'aria-live': 'polite' },
        h('div', { class: 'cos-risultato__kcal' },
          h('span', { class: 'cos-risultato__numero md-num', style: `color:${kcalOk ? 'var(--md-ok)' : 'var(--md-attenzione)'}` }, formattaNumero(T.kcal)),
          h('span', { class: 'md-secondario' }, ` kcal (${kmin}–${kmax}) ${kcalOk ? '✓' : ''}`)),
        h('div', { class: 'md-num cos-risultato__macro' },
          h('span', { style: `color:${protOk ? 'var(--md-ok)' : 'var(--md-testo)'}` }, `P ${formattaMacro(T.proteine)} (${pmin}–${pmax})`),
          ` · C ${formattaMacro(T.carboidrati)} · G ${formattaMacro(T.grassi)} · F ${formattaMacro(T.fibre)}`),
        h('ul', { class: 'cos-voci' }, r.voci.map((v) => h('li', {},
          h('span', {}, v.nome, v.aggiuntaON && h('span', { class: 'md-badge md-badge--on cos-voci__on' }, 'ON')),
          h('span', { class: 'md-num md-secondario' }, formattaQuantita(v.grammi, { ml: !!alimento(v.alimentoId)?.ml }))))),
      ),
      ...r.avvisi.map((a) => avviso(a === 'senza-d' ? 'info' : 'attenzione', TESTI_AVVISI[a] ?? a)),
      h('div', { class: 'cos-azioni' },
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => usa(stato.pasto === 'pranzo' ? 'cena' : 'pranzo') }, `Usa a ${stato.pasto === 'pranzo' ? 'cena' : 'pranzo'} ${quando}`),
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: salvaRicetta }, icona('aggiungi'), 'Salva come ricetta')),
    );
    // Barra fissa: il totale resta in vista mentre si cambiano le scelte.
    zonaBarra.replaceChildren(h('div', { class: 'cos-barra__dentro' },
      h('div', { class: 'cos-barra__totale', role: 'status', 'aria-live': 'polite' },
        h('span', { class: 'cos-barra__kcal md-num', style: `color:${kcalOk ? 'var(--md-ok)' : 'var(--md-attenzione)'}` }, formattaNumero(T.kcal), h('small', {}, ' kcal')),
        h('span', { class: 'cos-barra__stato md-num' }, `P ${formattaMacro(T.proteine)} g · ${statoKcal}`)),
      h('button', { class: 'md-btn md-btn--primario cos-barra__usa', type: 'button', onClick: () => usa(stato.pasto) }, `Usa a ${stato.pasto} ${quando}`)));
  }

  async function usa(slot) {
    try {
      // Le voci dipendono dal pasto di destinazione (ON a pranzo ≠ ON a cena): si ricalcola per lo slot scelto.
      const r = componiPiatto(cat, { a: stato.a, b: stato.b, c: stato.c.filter((x) => x.grammi > 0), d: stato.d, tipo: stato.tipo, pasto: slot, parmigiano: stato.parmigiano });
      const diario = ctx.store.leggi('diario', {});
      const op = opzioniVista(ctx.store, giornoUso);
      const nuovo = conVociPasto(diario, giornoUso, slot, r.voci, 'costruttore');
      // Come in Oggi (U6, U7): se il pasto aveva grammi modificati si chiede conferma, poi il toast ha "Annulla".
      // Si perdono grammi se il pasto di oggi era già stato modificato (a mano, da una ricetta o da un altro piatto) e le voci cambiano.
      const firma = (voci) => voci.map((x) => `${x.alimentoId}:${x.grammi}`).join('|');
      const precedente = vistaGiorno(cat, diario, giornoUso, op).pasti.find((x) => x.slot === slot);
      const perde = precedente?.modificato && firma(precedente.voci.filter((x) => !x.qb)) !== firma(r.voci.filter((x) => !x.qb));
      if (perde && !(await conferma(`${slot === 'pranzo' ? 'Il pranzo' : 'La cena'} ${contesto ? quando : 'di oggi'} ha grammi modificati: sostituirli con questo piatto?`, { ok: 'Sostituisci' }))) return;
      ctx.annullabile(['diario'], () => ctx.store.scrivi('diario', nuovo), `Piatto usato a ${slot} ${contesto ? quando : 'di oggi'}`);
      if (contesto) ctx.naviga('settimana');
    } catch (e) { toast(e.message, { tipo: 'errore' }); }
  }

  function salvaRicetta() {
    try {
      const r = componiPiatto(cat, { a: stato.a, b: stato.b, c: stato.c.filter((x) => x.grammi > 0), d: stato.d, tipo: 'OFF', pasto: stato.pasto, parmigiano: stato.parmigiano });
      const legumi = bLegumi();
      impostaBozza({
        nome: nomePredefinito(stato.b ? nome(stato.b) : '', stato.a ? nome(stato.a) : ''), categoria: legumi ? 'legumi' : 'primi', pasti: [stato.pasto], cucina: 'italiana', tempoMin: 20, procedimento: '', tag: [],
        ingredienti: r.voci.filter((v) => !v.aggiuntaON).map((v) => ({ alimentoId: v.alimentoId, grammi: v.grammi, ruolo: v.ruolo })),
      });
      ctx.naviga('ricette/nuova');
    } catch (e) { toast(e.message, { tipo: 'errore' }); }
  }

  const pianoBox = h('div', { class: 'md-pila cos-modo' });
  const liberoBox = h('div', { class: 'md-pila cos-modo', hidden: true });
  let libero = null;
  const cambiaModo = (modo) => {
    const lib = modo === 'libero';
    pianoBox.hidden = lib;
    liberoBox.hidden = !lib;
    if (lib) {
      libero ??= montaLibero(liberoBox, zonaBarra, ctx, { tipoIniziale: tipoOggi, contesto });
      libero.mostra();
    } else ricalcola();
  };
  pianoBox.append(
    h('div', { class: 'md-riga md-riga--spazio cos-testa' },
      segmentato({ etichetta: 'Pasto', valore: stato.pasto, opzioni: [{ valore: 'pranzo', etichetta: 'Pranzo', tono: 'neutro' }, { valore: 'cena', etichetta: 'Cena', tono: 'neutro' }],
        onCambio: (v) => { stato.pasto = v; ricalcola(); } }),
      segmentato({ etichetta: 'Tipo di giorno', valore: stato.tipo, opzioni: [{ valore: 'OFF', etichetta: 'OFF' }, { valore: 'ON', etichetta: 'ON' }],
        onCambio: (v) => { stato.tipo = v; ricalcola(); } })),
    zonaA, zonaB, zonaC, zonaD, zonaParm, zonaRisultato,
  );
  radice.append(
    segmentato({ etichetta: 'Modo del costruttore', valore: 'piano', blocco: true,
      opzioni: [{ valore: 'piano', etichetta: 'Secondo il piano', tono: 'neutro' }, { valore: 'libero', etichetta: 'Libero', tono: 'neutro' }], onCambio: cambiaModo }),
    pianoBox, liberoBox, zonaBarra,
  );
  disegnaScelte();
  ricalcola();
}
