// Nach dem Build: ergänzt bei allen <img src="/images/…"> ohne Größenangabe
// width und height aus der echten Bilddatei. Das verhindert, dass die Seite
// beim Laden springt (Google misst das als "CLS"). Keine Abhängigkeiten.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
      'astro:build:done': ({ dir }) => {
        const root = fileURLToPath(dir);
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
          });
          if (out !== html) fs.writeFileSync(file, out);
        }
        console.log(`[img-dims] ${n} Bildern Breite und Höhe ergänzt`);
      },
    },
  };
}
