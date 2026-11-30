// Impostazioni (SPEC §6.6): backup, profilo, tema, piano, alimenti miei, Claude, dati sul telefono e informazioni.
import { formattaNumero } from '../nucleo/numeri.js';
import { oggiISO } from '../nucleo/date.js';
import { nomeFileBackup, registraBackup, statoBackup, descriviUltimoBackup, riassuntoBackup, frasePerRiassunto } from '../nucleo/backup.js';
import { generaIcs, consegnaIcs } from '../progressi/promemoria-ics.js';
import { chiudiPerdita, ripristinaCopia, stimaSpazio } from '../nucleo/sicurezza.js';

export const titolo = 'Impostazioni';

/**
 * W1: campi da salvare per azzerare l'aggiustamento kcal. Registra nello storico la data dell'azzeramento
 * (stesso formato di "Applica": {data, codice, deltaKcal}), così `aggiustamentoAl` lascia invariati i giorni passati.
 * Senza storico precedente aggiunge una voce di base (data minima) col valore attuale, per non perdere il passato.
 */
export function campiAzzeraAggiustamento(imp, oggi) {
  const attuale = Number(imp?.aggiustamentoKcal) || 0;
  const storico = Array.isArray(imp?.storicoAggiustamenti) ? imp.storicoAggiustamenti : [];
  const base = !storico.length && attuale !== 0 ? [{ data: '0000-01-01', codice: 'precedente', deltaKcal: attuale }] : [];
  return { aggiustamentoKcal: 0, storicoAggiustamenti: [...base, ...storico, ...(attuale !== 0 ? [{ data: oggi, codice: 'azzera', deltaKcal: -attuale }] : [])] };
}

export const PROFILO_PREDEFINITO = { nome: '', altezzaCm: null, annoNascita: null, note: '' };
export const IMPOSTAZIONI_PREDEFINITE = {
  tema: 'auto', dataInizioPiano: null, aggiustamentoKcal: 0, storicoAggiustamenti: [],
  fontiAttivita: ['fitbit', 'google'], schemaClaude: 'claude', onboardingFatto: false,
};

/** Versione dell'app letta dal service worker (postMessage) oppure "sviluppo". */
async function leggiVersione() {
  try {
    if (!('serviceWorker' in navigator)) return 'sviluppo';
    const sw = navigator.serviceWorker.controller;
    if (!sw) return 'sviluppo';
    return await new Promise((risolvi) => {
      const canale = new MessageChannel();
      const timer = setTimeout(() => risolvi('sviluppo'), 1500);
      canale.port1.onmessage = (e) => { clearTimeout(timer); risolvi(e.data?.versione ?? 'sviluppo'); };
      sw.postMessage({ tipo: 'versione' }, [canale.port2]);
    });
  } catch {
    return 'sviluppo';
  }
}

