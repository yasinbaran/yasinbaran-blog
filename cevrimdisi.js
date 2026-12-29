// Yalnızca okurun kaydettiği sayfaları internetsiz açar. Kaydı kaydet.js yapar, "Kaydı sil" bunu da kaldırır.
// Harita görüntüleri kaydedilmez: OpenStreetMap kuralları toplu indirmeye ve çevrimdışı kullanıma izin vermiyor.
const SAVED = 'gezi:', PATIENCE = 4000, REST = 30000;
let slow = 0;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const { request } = event, url = new URL(request.url);
  if (request.method === 'GET' && url.origin === location.origin) event.respondWith(answer(request, url));
});

async function answer(request, url) {
  const page = request.mode === 'navigate';
  const saved = await caches.match(page ? url.pathname : request.url, { ignoreSearch: page, ignoreVary: true });
  if (!saved) return page ? fetch(request).catch(offline) : fetch(request);
  // Sürümü adresinde yazan dosya değişmez. Bağlantı az önce takıldıysa yeniden beklenmez.
  if (!page && url.searchParams.has('v') || Date.now() < slow) return saved;
  const online = fetch(request);
  online.catch(() => {});
  try {
    const found = await Promise.race([online, new Promise(done => setTimeout(done, PATIENCE))]);
    if (!found) slow = Date.now() + REST;
    else if (found.status < 500) return found;
  } catch {}
  return saved;
}

// Kaydedilmemiş bir sayfa internetsiz istenirse kayıtlı olanların listesi çıkar.
async function offline() {
  const rows = [];
  for (const name of await caches.keys()) {
    if (!name.startsWith(SAVED)) continue;
    const info = await (await caches.open(name)).match('/kayit.json');
    if (info) rows.push({ path: name.slice(SAVED.length), ...await info.json() });
  }
  if (!rows.length) return Response.error();
  rows.sort((a, b) => b.at - a.at);
  const safe = text => String(text).replace(/[&<>"]/g, letter => '&#' + letter.charCodeAt() + ';');
  return new Response('<!doctype html><html lang="' + safe(rows[0].lang) + '"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + safe(rows[0].title) +
    '</title><style>:root{color-scheme:light dark}body{font:18px/1.6 system-ui;max-width:34rem;margin:15vh auto;padding:0 24px}h1{font:32px/1.2 Georgia,serif}</style><main><h1>' + safe(rows[0].title) + '</h1><p>' + safe(rows[0].text) +
    '</p><ul>' + rows.map(row => '<li><a href="' + safe(row.path) + '">' + safe(row.name) + '</a></li>').join('') + '</ul></main></html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
