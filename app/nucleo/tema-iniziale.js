// Applica subito il tema scelto, prima del disegno, per evitare lampi (se lo spazio dati non è leggibile, resta automatico).
// File a parte (non inline) perché la politica di sicurezza dell'app non ammette script nella pagina.
try {
  var t = (JSON.parse(localStorage.getItem('md1:impostazioni') || '{}') || {}).tema;
  if (t === 'chiaro' || t === 'scuro') document.documentElement.dataset.tema = t;
} catch (e) { /* tema automatico */ }
