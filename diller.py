"""Sitenin diğer dillerdeki sayfaları ve metinleri.

diller/arayuz.txt    düğmeler, sayfa metinleri, mekân türleri, yinelenen rota cümleleri
diller/gunluk.txt    Günlük sayfası; diller/gizlilik/ gizlilik metninin tam çevirileri
diller/rehber.txt    ülke rehberlerinin tanıtım metinleri
sehir.txt            şehir sayfalarının metinleri, Türkçesiyle birlikte
diller/ulkeler.json  ülke adları (Unicode CLDR)
diller/sehirler.json, diller/yerler.json  şehir ve mekân adları (Wikidata, CC0)
diller/rotalar.json  Türkçe yazılmış rota adları; ötekiler haritadaki özgün adıyla kalır

Türkçe metin değişince ilgili satırın Türkçesi de değişmeli, yoksa çevirisi bulunamaz.
"""
from html import escape, unescape
from pathlib import Path
import json
import re

ROOT = Path(__file__).resolve().parent
LANGS = {'tr': 'Türkçe', 'en': 'English', 'es': 'Español', 'de': 'Deutsch', 'pt': 'Português', 'it': 'Italiano'}
LOCALES = {'tr': 'tr_TR', 'en': 'en_GB', 'es': 'es_ES', 'de': 'de_DE', 'pt': 'pt_PT', 'it': 'it_IT'}
OTHERS = [lang for lang in LANGS if lang != 'tr']
PAGES = ('index', 'kesifler', 'projeler', 'about', 'gizlilik')


def table(name):
    rows = {}
    for number, line in enumerate((ROOT / 'diller' / name).read_text(encoding='utf-8').splitlines(), 1):
        if not line or line.startswith('#'):
            continue
        text, *found = line.split(' | ')
        if len(found) != len(OTHERS) or not all(part.strip() for part in found):
            raise ValueError('%s satır %d: %d dil olmalı' % (name, number, len(OTHERS)))
        if any(sorted(re.findall(r'\{\w+\}', part)) != sorted(re.findall(r'\{\w+\}', text)) for part in found):
            raise ValueError('%s satır %d: {…} alanları Türkçesiyle aynı değil' % (name, number))
        rows[text] = found
    return rows


def data(name):
    return json.loads((ROOT / 'diller' / name).read_text(encoding='utf-8'))


def cities():
    """sehir.txt: {'ITA/Roma': {checked, intro, more, stops: {durak: (metin, resmî adres)}}}. Her metin dil sırasıyla altı parçadır."""
    found, city, stop = {}, None, None
    for number, line in enumerate((ROOT / 'sehir.txt').read_text(encoding='utf-8').splitlines(), 1):
        if line.startswith('## '):
            key, day = line[3:].rsplit(' ', 1)
            if key in found:
                raise ValueError('sehir.txt: %s iki kez var' % key)
            city = found[key] = {'checked': day, 'intro': None, 'more': None, 'stops': {}}
            stop = None
        elif line.startswith('@'):
            name, _, url = line[1:].partition(' https://')
            stop = name
            city['stops'][name] = [None, 'https://' + url if url else '']
        elif line and not line.startswith('#'):
            parts = line.removeprefix('+ ').split(' | ')
            if len(parts) != len(LANGS) or not all(part.strip() for part in parts):
                raise ValueError('sehir.txt satır %d: %d dil olmalı' % (number, len(LANGS)))
            texts = dict(zip(LANGS, parts))
            if line.startswith('+ '):
                city['more'] = texts
            elif stop:
                city['stops'][stop][0] = texts
            else:
                city['intro'] = texts
    return found


