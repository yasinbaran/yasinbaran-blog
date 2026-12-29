"""Yayın dosyalarını üretir.

python3 cloud/build.py --pages   blog      → cloud/pages-dist (GitHub Pages)
python3 cloud/build.py           Günlük    → cloud/public (Cloudflare Worker)
"""
from hashlib import sha256
from pathlib import Path
from shutil import copytree, rmtree
from urllib.parse import urljoin
import re
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from sayfalar import DOMAIN, SITE, add_tags, generate_cities, generate_guides, share_images, shared, sitemap, visited_cards
from yazilar import generate
from diller import LANGS, OTHERS, Dil, finish, localize
from diller import PAGES as TRANSLATED

PAGES = '--pages' in sys.argv
HOST = 'https://gunluk.baranlarinyasin.com'
OUT = ROOT / 'cloud' / ('pages-dist' if PAGES else 'public')
# Yerel sunucudaki Qwen anlatımı yayında Cloudflare'e çevrilir.
WORDS = [
    ('Mac’teki hesabında', 'Cloudflare üzerindeki özel hesabında'), ('Bu Mac’te', 'Bulutta'),
    ('bu Mac’te çalışan Qwen', 'Cloudflare Workers AI'), ('Qwen’e', 'Cloudflare Workers AI hizmetine'),
    ('Qwen', 'Yapay zekâ'), ('Yerel model', 'Yapay zekâ'),
    ('site sunucusundaki Cloudflare', 'Cloudflare'), ('},4000);', '},12000);'),
]


def put(name, text):
    (OUT / name).write_text(text, encoding='utf-8')


def source(name):
    text = (ROOT / name).read_text(encoding='utf-8')
    if name.endswith('.html'):
        text = shared(text)
    for old, new in WORDS:
        text = text.replace(old, new)
    return text


def versions():
    """Dosya değişince adresi de değişir, tarayıcı eski kopyayı kullanmaz."""
    for page in OUT.rglob('*.html'):
        def stamp(match):
            return '%s?v=%s"' % (match[1], sha256((page.parent / match[2]).read_bytes()).hexdigest()[:8])
        page.write_text(re.sub(r'((?:href|src)="((?:\.\./)*[a-z]+\.(?:css|js)))"', stamp, page.read_text(encoding='utf-8')), encoding='utf-8')


def blog():
    for name in ('maps', 'sehirler', 'rotalar', 'kamp', 'yuru', 'google', 'covers', 'leaflet', 'bayrak'):
        copytree(ROOT / name, OUT / name)
    for name in 'rehber.html travel.js gezi.js yorum.js kaydet.js cevrimdisi.js guides.json about.html app.js countries.json gizlilik.html index.html kesifler.html map.js profile.js asistan.js projeler.html style.css'.split():
        put(name, source(name).replace('href="gunluk.html"', 'href="%s/gunluk.html"' % HOST))
    for name in ('profile.js', 'asistan.js'):
        script = (OUT / name).read_text(encoding='utf-8')
        old = "fetch('/api/profile'"
        if old not in script:
            raise ValueError(name + ' içinde bulunamadı: ' + old)
        put(name, script.replace(old, "fetch('%s/api/profile'" % HOST).replace("gunluk:'gunluk.html'}", "gunluk:'%s/'+siteLang+'/gunluk.html'}" % HOST if name == 'asistan.js' else "gunluk:'%s/gunluk.html'}" % HOST))
    script = (OUT / 'yorum.js').read_text(encoding='utf-8')
    if "fetch('/api/'" not in script:
        raise ValueError('yorum.js içinde sunucu adresi bulunamadı')
    put('yorum.js', script.replace("fetch('/api/'", "fetch('%s/api/'" % HOST))
    redirect('gunluk.html', 'tr', 'Günlük')
    posts = generate(OUT / 'projeler.html', OUT)
    guides, paths = generate_guides(OUT / 'rehber.html', OUT)
    cities = generate_cities(OUT / 'rehber.html', OUT, guides)
    extra = [path for lang in OTHERS for path in translated(lang, guides)]
    put('kesifler.html', (OUT / 'kesifler.html').read_text(encoding='utf-8').replace('<div id="cards"></div>', '<div id="cards">' + visited_cards(guides, paths) + '</div>'))
    for name in ('index', 'kesifler', 'projeler', 'about', 'gizlilik'):
        page = name + '.html'
        put(page, add_tags((OUT / page).read_text(encoding='utf-8'), '' if name == 'index' else page))
    share_images(guides, OUT)
    sitemap(OUT, guides, paths, posts, extra, cities)
    not_found(guides, paths)
    (OUT / '.nojekyll').touch()
    # GitHub Pages özel alan adını bu dosyadan okur, eksik olursa site kapanır.
    put('CNAME', DOMAIN + '\n')


