"""Ülke rehberi sayfalarını, paylaşım etiketlerini ve site haritasını üretir.

Yerelde: python3 sayfalar.py  (rehber/ klasörü ve taslaklar dahil yazılar)
Yayında: cloud/build.py bu modülü çağırır.
"""
from html import escape, unescape
from pathlib import Path
import json
import re
import unicodedata

from diller import LOCALES, Dil

ROOT = Path(__file__).resolve().parent
DOMAIN = 'baranlarinyasin.com'
SITE = 'https://' + DOMAIN + '/'
SHARE = 'paylasim.jpg'
PROFILES = ['https://github.com/yasinbaran', 'https://www.linkedin.com/in/yasinbaran/', 'https://www.instagram.com/baranlarinyasin/', 'https://www.youtube.com/channel/UCwLr0K66ILVKxOx46y0lSNw']
PAGES = ('index', 'kesifler', 'projeler', 'about', 'gizlilik', 'gunluk', 'rehber')


def slug(name):
    """app.js içindeki guideUrl ile aynı sonucu vermelidir."""
    name = unicodedata.normalize('NFD', name.lower())
    name = ''.join(c for c in name if not unicodedata.combining(c)).replace('ı', 'i')
    return re.sub(r'[^a-z0-9]+', '-', name).strip('-')


def data(kind, path, title, dil=Dil(), **more):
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
        items = [
            {'@type': kind, 'headline': title, 'url': url, 'mainEntityOfPage': url, 'inLanguage': dil.lang, 'author': {'@id': person['@id']}, **more},
            person,
            {'@type': 'BreadcrumbList', 'itemListElement': [
                {'@type': 'ListItem', 'position': 1, 'name': dil.t(name), 'item': SITE + folder + parent + '.html'},
                {'@type': 'ListItem', 'position': 2, 'name': more['about']['name'] if 'about' in more else title, 'item': url}]},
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
        out.append('<h3>%s</h3><p>%s</p>' % (escape(dil.city(city, code)), escape(' '.join(filter(None, [
            dil.text(about), t('Öne çıkan duraklar:') + ' %s.' % ', '.join(places) if places else ''])))))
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
        page = nested(template, deep=bool(dil.base))
        if dil.base:
            words = json.dumps(dil.guide_words(code, guide, cities), ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
            page = page.replace('</head>', '  <script type="application/json" id="metin">' + words + '</script>\n</head>', 1)
        page = re.sub(r'\s*<meta name="robots"[^>]*>', '', page)
        page = re.sub(r'<title>.*?</title>', lambda m: '<title>' + escape(title) + ' — Yasin Baran</title>\n  ' + head + ('\n  ' + robots if robots else ''), page)
        page = re.sub(r'<meta name="description"[^>]*>', lambda m: '<meta name="description" content="' + escape(summary) + '">', page)
        page, count = re.subn(r'<article id="guide">.*?</article>', lambda m: '<article id="guide" data-code="%s" data-root="../">\n%s\n</article>' % (code, article(code, guide, dil)), page, flags=re.S)
        if count != 1:
            raise ValueError('rehber.html içinde #guide bulunamadı')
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
    for code in guides:
        with Image.open(ROOT / 'covers' / (code + '.webp')) as image:
            ImageOps.fit(image.convert('RGB'), (1200, 630), Image.Resampling.LANCZOS).save(folder / (code + '.jpg'), quality=76, optimize=True, progressive=True)


def sitemap(out, guides, paths, posts, extra=()):
    rows = [(path, None) for path in ('', 'kesifler.html', 'yazilar.html', 'projeler.html', 'about.html', 'gizlilik.html')]
    rows += [('yazi/' + post['slug'] + '.html', post['day']) for post in posts]
    rows += [(paths[code], guides[code].get('reviewed')) for code in guides if not draft(guides[code])]
    rows += [(path, None) for path in extra]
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
    print(len(generate_guides(ROOT / 'rehber.html', ROOT)[1]), 'ülke sayfası ve yazılar hazır')
