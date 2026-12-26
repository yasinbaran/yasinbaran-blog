"""yazilar/*.md dosyalarından yazı sayfalarını, listeyi ve RSS akışını üretir.

Yerelde: python3 yazilar.py  (taslaklar dahil)
Yayında: cloud/build.py bu modülü çağırır (taslaklar hariç)
"""
from datetime import date, datetime, timezone
from email.utils import format_datetime
from html import escape
from pathlib import Path
from shutil import copy2
import re

from diller import Dil
from sayfalar import SITE, nested, tags

ROOT = Path(__file__).resolve().parent
MONTHS = 'Ocak Şubat Mart Nisan Mayıs Haziran Temmuz Ağustos Eylül Ekim Kasım Aralık'.split()
DATES = {'tr': '{d} {m} {y}', 'en': '{d} {m} {y}', 'es': '{d} de {m} de {y}', 'de': '{d}. {m} {y}', 'pt': '{d} de {m} de {y}', 'it': '{d} {m} {y}'}
IMAGE = re.compile(r'!\[([^\]]*)\]\(([^)\s]+)\)')


def inline(text):
    """Vurgu, kod ve bağlantılar. Diğer her şey düz metin olarak kaçışlanır."""
    kept = []

    def keep(html):
        kept.append(html)
        return '\0%d\0' % (len(kept) - 1)

    def link(match):
        label, url = match.groups()
        if not re.match(r'https?://|mailto:|#|(?:\.\./)?[\w-]+\.html', url):
            raise ValueError('Desteklenmeyen bağlantı: ' + url)
        extra = ' target="_blank" rel="noopener noreferrer"' if url.startswith('http') else ''
        return keep('<a href="%s"%s>' % (escape(url), extra)) + label + keep('</a>')

    text = text.replace('\0', '')
    text = re.sub(r'`([^`]+)`', lambda m: keep('<code>' + escape(m[1]) + '</code>'), text)
    text = re.sub(r'\[([^\]]+)\]\(([^)\s]+)\)', link, text)
    text = escape(text, quote=False)
    text = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', text)
    text = re.sub(r'\*(.+?)\*', r'<em>\1</em>', text)
    return re.sub('\0(\\d+)\0', lambda m: kept[int(m[1])], text)


def figure(match):
    alt, name = match.groups()
    if not re.fullmatch(r'gorsel/[a-z0-9-]+\.(?:webp|jpg|png)', name) or not (ROOT / 'yazilar' / name).is_file():
        raise ValueError('Görsel bulunamadı: ' + name)
    if not alt:
        raise ValueError('Görsel açıklaması eksik: ' + name)
    return '<figure><img loading="lazy" src="%s" alt="%s"></figure>' % (name, escape(alt))


def markdown(source):
    blocks = []
    # Kod blokları boş satır içerebildiği için önce ayrılır.
    for part in re.split(r'(^```[^\n]*\n.*?^```$)', source, flags=re.S | re.M):
        if part.startswith('```'):
            blocks.append('<pre><code>' + escape(part.split('\n', 1)[1][:-3]) + '</code></pre>')
            continue
        for block in re.split(r'\n\s*\n', part.strip()):
            lines = [line.strip() for line in block.splitlines()]
            if not lines:
                continue
            heading = re.fullmatch(r'(#{2,3}) (.+)', block.strip())
            image = IMAGE.fullmatch(block.strip())
            if heading:
                level = len(heading[1])
                blocks.append('<h%d>%s</h%d>' % (level, inline(heading[2]), level))
            elif image:
                blocks.append(figure(image))
            elif all(line.startswith('- ') for line in lines):
                blocks.append('<ul>' + ''.join('<li>' + inline(line[2:]) + '</li>' for line in lines) + '</ul>')
            elif all(re.match(r'\d+\. ', line) for line in lines):
                blocks.append('<ol>' + ''.join('<li>' + inline(line.split('. ', 1)[1]) + '</li>' for line in lines) + '</ol>')
            elif all(line.startswith('>') for line in lines):
                blocks.append('<blockquote><p>' + inline(' '.join(line[1:].strip() for line in lines)) + '</p></blockquote>')
            else:
                blocks.append('<p>' + inline(' '.join(lines)) + '</p>')
    return '\n'.join(blocks)


