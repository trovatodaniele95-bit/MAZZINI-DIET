// Tappa 8 — pagina di radice (reindirizzamento a app/) e precache.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { leggiTesto } from './aiuti.js';

test('index.html di radice reindirizza a ./app/ conservando il frammento', () => {
  const html = leggiTesto('index.html');
  assert.match(html, /http-equiv="refresh" content="0; url=\.\/app\/"/);
  assert.match(html, /location\.replace\('\.\/app\/' \+ location\.hash\)/);
});

test('ogni file elencato nel precache di app/sw.js esiste', () => {
  const sw = leggiTesto('app/sw.js');
  const elenco = JSON.parse(sw.split('const ELENCO = ')[1].split(';')[0].replace(/'/g, '"').replace(/,\s*\]/, ']'));
  for (const u of elenco) assert.ok(existsSync(new URL(`../../app/${u === './' ? 'index.html' : u.slice(2)}`, import.meta.url)), u);
});

test('V13: la pagina di radice dichiara un\'icona, così il browser non chiede /favicon.ico (404)', { todo: 'V13' }, () => {
  assert.match(leggiTesto('index.html'), /<link rel="icon"[^>]+href="app\/icone\/icona-192\.png"/);
});
