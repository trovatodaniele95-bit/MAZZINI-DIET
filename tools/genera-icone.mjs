// Genera le icone PNG dell'app in app/icone/ (nessuna dipendenza: PNG scritto a mano con node:zlib).
// Uso: node tools/genera-icone.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const SFONDO = [0x0a, 0x0e, 0x14];
const CIANO = [0x22, 0xd3, 0xee];
const LIME = [0xa3, 0xe6, 0x35];

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function blocco(tipo, dati) {
  const lung = Buffer.alloc(4);
  lung.writeUInt32BE(dati.length);
  const corpo = Buffer.concat([Buffer.from(tipo, 'ascii'), dati]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([lung, corpo, crc]);
}

/** Codifica un'immagine RGB (Uint8Array w*h*3) come PNG. */
export function codificaPNG(w, h, rgb) {
  const righe = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    righe[y * (w * 3 + 1)] = 0;
    Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(righe, y * (w * 3 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // profondità
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    blocco('IHDR', ihdr),
    blocco('IDAT', deflateSync(righe, { level: 9 })),
    blocco('IEND', Buffer.alloc(0)),
  ]);
}

function distSegmento(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Monogramma "M" geometrico ciano con un piccolo arco lime. `scala` < 1 lascia più margine (maschera). */
function disegna(dim, scala) {
  const S = 3; // supercampionamento S×S
  const rgb = new Uint8Array(dim * dim * 3);
  const M = [[0.26, 0.7], [0.26, 0.3], [0.5, 0.56], [0.74, 0.3], [0.74, 0.7]];
  const spessore = 0.085;
  const sp = (p) => [0.5 + (p[0] - 0.5) * scala, 0.5 + (p[1] - 0.5) * scala];
  const punti = M.map(sp);
  const larg = spessore * scala;
  const arcoR = 0.355 * scala, arcoL = 0.022 * scala, centro = 0.5;
  for (let y = 0; y < dim; y++) {
    for (let x = 0; x < dim; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const px = (x + (sx + 0.5) / S) / dim;
          const py = (y + (sy + 0.5) / S) / dim;
          let colore = SFONDO;
          const d = Math.min(...punti.slice(1).map((p, i) => distSegmento(px, py, punti[i][0], punti[i][1], p[0], p[1])));
          if (d <= larg / 2) colore = CIANO;
          else {
            const rr = Math.hypot(px - centro, py - centro);
            let ang = (Math.atan2(py - centro, px - centro) * 180) / Math.PI; // 0° = destra, 90° = basso
            if (ang < 0) ang += 360;
            if (Math.abs(rr - arcoR) <= arcoL && ang >= 25 && ang <= 85) colore = LIME;
          }
          r += colore[0]; g += colore[1]; b += colore[2];
        }
      }
      const i = (y * dim + x) * 3;
      rgb[i] = Math.round(r / (S * S));
      rgb[i + 1] = Math.round(g / (S * S));
      rgb[i + 2] = Math.round(b / (S * S));
    }
  }
  return rgb;
}

const ICONE = [
  ['icona-180.png', 180, 0.92],
  ['icona-192.png', 192, 0.92],
  ['icona-512.png', 512, 0.92],
  ['icona-maskable-512.png', 512, 0.66], // contenuto nella zona sicura (80 % centrale)
];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cartella = new URL('../app/icone/', import.meta.url);
  mkdirSync(cartella, { recursive: true });
  for (const [nome, dim, scala] of ICONE) {
    writeFileSync(new URL(nome, cartella), codificaPNG(dim, dim, disegna(dim, scala)));
    console.log(`scritta app/icone/${nome} (${dim}×${dim})`);
  }
}
