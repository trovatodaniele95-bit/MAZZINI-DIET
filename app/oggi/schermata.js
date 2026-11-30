// Schermata Oggi (SPEC §6.1).
import { vistaGiorno, conStatoPasto, conVociPasto, conScelta, conExtra } from './diario.js';
import { arrotonda } from '../nutrizione/calcolo.js';
import { formattaNumero, formattaMacro, formattaKcal, formattaQuantita } from '../nucleo/numeri.js';
import { aggiungiGiorni, formattaData } from '../nucleo/date.js';
import { cercaRicette } from '../ricette/filtri.js';

export const titolo = 'Oggi';

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const COLORE_STATO = { sotto: 'var(--md-attenzione)', ok: 'var(--md-ok)', sopra: 'var(--md-errore)' };
const ETICHETTA_STATO = { sotto: 'sotto', ok: 'nel piano', sopra: 'sopra' };

export async function monta(contenitore, ctx, rotta) {
  ctx.caricaStile(new URL('./oggi.css', import.meta.url));
  const { h, icona, toast, apriFoglio, segmentato, campoGrammi, barraMacro, selettoreAlimento, avviso, spunta } = ctx.ui;
  const oggi = ctx.oggiISO();
  const param = rotta?.parametri?.[0];
  const data = param && RE_DATA.test(param) ? param : oggi;

  const leggiDiario = () => ctx.store.leggi('diario', {});
  const scriviDiario = (fn) => {
    try { ctx.store.scrivi('diario', fn(leggiDiario())); } catch (e) { toast(e.message, { tipo: 'errore' }); }
    disegna();
  };
  const aggiustamento = () => ctx.store.leggi('impostazioni', {}).aggiustamentoKcal ?? 0;
  const nomeAlimento = (id) => ctx.catalogo.alimenti.get(id)?.nome ?? id;

  const radice = h('div', { class: 'oggi md-pila' });
  contenitore.append(radice);

  /* ---------- Fogli ---------- */
  function foglioGrammi(pasto) {
    let voci = pasto.voci.map((v) => ({ alimentoId: v.alimentoId, grammi: v.grammi, ruolo: v.ruolo, qb: !!v.qb, aggiuntaON: !!v.aggiuntaON }));
    const lista = h('div', { class: 'md-pila' });
    let foglio;
    const ridisegna = () => {
      lista.replaceChildren(...voci.map((v, i) => {
        const a = ctx.catalogo.alimenti.get(v.alimentoId);
        if (v.qb) {
          return h('div', { class: 'oggi-modifica__riga' }, h('span', { class: 'oggi-modifica__nome' }, nomeAlimento(v.alimentoId), h('span', { class: 'md-secondario' }, ' q.b.')),
            h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Rimuovi ${nomeAlimento(v.alimentoId)}`, onClick: () => { voci.splice(i, 1); ridisegna(); } }, icona('elimina')));
        }
        return h('div', { class: 'oggi-modifica__riga' },
          h('span', { class: 'oggi-modifica__nome' }, nomeAlimento(v.alimentoId)),
          campoGrammi({ valore: v.grammi, passo: 5, ml: !!a?.ml, onCambio: (g) => { voci[i].grammi = g; } }),
          h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Rimuovi ${nomeAlimento(v.alimentoId)}`, onClick: () => { voci.splice(i, 1); ridisegna(); } }, icona('elimina')));
      }));
    };
    ridisegna();
    const cerca = h('div', {}, selettoreAlimento({
      catalogo: ctx.catalogo,
      onScelta: (a) => { voci.push({ alimentoId: a.id, grammi: a.unita?.grammi ?? 100, ruolo: 'extra', qb: false, aggiuntaON: false }); cerca.hidden = true; ridisegna(); },
    }));
    cerca.hidden = true;
    const contenuto = h('div', { class: 'md-pila' },
      lista,
      h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: () => { cerca.hidden = !cerca.hidden; } }, icona('aggiungi'), 'Aggiungi alimento'),
      cerca,
      h('div', { class: 'md-foglio__azioni' },
        pasto.modificato && h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => { scriviDiario((d) => conVociPasto(d, data, pasto.slot, null)); foglio.chiudi(); } }, 'Ripristina piano'),
        h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: () => {
          const valide = voci.filter((v) => v.qb || v.grammi > 0);
          scriviDiario((d) => conVociPasto(d, data, pasto.slot, valide, 'manuale'));
          foglio.chiudi();
        } }, 'Salva')),
    );
    foglio = apriFoglio({ titolo: `Modifica ${pasto.nome}`, contenuto });
  }

  function foglioRicetta(slot, vista) {
    const lista = h('ul', { class: 'md-lista' });
    const campo = h('input', { class: 'md-campo', type: 'search', placeholder: 'Cerca una ricetta…', 'aria-label': 'Cerca una ricetta', autocomplete: 'off' });
    const compatibili = [...ctx.catalogo.ricette.values()].filter((r) => r.pasti.includes(slot));
    let foglio;
    const disegnaLista = () => {
      const trovate = cercaRicette(compatibili, { testo: campo.value }, ctx.catalogo).slice(0, 60);
      lista.replaceChildren(...(trovate.length ? trovate.map((r) => h('li', {},
        h('button', { class: 'md-voce', type: 'button', onClick: () => {
          scriviDiario((d) => conScelta(d, data, { [slot]: r.id }));
          foglio.chiudi();
        } }, h('span', { class: 'md-voce__corpo' }, h('span', { class: 'md-voce__titolo' }, r.nome),
          h('span', { class: 'md-voce__dettaglio' }, r.categoria))))) : [h('li', { class: 'md-voce md-secondario' }, 'Nessuna ricetta trovata')]));
    };
    campo.addEventListener('input', disegnaLista);
    disegnaLista();
    foglio = apriFoglio({ titolo: slot === 'pranzo' ? 'Scegli il pranzo' : 'Scegli la cena', contenuto: h('div', { class: 'md-pila' }, campo, lista) });
  }

  function foglioFrutto() {
    const E = ctx.catalogo.piano.tabelle.E;
    let foglio;
    const contenuto = h('ul', { class: 'md-lista' }, E.map((f) => h('li', {},
      h('button', { class: 'md-voce', type: 'button', onClick: () => {
        aggiungiExtra({ nome: 'Frutta', voci: [{ alimentoId: f.alimentoId, grammi: f.grammi }] });
        foglio.chiudi();
      } }, h('span', { class: 'md-voce__corpo' }, h('span', { class: 'md-voce__titolo' }, nomeAlimento(f.alimentoId))),
      h('span', { class: 'md-voce__fine' }, formattaQuantita(f.grammi, { ml: !!ctx.catalogo.alimenti.get(f.alimentoId)?.ml }))))));
    foglio = apriFoglio({ titolo: 'Scegli il frutto (tabella E)', contenuto });
  }

  function foglioExtra() {
    let foglio;
    const contenuto = h('div', { class: 'md-pila' },
      selettoreAlimento({
        catalogo: ctx.catalogo,
        onScelta: (a) => {
          let g = a.unita?.grammi ?? 100;
          const campoG = campoGrammi({ valore: g, passo: 5, ml: !!a.ml, onCambio: (x) => { g = x; } });
          contenuto.replaceChildren(
            h('p', {}, h('strong', {}, a.nome)),
            campoG,
            h('div', { class: 'md-foglio__azioni' },
              h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => foglio.chiudi() }, 'Annulla'),
              h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: () => {
                if (g > 0) aggiungiExtra({ nome: a.nome, voci: [{ alimentoId: a.id, grammi: g }] });
                foglio.chiudi();
              } }, 'Aggiungi')),
          );
        },
      }));
    foglio = apriFoglio({ titolo: 'Aggiungi alimento extra', contenuto });
  }

  function aggiungiExtra(e) {
    scriviDiario((d) => {
      const attuali = (d[data]?.extra ?? []);
      return conExtra(d, data, [...attuali, { id: 'x' + Date.now().toString(36), ...e }]);
    });
  }

  /* ---------- Parti della schermata ---------- */
  function intestazione(v) {
    const inOggi = data === oggi;
    const vai = (iso) => ctx.naviga(iso === oggi ? 'oggi' : `oggi/${iso}`);
    return h('div', { class: 'md-pila' },
      h('div', { class: 'oggi-data' },
        h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': 'Giorno precedente', onClick: () => vai(aggiungiGiorni(data, -1)) }, icona('indietro')),
        h('div', { class: 'oggi-data__testo' },
          h('div', { class: 'oggi-data__titolo' }, formattaData(data, 'lungo').replace(/ \d{4}$/, '')),
          !inOggi && h('button', { class: 'md-btn md-btn--fantasma oggi-data__torna', type: 'button', onClick: () => vai(oggi) }, 'Torna a oggi')),
        h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': 'Giorno successivo', onClick: () => vai(aggiungiGiorni(data, 1)) }, icona('avanti'))),
      h('div', { class: 'md-riga md-riga--spazio' },
        segmentato({ etichetta: 'Tipo di giorno', valore: v.tipo, opzioni: [{ valore: 'OFF', etichetta: 'OFF' }, { valore: 'ON', etichetta: 'ON' }],
          onCambio: (t) => scriviDiario((d) => conScelta(d, data, { tipo: t })) }),
        h('button', { class: 'oggi-pizza', type: 'button', role: 'checkbox', 'aria-checked': String(v.pizza),
          onClick: () => scriviDiario((d) => {
            const ammessi = ctx.catalogo.menu.pizza.dolciAmmessi ?? [];
            const cambio = { pizza: !v.pizza };
            if (!v.pizza && v.scelte.dolce && !ammessi.includes(v.scelte.dolce)) cambio.dolce = ammessi[0] ?? null;
            return conScelta(d, data, cambio);
          }) },
        h('span', { class: 'md-spunta', 'aria-hidden': 'true' }, icona('spunta')), 'Stasera pizza')));
  }

  function riepilogo(v) {
    const t = v.totali.proiezione;
    const ob = v.obiettivi;
    const c = v.confronto;
    const mangiato = v.totali.mangiato;
    return h('section', { class: 'md-card oggi-riepilogo', 'aria-label': 'Riepilogo del giorno' },
      h('div', { class: 'oggi-riepilogo__kcal' },
        h('span', { class: 'oggi-riepilogo__numero md-num', style: `color:${COLORE_STATO[c.kcal]}` }, formattaNumero(arrotonda(t.kcal))),
        h('span', { class: 'md-secondario' }, ` / ${formattaNumero(ob.kcal[0])}–${formattaNumero(ob.kcal[1])} kcal · proiezione (${ETICHETTA_STATO[c.kcal]})`)),
      h('div', { class: 'md-pila oggi-riepilogo__barre' },
        barraMacro({ etichetta: 'Proteine', valore: arrotonda(t.proteine, 1), min: ob.proteine[0], max: ob.proteine[1], colore: COLORE_STATO[c.proteine] }),
        barraMacro({ etichetta: 'Carboidrati', valore: arrotonda(t.carboidrati, 1), max: ob.carboidrati, colore: COLORE_STATO[c.carboidrati] }),
        barraMacro({ etichetta: 'Grassi', valore: arrotonda(t.grassi, 1), max: ob.grassi, colore: COLORE_STATO[c.grassi] }),
        barraMacro({ etichetta: 'Fibre', valore: arrotonda(t.fibre, 1), min: ob.fibreMin, colore: COLORE_STATO[c.fibre] })),
      h('p', { class: 'md-secondario oggi-riepilogo__mangiato' },
        `Mangiato finora: ${formattaKcal(mangiato.kcal)} · P ${formattaMacro(arrotonda(mangiato.proteine, 1))} g`));
  }

  function righeVoci(pasto) {
    return h('ul', { class: 'oggi-voci' }, pasto.voci.map((voce) => {
      const a = ctx.catalogo.alimenti.get(voce.alimentoId);
      let quantita;
      if (voce.qb) quantita = 'q.b.';
      else {
        quantita = formattaQuantita(voce.grammi, { ml: !!a?.ml });
        if (a?.unita && !a.ml) {
          const n = arrotonda(voce.grammi / a.unita.grammi, 1);
          quantita += ` (≈ ${formattaMacro(n)} ${n === 1 ? a.unita.nome : a.unita.plurale})`;
        }
      }
      return h('li', { class: 'oggi-voce' },
        h('span', { class: 'oggi-voce__nome' }, voce.nome, voce.aggiuntaON && h('span', { class: 'md-badge md-badge--on oggi-voce__on' }, 'ON')),
        h('span', { class: 'oggi-voce__q md-num' }, quantita),
        h('span', { class: 'oggi-voce__kcal md-num' }, voce.qb ? '' : `${formattaNumero(arrotonda(voce.nutrienti.kcal))}`));
    }));
  }

  function schedaPasto(v, p) {
    const T = p.totali;
    const fissi = ctx.catalogo.piano.pastiFissi;
    const ora = fissi[p.slot]?.ora;
    const mangiato = p.stato === 'mangiato';
    const saltato = p.stato === 'saltato';
    const principale = p.slot === 'pranzo' || p.slot === 'cena';
    let scelta = null;
    if (principale && !v.pizza) {
      const opzioni = ctx.catalogo.menu.giorni.find((g) => g.giorno === v.giorno)?.[p.slot] ?? [];
      const corrente = v.scelte[p.slot];
      const lettere = 'AB';
      scelta = segmentato({
        etichetta: `Scelta del ${p.slot}`, valore: opzioni.includes(corrente) ? corrente : 'altra',
        opzioni: [...opzioni.map((id, i) => ({ valore: id, etichetta: lettere[i] ?? String(i + 1), tono: 'neutro' })), { valore: 'altra', etichetta: 'Altra…', tono: 'neutro' }],
        onCambio: (x) => {
          if (x === 'altra') { foglioRicetta(p.slot, v); disegna(); return; }
          scriviDiario((d) => conScelta(d, data, { [p.slot]: x }));
        },
      });
    }
    const nomeVisto = principale ? `${p.slot === 'pranzo' ? 'Pranzo' : 'Cena'} · ${p.nome}` : `${p.nome}${ora ? ` · ${ora}` : ''}`;
    return h('article', { class: `md-card oggi-pasto${mangiato ? ' oggi-pasto--mangiato' : ''}${saltato ? ' oggi-pasto--saltato' : ''}`, dataset: { slot: p.slot } },
      h('div', { class: 'oggi-pasto__testa' },
        h('h2', { class: 'oggi-pasto__titolo' }, nomeVisto),
        h('span', { class: 'oggi-pasto__kcal md-num' }, formattaKcal(T.kcal))),
      scelta,
      h('div', { class: 'oggi-pasto__macro md-secondario md-num' },
        `P ${formattaMacro(arrotonda(T.proteine, 1))} · C ${formattaMacro(arrotonda(T.carboidrati, 1))} · G ${formattaMacro(arrotonda(T.grassi, 1))}`,
        p.modificato && h('span', { class: 'oggi-modificato' }, '✎ modificato')),
      h('details', { class: 'oggi-dettaglio' }, h('summary', {}, `${p.voci.length} ${p.voci.length === 1 ? 'alimento' : 'alimenti'}`), righeVoci(p)),
      h('div', { class: 'oggi-azioni' },
        h('button', { class: `md-btn ${mangiato ? 'md-btn--primario' : 'md-btn--secondario'}`, type: 'button', 'aria-pressed': String(mangiato),
          onClick: () => scriviDiario((d) => conStatoPasto(d, data, p.slot, mangiato ? 'previsto' : 'mangiato')) },
        mangiato ? '✓ Mangiato' : 'Mangiato'),
        h('button', { class: `md-btn ${saltato ? 'md-btn--primario' : 'md-btn--secondario'}`, type: 'button', 'aria-pressed': String(saltato),
          onClick: () => scriviDiario((d) => conStatoPasto(d, data, p.slot, saltato ? 'previsto' : 'saltato')) },
        saltato ? 'Saltato' : 'Salta'),
        h('button', { class: 'md-btn md-btn--fantasma', type: 'button', onClick: () => foglioGrammi(p) }, icona('modifica'), 'Modifica grammi')));
  }

  function schedaDolce(v) {
    const dolci = ctx.catalogo.piano.dolci;
    const ammessi = v.pizza ? dolci.filter((d) => (ctx.catalogo.menu.pizza.dolciAmmessi ?? []).includes(d.id) || d.id === v.scelte.dolce) : dolci;
    const pasto = v.pasti.find((p) => p.slot === 'dolce');
    const selettore = h('select', { class: 'md-campo', 'aria-label': 'Dolce' },
      h('option', { value: '' }, 'Nessun dolce'),
      ammessi.map((d) => h('option', { value: d.id, selected: v.scelte.dolce === d.id }, d.nome)));
    selettore.addEventListener('change', () => scriviDiario((d) => conScelta(d, data, { dolce: selettore.value || null })));
    if (!pasto) {
      return h('article', { class: 'md-card oggi-pasto', dataset: { slot: 'dolce' } },
        h('div', { class: 'oggi-pasto__testa' }, h('h2', { class: 'oggi-pasto__titolo' }, 'Dolce')), selettore);
    }
    const scheda = schedaPasto(v, pasto);
    scheda.querySelector('.oggi-pasto__testa').after(selettore);
    return scheda;
  }

  function extraCard(v) {
    if (!v.extra.length) return null;
    return h('section', { class: 'md-card oggi-extra' },
      h('h2', { class: 'oggi-pasto__titolo' }, 'Extra mangiati'),
      h('ul', { class: 'oggi-voci' }, v.extra.map((e) => h('li', { class: 'oggi-voce' },
        h('span', { class: 'oggi-voce__nome' }, e.nome, ' ', h('span', { class: 'md-secondario' }, e.voci.map((x) => formattaQuantita(x.grammi, { ml: !!ctx.catalogo.alimenti.get(x.alimentoId)?.ml })).join(' + '))),
        h('span', { class: 'oggi-voce__kcal md-num' }, formattaKcal(e.totali.kcal)),
        h('button', { class: 'md-btn md-btn--fantasma md-btn--icona', type: 'button', 'aria-label': `Rimuovi ${e.nome}`,
          onClick: () => scriviDiario((d) => conExtra(d, data, (d[data]?.extra ?? []).filter((x) => x.id !== e.id))) }, icona('elimina'))))));
  }

  /* ---------- Disegno ---------- */
  function disegna() {
    const y = window.scrollY;
    let v;
    try {
      v = vistaGiorno(ctx.catalogo, leggiDiario(), data, { aggiustamentoKcal: aggiustamento() });
    } catch (e) {
      console.error(e);
      radice.replaceChildren(avviso('errore', `Non riesco a comporre la giornata: ${e.message}`));
      return;
    }
    const ordine = v.pasti.filter((p) => p.slot !== 'dolce');
    const figli = [intestazione(v), riepilogo(v)];
    for (const p of ordine) {
      figli.push(schedaPasto(v, p));
      if (p.slot === 'cena') figli.push(schedaDolce(v));
    }
    if (!ordine.some((p) => p.slot === 'cena')) figli.push(schedaDolce(v));
    figli.push(extraCard(v));
    if (v.suggerisciFrutta) {
      figli.push(h('div', { class: 'md-avviso md-avviso--info oggi-frutta' }, icona('info'),
        h('div', { class: 'oggi-frutta__testo' }, 'Pranzo e cena sotto 600 kcal: aggiungi 1 frutto (tabella E).'),
        h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: foglioFrutto }, icona('aggiungi'), 'Frutto')));
    }
    figli.push(h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: foglioExtra }, icona('aggiungi'), 'Aggiungi alimento extra'));
    radice.replaceChildren(...figli.filter(Boolean));
    window.scrollTo(0, y);
  }

  disegna();
  const annulla = ctx.store.ascolta('diario', () => { /* altre schermate scrivono mentre questa è nascosta */ });
  return () => annulla?.();
}
