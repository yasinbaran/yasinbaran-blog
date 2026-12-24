"""Ülke rehberi sayfalarını, paylaşım etiketlerini ve site haritasını üretir.

Yerelde: python3 sayfalar.py  (rehber/ klasörü ve taslaklar dahil yazılar)
Yayında: cloud/build.py bu modülü çağırır.
"""
from html import escape, unescape
from pathlib import Path
import json
import re
import unicodedata

ROOT = Path(__file__).resolve().parent
DOMAIN = 'baranlarinyasin.com'
SITE = 'https://' + DOMAIN + '/'
SHARE = 'paylasim.jpg'
PAGES = ('index', 'kesifler', 'projeler', 'about', 'gizlilik', 'gunluk', 'rehber')


def slug(name):
    """app.js içindeki guideUrl ile aynı sonucu vermelidir."""
    name = unicodedata.normalize('NFD', name.lower())
    name = ''.join(c for c in name if not unicodedata.combining(c)).replace('ı', 'i')
    return re.sub(r'[^a-z0-9]+', '-', name).strip('-')


def tags(title, summary, path, kind='website', image=SHARE, alt='Dağların arasında gün batımında park etmiş bir karavan', site=SITE):
    return '\n  '.join([
        '<link rel="canonical" href="%s">' % escape(site + path),
        '<meta property="og:site_name" content="Yasin Baran">',
        '<meta property="og:type" content="%s">' % kind,
        '<meta property="og:title" content="%s">' % escape(title),
        '<meta property="og:description" content="%s">' % escape(summary),
        '<meta property="og:url" content="%s">' % escape(site + path),
        '<meta property="og:locale" content="tr_TR">',
        '<meta property="og:image" content="%s">' % escape(SITE + image),
        '<meta property="og:image:alt" content="%s">' % escape(alt),
        '<meta name="twitter:card" content="summary_large_image">',
    ])


def add_tags(html, path, site=SITE):
    """Elle yazılmış bir sayfaya kendi başlığından ve açıklamasından etiket ekler."""
    title = unescape(re.search(r'<title>(.*?)</title>', html)[1])
    summary = unescape(re.search(r'<meta name="description" content="([^"]*)">', html)[1])
    return html.replace('</title>', '</title>\n  ' + tags(title, summary, path, site=site), 1)


def nested(html):
    """Alt klasördeki sayfalar için göreli adresleri bir üst klasöre taşır."""
    return re.sub(r'(href|src)="(?!https?:|#|\.\./)', r'\1="../', html)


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


def summary_of(code, guide):
    names = [city['city'] for city in guide['maps']]
    kind = 'gezi planı taslağı' if draft(guide) else 'gezi planı' if guide.get('planned') else 'gezi rehberi'
    parts = ['şehir haritaları' if len(names) > 1 else 'şehir haritası'] + ['yürüyüş ve bisiklet rotaları'] * bool(guide.get('routes')) + ['kamp ve karavan alanları'] * bool(guide.get('camps'))
    return '%s %s: %s için %s ve yerel tatlar. %s.' % (
        guide['name'], kind, ', '.join(names[:3]), ', '.join(parts), guide['title'].rstrip('.'))


