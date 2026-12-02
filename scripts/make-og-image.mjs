/* Builds assets/og-cover.png, the 1200x630 social share card. A placeholder until a real
   product render exists. Run: node scripts/make-og-image.mjs */
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOGO = path.join(root, 'assets', 'repack-logo.png');
const OUT = path.join(root, 'assets', 'og-cover.png');

const W = 1200, H = 630;
const BG = [0xf8, 0xf6, 0xf1];     // --bg
const ACCENT = [0xa5, 0x4e, 0x30]; // --accent

const crcTable = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function paeth(a, b, c) {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/* Decodes an 8-bit non-interlaced RGB/RGBA PNG to flat RGBA. */
function decodePng(file) {
  const buf = fs.readFileSync(file);
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a png: ' + file);
  let off = 8, ihdr = null;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      ihdr = {
        width: data.readUInt32BE(0), height: data.readUInt32BE(4),
        depth: data[8], colour: data[9], interlace: data[12],
      };
    }
    if (type === 'IDAT') idat.push(Buffer.from(data));
    if (type === 'IEND') break;
    off += 12 + len;
  }
  if (!ihdr) throw new Error('no IHDR');
  if (ihdr.depth !== 8 || ihdr.interlace !== 0 || (ihdr.colour !== 6 && ihdr.colour !== 2)) {
    throw new Error(`unsupported png (depth ${ihdr.depth}, colour ${ihdr.colour}, interlace ${ihdr.interlace})`);
  }

  const bpp = ihdr.colour === 6 ? 4 : 3;
  const stride = ihdr.width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const out = Buffer.alloc(ihdr.height * stride);

  for (let y = 0; y < ihdr.height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[y * stride + x - bpp] : 0;
      const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? out[(y - 1) * stride + x - bpp] : 0;
      let v = line[x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) v += paeth(a, b, c);
      out[y * stride + x] = v & 0xff;
    }
  }

  if (bpp === 4) return { width: ihdr.width, height: ihdr.height, data: out };
  const rgba = Buffer.alloc(ihdr.width * ihdr.height * 4, 0xff);
  for (let i = 0, j = 0; i < out.length; i += 3, j += 4) {
    rgba[j] = out[i]; rgba[j + 1] = out[i + 1]; rgba[j + 2] = out[i + 2];
  }
  return { width: ihdr.width, height: ihdr.height, data: rgba };
}

function encodePng(width, height, rgb) {
  const stride = width * 3;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: None
    rgb.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit truecolour, no alpha
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const canvas = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i++) canvas.set(BG, i * 3);

function fillRect(x0, y0, w, h, colour) {
  for (let y = y0; y < y0 + h; y++) {
    if (y < 0 || y >= H) continue;
    for (let x = x0; x < x0 + w; x++) {
      if (x < 0 || x >= W) continue;
      canvas.set(colour, (y * W + x) * 3);
    }
  }
}

/* Bilinear downscale of the source, alpha-composited over whatever is there. */
function drawImage(img, dx, dy, dw, dh) {
  for (let y = 0; y < dh; y++) {
    const sy = (y + 0.5) * (img.height / dh) - 0.5;
    const y0 = Math.max(0, Math.floor(sy)), y1 = Math.min(img.height - 1, y0 + 1);
    const fy = Math.min(1, Math.max(0, sy - y0));
    for (let x = 0; x < dw; x++) {
      const sx = (x + 0.5) * (img.width / dw) - 0.5;
      const x0 = Math.max(0, Math.floor(sx)), x1 = Math.min(img.width - 1, x0 + 1);
      const fx = Math.min(1, Math.max(0, sx - x0));

      const px = [];
      for (let ch = 0; ch < 4; ch++) {
        const p00 = img.data[(y0 * img.width + x0) * 4 + ch];
        const p10 = img.data[(y0 * img.width + x1) * 4 + ch];
        const p01 = img.data[(y1 * img.width + x0) * 4 + ch];
        const p11 = img.data[(y1 * img.width + x1) * 4 + ch];
        px[ch] = (p00 * (1 - fx) + p10 * fx) * (1 - fy) + (p01 * (1 - fx) + p11 * fx) * fy;
      }

      const tx = dx + x, ty = dy + y;
      if (tx < 0 || tx >= W || ty < 0 || ty >= H) continue;
      const a = px[3] / 255, o = (ty * W + tx) * 3;
      for (let ch = 0; ch < 3; ch++) {
        canvas[o + ch] = Math.round(px[ch] * a + canvas[o + ch] * (1 - a));
      }
    }
  }
}

// Past ~560px the 480px source logo visibly softens.
const logo = decodePng(LOGO);
const logoW = 560, logoH = Math.round((logo.height / logo.width) * logoW);
const GAP = 36, RULE_H = 4;
const blockTop = Math.round((H - (logoH + GAP + RULE_H)) / 2);

drawImage(logo, Math.round((W - logoW) / 2), blockTop, logoW, logoH);
fillRect(Math.round(W / 2) - 60, blockTop + logoH + GAP, 120, RULE_H, ACCENT);
fillRect(0, H - 10, W, 10, ACCENT); // footer band

fs.writeFileSync(OUT, encodePng(W, H, canvas));
console.log(`og image: ${OUT} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
