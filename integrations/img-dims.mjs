// Nach dem Build: ergänzt bei allen <img src="/images/…"> ohne Größenangabe
// width und height aus der echten Bilddatei. Das verhindert, dass die Seite
// beim Laden springt (Google misst das als "CLS"). Keine Abhängigkeiten.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

function jpegSize(buf) {
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}
function pngSize(buf) {
  if (buf.toString('ascii', 1, 4) !== 'PNG') return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}
function sizeOf(file) {
  try {
    const buf = fs.readFileSync(file);
    if (buf[0] === 0xff && buf[1] === 0xd8) return jpegSize(buf);
    return pngSize(buf);
  } catch { return null; }
}
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (p.endsWith('.html')) out.push(p);
  }
  return out;
}

export default function imgDims() {
  return {
    name: 'img-dims',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const root = fileURLToPath(dir);

        // 1) Zu jedem JPG/PNG in /images eine WebP-Fassung erzeugen (ca. 30 % kleiner).
        //    Die Originale bleiben: ältere Browser (z. B. Safari 13) nehmen weiter das JPG.
        const webp = new Set();
        const imgRoot = path.join(root, 'images');
        const files = [];
        (function collect(d) {
          for (const e of fs.readdirSync(d, { withFileTypes: true })) {
            const p = path.join(d, e.name);
            if (e.isDirectory()) collect(p);
            else if (/\.(jpe?g|png)$/i.test(e.name)) files.push(p);
          }
        })(imgRoot);
        let saved = 0;
        await Promise.all(files.map(async (f) => {
          const out = f.replace(/\.(jpe?g|png)$/i, '.webp');
          try {
            await sharp(f).webp({ quality: 78 }).toFile(out);
            const a = fs.statSync(f).size, b = fs.statSync(out).size;
            if (b >= a) { fs.unlinkSync(out); return; }   // nur behalten, wenn wirklich kleiner
            saved += a - b;
            webp.add('/' + path.relative(root, f).split(path.sep).join('/'));
          } catch { /* Bild überspringen */ }
        }));
        console.log(`[img-dims] ${webp.size} WebP-Bilder erzeugt, ${(saved / 1048576).toFixed(1)} MB gespart`);

        const cache = new Map();
        let n = 0;
        for (const file of walk(root)) {
          const html = fs.readFileSync(file, 'utf8');
          const out = html.replace(/<img\b[^>]*>/g, (tag) => {
            const m = tag.match(/\ssrc="(\/images\/[^"]+)"/);
            if (!m || /\swidth=/.test(tag)) return tag;
            const src = decodeURI(m[1]);
            if (!cache.has(src)) cache.set(src, sizeOf(path.join(root, src)));
            const s = cache.get(src);
            if (!s) return tag;
            n++;
            return tag.replace(/^<img/, `<img width="${s.w}" height="${s.h}"`);
          }).replace(/<img\b[^>]*>/g, (tag) => {
            // 2) WebP anbieten, JPG als Rückfall
            const m = tag.match(/\ssrc="(\/images\/[^"]+\.(?:jpe?g|png))"/i);
            if (!m || !webp.has(decodeURI(m[1]))) return tag;
            const w = m[1].replace(/\.(jpe?g|png)$/i, '.webp');
            return `<picture><source srcset="${w}" type="image/webp">${tag}</picture>`;
          });
          if (out !== html) fs.writeFileSync(file, out);
        }
        console.log(`[img-dims] ${n} Bildern Breite und Höhe ergänzt`);
      },
    },
  };
}