class Dil:
    """app.js içindeki t, tText, tCountry, tCity, tNote ve tArea ile aynı sonucu vermelidir."""

    def __init__(self, lang='tr'):
        self.lang, self.base = lang, '' if lang == 'tr' else '../'
        self.words, self.prose, self.places, self.routes = None, {}, {}, {}
        if lang != 'tr':
            pick = OTHERS.index(lang)
            self.words = {text: found[pick] for text, found in table('arayuz.txt').items()}
            self.prose = {text: found[pick] for text, found in table('rehber.txt').items()}
            self.words.update(('#' + code, found[pick]) for code, found in data('ulkeler.json').items())
            for key, found in data('sehirler.json').items():
                code, city = key.split('/', 1)
                if found[pick] != city:
                    self.words['@%s/%s' % (city, code)] = found[pick]
            for name, into in (('yerler.json', self.places), ('rotalar.json', self.routes)):
                for key, found in data(name).items():
                    code, place = key.split('/', 1)
                    into.setdefault(code, {})[place] = found[pick]

    def journal(self):
        """Günlük sayfasının metinlerini ekler, tarayıcıya gidecek sözlüğü döndürür."""
        own = {text: found[OTHERS.index(self.lang)] for text, found in table('gunluk.txt').items()}
        self.words = {**self.words, **own}
        theme = ('Açık tema', 'Koyu tema', 'Açık temaya geç', 'Koyu temaya geç')
        return 'window.DIL=%s;\n' % json.dumps({**own, **{text: self.words[text] for text in theme}}, ensure_ascii=False, separators=(',', ':'))

    def t(self, text, **values):
        text = (self.words or {}).get(text, text)
        return re.sub(r'\{(\w+)\}', lambda m: str(values.get(m[1], m[0])), text)

    def text(self, text):
        return text if self.words is None else self.prose.get(text) or self.words.get(text, '')

    def country(self, code, name):
        return (self.words or {}).get('#' + code, name)

    def city(self, city, code):
        return (self.words or {}).get('@%s/%s' % (city, code), city)

    def place(self, place, code):
        return self.places.get(code, {}).get(place, self.t(place))

    def route(self, name, code):
        return self.routes.get(code, {}).get(name, name)

    def number(self, text):
        return text.replace(',', '.') if self.lang == 'en' else text

    def note(self, text, code):
        if self.words is None:
            return text
        out = []
        for part in re.split(r'(?<!\bSt)(?<!\bS)(?<!\bs)(?<!\bVf)(?<!\bII)\. ', text):
            part = re.sub(r'\.$', '', part) + '.'
            away = re.fullmatch(r'(.+) merkezine yaklaşık ([\d,]+) km uzaklıkta\.', part)
            between = re.fullmatch(r'(.+) ile (.+) arasında\.', part)
            out.append(self.words.get(part) or (
                self.t('{city} merkezine yaklaşık {km} km uzaklıkta.', city=self.city(away[1], code), km=self.number(away[2])) if away else
                self.t('{a} ile {b} arasında.', a=between[1], b=between[2]) if between else ''))
        return ' '.join(filter(None, out))

    def area(self, place, code):
        around = re.fullmatch(r'(.+) çevresi', place)
        return (self.words or {}).get(place) or (self.t('{city} çevresi', city=self.city(around[1], code)) if around else self.city(place, code))

    def guide_words(self, code, guide, about):
        """Ülke sayfasının içine konan sözlük: tanıtım metinleri ve mekân adları."""
        wanted = [guide['title'], guide['food'], guide['drink'], *about, *(day[3] for day in guide['days'])]
        return {**self.places.get(code, {}), **self.routes.get(code, {}), **{text: self.prose[text] for text in wanted if text in self.prose}}

    def script(self, titles):
        """sozluk.js: her sayfanın yüklediği ortak sözlük."""
        words = {**{text: found for text, found in self.words.items() if text != found}, **{text: self.prose[text] for text in titles if text in self.prose}}
        return 'window.DIL=%s;\n{const more=document.getElementById("metin");if(more)Object.assign(DIL,JSON.parse(more.textContent))}\n' % json.dumps(words, ensure_ascii=False, separators=(',', ':'))


def translate(html, dil):
    """Bir sayfanın bütün metinlerini çevirir. Sözlükte olmayan metin yayını durdurur."""
    missing = []

    def word(text):
        core = text.strip()
        if not re.search(r'[^\W\d_]', core) or core in ('Yasin Baran', 'YB'):
            return text
        if core not in dil.words:
            missing.append(core)
            return text
        return text.replace(core, dil.words[core])

    parts = re.split(r'(<(?:script|style|svg|details class="langs")[ >].*?</(?:script|style|svg|details)>|<[^>]+>)', html, flags=re.S)
    for i, part in enumerate(parts):
        if i % 2 == 0:
            parts[i] = escape(word(unescape(part)), quote=False)
        elif part.startswith('<meta') and 'name="description"' not in part:
            continue
        elif not part.startswith(('<script', '<details class="langs"')):
            parts[i] = re.sub(r'\b(aria-label|placeholder|alt|content)="([^"]*[^\W\d_][^"]*)"', lambda m: '%s="%s"' % (m[1], escape(word(unescape(m[2])))), part)
    if missing:
        raise ValueError('diller/arayuz.txt içinde olmayan metinler: ' + ' | '.join(dict.fromkeys(missing)))
    return ''.join(parts)