function numeroOppure(testo) {
  const n = parseFloat(String(testo).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

const formattaByte = (n) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${formattaNumero(n / 1024, n < 10240 ? 1 : 0)} KB` : `${formattaNumero(n / 1048576, 1)} MB`);

export async function monta(contenitore, ctx) {
  ctx.caricaStile(new URL('./impostazioni.css', import.meta.url));
  const { h, toast, conferma, segmentato, avviso, rinfresca } = ctx.ui;
  const { store } = ctx;

  const leggiProfilo = () => ({ ...PROFILO_PREDEFINITO, ...store.leggi('profilo', {}) });
  const leggiImp = () => ({ ...IMPOSTAZIONI_PREDEFINITE, ...store.leggi('impostazioni', {}) });
  const salvaProfilo = (campi) => { try { store.scrivi('profilo', { ...leggiProfilo(), ...campi }); } catch (e) { toast(e.message, { tipo: 'errore' }); } };
  const salvaImp = (campi) => { try { store.scrivi('impostazioni', { ...leggiImp(), ...campi }); } catch (e) { toast(e.message, { tipo: 'errore' }); } };
  const ridisegna = () => rinfresca(contenitore, disegna);
  /** W20: stesso file .ics e stessa consegna della scheda in Progressi. */
  const aggiungiPromemoria = async () => {
    try {
      const esito = await consegnaIcs(generaIcs({ oggi: oggiISO() }));
      if (esito === 'condiviso') toast('Scegli "Calendario" per aggiungere i promemoria', { tipo: 'ok' });
      else if (esito === 'scaricato') toast('File scaricato: aprilo per aggiungerlo al Calendario', { tipo: 'ok' });
    } catch (e) { toast(`Non riesco a preparare i promemoria: ${e.message}`, { tipo: 'errore' }); }
  };

  const campo = (etichetta, controllo, nota) => {
    const id = 'imp-' + Math.random().toString(36).slice(2, 8);
    controllo.id = id;
    return h('div', { class: 'md-campo-gruppo' }, h('label', { for: id }, etichetta), controllo, nota && h('span', { class: 'md-secondario' }, nota));
  };

  const info = { versione: '…', spazio: null };
  const rif = {}; // elementi aggiornati sul posto quando arrivano i dati asincroni (senza ridisegnare mentre si scrive)
  let tocchiVersione = 0;

  function disegna() {
    const profilo = leggiProfilo();
    const imp = leggiImp();
    const stato = statoBackup(store, oggiISO());
    contenitore.replaceChildren();

    /* Dati spariti dal dispositivo (F22) */
    if (ctx.sicurezza?.perdita) {
      const copie = ctx.sicurezza.copie;
      contenitore.append(h('section', { class: 'md-card md-pila', 'aria-label': 'Dati cancellati' },
        avviso('attenzione', 'I dati sembrano cancellati da questo iPhone (succede se si svuotano i dati di Safari o si reinstalla l\'app). Importa l\'ultimo backup per recuperarli.'),
        copie?.length && h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: ripristinaDaCopia },
          `Ripristina la copia interna del ${copie[copie.length - 1].data}`),
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => { chiudiPerdita(store); ctx.sicurezza.perdita = false; ridisegna(); } }, 'Ho capito, nascondi'),
      ));
    }

    /* Backup (in cima: protegge mesi di dati) */
    const selettoreFile = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onChange: importaFile });
    contenitore.append(h('section', { class: 'md-card md-pila', 'aria-labelledby': 'imp-h-backup' },
      h('h2', { id: 'imp-h-backup' }, 'Backup'),
      h('p', { class: 'md-riga md-riga--spazio imp-ultimo' },
        h('span', {}, 'Ultimo backup'),
        h('strong', { class: stato.serve ? 'imp-ultimo--vecchio' : '' }, descriviUltimoBackup(stato))),
      stato.serve && avviso('attenzione', stato.giorni === null ? 'Non hai ancora fatto nessun backup.' : `Sono passati ${stato.giorni} giorni dall'ultimo backup.`),
      h('p', { class: 'md-secondario' }, 'I dati vivono solo su questo iPhone: se cancelli i dati di Safari o disinstalli l\'app, si perdono. Esporta il file e salvalo in iCloud Drive con "Salva su File".'),
      h('div', { class: 'md-riga imp-azioni' },
        h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: esportaBackup }, ctx.ui.icona('condividi'), 'Esporta'),
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => selettoreFile.click() }, 'Importa')),
      h('button', { class: 'md-btn md-btn--fantasma md-btn--blocco', type: 'button', onClick: copiaBackup }, 'Copia il backup negli appunti'),
      selettoreFile,
    ));

    /* Profilo */
    contenitore.append(h('section', { class: 'md-card md-pila', 'aria-labelledby': 'imp-h-profilo' },
      h('h2', { id: 'imp-h-profilo' }, 'Profilo'),
      h('p', { class: 'md-secondario' }, 'Tutti i campi sono facoltativi e restano solo su questo iPhone.'),
      campo('Nome', h('input', { class: 'md-campo', type: 'text', value: profilo.nome ?? '', autocomplete: 'off', onChange: (e) => salvaProfilo({ nome: e.target.value.trim() }) })),
      campo('Altezza (cm)', h('input', { class: 'md-campo', type: 'text', inputmode: 'decimal', value: profilo.altezzaCm ?? '', onChange: (e) => salvaProfilo({ altezzaCm: numeroOppure(e.target.value) }) })),
      campo('Anno di nascita', h('input', { class: 'md-campo', type: 'text', inputmode: 'numeric', value: profilo.annoNascita ?? '', onChange: (e) => salvaProfilo({ annoNascita: numeroOppure(e.target.value) }) })),
      campo('Note', h('textarea', { class: 'md-campo', onChange: (e) => salvaProfilo({ note: e.target.value }) }, profilo.note ?? '')),
    ));

    /* Aspetto */
    contenitore.append(h('section', { class: 'md-card md-pila', 'aria-labelledby': 'imp-h-aspetto' },
      h('h2', { id: 'imp-h-aspetto' }, 'Aspetto'),
      segmentato({
        etichetta: 'Tema', blocco: true, valore: imp.tema, onCambio: (v) => salvaImp({ tema: v }),
        opzioni: [{ valore: 'auto', etichetta: 'Automatico' }, { valore: 'chiaro', etichetta: 'Chiaro' }, { valore: 'scuro', etichetta: 'Scuro' }],
      }),
    ));

    /* Piano e attività */
    const testoAgg = h('span', { class: 'md-num' }, `${imp.aggiustamentoKcal > 0 ? '+' : ''}${formattaNumero(imp.aggiustamentoKcal)} kcal`);
    contenitore.append(h('section', { class: 'md-card md-pila', 'aria-labelledby': 'imp-h-piano' },
      h('h2', { id: 'imp-h-piano' }, 'Piano e attività'),
      campo('Data di inizio del piano', h('input', { class: 'md-campo', type: 'date', value: imp.dataInizioPiano ?? '', max: oggiISO(), onChange: (e) => salvaImp({ dataInizioPiano: e.target.value || null }) })),
      h('div', { class: 'md-riga md-riga--spazio' },
        h('div', {}, h('div', {}, 'Aggiustamento kcal attuale'), h('div', { class: 'md-secondario' }, testoAgg)),
        h('button', {
          class: 'md-btn md-btn--secondario', type: 'button', disabled: imp.aggiustamentoKcal === 0,
          onClick: () => {
            ctx.annullabile(['impostazioni'], () => salvaImp(campiAzzeraAggiustamento(leggiImp(), oggiISO())), 'Aggiustamento azzerato');
            ridisegna();
          },
        }, 'Azzera')),
      h('button', { class: 'md-btn md-btn--secondario md-btn--blocco imp-calendario', type: 'button', onClick: aggiungiPromemoria }, 'Aggiungi promemoria al Calendario'),
      campo('Fonti attività (separate da virgole)', h('input', {
        class: 'md-campo', type: 'text', autocapitalize: 'none', value: (imp.fontiAttivita ?? []).join(', '),
        onChange: (e) => salvaImp({ fontiAttivita: e.target.value.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) }),
      })),
    ));

    /* I miei alimenti (F11) */
    const sezioneAlimenti = h('section', { class: 'md-card md-pila', 'aria-labelledby': 'imp-h-alimenti' });
    contenitore.append(sezioneAlimenti);
    import('./alimenti.js').then((m) => m.disegnaAlimenti(sezioneAlimenti, ctx, ridisegna))
      .catch((e) => { console.error(e); sezioneAlimenti.replaceChildren(avviso('errore', `Gli alimenti miei non si aprono: ${e.message}`)); });

    /* Claude */
    contenitore.append(h('section', { class: 'md-card md-pila', 'aria-labelledby': 'imp-h-claude' },
      h('h2', { id: 'imp-h-claude' }, 'Apertura di Claude'),
      segmentato({
        etichetta: 'Apertura di Claude', blocco: true, valore: imp.schemaClaude, onCambio: (v) => salvaImp({ schemaClaude: v }),
        opzioni: [{ valore: 'claude', etichetta: 'App Claude' }, { valore: 'https', etichetta: 'Sito web' }],
      }),
      h('p', { class: 'md-secondario' }, 'Con "App Claude" il pulsante ✦ apre l\'app installata; se non si apre, scegli "Sito web".'),
    ));

    /* Dati sul telefono (F22) */
    rif.quota = h('p', { class: 'md-secondario', hidden: true });
    contenitore.append(h('section', { class: 'md-card md-pila', 'aria-labelledby': 'imp-h-spazio' },
      h('h2', { id: 'imp-h-spazio' }, 'Dati su questo iPhone'),
      h('div', { class: 'md-riga md-riga--spazio' }, h('span', {}, 'Spazio usato dai tuoi dati'), h('span', { class: 'md-num' }, formattaByte(store.byteUsati()))),
      rif.quota,
      h('button', { class: 'md-btn md-btn--pericolo', type: 'button', onClick: cancellaTutto }, 'Cancella tutti i dati'),
    ));

    /* Informazioni, registro errori, aggiornamento */
    const righeErrori = ctx.registroErrori?.elenco() ?? [];
    const versione = h('span', { class: 'md-num' }, info.versione);
    rif.versione = versione;
    contenitore.append(h('section', { class: 'md-card md-pila', 'aria-labelledby': 'imp-h-info' },
      h('h2', { id: 'imp-h-info' }, 'Informazioni'),
      h('button', {
        class: 'md-riga md-riga--spazio imp-versione', type: 'button',
        onClick: () => {
          tocchiVersione += 1;
          if (tocchiVersione >= 7) {
            tocchiVersione = 0;
            salvaImp({ sviluppo: !imp.sviluppo });
            toast(imp.sviluppo ? 'Modalità sviluppo disattivata' : 'Modalità sviluppo attivata', { tipo: 'ok' });
            ridisegna();
          }
        },
      }, h('span', {}, 'Versione dell\'app'), versione),
      h('div', { class: 'md-riga md-riga--spazio' },
        h('span', {}, 'Registro errori'), h('span', { class: 'md-num' }, String(righeErrori.length))),
      h('div', { class: 'md-riga imp-azioni' },
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: copiaRegistro }, 'Copia registro'),
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', disabled: !righeErrori.length, onClick: () => { ctx.registroErrori.svuota(); ridisegna(); } }, 'Svuota')),
      h('p', { class: 'md-secondario' }, 'Se qualcosa non funziona, copia il registro e incollalo a Claude.'),
      h('button', { class: 'md-btn md-btn--secondario md-btn--blocco', type: 'button', onClick: forzaAggiornamento }, 'Forza aggiornamento'),
      h('p', { class: 'md-secondario' }, 'Scarica di nuovo l\'app dal sito senza toccare i tuoi dati.'),
    ));

    /* Componenti: solo in modalità sviluppo */
    if (imp.sviluppo) {
      const dettagli = h('details', { class: 'md-card md-impostazioni__componenti' }, h('summary', {}, 'Componenti (riferimento per chi sviluppa)'));
      let disegnati = false;
      dettagli.addEventListener('toggle', async () => {
        if (!dettagli.open || disegnati) return;
        disegnati = true;
        try { (await import('./componenti.js')).vetrina(dettagli, ctx); } catch (e) { dettagli.append(avviso('errore', e.message)); }
      });
      contenitore.append(dettagli);
    }
  }

  async function ripristinaDaCopia() {
    const copie = ctx.sicurezza?.copie;
    const c = copie?.[copie.length - 1];
    if (!c) return;
    const ok = await conferma(`Ripristinare la copia interna del ${c.data}? Sostituirà diario e misure attuali.`, { ok: 'Ripristina', pericolo: true });
    if (!ok) return;
    const esito = ripristinaCopia(store, copie);
    chiudiPerdita(store);
    ctx.sicurezza.perdita = false;
    toast(`Copia ripristinata: ${esito.giorniDiario} giornate, ${esito.misure} misure`, { tipo: 'ok' });
    ridisegna();
  }

  async function testoBackup() {
    return JSON.stringify(store.esporta(), null, 2);
  }

  async function esportaBackup() {
    try {
      const nome = nomeFileBackup(oggiISO());
      const file = new File([await testoBackup()], nome, { type: 'application/json' });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: nome });
          registraBackup(store);
          toast('Backup pronto', { tipo: 'ok' });
          ridisegna();
          return;
        } catch (e) { if (e?.name === 'AbortError') return; /* altrimenti ripiego sul download */ }
      }
      const url = URL.createObjectURL(file);
      const a = h('a', { href: url, download: nome });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      registraBackup(store);
      toast('Backup scaricato', { tipo: 'ok' });
      ridisegna();
    } catch (e) {
      toast(`Esportazione non riuscita: ${e.message}`, { tipo: 'errore' });
    }
  }

  async function copiaBackup() {
    try {
      await navigator.clipboard.writeText(await testoBackup());
      registraBackup(store);
      toast('Backup copiato: incollalo in Note o in un messaggio a te stesso', { tipo: 'ok' });
      ridisegna();
    } catch (e) {
      toast(`Non riesco a copiare: ${e.message}`, { tipo: 'errore' });
    }
  }

  async function copiaRegistro() {
    const testo = ctx.registroErrori.testo(`Mazzini Diet ${info.versione}`);
    try { await navigator.clipboard.writeText(testo); toast('Registro copiato', { tipo: 'ok' }); } catch { toast('Non riesco a copiare il registro', { tipo: 'errore' }); }
  }

  async function forzaAggiornamento() {
    if (!(await conferma('Scarico di nuovo l\'app dal sito. I tuoi dati non vengono toccati. Continuare?', { ok: 'Aggiorna' }))) return;
    try {
      const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
      for (const r of regs) await r.unregister();
      for (const n of (await caches?.keys?.()) ?? []) if (n.startsWith('md-')) await caches.delete(n);
    } catch (e) { console.error(e); }
    location.reload();
  }

  async function importaFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    let backup;
    try {
      backup = JSON.parse(await file.text());
    } catch {
      toast('Il file non è un JSON valido', { tipo: 'errore' });
      return;
    }
    let esame;
    try {
      esame = store.esamina(backup);
    } catch (err) {
      toast(err.message, { tipo: 'errore' });
      return;
    }
    const chiavi = Object.keys(esame.validi);
    if (!chiavi.length) {
      toast(esame.scartate.length
        ? `Il backup contiene dati non validi in: ${esame.scartate.map((s) => s.chiave).join(', ')}. Non è stato modificato nulla`
        : 'Il backup non contiene nessuna sezione di dati da importare', { tipo: 'errore' });
      return;
    }
    const contiene = frasePerRiassunto(riassuntoBackup(esame.validi));
    const ignorate = esame.scartate.length ? ` Ignorate perché non valide: ${esame.scartate.map((s) => s.chiave).join(', ')}.` : '';
    const ripulite = esame.ripuliti ? ` ${esame.ripuliti === 1 ? 'Una voce con valori non validi (negativi o non numerici) verrà scartata' : `${esame.ripuliti} voci con valori non validi (negativi o non numerici) verranno scartate`}.` : '';
    const ok = await conferma(`Importare il backup? Contiene ${contiene}. Sostituirà i dati attuali di: ${chiavi.join(', ')}.${ignorate}${ripulite}`, { ok: 'Importa', pericolo: true });
    if (!ok) return;
    try {
      const esito = store.importa(backup);
      if (ctx.sicurezza?.perdita) { chiudiPerdita(store); ctx.sicurezza.perdita = false; }
      toast(`Backup importato (${esito.chiavi.length} sezioni)`, { tipo: 'ok' });
      ridisegna();
    } catch (err) {
      toast(err.message, { tipo: 'errore' });
    }
  }

  async function cancellaTutto() {
    if (!(await conferma('Cancellare TUTTI i dati di questo iPhone (diario, misure, spesa, ricette e alimenti tuoi, impostazioni)? Non si può annullare.', { ok: 'Continua', pericolo: true }))) return;
    if (!(await conferma('Sei sicuro? Se non hai un backup, i dati andranno persi per sempre.', { ok: 'Cancella tutto', pericolo: true }))) return;
    for (const k of store.chiaviDati()) store.rimuovi(k);
    try { await ctx.sicurezza?.deposito?.set('copie', []); } catch { /* facoltativo */ }
    toast('Dati cancellati', { tipo: 'ok' });
    ridisegna();
  }

  disegna();
  leggiVersione().then((v) => { info.versione = v; if (rif.versione) rif.versione.textContent = v; });
  stimaSpazio(store).then((sp) => {
    info.spazio = sp;
    if (!rif.quota || !sp.quota) return;
    const pct = Math.max(0.01, (sp.datiByte / sp.quota) * 100);
    rif.quota.textContent = `Circa ${formattaNumero(pct, pct < 1 ? 2 : 1)}% dello spazio concesso al sito: ne hai in abbondanza.`;
    rif.quota.hidden = false;
  });
}
