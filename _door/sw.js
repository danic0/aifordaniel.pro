/* opens the encrypted files of this folder for a browser that already has the key */
const ID = '/*ID*/', BASE = new URL('./', self.location).pathname; let man = null, at = 0;
const key = () => new Promise((ok, no) => { const o = indexedDB.open('door_' + ID, 1); o.onupgradeneeded = () => o.result.createObjectStore('k'); o.onerror = () => no(o.error); o.onsuccess = () => { const q = o.result.transaction('k').objectStore('k').get('k'); q.onsuccess = () => { o.result.close(); ok(q.result); }; q.onerror = () => no(q.error); }; });
async function open_(u, k, opt) {
  const r = await fetch(u, opt); if (!r.ok) throw new Error(r.status); const d = new Uint8Array(await r.arrayBuffer());
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.subarray(0, 12) }, await crypto.subtle.importKey('raw', k, 'AES-GCM', false, ['decrypt']), d.subarray(12));
}
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(BASE)) return;
  let p = decodeURIComponent(u.pathname.slice(BASE.length)); if (p === 'sw.js' || p === 'm.bin' || p.startsWith('d/')) return;
  if (!p || p.endsWith('/')) p += 'index.html';
  e.respondWith((async () => {
    const nav = e.request.mode === 'navigate';
    try {
      const k = await key(); if (!k) return fetch(e.request);
      if (!man || (nav && Date.now() - at > 5000)) { man = JSON.parse(new TextDecoder().decode(await open_(BASE + 'm.bin', k, { cache: 'no-cache' }))); at = Date.now(); }
      const f = man[p]; if (!f) return new Response('', { status: 404 });
      return new Response(await open_(BASE + 'd/' + f[0], k), { headers: { 'Content-Type': f[1], 'Cache-Control': 'no-store' } });
    } catch (x) { man = null; return nav ? fetch(e.request) : new Response('', { status: 502 }); }
  })());
});
