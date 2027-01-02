"""Ülke rehberi ve şehir sayfalarını, paylaşım etiketlerini ve site haritasını üretir.

Yerelde: python3 sayfalar.py  (rehber/ ve sehir/ klasörleri ve taslaklar dahil yazılar)
Yayında: cloud/build.py bu modülü çağırır.
"""
from html import escape, unescape
from itertools import permutations
from math import cos, hypot, radians
from pathlib import Path
from urllib.parse import quote
import json
import re
import unicodedata

from diller import LOCALES, Dil, cities

ROOT = Path(__file__).resolve().parent
DOMAIN = 'baranlarinyasin.com'
SITE = 'https://' + DOMAIN + '/'
SHARE = 'paylasim.jpg'
PROFILES = ['https://github.com/yasinbaran', 'https://www.linkedin.com/in/yasinbaran/', 'https://www.instagram.com/baranlarinyasin/', 'https://www.youtube.com/channel/UCwLr0K66ILVKxOx46y0lSNw']
# Kendi sayfası olan şehirler: tanıtım, durak bilgileri ve bilet adresleri. 
CITIES = cities()
# Ülke kapağından ayrı fotoğrafı olan şehirler: görseller covers/sehir/, kaynak ve lisanslar burada.
COVERS = json.loads((ROOT / 'covers' / 'sehir.json').read_text(encoding='utf-8'))
WALK = 3000  # gezi.js içindeki WALK_KM ile aynı: bundan uzun ara yürünmez.
PAGES = ('index', 'kesifler', 'projeler', 'about', 'gizlilik', 'gunluk', 'rehber')


def slug(name):
    """app.js içindeki guideUrl ile aynı sonucu vermelidir."""
    name = unicodedata.normalize('NFD', name.lower())
    name = ''.join(c for c in name if not unicodedata.combining(c)).translate(str.maketrans('ıłøđ', 'ilod'))
    return re.sub(r'[^a-z0-9]+', '-', name).strip('-')