def article(code, guide):
    """travel.js yüklenene kadar görünen, arama motorlarının da okuduğu içerik."""
    planned = guide.get('planned')
    cities = list(city_groups(code, guide))
    out = ['<header><small>%s · %d ŞEHİR · %d NOKTA</small><h1>%s</h1><p>%s</p></header>' % (
        'GEZECEĞİM' if planned else 'GEZDİM', len(cities), sum(len(group[2]) for _, _, groups in cities for group in groups), escape(guide['name']), escape(guide['title']))]
    if guide.get('caution') or code == 'UKR':
        out.append('<aside>Bu rehber geleceğe yönelik bir taslak. Plan yapmadan önce %s</aside>' % link(
            'https://www.mfa.gov.tr/seyahat-duyurulari.tr.mfa', 'Dışişleri Bakanlığı seyahat duyurularını kontrol et'))
    out.append('<figure><img src="../covers/%s.webp" alt="%s"><figcaption>%s · %s · Wikimedia Commons, web için boyutlandırıldı</figcaption></figure>' % (
        code, escape(guide['city'] + ' · ' + guide['name']), link(guide['photo'], 'Fotoğraf · ' + guide['author']), link(guide['licenseUrl'], guide['license'])))
    if guide.get('visitedPlaces'):
        out.append('<section><h2>Gezdiğim yerler</h2>%s</section>' % ''.join('<p>%s</p>' % escape(p['name']) for p in guide['visitedPlaces']))
    out.append('<section id="haritalar"><h2>Gezilecek yerler</h2>')
    for city, about, groups in cities:
        places = [place[0] for group in groups if group[0] in ('Tarih ve kültür', 'Manzara', 'Parklar') for place in group[2]][:6]
        about = about or next((day[3] for day in guide['days'] if day[0].split(',')[0] == city), '')
        out.append('<h3>%s</h3><p>%s</p>' % (escape(city), escape(' '.join(filter(None, [
            about, 'Öne çıkan duraklar: %s.' % ', '.join(places) if places else ''])))))
    out.append('<p>%sDuraklar açık harita kaynaklarından derlendi. Gitmeden önce açık olduklarını kontrol et.</p></section>' % ('Bu ülkeyi henüz gezmedim. ' if planned else ''))
    if guide.get('routes'):
        routes = json.loads((ROOT / 'rotalar' / (code + '.json')).read_text(encoding='utf-8'))
        kinds = [kind for kind in ('Yürüyüş', 'Bisiklet', 'Koşu') if any(route['kind'] == kind for route in routes)]
        kinds = kinds[:1] + [kind.lower() for kind in kinds[1:]]
        out.append('<section id="rotalar"><h2>%s rotaları</h2>' % ' ve '.join(filter(None, [', '.join(kinds[:-1]), kinds[-1]])))
        for route in routes:
            out.append('<h3>%s</h3><p>%s · %s · %s km. %s <a href="../rotalar/%s/%s" download>GPX indir</a></p>' % (
                escape(route['name']), route['kind'], escape(route['place']), str(route['km']).replace('.', ','), escape(route['note']), code, route['file']))
        out.append('<p>Rotalar yerinde denenmedi, gitmeden önce güncel durumu kontrol et. Rota verileri © %s, ODbL 1.0</p></section>' % link('https://www.openstreetmap.org/copyright', 'OpenStreetMap katkıcıları'))
    if guide.get('camps'):
        camps = json.loads((ROOT / 'kamp' / (code + '.json')).read_text(encoding='utf-8'))
        out.append('<section id="kamp"><h2>Kamp ve karavan alanları</h2>')
        for city, _, _ in cities:
            near = sorted((camp for camp in camps if city in camp['near']), key=lambda camp: camp['near'][city])
            if near:
                out.append('<h3>%s çevresi</h3><p>%s.</p>' % (escape(city), escape(', '.join(camp['name'] for camp in near))))
        out.append('<p>Yerler yerinde denenmedi, gitmeden önce açık olduklarını ve karavan kabul ettiklerini işletmeye sorunuz. Veriler © %s, ODbL 1.0</p></section>' % link('https://www.openstreetmap.org/copyright', 'OpenStreetMap katkıcıları'))
    out.append('<section class="flavours"><div><small>YEREL MUTFAK</small><h2>Ne yenir?</h2><p>%s</p></div><div><small>İÇECEKLER</small><h2>Ne içilir?</h2><p>%s</p></div></section>' % (
        escape(guide['food']), escape(guide['drink'])))
    return '\n'.join(out)


def generate_guides(template, out):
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
        title, summary = guide['name'] + ' gezi rehberi', summary_of(code, guide)
        # guides.json içinde "reviewed" tarihi olmayan planlar arama sonuçlarına girmez.
        robots = '<meta name="robots" content="noindex, follow">' if draft(guide) else ''
        head = tags(title, summary, path, 'article', 'paylasim/' + code + '.jpg', guide['city'] + ' · ' + guide['name'])
        page = nested(template)
        page = re.sub(r'\s*<meta name="robots"[^>]*>', '', page)
        page = re.sub(r'<title>.*?</title>', lambda m: '<title>' + escape(title) + ' — Yasin Baran</title>\n  ' + head + ('\n  ' + robots if robots else ''), page)
        page = re.sub(r'<meta name="description"[^>]*>', lambda m: '<meta name="description" content="' + escape(summary) + '">', page)
        page, count = re.subn(r'<article id="guide">.*?</article>', lambda m: '<article id="guide" data-code="%s" data-root="../">\n%s\n</article>' % (code, article(code, guide)), page, flags=re.S)
        if count != 1:
            raise ValueError('rehber.html içinde #guide bulunamadı')
        (Path(out) / path).write_text(page, encoding='utf-8')
    return guides, paths


def visited_cards(guides, paths):
    """Keşifler sayfasında JavaScript'ten önce görünen ülke bağlantıları."""
    codes = sorted((c for c in guides if not guides[c].get('planned')), key=lambda c: slug(guides[c]['name']))
    return ''.join('<a href="%s"><img loading="lazy" alt="" src="covers/%s.webp"><div><h3>%s ↗</h3><span>%s</span></div></a>' % (
        paths[c], c, escape(guides[c]['name']), escape(guides[c]['title'])) for c in codes)


def share_images(guides, out):
    from PIL import Image, ImageOps
    folder = Path(out) / 'paylasim'
    folder.mkdir(exist_ok=True)
    for code in guides:
        with Image.open(ROOT / 'covers' / (code + '.webp')) as image:
            ImageOps.fit(image.convert('RGB'), (1200, 630), Image.Resampling.LANCZOS).save(folder / (code + '.jpg'), quality=76, optimize=True, progressive=True)


def sitemap(out, guides, paths, posts):
    rows = [(path, None) for path in ('', 'kesifler.html', 'yazilar.html', 'projeler.html', 'about.html', 'gizlilik.html')]
    rows += [('yazi/' + post['slug'] + '.html', post['day']) for post in posts]
    rows += [(paths[code], guides[code].get('reviewed')) for code in guides if not draft(guides[code])]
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
