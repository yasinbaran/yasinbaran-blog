// "Bu cihaza kaydet": şehir sayfasını ve dosyalarını internetsiz açılacak şekilde saklar. Okur basmadan hiçbir şey kaydedilmez.
(async () => {
  const root = new URL('.', document.currentScript.src), box = document.getElementById('cevrimdisi');
  if (!box || !navigator.serviceWorker || !window.caches) return;
  const SAVED = 'gezi:', INFO = '/kayit.json', DAY = 864e5, path = location.pathname, store = SAVED + path;
  const title = document.createElement('strong'), text = document.createElement('p'), button = document.createElement('button'), state = document.createElement('p');
  title.tabIndex = -1;
  button.type = 'button';
  state.setAttribute('role', 'status');

  const record = async () => await caches.has(store) ? (await (await caches.open(store)).match(INFO))?.json() : undefined;

  async function save() {
    await navigator.serviceWorker.register(new URL('cevrimdisi.js', root));
    const get = async url => {
      const response = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(60000) });
      if (!response.ok) throw Error(url);
      return response;
    };
    const page = await get(path), html = new DOMParser().parseFromString(await page.clone().text(), 'text/html');
    // Adresler indirilen sayfadan okunur, böylece sayfa ve dosyaları aynı sürümden olur.
    const files = [...html.querySelectorAll('link[rel~=icon],link[rel=stylesheet],script[src],img[src],a[download]')].map(item => new URL(item.getAttribute('src') || item.getAttribute('href'), location.href).href);
    const wanted = [...new Set([...files, ...box.dataset.files.split(' ').map(file => new URL(file, root).href)])].filter(url => url.startsWith(location.origin + '/'));
    // Hepsi inmeden eski kayda dokunulmaz.
    const found = await Promise.all(wanted.map(async url => [url, await get(url)]));
    const bodies = await Promise.all([[location.origin + path, page], ...found].map(async ([url, response]) => [url, new Response(await response.blob(), { headers: { 'Content-Type': response.headers.get('Content-Type') || '' } })]));
    const cache = await caches.open(store);
    for (const [url, response] of bodies) await cache.put(url, response);
    const keep = new Set([...bodies.map(([url]) => url), location.origin + INFO]);
    for (const request of await cache.keys()) if (!keep.has(request.url)) await cache.delete(request);
    await cache.put(INFO, new Response(JSON.stringify({ at: Date.now(), lang: siteLang, name: document.querySelector('h1').textContent, title: t('İnternet yok'), text: t('Bu sayfa kayıtlı değil. Bu cihaza kaydettiklerin:') })));
    navigator.storage?.persist?.().catch(() => {});
  }
  async function wipe() {
    await caches.delete(store);
    if (!(await caches.keys()).some(name => name.startsWith(SAVED))) await (await navigator.serviceWorker.getRegistration(root))?.unregister();
  }

  async function draw(message = '') {
    const saved = await record().catch(() => undefined);
    title.textContent = t(saved ? 'Bu cihazda kayıtlı ✓' : 'İnternetsiz de açılsın');
    text.textContent = saved ?
      t('Son kayıt: {day}. İnternetin yokken bu sayfayı aç: duraklar, liste ve otelden çıkan rotan gelir. Safari uzun süre açmadığın sitelerin kaydını silebilir, yola çıkmadan önce bir kez daha aç.', { day: new Date(saved.at).toLocaleDateString(siteLocale, { day: 'numeric', month: 'long' }) }) :
      t('Yola çıkmadan önce kaydet: duraklar, liste ve otelden çıkan rotan internetsiz de açılır. Yaklaşık yarım MB iner. Harita görüntüsü internetsiz gelmez.');
    button.textContent = t(saved ? 'Kaydı sil' : 'Bu cihaza kaydet');
    button.className = saved ? 'link' : 'save-page';
    state.textContent = message;
    button.onclick = async () => {
      button.disabled = true;
      let message;
      if (!saved) state.textContent = t('Kaydediliyor…');
      try { await (saved ? wipe() : save()); message = t(saved ? 'Kayıt silindi.' : 'Kaydedildi.') }
      catch { if (!saved) await wipe().catch(() => {}); message = t('Kaydedilemedi. Bağlantını kontrol edip yeniden dene.') }
      button.disabled = false;
      await draw(message);
      title.focus({ preventScroll: true });
    };
    return saved;
  }
  const saved = await draw();
  box.append(title, text, button, state);
  // Kayıtlı sayfa internet varken açılınca günde bir kez tazelenir. Olmazsa eski kayıt kalır.
  if (saved && navigator.onLine && Date.now() - saved.at > DAY) save().then(() => draw()).catch(() => {});
})();
