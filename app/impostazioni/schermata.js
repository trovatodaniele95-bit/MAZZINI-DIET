// Impostazioni (SPEC §6.6): profilo, tema, piano, attività, Claude, backup, versione e vetrina dei componenti.
import { CHIAVI } from '../nucleo/store.js';
import { formattaNumero } from '../nucleo/numeri.js';
import { oggiISO } from '../nucleo/date.js';

export const titolo = 'Impostazioni';

const SEZIONI_ELENCO = ['persone', 'dispensa', 'salute-log']; // le altre sezioni del backup sono oggetti
export const PROFILO_PREDEFINITO = { nome: 'Daniele', altezzaCm: null, annoNascita: null, note: '' };
export const IMPOSTAZIONI_PREDEFINITE = {
  tema: 'auto', dataInizioPiano: null, aggiustamentoKcal: 0, storicoAggiustamenti: [],
  fontiAttivita: ['fitbit', 'google'], schemaClaude: 'claude',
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

export async function monta(contenitore, ctx) {
  ctx.caricaStile(new URL('./impostazioni.css', import.meta.url));
  const { h, toast, conferma, segmentato, avviso } = ctx.ui;
  const { store } = ctx;

  const leggiProfilo = () => ({ ...PROFILO_PREDEFINITO, ...store.leggi('profilo', {}) });
  const leggiImp = () => ({ ...IMPOSTAZIONI_PREDEFINITE, ...store.leggi('impostazioni', {}) });
  const salvaProfilo = (campi) => { try { store.scrivi('profilo', { ...leggiProfilo(), ...campi }); } catch (e) { toast(e.message, { tipo: 'errore' }); } };
  const salvaImp = (campi) => { try { store.scrivi('impostazioni', { ...leggiImp(), ...campi }); } catch (e) { toast(e.message, { tipo: 'errore' }); } };

  const campo = (etichetta, controllo, nota) => {
    const id = 'imp-' + Math.random().toString(36).slice(2, 8);
    controllo.id = id;
    return h('div', { class: 'md-campo-gruppo' }, h('label', { for: id }, etichetta), controllo, nota && h('span', { class: 'md-secondario' }, nota));
  };

  function disegna() {
    const profilo = leggiProfilo();
    const imp = leggiImp();
    contenitore.replaceChildren();

    /* Profilo */
    contenitore.append(h('section', { class: 'md-card md-pila' },
      h('h2', {}, 'Profilo'),
      h('p', { class: 'md-secondario' }, 'Tutti i campi sono facoltativi e restano solo su questo iPhone.'),
      campo('Nome', h('input', { class: 'md-campo', type: 'text', value: profilo.nome ?? '', autocomplete: 'off', onChange: (e) => salvaProfilo({ nome: e.target.value.trim() }) })),
      campo('Altezza (cm)', h('input', { class: 'md-campo', type: 'text', inputmode: 'decimal', value: profilo.altezzaCm ?? '', onChange: (e) => salvaProfilo({ altezzaCm: numeroOppure(e.target.value) }) })),
      campo('Anno di nascita', h('input', { class: 'md-campo', type: 'text', inputmode: 'numeric', value: profilo.annoNascita ?? '', onChange: (e) => salvaProfilo({ annoNascita: numeroOppure(e.target.value) }) })),
      campo('Note', h('textarea', { class: 'md-campo', onChange: (e) => salvaProfilo({ note: e.target.value }) }, profilo.note ?? '')),
    ));

    /* Aspetto */
    contenitore.append(h('section', { class: 'md-card md-pila' },
      h('h2', {}, 'Aspetto'),
      segmentato({
        etichetta: 'Tema', blocco: true, valore: imp.tema, onCambio: (v) => salvaImp({ tema: v }),
        opzioni: [{ valore: 'auto', etichetta: 'Automatico' }, { valore: 'chiaro', etichetta: 'Chiaro' }, { valore: 'scuro', etichetta: 'Scuro' }],
      }),
    ));

    /* Piano e attività */
    const testoAgg = h('span', { class: 'md-num' }, `${imp.aggiustamentoKcal > 0 ? '+' : ''}${formattaNumero(imp.aggiustamentoKcal)} kcal`);
    contenitore.append(h('section', { class: 'md-card md-pila' },
      h('h2', {}, 'Piano e attività'),
      campo('Data di inizio del piano', h('input', { class: 'md-campo', type: 'date', value: imp.dataInizioPiano ?? '', max: oggiISO(), onChange: (e) => salvaImp({ dataInizioPiano: e.target.value || null }) })),
      h('div', { class: 'md-riga md-riga--spazio' },
        h('div', {}, h('div', {}, 'Aggiustamento kcal attuale'), h('div', { class: 'md-secondario' }, testoAgg)),
        h('button', {
          class: 'md-btn md-btn--secondario', type: 'button', disabled: imp.aggiustamentoKcal === 0,
          onClick: () => { salvaImp({ aggiustamentoKcal: 0 }); toast('Aggiustamento azzerato', { tipo: 'ok' }); disegna(); },
        }, 'Azzera')),
      campo('Fonti attività (separate da virgole)', h('input', {
        class: 'md-campo', type: 'text', autocapitalize: 'none', value: (imp.fontiAttivita ?? []).join(', '),
        onChange: (e) => salvaImp({ fontiAttivita: e.target.value.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) }),
      })),
    ));

    /* Claude */
    contenitore.append(h('section', { class: 'md-card md-pila' },
      h('h2', {}, 'Apertura di Claude'),
      segmentato({
        etichetta: 'Apertura di Claude', blocco: true, valore: imp.schemaClaude, onCambio: (v) => salvaImp({ schemaClaude: v }),
        opzioni: [{ valore: 'claude', etichetta: 'App Claude' }, { valore: 'https', etichetta: 'Sito web' }],
      }),
      h('p', { class: 'md-secondario' }, 'Con "App Claude" il pulsante ✦ apre l\'app installata; se non si apre, scegli "Sito web".'),
    ));

    /* Backup */
    const selettoreFile = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onChange: importaFile });
    contenitore.append(h('section', { class: 'md-card md-pila' },
      h('h2', {}, 'Backup'),
      h('p', { class: 'md-secondario' }, 'I dati vivono solo su questo iPhone. Esporta un backup ogni tanto: se cancelli i dati di Safari o disinstalli l\'app, si perdono.'),
      h('div', { class: 'md-riga' },
        h('button', { class: 'md-btn md-btn--primario', type: 'button', onClick: esportaBackup }, ctx.ui.icona('condividi'), 'Esporta'),
        h('button', { class: 'md-btn md-btn--secondario', type: 'button', onClick: () => selettoreFile.click() }, 'Importa')),
      selettoreFile,
      h('button', { class: 'md-btn md-btn--pericolo', type: 'button', onClick: cancellaTutto }, 'Cancella tutti i dati'),
    ));

    /* Versione e componenti */
    const versione = h('span', { class: 'md-num' }, '…');
    leggiVersione().then((v) => { versione.textContent = v; });
    contenitore.append(h('section', { class: 'md-card md-pila' },
      h('h2', {}, 'Informazioni'),
      h('div', { class: 'md-riga md-riga--spazio' }, h('span', {}, 'Versione dell\'app'), versione),
    ));
    const dettagli = h('details', { class: 'md-card md-impostazioni__componenti' }, h('summary', {}, 'Componenti (riferimento per chi sviluppa)'));
    let disegnati = false;
    dettagli.addEventListener('toggle', async () => {
      if (!dettagli.open || disegnati) return;
      disegnati = true;
      try { (await import('./componenti.js')).vetrina(dettagli, ctx); } catch (e) { dettagli.append(avviso('errore', e.message)); }
    });
    contenitore.append(dettagli);
  }

  async function esportaBackup() {
    try {
      const backup = store.esporta();
      const nome = `mazzini-diet-backup-${oggiISO()}.json`;
      const testo = JSON.stringify(backup, null, 2);
      const file = new File([testo], nome, { type: 'application/json' });
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: nome }); toast('Backup pronto', { tipo: 'ok' }); return; }
        catch (e) { if (e?.name === 'AbortError') return; /* altrimenti ripiego sul download */ }
      }
      const url = URL.createObjectURL(file);
      const a = h('a', { href: url, download: nome });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast('Backup scaricato', { tipo: 'ok' });
    } catch (e) {
      toast(`Esportazione non riuscita: ${e.message}`, { tipo: 'errore' });
    }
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
    if (backup?.formato !== 'mazzini-diet-backup' || backup?.versione !== 1) {
      toast('Il file non è un backup di Mazzini Diet', { tipo: 'errore' });
      return;
    }
    const dati = backup.dati && typeof backup.dati === 'object' && !Array.isArray(backup.dati) ? backup.dati : {};
    const chiavi = CHIAVI.filter((k) => Object.hasOwn(dati, k));
    if (!chiavi.length) {
      toast('Il backup non contiene nessuna sezione di dati da importare', { tipo: 'errore' });
      return;
    }
    const nonValide = chiavi.filter((k) => !(SEZIONI_ELENCO.includes(k) ? Array.isArray(dati[k]) : dati[k] && typeof dati[k] === 'object' && !Array.isArray(dati[k])));
    if (nonValide.length) {
      toast(`Il backup contiene dati non validi in: ${nonValide.join(', ')}. Non è stato modificato nulla`, { tipo: 'errore' });
      return;
    }
    const ok = await conferma(`Importare il backup? Sostituirà i dati attuali di: ${chiavi.join(', ') || 'nessuna chiave'}.`, { ok: 'Importa', pericolo: true });
    if (!ok) return;
    try {
      const esito = store.importa(backup);
      toast(`Backup importato (${esito.chiavi.length} sezioni)`, { tipo: 'ok' });
      disegna();
    } catch (err) {
      toast(err.message, { tipo: 'errore' });
    }
  }

  async function cancellaTutto() {
    if (!(await conferma('Cancellare TUTTI i dati di questo iPhone (diario, misure, spesa, ricette tue, impostazioni)? Non si può annullare.', { ok: 'Continua', pericolo: true }))) return;
    if (!(await conferma('Sei sicuro? Se non hai un backup, i dati andranno persi per sempre.', { ok: 'Cancella tutto', pericolo: true }))) return;
    for (const k of CHIAVI) store.rimuovi(k);
    toast('Dati cancellati', { tipo: 'ok' });
    disegna();
  }

  disegna();
}
