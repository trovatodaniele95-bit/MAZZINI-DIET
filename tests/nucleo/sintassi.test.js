// Ogni file JavaScript di app/ deve almeno essere sintatticamente valido (i moduli con DOM non si importano nei test di Node,
// quindi un errore di sintassi in ui.js o in una schermata altrimenti emergerebbe solo nel browser).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = fileURLToPath(new URL('../../app/', import.meta.url));

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? files(p) : p.endsWith('.js') ? [p] : [];
  });
}

test('tutti i file .js di app/ passano node --check (come moduli)', () => {
  for (const f of files(APP)) {
    // I file in app/ sono moduli ES, tranne i classici (service worker, script del tema): --check li analizza come moduli per estensione di pacchetto.
    const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
    assert.equal(r.status, 0, `${path.relative(APP, f)}: ${r.stderr}`);
  }
});