def not_found(guides, paths):
    """GitHub Pages olmayan her adreste kökteki 404.html dosyasını açar, sayfa ilk klasöre bakıp kendi diline geçer."""
    html = source('404.html').replace('href="gunluk.html"', 'href="%s/gunluk.html"' % HOST)
    for lang in LANGS:
        dil = Dil(lang)
        page = html if lang == 'tr' else localize(html, dil).replace(HOST + '/gunluk.html', HOST + '/' + lang + '/gunluk.html')
        links = ' · '.join('<a href="%s">%s</a>' % (paths[code], dil.country(code, guides[code]['name'])) for code in ('ITA', 'PRT', 'FRA', 'ESP', 'TUR'))
        put(('' if lang == 'tr' else lang + '/') + '404.html', page.replace('<!-- rehberler -->', '<p class="outlinks">%s %s</p>' % (dil.t('Ya da bir rehbere göz at:'), links)))


def absolute():
    """404 sayfası her klasörde açılabildiği için adresleri site kökünden başlar, dil seçimi ana sayfalara gider."""
    for lang in LANGS:
        file = OUT / ('' if lang == 'tr' else lang) / '404.html'
        html = file.read_text(encoding='utf-8').replace('data-base="../"', 'data-base="/"').replace('404.html" lang=', 'index.html" lang=')
        file.write_text(re.sub(r'(href|src)="(?!https?:|/)([^"]+)"', lambda m: '%s="%s"' % (m[1], urljoin('/' if lang == 'tr' else '/%s/' % lang, m[2])), html), encoding='utf-8')


def redirect(name, lang, title):
    put(name, """<!doctype html><html lang="{0}"><meta charset="utf-8"><title>{1}</title>
<meta http-equiv="refresh" content="0;url={2}">
<a href="{2}">{1}</a></html>""".format(lang, title, HOST + '/' + name))


def translated(lang, guides):
    """Bir dilin klasörünü üretir, aramaya açık sayfalarını döndürür."""
    dil, folder = Dil(lang), OUT / lang
    folder.mkdir()
    put(lang + '/sozluk.js', dil.script([guide['title'] for guide in guides.values()]))
    redirect(lang + '/gunluk.html', lang, dil.t('Günlük'))
    for name in (*TRANSLATED, 'rehber'):
        put(lang + '/' + name + '.html', localize((OUT / (name + '.html')).read_text(encoding='utf-8'), dil).replace(HOST + '/gunluk.html', HOST + '/' + lang + '/gunluk.html'))
    posts = generate(folder / 'projeler.html', folder, dil=dil)
    paths = generate_guides(folder / 'rehber.html', folder, dil)[1]
    cities = generate_cities(folder / 'rehber.html', folder, guides, dil)
    for name in TRANSLATED:
        page = lang + '/' + name + '.html'
        html = (OUT / page).read_text(encoding='utf-8').replace('<div id="cards"></div>', '<div id="cards">' + visited_cards(guides, paths, dil) + '</div>')
        put(page, add_tags(html, page, dil=dil))
    return [lang + '/' + name + '.html' for name in (*TRANSLATED, 'yazilar')] + [lang + '/yazi/' + post['slug'] + '.html' for post in posts if not post.get('original')] + [lang + '/' + path for path in cities] + [lang + '/' + path for path in paths.values() if 'name="robots"' not in (folder / path).read_text(encoding='utf-8')]


def journal():
    """Worker'da yalnızca Günlük durur, blog sayfalarını worker.mjs asıl siteye yönlendirir."""
    for name in ('account.js', 'app.js', 'style.css'):
        put(name, source(name))
    copytree(ROOT / 'bayrak', OUT / 'bayrak')
    for lang in LANGS:
        dil, folder = Dil(lang), '' if lang == 'tr' else lang + '/'
        if folder:
            (OUT / lang).mkdir()
            put(folder + 'sozluk.js', dil.journal())
        for name, home in (('gunluk.html', HOST + '/'), ('gizlilik.html', SITE)):
            text = source(name)
            if folder:
                # Menüdeki "Günlük" sayfanın adı, sekmedeki ise tek günün görünümüdür.
                text = localize(text.replace('aria-controls="daily-view">Günlük<', 'aria-controls="daily-view">Günlük görünüm<'), dil)
            text = re.sub(r'href="((?:index|projeler|kesifler|about|yazilar)\.html)', lambda m: 'href="' + SITE + folder + m[1], text)
            put(folder + name, add_tags(text, folder + name, site=home, dil=dil))
    finish(OUT, HOST + '/')
    put('_headers', '/*\n  X-Frame-Options: DENY\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n  Strict-Transport-Security: max-age=31536000\n')


if OUT.exists():
    rmtree(OUT)
OUT.mkdir()
for name in ('simge.svg', 'simge.png', 'paylasim.jpg'):
    (OUT / name).write_bytes((ROOT / name).read_bytes())
blog() if PAGES else journal()
if PAGES:
    finish(OUT, SITE)
versions()
if PAGES:
    absolute()
