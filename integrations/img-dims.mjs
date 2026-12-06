// Bildoptimierung nach dem Build (läuft automatisch, auch in der Cloud):
// 1. Zu jedem Foto in /images eine WebP-Fassung (ca. 30-40 % kleiner).
// 2. Kleinere Breiten (600 / 900 px) für Handys, als WebP und JPG.
// 3. width/height an jedem Bild, damit die Seite beim Laden nicht springt.
// 4. <picture> mit WebP-Quelle; ältere Browser (z. B. Safari 13) nehmen das JPG.
// Die Originale in public/images bleiben unverändert.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const WIDTHS = [600, 900];
// Handy: so breit wie der Bildschirm; Desktop: immer die volle Fassung (keine Unschärfe)
const SIZES = '(max-width: 760px) 100vw, 1200px';

function walk(dir, test, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, test, out); else if (test(e.name)) out.push(p);
  }
  return out;
}

export default function imgDims() {
  return {
    name: 'img-dims',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const root = fileURLToPath(dir);
        const rel = (f) => '/' + path.relative(root, f).split(path.sep).join('/');
        const info = new Map(); // "/images/x.jpg" -> { w, h, webp, variants: [{w, jpg, webp}] }

        const files = walk(path.join(root, 'images'), (n) => /\.(jpe?g|png)$/i.test(n));
        let before = 0, after = 0;
        await Promise.all(files.map(async (f) => {
          try {
            const meta = await sharp(f).metadata();
            const w = meta.width, h = meta.height;
            const base = f.replace(/\.(jpe?g|png)$/i, '');
            const isJpg = /\.jpe?g$/i.test(f);
            const entry = { w, h, webp: null, variants: [] };
            const size = fs.statSync(f).size;
            const webpFile = base + '.webp';
            await sharp(f).webp({ quality: 78 }).toFile(webpFile);
            if (fs.statSync(webpFile).size < size) entry.webp = rel(webpFile); else fs.unlinkSync(webpFile);
            before += size; after += entry.webp ? fs.statSync(webpFile).size : size;
            for (const vw of WIDTHS) {
              if (w < vw * 1.25) continue;
              const v = { w: vw, jpg: null, webp: null };
              const vWebp = `${base}-${vw}w.webp`;
              await sharp(f).resize({ width: vw }).webp({ quality: 78 }).toFile(vWebp);
              v.webp = rel(vWebp);
              if (isJpg) {
                const vJpg = `${base}-${vw}w.jpg`;
                await sharp(f).resize({ width: vw }).jpeg({ quality: 80, progressive: true, mozjpeg: true }).toFile(vJpg);
                v.jpg = rel(vJpg);
              }
              entry.variants.push(v);
            }
            info.set(rel(f), entry);
          } catch { /* Bild überspringen */ }
        }));
        console.log(`[img-dims] ${info.size} Bilder optimiert, Originalgröße ${(before / 1048576).toFixed(1)} MB -> WebP ${(after / 1048576).toFixed(1)} MB, plus Handy-Größen`);

        let n = 0;
        for (const file of walk(root, (nm) => nm.endsWith('.html'))) {
          const html = fs.readFileSync(file, 'utf8');
          const out = html.replace(/<img\b[^>]*>/g, (tag) => {
            const m = tag.match(/\ssrc="(\/images\/[^"]+)"/);
            if (!m) return tag;
            const e = info.get(decodeURI(m[1]));
            if (!e) return tag;
            n++;
            let t = tag;
            if (!/\swidth=/.test(t)) t = t.replace(/^<img/, `<img width="${e.w}" height="${e.h}"`);
            if (/\ssrcset=/.test(t)) return t;
            const jpgSet = e.variants.filter((v) => v.jpg).map((v) => `${v.jpg} ${v.w}w`);
            if (jpgSet.length) t = t.replace(/^<img/, `<img srcset="${[...jpgSet, `${m[1]} ${e.w}w`].join(', ')}" sizes="${SIZES}"`);
            if (!e.webp) return t;
            const webpSet = [...e.variants.map((v) => `${v.webp} ${v.w}w`), `${e.webp} ${e.w}w`].join(', ');
            return `<picture><source type="image/webp" srcset="${webpSet}" sizes="${SIZES}">${t}</picture>`;
          });
          if (out !== html) fs.writeFileSync(file, out);
        }
        console.log(`[img-dims] ${n} Bilder mit Größen, WebP und Handy-Fassungen versehen`);
      },
    },
  };
}
