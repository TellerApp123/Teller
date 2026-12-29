// Service Worker: ein kleines Programm, das der Browser im Hintergrund zwischen App und Internet
// setzt. Es legt Kopien der App-Dateien ab, damit Teller auch ohne Internet startet.
// Mahlzeiten stehen NICHT hier, sondern in localStorage (siehe js/store.js).
//
// Regel: Mit Internet immer die neueste Datei, ohne Internet die gespeicherte Kopie.
// Deshalb muss man bei Änderungen an der App hier nichts hochzählen.

const CACHE = 'teller-app';
const LIBRARY = 'vendor/barcode-detector-3.2.6/';
const SLOW_MS = 4000; // antwortet das Internet so lange nicht, nehmen wir die Kopie

// Neue Dateien der App hier ergänzen, sonst fehlen sie beim Start ohne Internet.
const APP_FILES = [
  './',
  'manifest.webmanifest',
  'css/style.css',
  'js/app.js',
  'js/backup.js',
  'js/crypto.js',
  'js/extra-foods.js',
  'js/foods.js',
  'js/nutrition.js',
  'js/off.js',
  'js/portions.js',
  'js/render.js',
  'js/scanner.js',
  'js/sharpen.js',
  'js/sheets.js',
  'js/store.js',
  'js/units.js',
  'js/util.js',
  'icons/icon.svg',
  LIBRARY + 'ponyfill.js',
  LIBRARY + 'zxing-exported.js',
  LIBRARY + 'zxing_reader.wasm',
  'vendor/outfit-v15/outfit-latin.woff2',
  'vendor/outfit-v15/outfit-latin-ext.woff2',
  'vendor/inter-v21/inter-latin.woff2',
  'vendor/inter-v21/inter-latin-ext.woff2',
  'daten/bls-4.0.json',
];

// Beim ersten Besuch: alle App-Dateien ablegen.
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Nacheinander statt alle auf einmal: schont schwache Verbindungen und den Testserver.
    // Fehlt eine Datei, bricht das hier ab, und der Browser versucht es beim nächsten Besuch neu.
    for (const file of APP_FILES) await cache.add(new Request(file, { cache: 'reload' }));
    await self.skipWaiting(); // neue Version sofort benutzen
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await caches.delete('teller-schriften'); // Rest aus der Zeit, als die Schriften von Google kamen
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.href.startsWith(self.registration.scope)) {
    // Bibliotheken, Schriften und Lebensmittel-Daten ändern sich nie (die Versionsnummer steht im Namen).
    const neverChanges = /\/(vendor|daten)\//.test(url.pathname);
    event.respondWith(neverChanges ? copyFirst(request) : internetFirst(event));
  }
  // Alles andere, z. B. Open Food Facts, geht unverändert ins Internet.
});

/** Kopie benutzen; gibt es keine, laden und ablegen. */
async function copyFirst(request) {
  const cache = await caches.open(CACHE);
  const copy = await cache.match(request);
  if (copy) return copy;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

/** Aus dem Internet laden und die Kopie auffrischen; klappt das nicht, die Kopie benutzen. */
async function internetFirst(event) {
  const { request } = event;
  const cache = await caches.open(CACHE);

  // 'no-cache' heißt: beim Server nachfragen, ob es eine neuere Datei gibt.
  const download = fetch(request.url, { cache: 'no-cache' }).then(async (response) => {
    if (response.ok) await cache.put(request.url, response.clone());
    return response;
  });
  event.waitUntil(download.catch(() => {})); // auch nach dem Zeitlimit fertig ablegen

  const tooSlow = new Promise((resolve) => setTimeout(resolve, SLOW_MS));
  try {
    const response = await Promise.race([download, tooSlow]);
    if (response) return response;
  } catch {
    // offline → weiter mit der Kopie
  }
  // Die Startseite auch dann finden, wenn hinter der Adresse z. B. "?neu=1" steht.
  const copy = await cache.match(request.url, { ignoreSearch: request.mode === 'navigate' });
  return copy || download;
}
