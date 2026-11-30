// Rifà i PNG delle icone in app/icone/ dalla sorgente app/icone/diet.svg (1024×1024), con Playwright.
// Uso: node tools/genera-icone.mjs
// Le icone sono opache (niente trasparenza, richiesto da iOS). Il glifo sta già dentro il cerchio centrale
// dell'80% (distanza massima dal centro ≈ 330 px su 1024, limite 410 px), quindi vale anche per "maskable".
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const cartella = fileURLToPath(new URL('../app/icone/', import.meta.url));
const svg = readFileSync(cartella + 'diet.svg', 'utf8');

const FILE = { 'icona-180.png': 180, 'icona-192.png': 192, 'icona-512.png': 512, 'icona-maskable-512.png': 512 };

const browser = await chromium.launch();
try {
  for (const [nome, dim] of Object.entries(FILE)) {
    const page = await browser.newPage({ viewport: { width: dim, height: dim }, deviceScaleFactor: 1 });
    const img = svg.replace('width="1024" height="1024"', `width="${dim}" height="${dim}"`);
    await page.setContent(`<!doctype html><body style="margin:0;background:#050505"><div id="i" style="width:${dim}px;height:${dim}px;display:block">${img}</div></body>`);
    writeFileSync(cartella + nome, await page.locator('#i').screenshot({ type: 'png', omitBackground: false }));
    await page.close();
    console.log('scritto', nome, `${dim}×${dim}`);
  }
} finally {
  await browser.close();
}
