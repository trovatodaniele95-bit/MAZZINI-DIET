// "I miei alimenti" (F11): elenco, aggiunta, modifica ed eliminazione degli alimenti dell'utente, con codice a barre.
// Safari su iPhone non ha BarcodeDetector: il codice EAN si digita e, SOLO se l'utente tocca "Cerca", si interroga Open Food Facts
// (la richiesta contiene solo il codice, nessun dato personale). I valori per 100 g restano dati: i totali li calcola app/nutrizione.
import { formattaNumero } from '../nucleo/numeri.js';
import {
  costruisciAlimento, cercaProdottoOFF, usiAlimento, FONTE_OFF, FONTE_ETICHETTA, CAMPI_NUTRIENTI, leggiNumero,
} from '../nucleo/alimenti-utente.js';

const ETICHETTE = { kcal: 'Energia (kcal)', proteine: 'Proteine (g)', carboidrati: 'Carboidrati (g)', grassi: 'Grassi (g)', fibre: 'Fibre (g)' };

/** Disegna la sezione dentro `radice` (una <section class="md-card md-pila">). `ridisegna` riallinea la schermata. */
export function disegnaAlimenti(radice, ctx, ridisegna) {
  const { h, apriFoglio, toast, avviso } = ctx.ui;
  const { store } = ctx;
  const elenco = () => store.leggi('alimentiUtente', []);
  const reparti = () => ctx.catalogo.reparti;

  const lista = elenco();
  radice.replaceChildren(
    h('h2', { id: 'imp-h-alimenti' }, 'I miei alimenti'),
    h('p', { class: 'md-secondario' }, 'Prodotti che non sono nel catalogo (una barretta, uno yogurt…): inserisci i valori per 100 g dall\'etichetta. Puoi poi usarli come extra in Oggi, nella dispensa e nella spesa.'),
    lista.length
      ? h('ul', { class: 'md-lista' }, lista.map((a) => h('li', { class: 'md-voce imp-alimento' },
        h('button', { class: 'imp-alimento__corpo', type: 'button', onClick: () => editor(a), 'aria-label': `Modifica ${a.nome}` },
          h('span', { class: 'md-voce__titolo' }, a.nome),
          h('span', { class: 'md-voce__dettaglio md-num' }, `${formattaNumero(a.per100.kcal)} kcal · P ${formattaNumero(a.per100.proteine, 1)} · C ${formattaNumero(a.per100.carboidrati, 1)} · G ${formattaNumero(a.per100.grassi, 1)} per 100 ${a.ml ? 'ml' : 'g'}`),
          h('span', { class: 'md-voce__dettaglio' }, a.fonte === FONTE_OFF ? 'Da Open Food Facts' : 'Da etichetta')),
        h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Elimina ${a.nome}`, onClick: () => elimina(a) }, ctx.ui.icona('elimina')),
      )))
      : h('p', { class: 'md-secondario' }, 'Nessun alimento tuo, per ora.'),
    h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => editor(null) }, ctx.ui.icona('aggiungi'), 'Aggiungi un alimento'),
  );

  function elimina(a) {
    const usi = usiAlimento(a.id, { diario: store.leggi('diario', {}), dispensa: store.leggi('dispensa', []), ricetteUtente: store.leggi('ricette-utente', {}) });
    if (usi.totale) {
      const dove = [usi.diario && `${usi.diario} ${usi.diario === 1 ? 'giornata del diario' : 'giornate del diario'}`, usi.dispensa && 'la dispensa', usi.ricette && `${usi.ricette} ${usi.ricette === 1 ? 'ricetta tua' : 'ricette tue'}`].filter(Boolean).join(', ');
      toast(`Non posso eliminare "${a.nome}": è usato in ${dove}. Toglilo da lì oppure modificalo.`, { tipo: 'attenzione', durata: 6000 });
      return;
    }
    ctx.annullabile(['alimentiUtente'], () => store.scrivi('alimentiUtente', elenco().filter((x) => x.id !== a.id)), `"${a.nome}" eliminato`);
    ridisegna();
  }

  function editor(esistente) {
    const reps = reparti();
    const v = {
      nome: esistente?.nome ?? '', reparto: esistente?.reparto ?? (reps.find((r) => r.id === 'colazione-dolci')?.id ?? reps[0]?.id ?? 'altro'),
      ean: esistente?.ean ?? '', liquido: !!esistente?.ml, confezioneGrammi: esistente?.confezione?.grammi ?? '', nota: esistente?.nota ?? '',
      ...Object.fromEntries(CAMPI_NUTRIENTI.map((c) => [c, esistente?.per100?.[c] ?? ''])),
    };
    let fonte = esistente?.fonte ?? FONTE_ETICHETTA;
    let valoriOFF = fonte === FONTE_OFF ? { ...esistente.per100 } : null;
    let avvisiVisti = false;

    const campi = {};
    const errori = {};
    const input = (nome, opzioni = {}) => {
      campi[nome] = h('input', {
        class: 'md-campo', type: 'text', value: String(v[nome] ?? '').replace('.', ','), autocomplete: 'off',
        inputmode: opzioni.testo ? 'text' : (opzioni.intero ? 'numeric' : 'decimal'), enterkeyhint: 'next',
        autocapitalize: opzioni.testo ? 'sentences' : 'none', 'aria-describedby': `err-${nome}`,
        onInput: (e) => { v[nome] = e.target.value; },
      });
      errori[nome] = h('span', { class: 'md-campo-errore', id: `err-${nome}`, role: 'alert', hidden: true });
      return h('div', { class: 'md-campo-gruppo' }, h('label', {}, opzioni.etichetta ?? ETICHETTE[nome], campi[nome]), errori[nome]);
    };
    const selReparto = h('select', { class: 'md-campo', onChange: (e) => { v.reparto = e.target.value; } },
      reps.map((r) => h('option', { value: r.id, selected: r.id === v.reparto }, r.nome)));
    const estratto = h('div', { 'aria-live': 'polite' });
    const avvisiBox = h('div', { 'aria-live': 'polite' });
    const bottoneCerca = h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: cerca }, 'Cerca');
    const unita = h('span', { class: 'md-secondario' }, v.liquido ? 'valori per 100 ml' : 'valori per 100 g');
    const seg = ctx.ui.segmentato({
      etichetta: 'Unità', valore: v.liquido ? 'ml' : 'g', onCambio: (x) => { v.liquido = x === 'ml'; unita.textContent = v.liquido ? 'valori per 100 ml' : 'valori per 100 g'; },
      opzioni: [{ valore: 'g', etichetta: 'Solido (g)' }, { valore: 'ml', etichetta: 'Liquido (ml)' }],
    });

    function riempi(per100) {
      for (const c of CAMPI_NUTRIENTI) {
        if (per100[c] !== null && per100[c] !== undefined) { v[c] = per100[c]; campi[c].value = String(per100[c]).replace('.', ','); }
      }
    }

    async function cerca() {
      estratto.replaceChildren();
      const codice = String(v.ean ?? '').trim();
      if (!codice) { estratto.replaceChildren(avviso('attenzione', 'Digita il codice a barre (le cifre sotto le barre).')); return; }
      bottoneCerca.disabled = true;
      bottoneCerca.textContent = 'Cerco…';
      const r = await cercaProdottoOFF(codice);
      bottoneCerca.disabled = false;
      bottoneCerca.textContent = 'Cerca';
      if (r.stato !== 'ok') { estratto.replaceChildren(avviso(r.stato === 'codice-errato' ? 'attenzione' : 'info', r.messaggio)); return; }
      const p = r.prodotto;
      if (p.nome && !String(v.nome).trim()) { v.nome = p.marca ? `${p.nome} (${p.marca})` : p.nome; campi.nome.value = v.nome; }
      riempi(p.per100);
      fonte = FONTE_OFF;
      valoriOFF = Object.fromEntries(CAMPI_NUTRIENTI.map((c) => [c, leggiNumero(campi[c].value) ?? 0]));
      estratto.replaceChildren(avviso('info', `${p.nome || 'Prodotto trovato'}${p.marca ? ` · ${p.marca}` : ''}. ${r.messaggio} Origine: Open Food Facts.`));
    }

    function salva() {
      const per100Digitato = Object.fromEntries(CAMPI_NUTRIENTI.map((c) => [c, leggiNumero(campi[c].value) ?? 0]));
      const daOFF = fonte === FONTE_OFF && valoriOFF && CAMPI_NUTRIENTI.every((c) => per100Digitato[c] === valoriOFF[c]);
      const r = costruisciAlimento({ ...v, fonte: daOFF ? FONTE_OFF : FONTE_ETICHETTA }, {
        idEsistenti: [...ctx.catalogo.alimenti.keys()], id: esistente?.id ?? null, repartiValidi: reps.map((x) => x.id),
      });
      for (const [nome, el] of Object.entries(errori)) { el.hidden = !r.errori[nome]; el.textContent = r.errori[nome] ?? ''; campi[nome]?.setAttribute('aria-invalid', String(!!r.errori[nome])); }
      if (!r.ok) { campi[Object.keys(r.errori).find((k) => campi[k])]?.focus(); return; }
      if (r.avvisi.length && !avvisiVisti) {
        avvisiVisti = true;
        avvisiBox.replaceChildren(avviso('attenzione', r.avvisi.join(' ')));
        bottoneSalva.textContent = 'Salva comunque';
        return;
      }
      const nuovo = r.alimento;
      const messaggio = esistente ? `"${nuovo.nome}" aggiornato` : `"${nuovo.nome}" aggiunto ai tuoi alimenti`;
      try {
        ctx.annullabile(['alimentiUtente'], () => store.scrivi('alimentiUtente', esistente ? elenco().map((x) => (x.id === esistente.id ? nuovo : x)) : [...elenco(), nuovo]), messaggio);
      } catch (e) { toast(e.message, { tipo: 'errore' }); return; }
      foglio.chiudi();
      ridisegna();
    }
    const bottoneSalva = h('button', { class: 'md-btn md-btn--primario md-btn--blocco', type: 'button', onClick: salva }, 'Salva');

    const contenuto = h('div', { class: 'md-pila imp-editor' },
      h('div', { class: 'md-campo-gruppo' },
        h('label', {}, 'Codice a barre (facoltativo)', h('div', { class: 'md-riga' },
          (campi.ean = h('input', { class: 'md-campo', type: 'text', inputmode: 'numeric', enterkeyhint: 'search', autocomplete: 'off', value: v.ean, 'aria-describedby': 'err-ean', onInput: (e) => { v.ean = e.target.value; } })),
          bottoneCerca)),
        (errori.ean = h('span', { class: 'md-campo-errore', id: 'err-ean', role: 'alert', hidden: true })),
        h('span', { class: 'md-secondario' }, 'La ricerca su Open Food Facts parte solo se tocchi "Cerca" e invia soltanto il codice. Se sei offline compili a mano.')),
      estratto,
      input('nome', { etichetta: 'Nome', testo: true }),
      h('div', { class: 'md-campo-gruppo' }, h('label', {}, 'Reparto della spesa', selReparto)),
      h('div', { class: 'md-campo-gruppo' }, seg, unita),
      ...CAMPI_NUTRIENTI.map((c) => input(c)),
      input('confezioneGrammi', { etichetta: 'Peso della confezione (facoltativo)' }),
      avvisiBox,
      bottoneSalva,
    );
    const foglio = apriFoglio({ titolo: esistente ? 'Modifica alimento' : 'Nuovo alimento', contenuto, fine: false });
  }
}
