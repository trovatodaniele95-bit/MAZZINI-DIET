# DECISIONI prese dal coordinatore

1. **Repository**: uso il repository già collegato alla sessione `trovatodaniele95-bit/MAZZINI-DIET` (pubblico) invece di crearne uno nuovo `dieta-daniele`: l'accesso GitHub della sessione è limitato a questo repository e creare repository fuori ambito non è consentito.
2. **Branch**: branch di integrazione `claude/peaceful-albattani-21wg97`; ogni tappa lavora su un branch/worktree proprio e viene unita lì solo con test `node --test` verdi; poi il coordinatore porta lo stesso stato su `main`.
3. **Pubblicazione**: GitHub Pages dal branch `main` (repo già pubblico, nessun account o chiave aggiuntiva). Privacy: il repository contiene solo codice e dati generici (alimenti, ricette, piano); profilo, misure e diario restano sul dispositivo (localStorage/IndexedDB).
4. **Dati personali**: nel repository niente peso, altezza, massa magra, informazioni mediche. Il nome "Daniele" compare solo come etichetta predefinita della persona principale, modificabile.
