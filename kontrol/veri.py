"""Yayın öncesi veri ve bağlantı kontrolü. Kullanım: python3 kontrol/veri.py (önce cloud/build.py --pages)"""
from html.parser import HTMLParser
from math import cos, hypot, radians
from pathlib import Path
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree
import json
import re
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from sayfalar import DOMAIN, PAGES, SITE, shared, slug
from yuruyus import key

SITE_DIR = ROOT / 'cloud' / 'pages-dist'
errors = []


def check(ok, message):
    if not ok:
        errors.append(message)


class Page(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.ids, self.links, self.titles = [], [], 0
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get('id'):
            self.ids.append(attrs['id'])
        self.titles += tag == 'title'
        for name in ('href', 'src'):
            if attrs.get(name):
                self.links.append(attrs[name])


def guides():
    data = json.loads((ROOT / 'guides.json').read_text(encoding='utf-8'))
    shapes = {row[0] for row in json.loads((ROOT / 'countries.json').read_text(encoding='utf-8'))}
    names = [slug(guide['name']) for guide in data.values()]
    check(len(names) == len(set(names)), 'guides.json: aynı adrese düşen ülkeler var')
    for code, guide in data.items():
        where = 'guides.json ' + code + ': '
        for key in ('name', 'city', 'title', 'photo', 'author', 'license', 'licenseUrl', 'food', 'drink', 'days', 'maps'):
            check(guide.get(key), where + key + ' boş')
        check(code in shapes, where + 'dünya haritasında yok')
        check((ROOT / 'covers' / (code + '.webp')).is_file(), where + 'kapak görseli yok')
        for day in guide.get('days', []):
            check(len(day) == 4 and all(isinstance(v, str) and v.strip() for v in day), where + 'eksik gün bilgisi')
            check(day[1] != day[2], where + 'bir günün iki durağı aynı: ' + day[1])
        check(re.fullmatch(r'\d{4}-\d\d-\d\d', guide.get('reviewed', '2026-01-01')), where + 'reviewed tarihi hatalı')
        if guide.get('atlasFile'):
            file = ROOT / 'maps' / (code + '.json')
            check(file.is_file(), where + 'harita dosyası yok')
            groups = json.loads(file.read_text(encoding='utf-8')) if file.is_file() else []
            check(guide['maps'][0].get('count') == sum(len(group[2]) for group in groups), where + 'ilk şehrin durak sayısı hatalı')
        else:
            groups = [group for city in guide.get('maps', []) for group in city.get('groups', [])]
        check(groups, where + 'haritada durak yok')
        named = {place[0] for group in groups for place in group[2]}
        for day in guide.get('days', []):
            if guide.get('atlasFile') and day[0].split(',')[0] == guide['maps'][0]['city']:
                check(set(day[1:3]) <= named, where + 'günlük öneri haritada yok: ' + ' / '.join(day[1:3]))
        for _, color, places in groups:
            check(re.fullmatch(r'#[0-9A-Fa-f]{6}', color), where + 'renk hatalı ' + color)
            for name, lat, lng, _ in places:
                check(name.strip() and -90 <= lat <= 90 and -180 <= lng <= 180, where + 'konum hatalı ' + name)
        if guide.get('routes'):
            routes(code, where, {city['city'] for city in guide['maps']})
        check((ROOT / 'kamp' / (code + '.json')).is_file() == bool(guide.get('camps')), where + 'kamp dosyası ile camps alanı uyuşmuyor')
        if guide.get('camps'):
            camps(code, where, {city['city'] for city in guide['maps']})
        cities(code, guide, where)
    covers = json.loads((ROOT / 'covers' / 'sehir.json').read_text(encoding='utf-8'))
    for key, photo in covers.items():
        check(all(photo.get(name) for name in ('photo', 'author', 'license', 'licenseUrl')), 'covers/sehir.json: %s kaynağı eksik' % key)
        check(key.split('/')[1] in {city['city'] for city in data[key.split('/')[0]]['maps']}, 'covers/sehir.json: bilinmeyen şehir ' + key)
    check({path.stem for path in (ROOT / 'covers' / 'sehir').glob('*')} == {slug(key.split('/')[1]) for key in covers}, 'covers/sehir ile covers/sehir.json uyuşmuyor')
    return data


# Şehrin asıl gezilme nedeni olan, bilerek eklenmiş uzak duraklar.
UZAK = {'Beyaz Kum Tepeleri', 'Molivos Kalesi', 'Vareltzidena Konağı', 'Limonos Manastırı', 'Klopedi Tapınağı Kalıntıları', 'Molivos Osmanlı Hamamı', 'Kremasti Köprüsü', 'Myrsiniotissa Manastırı', 'Petra Meryem Ana Kilisesi', 'Molivos Seyir Noktası', 'Molivos Plajı', 'Vatera Plajı', 'Amridil Kasbahı', 'Mesa Kemeri', 'Grand View Noktası', 'Maligne Gölü Dağ Evi', 'Maligne Gölü', 'Keçiler ve Buzullar Seyir Noktası', 'Bald Hills Zirvesi', 'Miette Kaplıcaları', 'Hemis Manastırı',
        'Terra Nostra Parkı', 'Akdamar Kilisesi', 'Hoşap Kalesi', 'Garmravank Manastırı', 'Akdamar Seyir Terası', 'Stony Point Penguen Kolonisi', 'San José del Cabo Misyonu', 'San José Lagünü',
        'Jerome Eyalet Tarih Parkı', 'Antelope Adası', 'Peggy’s Cove Feneri', 'Harran', 'Ani Harabeleri', 'Sümela Manastırı', 'Çatalhöyük', 'Akumal Plajı', 'Tianmen Dağı', 'Kefalos Köyü',
        'Agios Stefanos Plajı ve Bazilikası', 'Khao Sam Roi Yot Millî Parkı', 'Laoshan Dağı', 'Desierto Gölü', 'Padar Adası Seyir Noktası',
        'Pembe Plaj, Komodo', 'Komodo Adası, Loh Liang', 'Gili Lawa Seyir Noktası', 'Batu Bolong Dalış Noktası', 'Komodo Millî Parkı'}

# İl olarak hazırlanan şehirler: ilçelerdeki duraklar da haritada yer alır.
IL = {'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Aksaray', 'Ardahan', 'Artvin', 'Aydın', 'Bartın', 'Batman', 'Bayburt', 'Bilecik', 'Bingöl', 'Bitlis', 'Bolu', 'Burdur', 'Çankırı', 'Çorum', 'Düzce', 'Elazığ', 'Erzincan', 'Erzurum', 'Giresun', 'Gümüşhane', 'Hakkâri', 'Hatay', 'Iğdır', 'Isparta', 'Kahramanmaraş', 'Karaman', 'Kastamonu', 'Kırıkkale', 'Kırklareli', 'Kırşehir', 'Kilis', 'Kocaeli', 'Kütahya', 'Malatya', 'Manisa', 'Mersin', 'Muş', 'Niğde', 'Ordu', 'Osmaniye', 'Sakarya', 'Samsun', 'Siirt', 'Şırnak', 'Tekirdağ', 'Tokat', 'Tunceli', 'Uşak', 'Yalova', 'Yozgat', 'Zonguldak'}


def cities(code, guide, where):
    names = [city['city'] for city in guide['maps']]
    check(len(names) == len(set(names)), where + 'aynı şehir iki kez var')
    # Vatikan tek şehirlik bir devlet.
    check(len(names) >= 5 or code == 'VAT', where + '5 şehirden az')
    file = ROOT / 'sehirler' / (code + '.json')
    extra = json.loads(file.read_text(encoding='utf-8')) if file.is_file() else []
    waiting = [city for city in guide['maps'][1 if guide.get('atlasFile') else 0:] if 'groups' not in city]
    check([city['city'] for city in waiting] == [city['city'] for city in extra], where + 'sehirler dosyası guides.json ile uyuşmuyor')
    for listed, city in zip(waiting, extra):
        at = where + city['city'] + ': '
        places = [place for group in city['groups'] for place in group[2]]
        check(listed['count'] == len(places) >= 3, at + 'durak sayısı hatalı')
        check(city['about'].endswith('.'), at + 'tanıtım eksik')
        check(len({place[0] for place in places}) == len(places), at + 'aynı durak iki kez var')
        check(len(set(city['tour'])) == 2 and set(city['tour']) <= {place[0] for place in places}, at + 'günlük öneri haritada yok')
        for name, lat, lng, text in places:
            km = 111.2 * hypot(lat - places[0][1], (lng - places[0][2]) * cos(radians(lat)))
            check(name.strip() and text.strip() and km < (130 if code == 'TUR' and city['city'] in IL else 46 if name in UZAK else 30), at + 'konum hatalı ' + name)

    walks = json.loads((ROOT / 'yuru' / (code + '.json')).read_text(encoding='utf-8'))
    known = json.loads((ROOT / 'maps' / (code + '.json')).read_text(encoding='utf-8')) if guide.get('atlasFile') else []
    stops = {city['city']: city['groups'] for city in extra}
    for i, city in enumerate(guide['maps']):
        groups = city.get('groups') or (known if guide.get('atlasFile') and not i else stops.get(city['city'], []))
        points = [(place[1], place[2]) for group in groups for place in group[2]]
        walk = walks.get(city['city'], {})
        check(walk.get('key') == key(points) and len(walk['m']) == len(points) * (len(points) - 1) // 2, where + city['city'] + ': yürüyüş mesafeleri eski, python3 yuruyus.py çalıştır')
        top = city.get('top', [])
        check(not top or len(set(top)) == len(top) == 6 and set(top) <= {place[0] for group in groups for place in group[2]}, where + city['city'] + ': öne çıkan durak haritada yok')


def camps(code, where, cities):
    for camp in json.loads((ROOT / 'kamp' / (code + '.json')).read_text(encoding='utf-8')):
        lat, lng = camp['at']
        check(camp['name'].strip() and camp['kind'] in ('Kamp', 'Kamp ve karavan', 'Karavan') and -90 <= lat <= 90 and -180 <= lng <= 180, where + 'kamp bilgisi hatalı ' + camp['name'])
        check(camp['near'] and set(camp['near']) <= cities and all(0 <= away <= (130 if name in IL else 25) for name, away in camp['near'].items()), where + 'kamp şehirleri hatalı ' + camp['name'])
        check(set(camp.get('yol', {})) == set(camp['near']), where + 'yol mesafesi eksik, python3 yuruyus.py çalıştır ' + camp['name'])


def routes(code, where, cities):
    folder = ROOT / 'rotalar'
    for route in json.loads((folder / (code + '.json')).read_text(encoding='utf-8')):
        text = (folder / code / route['file']).read_text(encoding='utf-8')
        points = [(float(p.get('lat')), float(p.get('lon'))) for p in ElementTree.fromstring(text).iter('{http://www.topografix.com/GPX/1/1}trkpt')]
        km = sum(111.2 * hypot(a[0] - b[0], (a[1] - b[1]) * cos(radians(a[0]))) for a, b in zip(points, points[1:]))
        check(abs(km - route['km']) < max(0.2, km * .02), where + 'rota uzunluğu dosyayla uyuşmuyor ' + route['name'])
        check(route['kind'] in ('Yürüyüş', 'Bisiklet', 'Koşu') and route['note'], where + 'rota bilgisi eksik ' + route['name'])
        check(set(route['near']) <= cities and all(0 <= away <= (130 if name in IL else 15) for name, away in route['near'].items()), where + 'rota şehirleri hatalı ' + route['name'])
        check(set(route.get('yol', {})) == set(route['near']), where + 'yol mesafesi eksik, python3 yuruyus.py çalıştır ' + route['name'])
        check('opendatacommons.org/licenses/odbl' in text, where + 'GPX içinde lisans yok ' + route['file'])


def site(data):
    files = {path.relative_to(SITE_DIR).as_posix(): path for path in SITE_DIR.rglob('*') if path.is_file()}
    check('CNAME' in files and files['CNAME'].read_text(encoding='utf-8').strip() == DOMAIN, 'Yayında CNAME yok, alan adı kapanır')
    check("BLOG='https://" + DOMAIN + "'" in (ROOT / 'cloud' / 'worker.mjs').read_text(encoding='utf-8'), 'worker.mjs içindeki BLOG adresi DOMAIN ile aynı değil')
    pages = {name: Page(path.read_text(encoding='utf-8')) for name, path in files.items() if name.endswith('.html')}
    count = 0
    for name, page in pages.items():
        check(page.titles == 1, name + ': başlık yok veya birden fazla')
        for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', files[name].read_text(encoding='utf-8')):
            try:
                check(json.loads(block)['@graph'], name + ': schema.org bilgisi boş')
            except ValueError:
                check(False, name + ': schema.org bilgisi okunamıyor')
        check(len(page.ids) == len(set(page.ids)), name + ': yinelenen id')
        for link in page.links:
            if link.startswith(SITE):
                link = '/' + link[len(SITE):]
            parts = urlsplit(link)
            if parts.scheme or parts.netloc or not parts.path:
                continue
            count += 1
            base = SITE_DIR if parts.path.startswith('/') else (SITE_DIR / name).parent
            target = (base / unquote(parts.path).lstrip('/')).resolve()
            target = target / 'index.html' if target.is_dir() else target
            check(target.is_file(), '%s: kırık bağlantı %s' % (name, link))
    for guide in data.values():
        check('rehber/' + slug(guide['name']) + '.html' in pages, guide['name'] + ' sayfası üretilmemiş')
    for name in re.findall(r'<loc>' + re.escape(SITE) + r'([^<]*)</loc>', files['sitemap.xml'].read_text(encoding='utf-8')):
        check((name or 'index.html') in pages, 'sitemap.xml: olmayan sayfa ' + name)
        check('noindex' not in files[name or 'index.html'].read_text(encoding='utf-8'), 'sitemap.xml: aramaya kapalı sayfa ' + name)
    return len(pages), count


for name in PAGES:
    text = (ROOT / (name + '.html')).read_text(encoding='utf-8')
    check(shared(text) == text, name + '.html: menü veya sayılar eski. "python3 sayfalar.py" çalıştır.')
total = site(guides())
if errors:
    print('\n'.join(errors[:40]))
    sys.exit('%d hata bulundu' % len(errors))
print('Veri tamam: %d sayfa, %d iç bağlantı' % total)
