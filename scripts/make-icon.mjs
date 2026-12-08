// Draws the placeholder app icon: a white chef's hat on an orange (#ea580c)
// rounded square, 1024x1024, and writes it as app-icon.png.
// No dependencies: shapes are rasterised with 4x4 supersampling and the PNG
// is encoded with node:zlib. Then run `npm run tauri icon app-icon.png`.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const SIZE = 1024;
const SS = 4; // supersamples per axis
const ORANGE = [0xea, 0x58, 0x0c];
const WHITE = [0xff, 0xff, 0xff];

function inRoundRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r;
}
function inCircle(x, y, cx, cy, r) {
  return (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r;
}
// The hat: three puffs, a crown that joins them, and a separate band.
function inHat(x, y) {
  if (inCircle(x, y, 512, 400, 165)) return true;
  if (inCircle(x, y, 345, 470, 130)) return true;
  if (inCircle(x, y, 679, 470, 130)) return true;
  if (inRoundRect(x, y, 370, 450, 654, 680, 20)) return true;
  if (inRoundRect(x, y, 350, 712, 674, 800, 28)) return true;
  return false;
}

const rows = [];
for (let py = 0; py < SIZE; py++) {
  const row = Buffer.alloc(1 + SIZE * 4);
  row[0] = 0; // filter: none
  for (let px = 0; px < SIZE; px++) {
    let bg = 0;
    let hat = 0;
    for (let sy = 0; sy < SS; sy++) {
      for (let sx = 0; sx < SS; sx++) {
        const x = px + (sx + 0.5) / SS;
        const y = py + (sy + 0.5) / SS;
        if (inRoundRect(x, y, 0, 0, SIZE, SIZE, 224)) {
          bg++;
          if (inHat(x, y)) hat++;
        }
      }
    }
    const n = SS * SS;
    const a = bg / n;
    const h = bg ? hat / bg : 0;
    const o = 1 + px * 4;
    for (let c = 0; c < 3; c++) row[o + c] = Math.round(ORANGE[c] * (1 - h) + WHITE[c] * h);
    row[o + 3] = Math.round(a * 255);
  }
  rows.push(row);
}

function crc32(buf) {
  let c;
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = (crc ^ buf[i]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);
const out = process.argv[2] || 'app-icon.png';
writeFileSync(out, png);
console.log('Wrote ' + out + ' (' + png.length + ' bytes)');
