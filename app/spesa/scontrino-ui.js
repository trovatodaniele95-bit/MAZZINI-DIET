// Schermate dello scontrino (pacchetto SC): ingresso (foto o testo incollato), revisione riga per riga, memoria delle righe imparate.
// La logica sta in scontrino.js (puro) e ocr.js (lettura della foto); qui c'è solo il disegno e il collegamento con lo store.
import { analizzaScontrino, preparaRighe, applicaScontrino, cosaManca, grammiRiga, grammiPezzoPredefinito, leggiMemoria, rimuoviDaMemoria, correggiInMemoria } from './scontrino.js';
import { leggiFoto, ocrInCache } from './ocr.js';
import { leggiImporto } from './storico.js';
import { eProdotto } from './genera.js';
import { formattaNumero, formattaQuantita } from '../nucleo/numeri.js';

/** Come replaceChildren, ma salta null/undefined/false (che altrimenti diventano il testo "null" o "false"). */
const riempi = (el, ...figli) => el.replaceChildren(...figli.flat(Infinity).filter((f) => f !== null && f !== undefined && f !== false));
const euro = (x) => `${formattaNumero(x, 2)} €`;
const comeTesto = (x) => (Number.isFinite(x) ? String(Math.round(x * 100) / 100).replace('.', ',') : '');
const comeNumero = (s) => { const n = parseFloat(String(s).replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : 0; };

const MESSAGGI_ERRORE = {
  offline: 'Il lettore di foto si scarica la prima volta e per questo serve la rete. Intanto puoi incollare il testo qui sotto.',
  rete: 'Non riesco a scaricare il lettore di foto. Riprova con la rete, oppure incolla il testo qui sotto.',
  integrita: 'Il lettore scaricato non è quello atteso, quindi non lo uso. Incolla il testo qui sotto.',
  'non-supportato': 'Il lettore di foto non parte su questo telefono. Incolla il testo qui sotto.',
  lettura: 'Non riesco a leggere questa foto. Riprova con più luce, oppure incolla il testo qui sotto.',
};

/**
 * creaScontrino({ ctx, cat, leggiSpesa, listaAttuale, leggiDispensa }) → { apriIngresso({ dopo }), apriMemoria() }.
 * `leggiSpesa()` = la spesa salvata (con i predefiniti); `listaAttuale()` = la lista generata o null; `dopo({ totale })` si chiama a conferma avvenuta.
 */
export function creaScontrino({ ctx, cat, leggiSpesa, listaAttuale, leggiDispensa }) {
  const { ui, store } = ctx;
  const { h, icona, toast, apriFoglio, selettoreAlimento, interruttore, vuoto } = ui;
  const leggiMem = () => leggiMemoria(store.leggi('scontrinoMemoria', null));
  const nomeAlimento = (id) => cat().alimenti.get(id)?.nome ?? id;

  function scegliAlimento(onScelta) {
    const g = apriFoglio({ titolo: 'Scegli l\'alimento', contenuto: selettoreAlimento({ catalogo: cat(), onScelta: (a) => { g.chiudi(); onScelta(a); } }) });
  }

  /** Campo numerico piccolo con unità, per pezzi, grammi per pezzo e peso. */
  function campoNumero({ valore, etichetta, unita, onCambio, decimali = true }) {
    const c = h('input', { class: 'md-campo sc__num', type: 'text', inputmode: decimali ? 'decimal' : 'numeric', 'aria-label': etichetta, value: valore > 0 ? comeTesto(valore) : '' });
    c.addEventListener('focus', () => c.select());
    c.addEventListener('input', () => onCambio(comeNumero(c.value)));
    return h('label', { class: 'sc__campo' }, h('span', { class: 'sc__campo-etichetta' }, etichetta), h('span', { class: 'sc__campo-riga' }, c, unita ? h('span', { class: 'sp__nota' }, unita) : null));
  }

  /* ---------- Ingresso: foto o testo ---------- */
  function apriIngresso({ dopo } = {}) {
    let lettura = null; // { annulla() } mentre la foto è in lettura
    const area = h('textarea', { class: 'md-campo sp__incolla', rows: '6', placeholder: 'Incolla qui il testo dello scontrino', 'aria-label': 'Testo dello scontrino', autocapitalize: 'none' });
    const avviso = h('p', { class: 'sp__nota sc__avviso', 'aria-live': 'polite' });
    const stato = h('p', { class: 'sp__nota', 'aria-live': 'polite' });
    const barra = h('progress', { class: 'sc__barra', max: '100', value: '0', 'aria-label': 'Avanzamento della lettura' });
    const annullaLettura = h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: () => { lettura?.annulla?.(); } }, 'Annulla la lettura');
    const pannello = h('div', { class: 'md-card sc__avanzamento', hidden: true }, stato, barra, annullaLettura);

    const mostra = (si) => { pannello.hidden = !si; if (si) pannello.scrollIntoView?.({ block: 'nearest' }); };
    const leggiTesto = (testo, daFoto = false) => {
      const letto = analizzaScontrino(testo);
      if (!letto.righe.length) {
        avviso.textContent = daFoto
          ? 'Ho letto la foto ma non trovo righe di acquisti. Controlla il testo qui sotto, oppure riprova con una foto più nitida.'
          : 'Non trovo righe di acquisti in questo testo. Incolla le righe dello scontrino, con il prezzo a fine riga.';
        area.focus();
        return;
      }
      f.chiudi();
      apriRevisione({ letto, dopo });
    };

    const suFoto = async (input) => {
      const foto = input.files?.[0];
      input.value = '';
      if (!foto) return;
      avviso.textContent = '';
      const mio = {};
      lettura = mio;
      mostra(true);
      barra.value = 0;
      stato.textContent = (await ocrInCache()) ? 'Preparo il lettore…' : 'Prima volta: scarico il lettore di foto (circa 6 MB). Poi funziona anche senza rete.';
      const fasi = { scarico: 'Scarico il lettore di foto…', avvio: 'Avvio il lettore…', lingua: 'Carico la lingua italiana…', lettura: 'Leggo lo scontrino…' };
      try {
        const testo = await leggiFoto(foto, {
          annulla: mio,
          onAvanzamento: ({ fase, frazione }) => { if (lettura !== mio) return; stato.textContent = `${fasi[fase] ?? 'Un attimo…'} ${Math.round(frazione * 100)}%`; barra.value = Math.round(frazione * 100); },
        });
        if (lettura !== mio) return;
        lettura = null; mostra(false);
        area.value = testo;
        leggiTesto(testo, true);
      } catch (e) {
        if (lettura !== mio) return;
        lettura = null; mostra(false);
        if (e?.codice === 'annullato') { avviso.textContent = 'Lettura annullata.'; return; }
        avviso.textContent = MESSAGGI_ERRORE[e?.codice] ?? MESSAGGI_ERRORE.lettura;
        area.focus();
      }
    };

    const ingresso = (capture, etichetta, classe) => {
      const input = h('input', { class: 'sp__file', type: 'file', accept: 'image/*', 'aria-label': etichetta, ...(capture ? { capture: 'environment' } : {}) });
      input.addEventListener('change', () => suFoto(input));
      return h('label', { class: `md-btn ${classe} md-btn--blocco sp__scegli-file` }, etichetta, input);
    };

    const f = apriFoglio({
      titolo: 'Aggiungi scontrino',
      fine: 'Chiudi',
      alChiudere: () => { lettura?.annulla?.(); lettura = null; },
      contenuto: h('div', { class: 'sp__foglio sc__ingresso' },
        h('p', { class: 'sp__nota' }, 'Ogni riga diventa un acquisto: segno come presa la voce della lista e metto in dispensa tutto, anche ciò che non era in lista. La foto resta sul telefono e non viene salvata.'),
        ingresso(true, 'Fotografa lo scontrino', 'md-btn--primario'),
        ingresso(false, 'Scegli una foto già scattata', 'md-btn--secondario'),
        pannello,
        h('h2', { class: 'sp__reparto-titolo' }, 'Oppure incolla il testo'),
        h('p', { class: 'sp__nota' }, 'Apri la foto dello scontrino in Foto, tieni premuto sul testo (Testo attivo), scegli Seleziona tutto e Copia, poi incolla qui.'),
        area, avviso,
        h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: () => leggiTesto(area.value) }, 'Leggi il testo')),
    });
  }

  /* ---------- Revisione ---------- */
  function apriRevisione({ letto, dopo }) {
    const spesa = leggiSpesa();
    const lista = listaAttuale();
    const listaIds = new Set([
      ...(lista?.reparti ?? []).flatMap((r) => r.voci).filter((v) => !v.inDispensa).map((v) => v.alimentoId),
      ...(spesa.vociManuali ?? []).filter(eProdotto).map((m) => m.alimentoId),
    ]);
    const righe = preparaRighe(letto.righe, { memoria: leggiMem(), alimenti: cat().alimenti, listaIds });
    const campoTotale = h('input', { class: 'md-campo', type: 'text', inputmode: 'decimal', 'aria-label': 'Totale dello scontrino in euro', placeholder: 'Totale (facoltativo)', value: comeTesto(letto.totale) });
    const riepilogo = h('p', { class: 'sc__riepilogo', 'aria-live': 'polite' });
    const elenco = h('ul', { class: 'sc__elenco' });
    const nodi = new Map();

    const aggiornaRiepilogo = () => {
      const mancanti = righe.filter((r) => cosaManca(r)).length;
      const note = righe.filter((r) => r.stato === 'riconosciuta').length;
      const dispensa = righe.filter((r) => !r.ignora && r.alimentoId && r.metti && grammiRiga(r) > 0).length;
      riepilogo.textContent = `${righe.length} ${righe.length === 1 ? 'riga' : 'righe'} · ${note} già note · ${dispensa} in dispensa${mancanti ? ` · ${mancanti} da completare` : ''}`;
      riepilogo.classList.toggle('sc__riepilogo--manca', mancanti > 0);
    };

    function rigaUI(r) {
      const li = h('li', { class: 'md-card sc__riga', dataset: { id: String(r.id) } });
      nodi.set(r.id, li);
      const totale = h('span', { class: 'sc__totale-riga sp__quantita', 'aria-live': 'polite' });
      const nota = h('p', { class: 'sc__manca' });
      const aggiorna = () => {
        const g = grammiRiga(r);
        const a = r.alimentoId ? cat().alimenti.get(r.alimentoId) : null;
        totale.textContent = g > 0 ? `= ${formattaQuantita(g, { ml: !!a?.ml })}` : '';
        const manca = cosaManca(r);
        nota.textContent = manca ?? '';
        nota.hidden = !manca;
        li.classList.toggle('sc__riga--manca', !!manca);
        aggiornaRiepilogo();
      };
      const disegna = () => {
        const a = r.alimentoId ? cat().alimenti.get(r.alimentoId) : null;
        li.classList.toggle('sc__riga--ignorata', r.ignora);
        const netto = r.prezzo !== null ? Math.max(0, r.prezzo - (r.sconto ?? 0)) : null;
        const badge = r.ignora ? 'Ignorata' : r.stato === 'riconosciuta' ? 'Riconosciuta' : r.stato === 'proposta' && r.alimentoId ? 'Da confermare' : null;
        const testa = h('div', { class: 'sc__testa' },
          h('span', { class: 'sc__testo' }, r.testo),
          netto !== null && h('span', { class: 'sc__prezzo sp__quantita' }, euro(netto)));
        if (r.ignora) {
          riempi(li, testa,
            h('div', { class: 'sc__azioni' }, badge && h('span', { class: 'md-badge sc__badge' }, badge),
              h('span', { class: 'sp__nota' }, 'Non finisce in dispensa.')),
            h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: () => { r.ignora = false; disegna(); } }, 'Includi di nuovo'));
          aggiorna();
          return;
        }
        const campi = a && h('div', { class: 'sc__campi' },
          campoNumero({ valore: r.pezzi, etichetta: 'Pezzi', onCambio: (n) => { r.pezzi = n; aggiorna(); } }),
          h('span', { class: 'sc__per', 'aria-hidden': 'true' }, '×'),
          campoNumero({ valore: r.grammiPezzo, etichetta: a.ml ? 'ml per pezzo' : 'g per pezzo', onCambio: (n) => { r.grammiPezzo = n; aggiorna(); } }),
          r.peso > 0 && campoNumero({ valore: r.peso, etichetta: a.ml ? 'ml letti' : 'Peso letto (g)', onCambio: (n) => { r.peso = n; aggiorna(); } }));
        riempi(li, testa,
          h('div', { class: 'sc__azioni' }, badge && h('span', { class: 'md-badge sc__badge' }, badge), totale),
          h('button', {
            class: 'md-btn md-btn--secondario md-btn--blocco sc__alimento', type: 'button', 'aria-label': `Alimento di ${r.testo}: ${a ? a.nome : 'da scegliere'}`,
            onClick: () => scegliAlimento((x) => {
              r.alimentoId = x.id; r.grammiPezzo = grammiPezzoPredefinito(x, r.formatoGrammi); r.stato = 'scelta'; disegna();
            }),
          }, a ? a.nome : 'Scegli l\'alimento', icona('avanti')),
          campi,
          a && h('div', { class: 'sp__check' }, h('span', { class: 'sp__check-etichetta' }, 'Metti in dispensa'),
            interruttore({ acceso: r.metti, etichetta: `Metti in dispensa: ${r.testo}`, onCambio: (v) => { r.metti = v; aggiorna(); } })),
          nota,
          h('button', { class: 'md-btn md-btn--fantasma', type: 'button', onClick: () => { r.ignora = true; disegna(); } }, 'Non è cibo: ignora'));
        aggiorna();
      };
      disegna();
      return li;
    }
    elenco.replaceChildren(...righe.map(rigaUI));
    aggiornaRiepilogo();

    const somma = letto.sommaRighe;
    const scarto = Number.isFinite(letto.totale) && Math.abs(somma - letto.totale) > 0.05;
    const conferma = ({ chiudi }) => {
      const prima = righe.find((r) => cosaManca(r));
      if (prima) {
        toast('Completa o ignora le righe evidenziate.', { tipo: 'attenzione' });
        nodi.get(prima.id)?.scrollIntoView?.({ block: 'center' });
        return;
      }
      const totale = leggiImporto(campoTotale.value);
      chiudi();
      const esito = applicaScontrino({ righe, spesa: leggiSpesa(), lista, dispensa: leggiDispensa(), memoria: store.leggi('scontrinoMemoria', null), oggi: ctx.oggiISO(), totale });
      const r = esito.riepilogo;
      const parti = [`${r.inDispensa} ${r.inDispensa === 1 ? 'alimento' : 'alimenti'} in dispensa`];
      if (r.fuoriLista) parti.push(`${r.fuoriLista} fuori lista`);
      if (r.spuntate) parti.push(`${r.spuntate} ${r.spuntate === 1 ? 'voce presa' : 'voci prese'} dalla lista`);
      ctx.annullabile(['spesa', 'dispensa', 'scontrinoMemoria'], () => {
        if (r.aggiunti.length) store.scrivi('dispensa', esito.dispensa);
        store.scrivi('scontrinoMemoria', esito.memoria);
        store.scrivi('spesa', esito.spesa);
      }, `Scontrino aggiunto: ${parti.join(', ')}`);
      dopo?.({ totale });
    };

    apriFoglio({
      titolo: 'Controlla lo scontrino',
      azione: { etichetta: 'Conferma', onClick: conferma },
      daSalvare: () => true,
      contenuto: h('div', { class: 'sp__foglio sc__revisione' },
        h('p', { class: 'sp__nota' }, 'Per ogni riga controlla alimento e quantità. Quelle evidenziate vanno completate o ignorate. Quello che confermi viene ricordato: la prossima volta la riga è già pronta.'),
        riepilogo,
        h('label', { class: 'sc__totale' }, h('span', { class: 'sp__etichetta' }, 'Totale dello scontrino (euro)'), campoTotale),
        scarto && h('p', { class: 'sp__nota' }, `La somma delle righe è ${euro(somma)}: se è lontana dal totale, qualche riga potrebbe non essere stata letta.`),
        elenco,
        h('p', { class: 'sp__nota' }, 'Il totale si ricorda e compare in "Chiudi spesa".')),
    });
  }

  /* ---------- Cosa ho imparato ---------- */
  function apriMemoria() {
    const contenuto = h('div', { class: 'sp__foglio' });
    const disegna = () => {
      const voci = leggiMem().righe.slice().sort((a, b) => a.testo.localeCompare(b.testo, 'it'));
      riempi(contenuto, 
        h('p', { class: 'sp__nota' }, 'Quando confermi uno scontrino ricordo cosa hai risposto per ogni riga: la prossima volta la riconosco da sola. Qui puoi correggere o far dimenticare una riga.'),
        voci.length
          ? h('ul', { class: 'md-lista' }, voci.map((v) => h('li', { class: 'md-voce sp__voce sc__memoria' },
            h('div', { class: 'md-voce__corpo' }, h('div', { class: 'md-voce__titolo' }, v.testo),
              h('div', { class: 'md-voce__dettaglio' }, v.ignora ? 'Non è cibo: la ignoro'
                : `${nomeAlimento(v.alimentoId)}${v.grammiPezzo ? ` · ${formattaQuantita(v.grammiPezzo, { ml: !!cat().alimenti.get(v.alimentoId)?.ml })} a pezzo` : ''}`)),
            h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Correggi ${v.testo}`, onClick: () => modifica(v) }, icona('modifica')),
            h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Dimentica ${v.testo}`, onClick: () => dimentica(v) }, icona('elimina')))))
          : vuoto({ icona: 'info', testo: 'Non ho ancora imparato nessuna riga: succede quando confermi il primo scontrino.' }));
    };
    const dimentica = (v) => {
      ctx.annullabile(['scontrinoMemoria'], () => store.scrivi('scontrinoMemoria', rimuoviDaMemoria(store.leggi('scontrinoMemoria', null), v.chiave)), `"${v.testo}" dimenticata`);
      disegna();
    };
    const modifica = (v) => {
      let { alimentoId, ignora } = v;
      let grammi = v.grammiPezzo;
      const cuore = h('div', { class: 'sp__foglio' });
      const ridisegna = () => {
        const a = alimentoId ? cat().alimenti.get(alimentoId) : null;
        riempi(cuore, 
          h('p', { class: 'sc__testo' }, v.testo),
          h('div', { class: 'sp__check' }, h('span', { class: 'sp__check-etichetta' }, 'Non è cibo: ignora'),
            interruttore({ acceso: ignora, etichetta: 'Non è cibo: ignora', onCambio: (x) => { ignora = x; ridisegna(); } })),
          !ignora && h('button', {
            class: 'md-btn md-btn--secondario md-btn--blocco sc__alimento', type: 'button',
            onClick: () => scegliAlimento((x) => { alimentoId = x.id; if (!(grammi > 0)) grammi = grammiPezzoPredefinito(x); ridisegna(); }),
          }, a ? a.nome : 'Scegli l\'alimento', icona('avanti')),
          !ignora && campoNumero({ valore: grammi, etichetta: a?.ml ? 'ml per pezzo o confezione' : 'g per pezzo o confezione', onCambio: (n) => { grammi = n; } }));
      };
      ridisegna();
      apriFoglio({
        titolo: 'Correggi la riga',
        azione: {
          etichetta: 'Salva',
          onClick: ({ chiudi }) => {
            if (!ignora && !alimentoId) { toast('Scegli un alimento, oppure segna la riga come "non è cibo".', { tipo: 'attenzione' }); return; }
            chiudi();
            ctx.annullabile(['scontrinoMemoria'], () => store.scrivi('scontrinoMemoria', correggiInMemoria(store.leggi('scontrinoMemoria', null), v.chiave, { ignora, alimentoId: ignora ? null : alimentoId, grammiPezzo: ignora ? null : grammi })), 'Riga corretta');
            disegna();
          },
        },
        daSalvare: () => ignora !== v.ignora || alimentoId !== v.alimentoId || (grammi ?? null) !== (v.grammiPezzo ?? null),
        contenuto: cuore,
      });
    };
    disegna();
    const scollega = store.ascolta('scontrinoMemoria', disegna); // anche "Annulla" ridisegna l'elenco
    apriFoglio({ titolo: 'Scontrini: cosa ho imparato', contenuto, fine: 'Chiudi', alChiudere: scollega });
  }

  return { apriIngresso, apriMemoria };
}
