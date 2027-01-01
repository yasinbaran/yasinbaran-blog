// Keşifler uygulamasının rehber paketini üretir: node uygulama/rehber.mjs <site klasörü>
// Her blog yayınında çalışır. Paket sitenin uygulama/ klasörüne yazılır; uygulama surum.json dosyasına bakıp
// yalnızca değişen dosyaları indirir. ek/ klasöründekiler (çalışma saatleri, anlatım ve harita listeleri) uygulama deposundan kopyalanır.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const world = require('world-countries');
const tzlookup = require('tz-lookup');
const site = process.argv[2];
if (!site) throw Error('Site klasörünü yaz');
const out = path.join(site, 'uygulama'), extra = name => JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'ek', name + '.json'), 'utf8'));
if (path.resolve(out) === import.meta.dirname) throw Error('Kaynak klasöre değil, üretilmiş siteye yazılır');
/** Uygulama tanımadığı biçimi almaz. Dosyaların yapısı eski uygulamayı bozacak biçimde değişirse artır. */
const FORMAT = 1;
/** İçerik özeti (cyrb53), uygulamadaki src/lib/rehber.ts ile aynı olmalı. */
export function digest(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
const files = new Map(), put = (name, value) => files.set(name, JSON.stringify(value));
const read = file => (fs.existsSync(path.join(site, file)) ? JSON.parse(fs.readFileSync(path.join(site, file), 'utf8')) : null);
const text = html => html.replace(/<[^>]+>/g, '').replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
const safe = url => (/^https?:\/\//.test(url ?? '') ? url : undefined);

/** Sayfanın çevrilen parçaları, her dilde aynı sırada. */
function parts(html) {
  const list = html.match(/<ol class="city-stops">([\s\S]*?)<\/ol>(?:<p>([\s\S]*?)<\/p>)?/);
  return [text(html.match(/<\/h1><p>([\s\S]*?)<\/p>/)?.[1] ?? ''), text(list?.[2] ?? ''), ...[...(list?.[1] ?? '').matchAll(/<\/h3><p>([\s\S]*?)<\/p>/g)].map(item => text(item[1]))];
}

// Zengin şehir sayfaları yalnızca HTML olarak duruyor.
const pages = new Map();
for (const file of fs.readdirSync(path.join(site, 'sehir'))) {
  if (!file.endsWith('.html')) continue;
  const html = fs.readFileSync(path.join(site, 'sehir', file), 'utf8');
  const id = html.match(/id="guide" data-code="([^"]+)" data-city="([^"]+)"/);
  if (!id) continue;
  const list = html.match(/<ol class="city-stops">([\s\S]*?)<\/ol>(?:<p>([\s\S]*?)<\/p>)?/);
  const stops = {};
  for (const [, item] of (list?.[1] ?? '').matchAll(/<li>([\s\S]*?)<\/li>/g)) {
    const name = text(item.match(/<h3>([\s\S]*?)<\/h3>/)[1]);
    stops[name] = { t: text(item.match(/<\/h3><p>([\s\S]*?)<\/p>/)?.[1] ?? '') };
    const link = safe(text(item.match(/href="([^"]+)"[^>]*>Resmi site/)?.[1] ?? ''));
    if (link) stops[name].url = link;
  }
  const figure = html.match(/<figure><img src="\.\.\/([^"]+)"[\s\S]*?<\/figure>/);
  const others = {};
  for (const lang of ['en', 'es', 'de', 'pt', 'it']) others[lang] = parts(fs.readFileSync(path.join(site, lang, 'sehir', file), 'utf8'));
  pages.set(id[1] + '/' + text(id[2]), {
    others,
    intro: text(html.match(/<\/h1><p>([\s\S]*?)<\/p>/)?.[1] ?? ''),
    tip: list?.[2] ? text(list[2]) : undefined,
    stops,
    photo: figure?.[1],
    credit: figure ? { by: text(figure[0].match(/Fotoğraf · ([^<]*)/)?.[1] ?? '').replace(/ ↗$/, ''), url: safe(text(figure[0].match(/href="([^"]+)"/)?.[1] ?? '')), license: text(figure[0].match(/(CC[^<]*|Public domain[^<]*|Kamu malı[^<]*)</)?.[1] ?? '').replace(/ ↗$/, '') } : undefined,
  });
}

// Sitenin harita kodları bazı ülkelerde ISO'dan farklı.
const ALIAS = { PSX: 'PSE', SDS: 'SSD', KOS: 'UNK' };
const NORTH_CYPRUS = { region: 'Europe', currencies: { TRY: {} }, languages: { tur: 1 }, idd: { root: '+90', suffixes: [' 392'] } };
// Bulgaristan 1 Ocak 2026'da avroya geçti, paket henüz bilmiyor.
const CASH = { BGR: { EUR: {} } };
const names = type => new Intl.DisplayNames(['tr'], { type, fallback: 'none' });
const currency = names('currency'), language = names('language');
// Diğer dillerin metinleri sitenin sözlüklerinden ve sayfalarından gelir; anahtar Türkçe metnin kendisidir.
const LANGS = { en: 'Park', es: 'Parque', de: 'Park', pt: 'Parque', it: 'Parco' };
const metin = html => JSON.parse(html.match(/id="metin">([\s\S]*?)<\/script>/)?.[1] ?? '{}');
const word = Object.fromEntries(Object.entries(LANGS).map(([lang, park]) => {
  const source = fs.readFileSync(path.join(site, lang, 'sozluk.js'), 'utf8').trim();
  const words = { Park: park, ...JSON.parse(source.slice(source.indexOf('{'), source.indexOf('};') + 1)) };
  for (const folder of ['rehber', 'sehir']) for (const file of fs.readdirSync(path.join(site, lang, folder))) if (file.endsWith('.html')) Object.assign(words, metin(fs.readFileSync(path.join(site, lang, folder, file), 'utf8')));
  return [lang, words];
}));
const dict = Object.fromEntries(Object.keys(LANGS).map(lang => [lang, {}])), untranslated = new Set();
/** Uygulamada geçen metni bütün dillere yazar; çevirisi aynıysa yer kaplamaz. */
const keep = (text, required = false) => { if (text) for (const lang in dict) { const found = word[lang][text]; if (found && found !== text) dict[lang][text] = found; else if (required && !found) untranslated.add(lang + ': ' + text); } };
keep('https://www.mfa.gov.tr/seyahat-duyurulari.tr.mfa', true);
const saat = extra('saatler');
const guides = read('guides.json');
/** Yer sırasına göre bilinen çalışma saatleri. */
const hours = (code, city, places) => { const list = saat.cities[code]?.[city] ?? {}, pairs = places.flatMap(([name], i) => (list[name] ? [[i, list[name]]] : [])); return pairs.length ? Object.fromEntries(pairs) : undefined; };
const index = [], missing = [];
let count = 0, used = 0;
for (const [code, guide] of Object.entries(guides)) {
  const own = new Map((read(`sehirler/${code}.json`) ?? []).map(item => [item.city, item]));
  const walks = read(`yuru/${code}.json`) ?? {};
  const cities = guide.maps.map(item => {
    const more = own.get(item.city);
    const groups = item.groups ?? more?.groups ?? (item.city === guide.city ? read(`maps/${code}.json`) : null);
    if (!groups) throw Error('Yer listesi yok: ' + code + ' ' + item.city);
    const places = groups.flatMap(([category, , list]) => list.map(([name, lat, lng, detail]) => {
      const kind = detail.includes(' · ') ? detail.split(' · ')[0] : category;
      return [name, lat, lng, category, kind];
    }));
    const m = walks[item.city]?.m;
    const page = pages.get(code + '/' + item.city);
    if (page) {
      used++;
      const own = [page.intro, page.tip ?? '', ...Object.values(page.stops).map(stop => stop.t)];
      for (const lang in dict) { if (page.others[lang].length !== own.length) throw Error('Sayfa farklı: ' + lang + ' ' + item.city); own.forEach((value, i) => { if (value && page.others[lang][i]) dict[lang][value] = page.others[lang][i]; else if (value) untranslated.add(lang + ': ' + value); }); }
    }
    if (!page) keep(more?.about, true);
    for (const id of ['@' + item.city, '@' + item.city + '/' + code]) keep(id);
    for (const [name, , , category, kind] of places) { keep(name); keep(category, true); keep(kind, true); }
    const known = new Set(places.map(place => place[0]));
    const plans = guide.days.filter(day => day[0] === item.city).flatMap(day => [day[1], day[2]]);
    for (const name of Object.keys(page?.stops ?? {})) if (!known.has(name)) missing.push(code + '/' + item.city + '/' + name);
    count += places.length;
    return {
      name: item.city,
      about: page?.intro || more?.about || undefined,
      tip: page?.tip,
      top: [...new Set([...(item.top ?? []), ...plans, ...(more?.tour ?? [])])].filter(name => known.has(name)),
      picked: !!item.top,
      stops: page?.stops,
      photo: page?.photo,
      credit: page?.credit,
      places,
      h: hours(code, item.city, places),
      zone: tzlookup(places[0][1], places[0][2]),
      m: m?.length === (places.length * (places.length - 1)) / 2 ? m : undefined,
    };
  });
  const facts = code === 'CYN' ? NORTH_CYPRUS : world.find(item => item.cca3 === (ALIAS[code] ?? code));
  if (!facts) throw Error('Ülke bilgisi yok: ' + code);
  const first = cities[0].places[0], zone = tzlookup(first[1], first[2]);
  for (const city of cities) if (city.zone === zone) delete city.zone;
  const root = facts?.idd?.root, suffixes = facts?.idd?.suffixes ?? [];
  // Dil adının Türkçesi yoksa satır hiç yazılmaz.
  for (const value of [guide.title, guide.food, guide.drink, '#' + code]) keep(value, true);
  const spoken = Object.keys(facts?.languages ?? {}).map(id => language.of(id)).filter(Boolean);
  put('ulke/' + code, {
    code, name: guide.name, title: guide.title, food: guide.food, drink: guide.drink, caution: guide.caution || undefined,
    credit: { by: guide.author, url: safe(guide.photo), license: guide.license },
    facts: {
      currency: Object.keys(CASH[code] ?? facts?.currencies ?? {}).map(id => `${currency.of(id) ?? id} (${id})`),
      languages: spoken.slice(0, 4),
      phone: root ? root + (suffixes.length === 1 ? suffixes[0] : '') : undefined,
      zone,
    },
    cities,
  });
  for (const lang in dict) {
    const cash = new Intl.DisplayNames([lang], { type: 'currency' }), speech = new Intl.DisplayNames([lang], { type: 'language' });
    for (const id of Object.keys(CASH[code] ?? facts?.currencies ?? {})) dict[lang][`${currency.of(id) ?? id} (${id})`] = `${cash.of(id)} (${id})`;
    for (const id of Object.keys(facts?.languages ?? {})) if (language.of(id)) dict[lang][language.of(id)] = speech.of(id);
  }
  index.push({ code, name: guide.name, title: guide.title, region: facts?.region ?? '', flag: facts?.cca2 ?? '', cities: cities.map(city => city.name), rich: cities.filter(city => city.stops).map(city => city.name) });
}
for (const lang in dict) put('dil/' + lang, dict[lang]);
if (untranslated.size) console.log('::warning::Uygulama için çevirisi olmayan: ' + untranslated.size + ' ' + [...untranslated].slice(0, 10).join(' / '));
put('saat', { date: saat.date });
index.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
put('ulkeler', index);
for (const name of ['anlatim', 'ses', 'harita', 'nereye']) put(name, extra(name));

// Yarım ya da bozuk veri yayınlanmasın: sayılar beklenenden azsa paket hiç yazılmaz.
const cityCount = index.reduce((n, item) => n + item.cities.length, 0);
if (index.length < 190 || cityCount < 1100 || count < 20000) throw Error(`Rehber eksik: ${index.length} ülke, ${cityCount} şehir, ${count} yer`);
for (const [name, text] of files) if (name.startsWith('ulke/')) for (const city of JSON.parse(text).cities) {
  if (!city.places.length || !city.places.every(([label, lat, lng]) => label && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && typeof lat === 'number' && typeof lng === 'number')) throw Error('Bozuk yer: ' + name + ' ' + city.name);
}
fs.rmSync(out, { recursive: true, force: true });
const list = {};
for (const [name, text] of files) {
  // Ad içerik özetini taşır; önbellekteki eski dosya yeni sürümle karışmaz.
  const file = path.join(out, `${name}.${(list[name] = digest(text))}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}
const date = process.env.REHBER_TARIH ?? new Date().toISOString();
fs.writeFileSync(path.join(out, 'surum.json'), JSON.stringify({ format: FORMAT, date, files: list }));
console.log({ ulke: index.length, sehir: cityCount, yer: count, sayfa: pages.size, islenen: used, bulunamayanDurak: missing.length, bolgesiz: index.filter(i => !i.region).map(i => i.code) }, missing.slice(0, 8));
