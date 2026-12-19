import { defineConfig } from 'astro/config';
import imgDims from './integrations/img-dims.mjs';

// https://astro.build/config
export default defineConfig({
  // Basis-URL der Seite – wird für kanonische Links, Open Graph und die
  // Sitemap gebraucht. OHNE diese Angabe bricht der Build mit "Invalid URL" ab.
  site: 'https://www.lilac-bergamot.com',

  // Statische Ausgabe (wird als Dateien nach dist/ gebaut und zu Bunny geladen)
  output: 'static',

  // ergänzt nach dem Build width/height an allen Bildern (gegen Layout-Springen)
  integrations: [imgDims()],

  // Alte Adressen der früheren Website -> neue Seiten (Google kennt sie noch).
  // Erzeugt kleine Weiterleitungsseiten. NICHT zusätzlich in Bunny eintragen.
  redirects: {
    '/blumenstraeusse-berlin': '/angebot/straeusse/',
    '/blumenabonoments-fur-geschaftskunden': '/abo/',
    '/portfolio-florale-gestaltungen': '/impressionen/',
    '/floristik-angebot/floristik-galerien-berlin': '/angebot/galerien/',
    '/floristik-angebot/floristik-gastronomie-berlin': '/angebot/gastronomie/',
    '/floristik-angebot/blumen-fuer-praxen': '/angebot/praxen/',
    '/floristik-angebot/blumen-fuer-salons': '/angebot/salons/',
    '/floristik-angebot/blumen-kanzleien-berlin': '/angebot/kanzleien/',
    '/event-floristik-berlin/floristik-szenografie': '/events/szenografie/',
    '/event-floristik-berlin/hochzeit-floristik-berlin': '/events/hochzeiten/',
    '/event-floristik-berlin/floristik-markenpraesentation-berlin': '/events/markenpraesentation/',
    '/event-floristik-berlin/blumen-private-feiern-berlin': '/events/private-anlaesse/',
    '/event-floristik-berlin/blumen-firmenevents-berlin': '/events/firmenevents/',
    '/floristik-angebot/editorial-floristik': '/angebot/editorials/',
    '/floristik-angebot': '/angebot/',
    '/event-floristik-berlin': '/events/',
  },


  // Die Seiten-URLs enden auf "/" (z. B. /abo/, /angebot/salons/).
  // 'always' hält das konsistent und vermeidet doppelte URLs / Redirect-Probleme.
  trailingSlash: 'always',

  build: {
    // erzeugt /abo/index.html statt /abo.html – passt zu trailingSlash 'always'
    format: 'directory',
  },
});
