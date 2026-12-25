"""Yayın dosyalarını üretir.

python3 cloud/build.py --pages   blog      → cloud/pages-dist (GitHub Pages)
python3 cloud/build.py           Günlük    → cloud/public (Cloudflare Worker)
"""
from hashlib import sha256
from pathlib import Path
from shutil import copytree, rmtree
import re
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from sayfalar import DOMAIN, SITE, add_tags, generate_guides, share_images, shared, sitemap, visited_cards
from yazilar import generate
from diller import OTHERS, Dil, finish, localize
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
    for name in ('maps', 'sehirler', 'rotalar', 'kamp', 'google', 'covers', 'leaflet', 'bayrak'):
        copytree(ROOT / name, OUT / name)
    for name in 'rehber.html travel.js yorum.js guides.json about.html app.js countries.json gizlilik.html index.html kesifler.html map.js profile.js asistan.js projeler.html style.css'.split():
        put(name, source(name).replace('href="gunluk.html"', 'href="%s/gunluk.html"' % HOST))
    for name in ('profile.js', 'asistan.js'):
        script = (OUT / name).read_text(encoding='utf-8')
        old = "fetch('/api/profile'"
        if old not in script:
            raise ValueError(name + ' içinde bulunamadı: ' + old)
        put(name, script.replace(old, "fetch('%s/api/profile'" % HOST).replace("gunluk:siteBase+'gunluk.html'", "gunluk:'%s/gunluk.html'" % HOST))
    script = (OUT / 'profile.js').read_text(encoding='utf-8')
    for old, new in (("gunluk:'gunluk.html'", "gunluk:'%s/gunluk.html'" % HOST),):
        if old not in script:
            raise ValueError('profile.js içinde bulunamadı: ' + old)
        script = script.replace(old, new)
    put('profile.js', script)
    script = (OUT / 'yorum.js').read_text(encoding='utf-8')
    if "fetch('/api/'" not in script:
        raise ValueError('yorum.js içinde sunucu adresi bulunamadı')
    put('yorum.js', script.replace("fetch('/api/'", "fetch('%s/api/'" % HOST))
    put('gunluk.html', """<!doctype html><html lang="tr"><meta charset="utf-8"><title>Günlük</title>
<meta http-equiv="refresh" content="0;url={0}/gunluk.html">
<a href="{0}/gunluk.html">Günlüğü aç</a></html>""".format(HOST))
    posts = generate(OUT / 'projeler.html', OUT)
    guides, paths = generate_guides(OUT / 'rehber.html', OUT)
    extra = [path for lang in OTHERS for path in translated(lang, guides)]
    put('kesifler.html', (OUT / 'kesifler.html').read_text(encoding='utf-8').replace('<div id="cards"></div>', '<div id="cards">' + visited_cards(guides, paths) + '</div>'))
    for name in ('index', 'kesifler', 'projeler', 'about', 'gizlilik'):
        page = name + '.html'
        put(page, add_tags((OUT / page).read_text(encoding='utf-8'), '' if name == 'index' else page))
    share_images(guides, OUT)
    sitemap(OUT, guides, paths, posts, extra)
    put('404.html', '<!doctype html><html lang="tr"><meta charset="utf-8"><title>Sayfa bulunamadı</title><a href="/">Ana sayfa</a></html>')
    (OUT / '.nojekyll').touch()
    # GitHub Pages özel alan adını bu dosyadan okur, eksik olursa site kapanır.
    put('CNAME', DOMAIN + '\n')


def translated(lang, guides):
    """Bir dilin klasörünü üretir, aramaya açık sayfalarını döndürür."""
    dil, folder = Dil(lang), OUT / lang
    folder.mkdir()
    put(lang + '/sozluk.js', dil.script([guide['title'] for guide in guides.values()]))
    for name in (*TRANSLATED, 'rehber'):
        put(lang + '/' + name + '.html', localize((OUT / (name + '.html')).read_text(encoding='utf-8'), dil))
    posts = generate(folder / 'projeler.html', folder, dil=dil)
    paths = generate_guides(folder / 'rehber.html', folder, dil)[1]
    for name in TRANSLATED:
        page = lang + '/' + name + '.html'
        html = (OUT / page).read_text(encoding='utf-8').replace('<div id="cards"></div>', '<div id="cards">' + visited_cards(guides, paths, dil) + '</div>')
        put(page, add_tags(html, page, dil=dil))
    return [lang + '/' + name + '.html' for name in (*TRANSLATED, 'yazilar')] + [lang + '/yazi/' + post['slug'] + '.html' for post in posts if not post.get('original')] + [lang + '/' + path for path in paths.values() if 'name="robots"' not in (folder / path).read_text(encoding='utf-8')]


def journal():
    """Worker'da yalnızca Günlük durur, blog sayfalarını worker.mjs asıl siteye yönlendirir."""
    for name in ('gunluk.html', 'gizlilik.html', 'account.js', 'app.js', 'style.css'):
        text = source(name)
        if name.endswith('.html'):
            text = re.sub(r'href="((?:[a-z]{2}/)?(?:index|projeler|kesifler|about|yazilar))\.html', lambda m: 'href="' + SITE + m[1] + '.html', text)
        put(name, text)
    put('gunluk.html', add_tags((OUT / 'gunluk.html').read_text(encoding='utf-8'), 'gunluk.html', site=HOST + '/'))
    put('gizlilik.html', add_tags((OUT / 'gizlilik.html').read_text(encoding='utf-8'), 'gizlilik.html'))
    copytree(ROOT / 'bayrak', OUT / 'bayrak')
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
