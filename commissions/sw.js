// Keeps the commissions app on the device. Built by tools/make_sw.py, which fills in
// the version and the SHA-256 of every file. A file is stored only if it matches its
// hash, so a half-published release can never be mixed with an older one.
const VERSION = '1.10.1+30-adcda48a';
const FILES = {
 "assets/AssetManifest.bin": "dacb9e8a6327b507ce89a325c9fd66a43deff9238f116ef25f490798e97e2edc",
 "assets/AssetManifest.bin.json": "f384fe5ff50d25a1f81708e0435f6be759533ca2ba52d572c1213882333ce8ac",
 "assets/FontManifest.json": "9759d9922f1d85e1ce6598fc6a9e1d3a120e4a248fcef38614c1ae12b6a51384",
 "assets/assets/fonts/NotoSansHebrew-Medium.ttf": "d13aada423b8c5671b7357793cdd6a6877d86308fb8d170192deca349cac4ccb",
 "assets/assets/fonts/NotoSansHebrew-Regular.ttf": "7ef36a2c3593758cdb622e1bdef4f84523e92fbc3ccc667438dd80ff54c2de88",
 "assets/assets/fonts/NotoSansHebrew-SemiBold.ttf": "9abe8cafd04882a1733438a853b6933268f56680dc45eee1497ebb95b5f38216",
 "assets/assets/images/accessory_battery.jpg": "ec5e1184fd0e19416e0d967af74fe55607da8cdb5f1c7d69bfd3d9b0b7365940",
 "assets/assets/images/add_badge.jpg": "285e2fba8ef721f2efd1860e6712b1bc8e92e5c713628b36c7ea85184b9630b8",
 "assets/assets/images/demo_home.jpg": "0cb7cc9f113341e1e4588a40d31d886c037acabd7dd6cd54858993a66095fea4",
 "assets/assets/images/movinglife_logo.png": "33c5ecd81a257910e2894d0435071f4d4199276cce5e0e577d9e49b7c27c36ee",
 "assets/assets/images/scooter_classic.jpg": "6c880093b86f317bfcfe3ee453cc4edd98810a69830a7b40c4609f604504ced9",
 "assets/assets/images/scooter_sport.jpg": "5bf73714c871ef7df0b87d778bad3aa5f318e5004e19c2671526c18fe401546b",
 "assets/fonts/MaterialIcons-Regular.otf": "d9bad7f2677571a9c5586bb96a9fd3769a1c7742771f0165f3f9d088df89c1e1",
 "assets/packages/cupertino_icons/assets/CupertinoIcons.ttf": "c8a90cdc2a3d97ecca6c68867d8b85f592a1c3a8d514165dbc7187ab65fbb9f1",
 "assets/shaders/ink_sparkle.frag": "2dca5ab93d4ec29e963f996f3916320ba60825e9537dfb149a68008c7a16b026",
 "assets/shaders/stretch_effect.frag": "ab412f07a5b9b50b67a885b24dbe16929738ae28630407d6490c924caf0a3220",
 "canvaskit/canvaskit.js": "7361b744487f98262f77ac507006b3eae37830430048ab7811a626b79f34a52c",
 "canvaskit/canvaskit.wasm": "6bdfaa51c76845c02ea90153d44f56f99da51de44a7ee0ea15ccaeb33ed8f476",
 "canvaskit/chromium/canvaskit.js": "d2aceb0e24ead163ab289a165ca0e26a36fa26d7118f5a295b8854d59d892896",
 "canvaskit/chromium/canvaskit.wasm": "c2fc2864763540922c71d464e983bebf97b3a5312fd01c6a8988969747d13314",
 "drift_worker.js": "f0a9b87085f732fd7b6ee7eb34d3858c556f05d221eb1febfc443649cd365752",
 "favicon.png": "9ee406fb6926e1fb6adcf824d4d701ef828e1ebb6673d0f75272b18aea34dae2",
 "flutter_bootstrap.js": "40ade040e2f0b20f6ac3b155db4e3e89e5c6d582bfe47ebf3866cd7cafdb903d",
 "index.html": "2c52c8711f76762c91de498360858139f5a5cabcf7574650a4ad8f38f572b531",
 "main.dart.js": "af10e71763e5391f96e9f8b71d9ad8a1f448db0d5a9a76dc9e7671bef57ea9df",
 "manifest.json": "3306e0b370f2a704f87a2d77fcf7c70846788400fda7e26bc4c7e18d43e1ca14",
 "sqlite3.wasm": "922a76b182b6af69b030c8e2fdd3283ecc8e827248b20e4b1f3f3db170b52117"
};
const PREFIX = 'commissions-';
const CACHE = PREFIX + VERSION;
const BASE = new URL('./', self.location).pathname;
// Chrome uses the small engine, Safari and Firefox the full one.
const chrome = /Chrome\//.test(self.navigator.userAgent);
const wanted = (p) => p.startsWith('canvaskit/chromium/') ? chrome : p.startsWith('canvaskit/') ? !chrome : true;

const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function fetchChecked(path) {
  const response = await fetch(BASE + path, { cache: 'no-cache' });
  if (!response.ok) throw new Error(path + ' ' + response.status);
  const body = await response.arrayBuffer();
  if (hex(await crypto.subtle.digest('SHA-256', body)) !== FILES[path]) throw new Error('not published yet: ' + path);
  return new Response(body, { headers: { 'Content-Type': response.headers.get('Content-Type') || 'application/octet-stream' } });
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Unchanged files are taken from the previous version instead of the network.
    const old = (await caches.keys()).filter((k) => k.startsWith(PREFIX) && k !== CACHE);
    for (const path of Object.keys(FILES).filter(wanted)) {
      if (await cache.match(BASE + path)) continue;
      let hit = null;
      for (const key of old) {
        const found = await (await caches.open(key)).match(BASE + path);
        if (!found) continue;
        const body = await found.clone().arrayBuffer();
        if (hex(await crypto.subtle.digest('SHA-256', body)) === FILES[path]) { hit = found; break; }
      }
      await cache.put(BASE + path, hit || await fetchChecked(path));
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;
  let path = decodeURIComponent(url.pathname.slice(BASE.length));
  if (path === '' || event.request.mode === 'navigate') path = 'index.html';
  if (!(path in FILES)) return;
  event.respondWith((async () => {
    const hit = await (await caches.open(CACHE)).match(BASE + path);
    return hit || fetch(event.request);
  })());
});