def read(path, base=None):
    """base: çevirinin Türkçe aslı; tarih ve taslak bilgisi oradan gelir."""
    match = re.fullmatch(r'---\n(.*?)\n---\n(.*)', path.read_text(encoding='utf-8'), flags=re.S)
    if not match:
        raise ValueError(path.name + ': başlık bilgileri (---) eksik')
    meta = {}
    for line in match[1].splitlines():
        key, _, value = line.partition(':')
        meta[key.strip()] = value.strip()
    if base:
        meta.update(tarih=base['day'].isoformat(), taslak='evet' if base['draft'] else 'hayir')
    for key in ('baslik', 'tarih', 'ozet', 'konu'):
        if not meta.get(key):
            raise ValueError(path.name + ': "' + key + '" alanı eksik')
    if not re.fullmatch(r'[a-z0-9-]+', path.stem):
        raise ValueError(path.name + ': dosya adında yalnızca a-z, 0-9 ve tire kullan')
    if meta.get('taslak', 'hayir') not in ('evet', 'hayir'):
        raise ValueError(path.name + ': "taslak" alanı evet veya hayir olmalı')
    try:
        day = date.fromisoformat(meta['tarih'])
        body = markdown(match[2])
    except ValueError as error:
        raise ValueError(path.name + ': ' + str(error))
    words = len(re.findall(r'\w+', match[2]))
    return {
        'slug': path.stem, 'title': meta['baslik'], 'summary': meta['ozet'], 'topic': meta['konu'],
        'draft': meta.get('taslak') == 'evet', 'day': day, 'body': body,
        'minutes': max(1, round(words / 200)),
    }


def page(template, title, summary, main, path, kind='website', dil=Dil()):
    """projeler.html sayfasının üst ve alt bölümünü kullanır, böylece menü tek yerde kalır."""
    head, rest = template.split('<main', 1)
    foot = rest.split('</main>', 1)[1]
    head = re.sub(r'<title>.*?</title>', lambda m: '<title>' + escape(title) + ' — Yasin Baran</title>', head)
    extra = [
        '<link rel="alternate" type="application/rss+xml" title="Yasin Baran — %s" href="feed.xml">' % dil.t('Yazılar'),
        tags(title, summary, (dil.lang + '/' if dil.base else '') + path, kind, lang=dil.lang, alt=dil.t('Dağların arasında gün batımında park etmiş bir karavan')),
    ]
    head = re.sub(r'<meta name="description"[^>]*>', lambda m: '<meta name="description" content="' + escape(summary) + '">\n  ' + '\n  '.join(extra), head)
    head = head.replace(' active" aria-current="page"', '"')
    head = head.replace('class="nav-link" href="yazilar.html"', 'class="nav-link active" aria-current="page" href="yazilar.html"')
    if 'aria-current="page" href="yazilar.html"' not in head:
        raise ValueError('Menüde Yazılar bağlantısı bulunamadı')
    if '/' in path:
        head, foot = nested(head, deep=bool(dil.base)), nested(foot, deep=bool(dil.base))
    return head + main + foot


def date_text(post, dil):
    day = post['day']
    return DATES[dil.lang].format(d=day.day, m=dil.t(MONTHS[day.month - 1]), y=day.year)


def translated(post, dil):
    """Yazının yazilar/<dil>/ içindeki çevirisi. Çevirisi yoksa liste Türkçe aslına bağlanır."""
    file = ROOT / 'yazilar' / dil.lang / (post['slug'] + '.md')
    if not file.is_file():
        return {**post, 'original': True}
    found = read(file, post)
    # Dil sayfaları bir klasör daha derinde; yazılar arası bağlantılar aynı kalır.
    found['body'] = found['body'].replace('href="../gunluk.html"', 'href="../../gunluk.html"').replace('href="../gizlilik.html"', 'href="../../gizlilik.html"')
    return found