def data(kind, path, title, dil=Dil(), trail=(), **more):
    """Arama motorlarının okuduğu schema.org bilgisi. Yalnızca sayfada da yazan bilgiler girer."""
    folder = dil.lang + '/' if dil.base else ''
    person = {
        '@type': 'Person', '@id': SITE + '#yasin', 'name': 'Yasin Baran', 'url': SITE + folder + 'about.html', 'jobTitle': dil.t('Yazılım mühendisi'),
        'worksFor': {'@type': 'Organization', 'name': 'Green Digital Studio', 'url': 'https://greendigitalstudio.com'},
        'sameAs': PROFILES,
    }
    url = SITE + path
    if kind == 'WebSite':
        items = [{'@type': 'WebSite', 'name': 'Yasin Baran', 'url': SITE, 'inLanguage': dil.lang, 'publisher': {'@id': person['@id']}, **more}, person]
    elif kind == 'ProfilePage':
        items = [{'@type': 'ProfilePage', 'url': url, 'inLanguage': dil.lang, 'mainEntity': {'@id': person['@id']}, **more}, person]
    else:
        parent, name = (('yazilar', 'Yazılar') if kind == 'BlogPosting' else ('kesifler', 'Keşifler'))
        steps = [(dil.t(name), SITE + folder + parent + '.html'), *trail, (more['about']['name'] if 'about' in more else title, url)]
        items = [
            {'@type': kind, 'headline': title, 'url': url, 'mainEntityOfPage': url, 'inLanguage': dil.lang, 'author': {'@id': person['@id']}, **more},
            person,
            {'@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': i, 'name': label, 'item': item} for i, (label, item) in enumerate(steps, 1)]},
        ]
    return '<script type="application/ld+json">' + json.dumps({'@context': 'https://schema.org', '@graph': items}, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/') + '</script>'


def tags(title, summary, path, kind='website', image=SHARE, alt='Dağların arasında gün batımında park etmiş bir karavan', site=SITE, lang='tr'):
    return '\n  '.join([
        '<link rel="canonical" href="%s">' % escape(site + path),
        '<meta property="og:site_name" content="Yasin Baran">',
        '<meta property="og:type" content="%s">' % kind,
        '<meta property="og:title" content="%s">' % escape(title),
        '<meta property="og:description" content="%s">' % escape(summary),
        '<meta property="og:url" content="%s">' % escape(site + path),
        '<meta property="og:locale" content="%s">' % LOCALES[lang],
        '<meta property="og:image" content="%s">' % escape(SITE + image),
        '<meta property="og:image:alt" content="%s">' % escape(alt),
        '<meta name="twitter:card" content="summary_large_image">',
    ])


def add_tags(html, path, site=SITE, dil=Dil()):
    """Elle yazılmış bir sayfaya kendi başlığından ve açıklamasından etiket ekler."""
    title = unescape(re.search(r'<title>(.*?)</title>', html)[1])
    summary = unescape(re.search(r'<meta name="description" content="([^"]*)">', html)[1])
    extra = tags(title, summary, path, site=site, lang=dil.lang, alt=dil.t('Dağların arasında gün batımında park etmiş bir karavan'))
    kind = {'': 'WebSite', 'index.html': 'WebSite', 'about.html': 'ProfilePage'}.get(path.split('/')[-1])
    if kind and site == SITE:
        extra += '\n  ' + data(kind, path, title, dil, description=summary)
    return html.replace('</title>', '</title>\n  ' + extra, 1)


def nested(html, deep=False):
    """Alt klasördeki sayfalar için göreli adresleri bir üst klasöre taşır. deep: "../" ile başlayanları da."""
    return re.sub(r'(href|src)="(?!https?:|#%s)' % ('' if deep else r'|\.\./'), r'\1="../', html)


def shared(html):
    """Üst menü ve alt bilgi yalnızca index.html içinde düzenlenir; sayılar guides.json'dan gelir."""
    home = (ROOT / 'index.html').read_text(encoding='utf-8')
    for pattern in (r'<header class="site-header">.*?</header>', r'<footer class="site-footer">.*?</footer>'):
        part = re.search(pattern, home, re.S)[0].replace(' active" aria-current="page"', '"')
        old = re.search(pattern, html, re.S)
        if not old:
            raise ValueError('Ortak menü veya alt bilgi bulunamadı')
        active = re.search(r'class="nav-link active" aria-current="page" href="([^"]+)"', old[0])
        if active:
            part = part.replace('class="nav-link" href="%s"' % active[1], active[0])
        html = html.replace(old[0], part)
    guides = json.loads((ROOT / 'guides.json').read_text(encoding='utf-8'))
    planned = sum(bool(guide.get('planned')) for guide in guides.values())
    for name, total in (('visited', len(guides) - planned), ('planned', planned)):
        html = re.sub(r'(data-count="%s">)\d+' % name, r'\g<1>%d' % total, html)
    return html


def link(url, label):
    return '<a href="%s" target="_blank" rel="noopener noreferrer">%s ↗</a>' % (escape(url), escape(label))


def draft(guide):
    """Durakları henüz doğrulanmamış plan; arama sonuçlarına ve site haritasına girmez."""
    return bool(guide.get('planned') and not guide.get('reviewed'))


def city_groups(code, guide):
    """Her şehrin adı, tanıtımı ve harita grupları; ilk şehirler guides.json veya maps içinde, sonrakiler sehirler içinde."""
    file = ROOT / 'sehirler' / (code + '.json')
    extra = {city['city']: city for city in json.loads(file.read_text(encoding='utf-8'))} if file.is_file() else {}
    for city in guide['maps']:
        if 'groups' in city:
            yield city['city'], None, city['groups']
        elif city['city'] in extra:
            yield city['city'], extra[city['city']]['about'], extra[city['city']]['groups']
        else:
            yield city['city'], None, json.loads((ROOT / 'maps' / (code + '.json')).read_text(encoding='utf-8'))


def summary_of(code, guide, dil):
    if dil.lang != 'tr':
        extra = {(1, 1): 'Yürüyüş ve bisiklet rotaları, kamp alanları, yerel tatlar.', (1, 0): 'Yürüyüş ve bisiklet rotaları, yerel tatlar.', (0, 1): 'Kamp alanları, yerel tatlar.', (0, 0): 'Yerel tatlar.'}[bool(guide.get('routes')), bool(guide.get('camps'))]
        title = dil.text(guide['title']).rstrip('.')
        return ' '.join(filter(None, [dil.t('{name} gezi rehberi: {cities}. Harita.', name=dil.country(code, guide['name']), cities=', '.join(dil.city(city['city'], code) for city in guide['maps'][:3])), dil.t(extra), title + '.' if title else '']))
    names = [city['city'] for city in guide['maps']]
    kind = 'gezi planı taslağı' if draft(guide) else 'gezi planı' if guide.get('planned') else 'gezi rehberi'
    parts = ['şehir haritaları' if len(names) > 1 else 'şehir haritası'] + ['yürüyüş ve bisiklet rotaları'] * bool(guide.get('routes')) + ['kamp ve karavan alanları'] * bool(guide.get('camps'))
    return '%s %s: %s için %s ve yerel tatlar. %s.' % (
        guide['name'], kind, ', '.join(names[:3]), ', '.join(parts), guide['title'].rstrip('.'))


def article(code, guide, dil=Dil()):
    """travel.js yüklenene kadar görünen, arama motorlarının da okuduğu içerik."""
    planned = guide.get('planned')
    t, root = dil.t, '../' + dil.base
    cities = list(city_groups(code, guide))
    name, title = dil.country(code, guide['name']), dil.text(guide['title']) or t('Bu rehberin tanıtım metinleri şimdilik yalnızca Türkçe. Haritalar, rotalar ve kamp alanları bu dilde.')
    out = ['<header><small>%s · %s · %s</small><h1>%s</h1><p>%s</p></header>' % (
        t('GEZECEĞİM' if planned else 'GEZDİM'), t('{n} ŞEHİR', n=len(cities)), t('{n} NOKTA', n=sum(len(group[2]) for _, _, groups in cities for group in groups)), escape(name), escape(title))]
    if guide.get('caution') or code == 'UKR':
        out.append('<aside>%s %s</aside>' % (t('Bu rehber geleceğe yönelik bir taslak. Plan yapmadan önce'), link(
            t('https://www.mfa.gov.tr/seyahat-duyurulari.tr.mfa'), t('Dışişleri Bakanlığı seyahat duyurularını kontrol et'))))
    out.append('<figure><img src="%scovers/%s.webp" alt="%s"><figcaption>%s · %s · %s</figcaption></figure>' % (
        root, code, escape(dil.city(guide['city'], code) + ' · ' + name), link(guide['photo'], t('Fotoğraf') + ' · ' + guide['author']), link(guide['licenseUrl'], guide['license']), t('Wikimedia Commons, web için boyutlandırıldı')))
    if guide.get('visitedPlaces'):
        places = [escape(dil.place(dil.city(p['name'], code), code)) for p in guide['visitedPlaces']]
        if guide.get('provinces'):
            places = [t('{total} ilden {n} tanesini gezdim.', total=guide['provinces'], n=len(places)), ' · '.join(places)]
        out.append('<section><h2>%s</h2>%s</section>' % (t('Gezdiğim yerler'), ''.join('<p>%s</p>' % place for place in places)))
    out.append('<section id="haritalar"><h2>%s</h2>' % t('Gezilecek yerler'))
    top = {city['city']: city['top'] for city in guide['maps'] if city.get('top')}
    for city, about, groups in cities:
        places = [dil.place(name, code) for name in top.get(city) or [place[0] for group in groups if group[0] in ('Tarih ve kültür', 'Manzara', 'Parklar') for place in group[2]][:6]]
        about = about or next((day[3] for day in guide['days'] if day[0].split(',')[0] == city), '')
        more = ' <a href="../sehir/%s.html">%s</a>' % (slug(city), escape(t('{city} sayfası: durakların bilgileri ve yürüyüş sırası →', city=dil.city(city, code)))) if code + '/' + city in CITIES else ''
        out.append('<h3>%s</h3><p>%s%s</p>' % (escape(dil.city(city, code)), escape(' '.join(filter(None, [
            dil.text(about), t('Öne çıkan duraklar:') + ' %s.' % ', '.join(places) if places else '']))), more))
    out.append('<p>%s%s</p></section>' % (t('Bu ülkeyi henüz gezmedim.') + ' ' if planned else '', t('Duraklar açık harita kaynaklarından derlendi. Gitmeden önce açık olduklarını kontrol et.')))
    if guide.get('routes'):
        routes = json.loads((ROOT / 'rotalar' / (code + '.json')).read_text(encoding='utf-8'))
        kinds = [kind for kind in ('Yürüyüş', 'Bisiklet', 'Koşu') if any(route['kind'] == kind for route in routes)]
        kinds = kinds[:1] + [kind.lower() for kind in kinds[1:]]
        out.append('<section id="rotalar"><h2>%s</h2>' % t(' ve '.join(filter(None, [', '.join(kinds[:-1]), kinds[-1]])) + ' rotaları'))
        for route in routes:
            out.append('<h3>%s</h3><p>%s · %s · %s km. %s <a href="%srotalar/%s/%s" download>%s</a></p>' % (
                escape(dil.route(route['name'], code)), t(route['kind']), escape(dil.area(route['place'], code)), dil.number(str(route['km']).replace('.', ',')), escape(dil.note(route['note'], code)), root, code, route['file'], t('GPX indir ↓').rstrip(' ↓')))
        out.append('<p>%s © %s, ODbL 1.0</p></section>' % (t('Rotalar yerinde denenmedi, gitmeden önce güncel durumu kontrol et. Rota verileri'), link('https://www.openstreetmap.org/copyright', t('OpenStreetMap katkıcıları'))))
    if guide.get('camps'):
        camps = json.loads((ROOT / 'kamp' / (code + '.json')).read_text(encoding='utf-8'))
        out.append('<section id="kamp"><h2>%s</h2>' % t('Kamp ve karavan alanları'))
        for city, _, _ in cities:
            near = sorted((camp for camp in camps if city in camp['near']), key=lambda camp: camp['near'][city])
            if near:
                out.append('<h3>%s</h3><p>%s.</p>' % (escape(t('{city} çevresi', city=dil.city(city, code))), escape(', '.join(camp['name'] for camp in near))))
        out.append('<p>%s © %s, ODbL 1.0</p></section>' % (t('Yerler açık harita verilerinden derlendi ve yerinde denenmedi. Gitmeden önce açık olduğunu ve karavan kabul ettiğini işletmeye sorunuz. Veriler'), link('https://www.openstreetmap.org/copyright', t('OpenStreetMap katkıcıları'))))
    if dil.text(guide['food']):
        out.append('<section class="flavours"><div><small>%s</small><h2>%s</h2><p>%s</p></div><div><small>%s</small><h2>%s</h2><p>%s</p></div></section>' % (
            t('YEREL MUTFAK'), t('Ne yenir?'), escape(dil.text(guide['food'])), t('İÇECEKLER'), t('Ne içilir?'), escape(dil.text(guide['drink']))))
    return '\n'.join(out)


def fill(template, title, summary, head, body, words, attrs):
    """rehber.html kalıbından bir ülke veya şehir sayfası kurar. words: yabancı dilde sayfaya konan sözlük."""
    page = nested(template, deep=words is not None)
    if words is not None:
        page = page.replace('</head>', '  <script type="application/json" id="metin">' + json.dumps(words, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/') + '</script>\n</head>', 1)
    page = re.sub(r'\s*<meta name="robots"[^>]*>', '', page)
    page = re.sub(r'<title>.*?</title>', lambda m: '<title>' + escape(title) + ' — Yasin Baran</title>\n  ' + head, page)
    page = re.sub(r'<meta name="description"[^>]*>', lambda m: '<meta name="description" content="' + escape(summary) + '">', page)
    page, count = re.subn(r'<article id="guide">.*?</article>', lambda m: '<article id="guide" %s data-root="../">\n%s\n</article>' % (attrs, body), page, flags=re.S)
    if count != 1:
        raise ValueError('rehber.html içinde #guide bulunamadı')
    return page


def walks(code, city, groups):
    """Şehrin durakları ve iki durağın adından yürüyüş mesafesini (m) veren işlev; ölçülemeyen ara None döner."""
    places = {place[0]: (group[0], place) for group in groups for place in group[2]}
    walk = json.loads((ROOT / 'yuru' / (code + '.json')).read_text(encoding='utf-8'))[city]
    names, meters, drives = list(places), walk['m'], walk.get('araba', {})

    def far(a, b):
        i, j = sorted((names.index(a), names.index(b)))
        value = meters[i * len(names) - i * (i + 1) // 2 + j - i - 1]
        return None if value < 0 else value * 10

    def road(a, b):
        i, j = names.index(a), names.index(b)
        return drives.get('%d-%d' % (i, j)) or drives.get('%d-%d' % (j, i))
    return places, far, road, walk.get('il')


def far_text(meters, dil):
    if meters < 995:
        return dil.t('{n} m', n=max(10, meters))
    return dil.t('{n} km', n=dil.number('%.1f' % (meters / 1000 + 1e-9)) if dil.lang == 'en' else ('%.1f' % (meters / 1000 + 1e-9)).replace('.', ','))


def time_text(meters, dil):
    """gezi.js içindeki süreyle aynı: saatte 4,5 km."""
    minutes = max(1, int(meters / 75 + .5))
    return dil.t('{n} dk yürüyüş', n=minutes) if minutes < 60 else dil.t('{h} sa {n} dk yürüyüş', h=minutes // 60, n=minutes % 60)


def city_cover(code, guide, city):
    """Fotoğrafın kaynak bilgisi ve covers/ içindeki adı."""
    if code + '/' + city in COVERS:
        return COVERS[code + '/' + city], 'sehir/' + slug(city)
    if guide['city'] != city:
        raise ValueError('covers/sehir.json: %s fotoğrafı yok' % city)
    return guide, code


# Karadan gidilmeyen duraklar ve aralar: "araçla git" yerine tekne yazar.
# Araç girmeyen patikalar.
PATIKA = {'Güneş Kapısı'}
# Yürüyerek gidilen ama yol verisinde bağlantısı eksik aralar.
YAKIN = {('Ayla', 'Sharif Hussein bin Ali Mosque, Aqaba')}

# Araba girmeyen köyden trenle ya da teleferikle çıkılan duraklar.
TREN = {'Vogel Teleferiği', 'Engyo-ji Tapınağı', 'Aiguille du Midi', 'Le Brévent', 'Mer de Glace Buzulu', 'Rochers-de-Naye', 'San Salvatore Dağı', 'Brè Dağı', 'Kasprowy Wierch Zirvesi', 'Langkawi Gökyüzü Köprüsü', 'Gornergrat', 'Riffelsee', 'Matterhorn glacier paradise', 'Jungfraujoch', 'First Uçurum Yürüyüşü', 'Männlichen'}
BOAT = {'Meersburg Kalesi', 'Kleftiko', 'Badija Adası', 'Akdamar Kilisesi', 'Sainte-Marguerite Adası', 'Lérins Manastırı', 'Pakleni Adaları', 'Marathonisi Adası', 'Mavi Mağaralar, Zakintos', 'Büyük Lagün, El Nido', 'Gizli Lagün, El Nido', 'Yılan Adası', 'If Kalesi', 'Playa Norte, Isla Mujeres', 'Railay Batı Plajı', 'Phra Nang Plajı', 'Thale Waek Kum Yolu', 'Khao Khanap Nam Mağarası', 'Sửng Sốt Mağarası', 'Thiên Cung Mağarası', 'Ti Tốp Adası', 'Green Adası', 'Kampong Ayer', 'Kayalıklar Meryem Ana Adası', 'Sveti Đorđe Adası', 'Alcatraz Adası', 'Lokrum Adası', 'Suomenlinna', 'Elefantin', 'Seheyl Adası', 'Kubbet el-Hawa', 'Toronto Adaları', 'Philae Tapınağı', 'Imagine Barış Kulesi', 'Munkholmen', 'Tal Barahi Tapınağı', 'Tunku Abdul Rahman Deniz Parkı', ('Luksor Tapınağı', 'Memnon Heykelleri'), ('Gorée Adası', 'Théodore Monod Afrika Sanatı Müzesi'), ('Gorée Adası', 'Siyah Medeniyetler Müzesi'), ('Dakar Ulu Camii', 'Gorée Adası'), ('Afrika Rönesansı Anıtı', 'Gorée Adası'), ('Köle Evi', 'Théodore Monod Afrika Sanatı Müzesi'), ('Köle Evi', 'Siyah Medeniyetler Müzesi'), ('Dakar Ulu Camii', 'Köle Evi'), ('Afrika Rönesansı Anıtı', 'Köle Evi')}


def city_article(code, guide, city, groups, dil):
    from yazilar import DATES, MONTHS
    t, root, info = dil.t, '../' + dil.base, CITIES[code + '/' + city]
    name, country, place = dil.city(city, code), dil.country(code, guide['name']), lambda text: escape(dil.place(text, code))
    places, far, road, wide = walks(code, city, groups)
    top = next(row['top'] for row in guide['maps'] if row['city'] == city)
    if set(info['stops']) != set(top):
        raise ValueError('sehir.txt: %s durakları guides.json içindeki öne çıkanlarla aynı değil' % city)
    # Ölçülemeyen ara: illerde araba yolu ya da kuş uçuşunun bir buçuk katı, ötekilerde en sona bırakılır.
    gap = lambda a, b: 16680 * 10 * hypot(places[a][1][1] - places[b][1][1], (places[a][1][2] - places[b][1][2]) * cos(radians(places[a][1][1]))) if wide else 10 ** 6
    leg = {(a, b): next((away for away in (far(a, b), road(a, b) if wide else None) if away is not None), None) or gap(a, b) for a in top for b in top if a != b}
    order = min(permutations(top), key=lambda way: sum(leg[pair] for pair in zip(way, way[1:])))
    if top.index(order[-1]) < top.index(order[0]):
        order = order[::-1]
    legs = [far(a, b) for a, b in zip(order, order[1:])]
    # Uzun araları kimse yürümez, toplam yalnızca yürünen bölümleri sayar.
    walked = [leg for leg in legs if leg is not None and leg <= WALK]
    lead = t('Bu sırayla toplam {km}: {time}.', km=far_text(sum(walked), dil), time=time_text(sum(walked), dil)) if len(walked) == len(legs) else t('Bu sırayla yürünecek bölümler toplam {km}: {time}. Uzak duraklar arasında araç gerekir.', km=far_text(sum(walked), dil), time=time_text(sum(walked), dil)) if walked else t('Duraklar birbirinden uzak, aralarında araç gerekir.')

    def onward(i):
        # İkisi de tekneyle gidilen ama yan yana duran duraklar (Railay ve Phra Nang) arasında yürünür.
        near = set(order[i:i + 2]) <= BOAT and legs[i] is not None and legs[i] <= WALK
        if {order[i], order[i + 1], tuple(sorted(order[i:i + 2]))} & BOAT and not near:
            return t('Sonraki durağa tekneyle geçilir')
        if set(order[i:i + 2]) & PATIKA:
            return t('Sonraki durağa patikadan yürünür')
        if legs[i] is not None and legs[i] <= WALK:
            return t('Sonraki durağa {km} · {time}', km=far_text(legs[i], dil), time=time_text(legs[i], dil))
        if set(order[i:i + 2]) & TREN:
            return t('Sonraki durağa dağ treni veya teleferikle çıkılır')
        (a, b), (c, d) = (places[stop][1][1:3] for stop in order[i:i + 2])
        bird = round(11120 * hypot(a - c, (b - d) * cos(radians(a)))) * 10
        # Yürüyüş yolu çok dolanıyorsa araç başka yerden gider (Havana'da liman tüneli); o sayı araca uymaz.
        if (drive := road(*order[i:i + 2])) and drive > WALK:
            return t('Sonraki durak {km} uzakta, araçla git', km=far_text(drive, dil))
        if legs[i] and legs[i] < 4 * bird:
            return t('Sonraki durak {km} uzakta, araçla git', km=far_text(legs[i], dil))
        if tuple(sorted(order[i:i + 2])) in YAKIN:
            return t('Sonraki durak kuş uçuşu {km} uzakta', km=far_text(bird, dil))
        return t('Sonraki durak kuş uçuşu {km} uzakta, araçla git', km=far_text(bird, dil))
    visited = any(row['name'] == city for row in guide.get('visitedPlaces', []))
    out = ['<header><small>%s · %s</small><h1>%s</h1><p>%s</p></header>' % (
        t('GEZDİM') + ' · ' + escape(country) if visited else escape(country), t('{n} NOKTA', n=len(places)), escape(t('{city} gezilecek yerler', city=name)), escape(info['intro'][dil.lang]))]
    photo, image = city_cover(code, guide, city)
    out.append('<figure><img src="%scovers/%s.webp" alt="%s"><figcaption>%s · %s · %s</figcaption></figure>' % (
        root, image, escape(name + ' · ' + country), link(photo['photo'], t('Fotoğraf') + ' · ' + photo['author']), link(photo['licenseUrl'], photo['license']), t('Wikimedia Commons, web için boyutlandırıldı')))
    # kaydet.js bunları da saklar: travel.js şehir sayfasında hangi veriyi okuyorsa o.
    row, first = next(row for row in guide['maps'] if row['city'] == city), guide['maps'][0]['city'] == city
    files = ['guides.json', 'yuru/%s.json' % code] + (['maps/%s.json' % code] if guide.get('atlasFile') else []) + (['sehirler/%s.json' % code] if not row.get('groups') and not (guide.get('atlasFile') and first) else []) + (['google/%s.json' % code] if row.get('list') else [])
    out.append('<div id="cevrimdisi" data-files="%s"></div>' % ' '.join(files))
    out.append('<section id="duraklar"><h2>%s</h2><p>%s</p><ol class="city-stops">' % (
        t('Öne çıkan {n} durak, yürüyüş sırasıyla' if len(walked) == len(legs) else 'Öne çıkan {n} durak, gezi sırasıyla', n=len(order)), lead + (' ' + t('Mesafeler gerçek yürüyüş yolundan, süreler molasız ve düz yola göredir.') if walked else '')))
    eats = [stop for stop, (kind, _) in places.items() if kind in ('Yeme içme', 'Kahve ve tatlı')]
    for i, stop in enumerate(order):
        text, site = info['stops'][stop]
        near = sorted((away, eat) for eat in eats if (away := far(stop, eat)) is not None and away <= 600)[:2]
        at = '%s,%s' % tuple(places[stop][1][1:3])
        out.append('<li><h3>%s</h3><p>%s</p>%s<p class="stop-links">%s</p>%s</li>' % (
            place(stop), escape(text[dil.lang]),
            '<p class="stop-near">%s %s</p>' % (t('Yeme içme için yakında:'), ', '.join('%s (%s)' % (place(eat), far_text(away, dil)) for away, eat in near)) if near else '',
            ' · '.join([link('https://www.google.com/maps/search/?api=1&query=' + quote(at), t('Google Maps’te aç'))] + [link(url, t('Resmi site')) for url in filter(None, [site])]),
            '<p class="stop-next">↓ %s</p>' % onward(i) if i < len(legs) else ''))
    day = [int(part) for part in info['checked'].split('-')]
    out.append('</ol>%s<p class="stop-links">%s</p></section>' % ('<p>%s</p>' % escape(info['more'][dil.lang]) if info['more'] else '', t('Durak bilgileri son kontrol: {day}. Saatler ve ücretler değişebilir.', day=DATES[dil.lang].format(d=day[2], m=t(MONTHS[day[1] - 1]), y=day[0]))))
    out.append('<section id="haritalar"><h2>%s</h2><p>%s</p><div class="map-body"></div></section>' % (t('Harita ve otelinden rota'), t('Haritada {n} nokta var. Otelini yazarsan gezme sırası otelinden başlayarak yeniden kurulur.', n=len(places))))
    out.append('<section id="tatlar"><h2>%s</h2>' % t('Yeme içme'))
    lists = []
    for kind in ('Yeme içme', 'Kahve ve tatlı'):
        close = {eat: min(((away, i) for i, stop in enumerate(order) if (away := far(stop, eat)) is not None), default=(9999, 0)) for eat in eats if places[eat][0] == kind}
        lists.append(sorted((found, eat) for eat, found in close.items() if found[0] <= 1500))
    if sum(map(len, lists)) < 3:  # Duraklar dağınıksa yakında yer çıkmaz: şehrin bütün yerleri yazılır, uzak olanın mesafesi yazılmaz.
        shown = {eat: found for rows in lists for found, eat in rows}
        lists = [[(shown.get(eat, (None, 0)), eat) for eat in eats if places[eat][0] == kind] for kind in ('Yeme içme', 'Kahve ve tatlı')]
    for rows in filter(None, lists):
        out.append('<ul class="city-list">%s</ul>' % ''.join('<li><strong>%s</strong><span>%s</span></li>' % (place(eat), ' · '.join([t(places[eat][1][3].split(' · ')[0])] + ([] if away is None else ['%s: %s' % (place(order[i]), far_text(away, dil))]))) for (away, i), eat in rows))
    out.append('<p class="stop-links">%s</p></section>' % t('Yürüyüş mesafesi en yakın öne çıkan durağa göredir. Yerler açık harita verilerinden derlendi, gitmeden önce açık olduklarını kontrol et.'))
    around = lambda row: t('merkezde') if row['near'][city] < 1 else t('merkeze yoldan {km} km', km=int(row['yol'][city] + .5)) if row['yol'][city] else t('merkeze kuş uçuşu {km} km', km=int(row['near'][city] + .5))
    osm = link('https://www.openstreetmap.org/copyright', t('OpenStreetMap katkıcıları'))
    near = lambda folder: sorted((row for row in json.loads((ROOT / folder / (code + '.json')).read_text(encoding='utf-8')) if city in row['near']), key=lambda row: 0 if row['near'][city] < 1 else row['yol'][city] or row['near'][city])
    routes = near('rotalar') if guide.get('routes') else []
    if routes:
        out.append('<section id="rotalar"><h2>%s</h2><ul class="city-list">%s</ul><p class="stop-links">%s © %s, ODbL 1.0</p></section>' % (t('Yakındaki rotalar'), ''.join(
            '<li><strong>%s</strong><span>%s · %s km · %s. %s</span><a href="%srotalar/%s/%s" download>%s</a></li>' % (escape(dil.route(row['name'], code)), t(row['kind']), dil.number(str(row['km']).replace('.', ',')), around(row), escape(dil.note(row['note'], code)), root, code, row['file'], t('GPX indir ↓')) for row in routes),
            t('Rotalar yerinde denenmedi, gitmeden önce güncel durumu kontrol et. Rota verileri'), osm))
    camps = near('kamp') if guide.get('camps') else []
    if camps:
        out.append('<section id="kamp"><h2>%s</h2><ul class="city-list">%s</ul><p class="stop-links">%s © %s, ODbL 1.0</p></section>' % (t('Yakındaki kamp ve karavan alanları'), ''.join(
            '<li><strong>%s</strong><span>%s · %s</span>%s</li>' % (escape(row['name']), t(row['kind'] + ' alanı'), around(row), link('https://www.google.com/maps/search/?api=1&query=' + quote('%s,%s' % tuple(row['at'])), t('Google Maps’te aç'))) for row in camps),
            t('Yerler açık harita verilerinden derlendi ve yerinde denenmedi. Gitmeden önce açık olduğunu ve karavan kabul ettiğini işletmeye sorunuz. Veriler'), osm))
    home = '../rehber/' + slug(guide['name']) + '.html'
    others = ['<a href="%s">%s</a>' % (slug(row['city']) + '.html' if code + '/' + row['city'] in CITIES else home + '?sehir=' + quote(row['city']) + '#haritalar', escape(dil.city(row['city'], code))) for row in guide['maps'] if row['city'] != city]
    out.append('<section id="diger"><h2>%s</h2><div class="quicklinks">%s</div></section><nav class="tools"><a href="%s">%s</a></nav>' % (t('Bu ülkedeki diğer şehirler'), ''.join(others), home, escape(t('{country} rehberinin tamamı →', country=country))))
    return '\n'.join(out)


def generate_cities(template, out, guides, dil=Dil()):
    """Kendi sayfası olan şehirler, sehir/ klasörüne. Üretilen adresleri ve son kontrol günlerini döndürür."""
    template = Path(template).read_text(encoding='utf-8')
    folder = Path(out) / 'sehir'
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.glob('*.html'):
        old.unlink()
    made = {}
    for key, info in CITIES.items():
        code, city = key.split('/')
        guide, prefix = guides[code], dil.lang + '/' if dil.base else ''
        path = 'sehir/' + slug(city) + '.html'
        if path in made:
            raise ValueError('Aynı adrese düşen iki şehir var: ' + path)
        if not info['intro'] or not all(text for text, _ in info['stops'].values()):
            raise ValueError('sehir.txt içinde %s metni eksik' % city)
        groups = next(groups for name, _, groups in city_groups(code, guide) if name == city)
        name, country, top = dil.city(city, code), dil.country(code, guide['name']), next(row['top'] for row in guide['maps'] if row['city'] == city)
        title = dil.t('{city} gezilecek yerler: harita, yürüyüş rotası ve yeme içme', city=name)
        summary = dil.t('{city} gezilecek yerler: {places}. Duraklar arası gerçek yürüyüş mesafeleri, harita, yeme içme ve otelinden başlayan rota.', city=name, places=', '.join(dil.place(stop, code) for stop in top[:3]))
        share = 'paylasim/' + city_cover(code, guide, city)[1].replace('/', '-') + '.jpg'
        head = tags(title, summary, prefix + path, 'article', share, name + ' · ' + country, lang=dil.lang)
        head += '\n  ' + data('Article', prefix + path, title, dil, trail=[(country, SITE + prefix + 'rehber/' + slug(guide['name']) + '.html')], description=summary, image=SITE + share, about={'@type': 'City', 'name': name}, dateModified=info['checked'])
        page = fill(template, title, summary, head, city_article(code, guide, city, groups, dil), dil.guide_words(code, guide, []) if dil.base else None, 'data-code="%s" data-city="%s"' % (code, escape(city)))
        page = page.replace('<a href="../kesifler.html#rehberler">' + dil.t('← Ülke rehberleri') + '</a>', '<a href="../rehber/%s.html">← %s</a>' % (slug(guide['name']), escape(country)), 1)
        page = page.replace('</main><script', '</main><script src="../' + dil.base + 'kaydet.js" defer></script><script', 1)
        (Path(out) / path).write_text(page, encoding='utf-8')
        made[path] = info['checked']
    return made


def generate_guides(template, out, dil=Dil()):
    """out: Türkçede sitenin kökü, diğer dillerde dil klasörü."""
    template = Path(template).read_text(encoding='utf-8')
    folder = Path(out) / 'rehber'
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.glob('*.html'):
        old.unlink()
    guides = json.loads((ROOT / 'guides.json').read_text(encoding='utf-8'))
    paths = {}
    for code, guide in guides.items():
        path = 'rehber/' + slug(guide['name']) + '.html'
        if path in paths.values():
            raise ValueError('Aynı adrese düşen iki ülke var: ' + path)
        paths[code] = path
        title, summary = dil.t('{name} gezi rehberi: gezilecek yerler ve rotalar' if guide.get('routes') else '{name} gezi rehberi: gezilecek yerler', name=dil.country(code, guide['name'])), summary_of(code, guide, dil)
        cities = [about for _, about, _ in city_groups(code, guide) if about]
        # guides.json içinde "reviewed" tarihi olmayan planlar arama sonuçlarına girmez.
        robots = '<meta name="robots" content="noindex, follow">' if draft(guide) or not dil.text(guide['title']) else ''
        head = tags(title, summary, (dil.lang + '/' if dil.base else '') + path, 'article', 'paylasim/' + code + '.jpg', dil.city(guide['city'], code) + ' · ' + dil.country(code, guide['name']), lang=dil.lang)
        head += '\n  ' + data('Article', (dil.lang + '/' if dil.base else '') + path, title, dil, description=summary, image=SITE + 'paylasim/' + code + '.jpg', about={'@type': 'Country', 'name': dil.country(code, guide['name'])}, **({'dateModified': guide['reviewed']} if guide.get('reviewed') else {}))
        page = fill(template, title, summary, head + ('\n  ' + robots if robots else ''), article(code, guide, dil), dil.guide_words(code, guide, cities) if dil.base else None,
                    'data-code="%s"%s' % (code, ' data-pages="%s"' % escape(json.dumps({city['city']: slug(city['city']) for city in guide['maps'] if code + '/' + city['city'] in CITIES}, ensure_ascii=False)) if any(name.startswith(code + '/') for name in CITIES) else ''))
        (Path(out) / path).write_text(page, encoding='utf-8')
    return guides, paths


def visited_cards(guides, paths, dil=Dil()):
    """Keşifler sayfasında JavaScript'ten önce görünen ülke bağlantıları."""
    codes = sorted((c for c in guides if not guides[c].get('planned')), key=lambda c: slug(dil.country(c, guides[c]['name'])))
    return ''.join('<a href="%s"><img loading="lazy" alt="" src="%scovers/%s.webp"><div><h3>%s ↗</h3><span>%s</span></div></a>' % (
        paths[c], dil.base, c, escape(dil.country(c, guides[c]['name'])), escape(dil.text(guides[c]['title']))) for c in codes)


def share_images(guides, out):
    from PIL import Image, ImageOps
    folder = Path(out) / 'paylasim'
    folder.mkdir(exist_ok=True)
    for name in [*guides, *('sehir/' + slug(key.split('/')[1]) for key in COVERS)]:
        with Image.open(ROOT / 'covers' / (name + '.webp')) as image:
            ImageOps.fit(image.convert('RGB'), (1200, 630), Image.Resampling.LANCZOS).save(folder / (name.replace('/', '-') + '.jpg'), quality=76, optimize=True, progressive=True)


def sitemap(out, guides, paths, posts, extra=(), cities={}):
    rows = [(path, None) for path in ('', 'kesifler.html', 'yazilar.html', 'projeler.html', 'about.html', 'gizlilik.html')]
    rows += [('yazi/' + post['slug'] + '.html', post['day']) for post in posts]
    rows += [(paths[code], guides[code].get('reviewed')) for code in guides if not draft(guides[code])]
    rows += [*cities.items(), *((path, None) for path in extra)]
    body = '\n'.join('<url><loc>%s</loc>%s</url>' % (SITE + path, '<lastmod>%s</lastmod>' % day if day else '') for path, day in rows)
    (Path(out) / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + body + '\n</urlset>\n', encoding='utf-8')
    (Path(out) / 'robots.txt').write_text('User-agent: *\nAllow: /\n\nSitemap: ' + SITE + 'sitemap.xml\n', encoding='utf-8')


if __name__ == '__main__':
    from yazilar import generate
    for name in PAGES:
        path = ROOT / (name + '.html')
        old = path.read_text(encoding='utf-8')
        if shared(old) != old:
            path.write_text(shared(old), encoding='utf-8')
            print('güncellendi', path.name)
    generate(ROOT / 'projeler.html', ROOT, drafts=True)
    guides, paths = generate_guides(ROOT / 'rehber.html', ROOT)
    print(len(paths), 'ülke,', len(generate_cities(ROOT / 'rehber.html', ROOT, guides)), 'şehir sayfası ve yazılar hazır')
