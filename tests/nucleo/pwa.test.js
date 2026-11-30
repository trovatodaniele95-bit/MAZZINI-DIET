import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RADICE = fileURLToPath(new URL('../../', import.meta.url));
const APP = RADICE + 'app/';

function dimensioniPNG(percorso) {
  const b = readFileSync(percorso);
  assert.deepEqual([...b.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'firma PNG');
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

test('manifest: campi di SPEC §7.5 e icone con le dimensioni esatte', () => {
  const m = JSON.parse(readFileSync(APP + 'manifest.webmanifest', 'utf8'));
  assert.equal(m.name, 'Mazzini Diet');
  assert.equal(m.short_name, 'Mazzini');
  assert.equal(m.lang, 'it');
  assert.equal(m.start_url, './#/oggi');
  assert.equal(m.scope, './');
  assert.equal(m.display, 'standalone');
  assert.equal(m.background_color, '#F4F6FA'); // A1: avvio chiaro come il tema chiaro
  assert.equal(m.theme_color, '#0A0E14');
  assert.equal(m.icons.length, 3);
  assert.equal(m.icons[2].purpose, 'maskable');
  for (const i of m.icons) {
    const [w, h] = i.sizes.split('x').map(Number);
    assert.deepEqual(dimensioniPNG(APP + i.src), { w, h }, i.src);
  }
  assert.deepEqual(dimensioniPNG(APP + 'icone/icona-180.png'), { w: 180, h: 180 });
});

test('app/index.html: meta PWA e fogli di stile', () => {
  const html = readFileSync(APP + 'index.html', 'utf8');
  for (const s of ['lang="it"', 'viewport-fit=cover', 'apple-mobile-web-app-capable', 'content="Mazzini"',
    'icone/icona-180.png', 'manifest.webmanifest', 'stile/token.css', 'stile/base.css', 'stile/componenti.css', 'nucleo/main.js']) {
    assert.ok(html.includes(s), s);
  }
  // A1: barra di stato "default" (il bianco di black-translucent sparisce sull'intestazione chiara) e theme-color per tema.
  assert.ok(html.includes('apple-mobile-web-app-status-bar-style" content="default"'));
  assert.ok(!html.includes('black-translucent'));
  assert.match(html, /name="theme-color" content="#F4F6FA" media="\(prefers-color-scheme: light\)"/);
  assert.match(html, /name="theme-color" content="#0A0E14" media="\(prefers-color-scheme: dark\)"/);
  assert.ok(existsSync(RADICE + '.nojekyll'));
  assert.ok(readFileSync(RADICE + 'index.html', 'utf8').includes('./app/'));
});

test('precache: --check esce con 0 e ogni file di ELENCO esiste', () => {
  const r = spawnSync(process.execPath, [RADICE + 'tools/genera-precache.mjs', '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const sw = readFileSync(APP + 'sw.js', 'utf8');
  const blocco = /const ELENCO = \[([\s\S]*?)\];/.exec(sw)[1];
  const voci = [...blocco.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(voci.length > 10);
  assert.equal(voci[0], './');
  for (const v of voci) assert.ok(existsSync(APP + v.replace(/^\.\//, '')), v);
  assert.ok(!voci.includes('./sw.js'));
  assert.match(sw, /const VERSIONE = 'v-[0-9a-f]{10}';/);
});