def generate(template, out, drafts=False, dil=Dil()):
    """out: Türkçede sitenin kökü, diğer dillerde dil klasörü."""
    t, site = dil.t, SITE + (dil.lang + '/' if dil.base else '')
    template = Path(template).read_text(encoding='utf-8')
    out = Path(out)
    posts = [read(path) for path in (ROOT / 'yazilar').glob('*.md') if path.name != 'README.md']
    posts = sorted((post for post in posts if drafts or not post['draft']), key=lambda p: (p['day'], p['slug']), reverse=True)
    if dil.base:
        posts = [translated(post, dil) for post in posts]
    folder = out / 'yazi'
    (folder / 'gorsel').mkdir(parents=True, exist_ok=True)
    for old in [*folder.glob('*.html'), *(folder / 'gorsel').glob('*.*')]:
        old.unlink()
    rows, items = [], []
    for post in posts:
        label = ' · ' + t('Türkçe yazı') if post.get('original') else ' · Taslak' if post['draft'] else ''
        path = 'yazi/' + post['slug'] + '.html'
        when, minutes = date_text(post, dil), t('{n} dk okuma', n=post['minutes'])
        rows.append('<a href="%s"><small>%s%s</small><h2>%s</h2><div><p>%s</p><p class="post-meta"><time datetime="%s">%s</time> · %s</p></div></a>' % (
            (dil.base if post.get('original') else '') + path, escape(post['topic']), label, escape(post['title']), escape(post['summary']), post['day'], when, minutes))
        if post.get('original'):
            continue
        for name in re.findall(r'src="(gorsel/[^"]+)"', post['body']):
            copy2(ROOT / 'yazilar' / name, folder / name)
        main = '''<main class="folio post">
<a class="post-back" href="../yazilar.html">← %s</a>
<article>
<header><small>%s%s</small><h1>%s</h1><p class="post-lead">%s</p>
<p class="post-meta"><time datetime="%s">%s</time> · %s</p></header>
<div class="post-body">
%s
</div>
</article>
</main>''' % (t('Yazılar'), escape(post['topic']), label, escape(post['title']), escape(post['summary']), post['day'], when, minutes, post['body'])
        (out / path).write_text(page(template, post['title'], post['summary'], main, path, 'article', dil), encoding='utf-8')
        moment = datetime(post['day'].year, post['day'].month, post['day'].day, 9, tzinfo=timezone.utc)
        items.append('<item><title>%s</title><link>%s</link><guid>%s</guid><pubDate>%s</pubDate><description>%s</description></item>' % (
            escape(post['title']), site + path, site + path, format_datetime(moment), escape(post['summary'])))
    listing = '<div class="worklist">\n' + '\n'.join(rows) + '\n</div>' if rows else '<p>' + t('İlk yazı yolda.') + '</p>'
    summary = t('Yasin Baran’ın yazılım, seyahat ve hareket üzerine yazıları.')
    main = '''<main class="folio">
<p class="eyebrow">%s</p><h1>%s</h1>
<p>%s</p>
%s
<a class="text-link" href="feed.xml">%s</a>
</main>''' % (t('NOT DEFTERİ'), t('Yazılar'), t('Yazılımdan, yoldan ve hareketten notlar.'), listing, t('RSS ile takip et'))
    (out / 'yazilar.html').write_text(page(template, t('Yazılar'), summary, main, 'yazilar.html', dil=dil), encoding='utf-8')
    (out / 'feed.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Yasin Baran — %s</title><link>%syazilar.html</link><description>%s</description><language>%s</language>\n%s\n</channel></rss>\n' % (
        t('Yazılar'), site, escape(summary), dil.lang, '\n'.join(items)), encoding='utf-8')
    return posts


if __name__ == '__main__':
    for post in generate(ROOT / 'projeler.html', ROOT, drafts=True):
        print(('taslak  ' if post['draft'] else 'yayında ') + 'yazi/' + post['slug'] + '.html')