def localize(html, dil):
    """Türkçe sayfadan dil klasöründeki karşılığını üretir."""
    privacy = '<article class="folio post">\n      <p class="eyebrow">GİZLİLİK</p>'
    if privacy in html:
        # Gizlilik metni bağlantılarıyla birlikte bütün olarak çevrilir.
        old = re.search(r'<article class="folio post">\n(.*?)    </article>', html, re.S)[1]
        new = (ROOT / 'diller' / 'gizlilik' / (dil.lang + '.html')).read_text(encoding='utf-8')
        if re.findall(r'<[^>]+>', old) != re.findall(r'<[^>]+>', new):
            raise ValueError('diller/gizlilik/%s.html: paragraflar veya bağlantılar gizlilik.html ile aynı değil' % dil.lang)
        html = new.join(translate(part, dil) for part in html.split(old))
    else:
        html = translate(html, dil)
    html = html.replace('<html lang="tr">', '<html lang="%s" data-base="../">' % dil.lang, 1)
    own = '|'.join((*PAGES, 'yazilar', 'gunluk'))
    html = re.sub(r'(href|src)="(?!https?:|mailto:|#|data:|(?:%s|rehber)\.html|rehber/)([^"]+)"' % own, r'\1="../\2"', html)
    html = html.replace('"../profile.js"', '"../asistan.js"')
    return html.replace('<script src="../app.js"', '<script src="sozluk.js" defer></script>\n  <script src="../app.js"', 1)


def flags(lang, target, up=''):
    """Bayraklı dil seçimi. target(dil) o dildeki sayfanın site kökünden adresini verir."""
    label = escape(Dil(lang).t('Dil seçimi')) if lang != 'tr' else 'Dil seçimi'
    image = lambda code: '<img src="%sbayrak/%s.svg" alt="" width="21" height="14">' % (up, code)
    links = ''.join('<a href="%s" lang="%s" hreflang="%s"%s>%s%s</a>' % (
        up + target(code), code, code, ' aria-current="true"' if code == lang else '', image(code), name) for code, name in LANGS.items())
    return '<details class="langs"><summary aria-label="%s: %s" title="%s">%s<span>%s</span></summary><nav aria-label="%s">%s</nav></details>' % (
        label, LANGS[lang], label, image(lang), lang.upper(), label, links)


def finish(out, site):
    """Her sayfaya kendi bayrak bağlantılarını ve arama motorları için dil eşlerini koyar."""
    for file in out.rglob('*.html'):
        html = file.read_text(encoding='utf-8')
        if '<details class="langs"' not in html:
            continue
        path = file.relative_to(out).as_posix()
        lang = path.split('/')[0] if path.split('/')[0] in OTHERS else 'tr'
        plain = path if lang == 'tr' else path.split('/', 1)[1]
        paired = all((out / code / plain).is_file() for code in OTHERS)
        same = plain if paired else 'index.html'
        target = lambda code: (path if code == lang else same) if code == 'tr' else code + '/' + same
        html = re.sub(r'<details class="langs".*?</details>', lambda m: flags(lang, target, '../' * path.count('/')), html, count=1, flags=re.S)
        if paired and 'rel="canonical" href="%s' % site in html and 'name="robots"' not in html and all('name="robots"' not in (out / code / plain).read_text(encoding='utf-8') for code in OTHERS):
            home = lambda code: '' if code == 'tr' and plain == 'index.html' else target(code)
            links = ['<link rel="alternate" hreflang="%s" href="%s">' % (code, escape(site + home(code))) for code in LANGS]
            links.append('<link rel="alternate" hreflang="x-default" href="%s">' % escape(site + home('en')))
            html = html.replace('</title>', '</title>\n  ' + '\n  '.join(links), 1)
        file.write_text(html, encoding='utf-8')
