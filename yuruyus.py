"""Sitedeki mesafeleri OpenStreetMap yollarından bir kez toplar, eksik veya değişmiş olanları tamamlar.

python3 yuruyus.py  -> duraklar arası yürüyüş: yuru/ÜLKE.json ve durak açıklamaları
                       kamp alanı ve rotaların şehir merkezine kara yolu: kamp/ ve rotalar/ içinde "yol"
Kaynak: FOSSGIS yönlendirme sunucusu. Koşulları tek bağlantı ve saniyede en çok bir istek ister.
"""
import json
import re
import sys
import time
from hashlib import sha256
from math import cos, hypot, radians
from pathlib import Path
from urllib.request import Request, urlopen

from sayfalar import city_groups

ROOT = Path(__file__).resolve().parent
SERVER = 'https://routing.openstreetmap.de/routed-foot/table/v1/foot/'
ROADS = 'https://routing.openstreetmap.de/routed-car/table/v1/driving/'
FAR = 400  # Yola bundan (m) uzak durak için yol mesafesi yanıltır, boş bırakılır.
FAR_ROAD = 1000  # Kamp alanı ve rota için aynı sınır: yaya merkezine ve patikaya araba giremez.
CARS = {'TUR', 'ITA', 'ESP', 'FRA', 'DEU', 'PRT', 'GRC', 'CHE', 'NLD', 'GBR', 'USA', 'CAN', 'MEX', 'BRA', 'ARG', 'JPN', 'CHN',
        'KOR', 'IND', 'THA', 'VNM', 'AUS', 'EGY', 'MAR', 'POL', 'AUT', 'CZE', 'BEL', 'ROU', 'HRV', 'BGR', 'IRL', 'NOR', 'GEO', 'MYS', 'PHL', 'LKA', 'TUN', 'PER', 'CRI', 'NZL', 'IDN', 'CHL', 'COL', 'SVN', 'ZAF', 'TWN'}  # Bu ülkelerde DRIVE'dan uzak duraklar araba yoluyla yazılır.
DRIVE = 10000  # Kimse bundan (m) uzağa yürümez.
LONG = 3000  # Yürüyerek bundan (m) uzaksa durağa daha yakın bir komşu aranır.
DETAIL = re.compile(r'(.* · |^)([^·]+?) ile (?:kuş uçuşu yaklaşık [\d,]+ k?m mesafede|arası (?:yürüyerek|arabayla) [\d,]+ k?m)\.')


def cities():
    """(ülke, şehir, [(enlem, boylam), …]) duraklar sitedeki sırayla."""
    for code, guide in json.loads((ROOT / 'guides.json').read_text(encoding='utf-8')).items():
        for city, _, groups in city_groups(code, guide):
            yield code, city, [(place[1], place[2]) for group in groups for place in group[2]]


def key(points):
    return sha256(json.dumps(points).encode()).hexdigest()[:8]


def ask(server, points, options=''):
    url = server + ';'.join('%s,%s' % (lng, lat) for lat, lng in points) + '?annotations=distance' + options
    with urlopen(Request(url, headers={'User-Agent': 'travel-guide-walk-table/1.0'}), timeout=90) as response:
        data = json.load(response)
    if data['code'] != 'Ok':
        raise ValueError(data['code'])
    return data


def patient(work, name):
    """Sunucu hata verirse bekleyip yeniden dener, saniyede birden çok istek göndermez."""
    for attempt in range(4):
        start = time.monotonic()
        try:
            found = work()
            time.sleep(max(0, 1.2 - (time.monotonic() - start)))
            return found
        except Exception as error:
            print(name, 'hata', error, flush=True)
            time.sleep(30 * (attempt + 1))
    sys.exit('Sunucu yanıt vermiyor, sonra yeniden çalıştır.')


def air(a, b):
    return 111200 * hypot(a[0] - b[0], (a[1] - b[1]) * cos(radians((a[0] + b[0]) / 2)))


def table(points):
    data = ask(SERVER, points)
    off = [place['distance'] > FAR for place in data['sources']]
    meters = []
    # Yürüyüşte gidiş ve dönüş aynıdır, her çift bir kez yazılır: (0,1) (0,2) … (1,2) …
    for i in range(len(points)):
        for j in range(i + 1, len(points)):
            length = data['distances'][i][j]
            gone = off[i] or off[j] or length is None
            meters.append(-1 if gone else round(length / 10))
    return meters


def walks():
    (ROOT / 'yuru').mkdir(exist_ok=True)
    for code, city, points in cities():
        file = ROOT / 'yuru' / (code + '.json')
        saved = json.loads(file.read_text(encoding='utf-8')) if file.exists() else {}
        if saved.get(city, {}).get('key') == key(points):
            continue
        meters = patient(lambda: table(points), code + ' ' + city)
        saved[city] = {'key': key(points), 'm': meters}
        file.write_text(json.dumps(saved, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        print(code, city, len(points), 'boş', meters.count(-1), flush=True)


def roads():
    """Kamp alanlarının ve rotaların şehir merkezine kara yolu (km). Merkez, durakların ortancasıdır."""
    centres = {}
    for code, city, points in cities():
        centres[code, city] = tuple(sorted(side)[len(side) // 2] for side in zip(*points))
    for folder in ('kamp', 'rotalar'):
        for file in sorted((ROOT / folder).glob('*.json')):
            rows, code = json.loads(file.read_text(encoding='utf-8')), file.stem
            tracks = {} if folder == 'kamp' else {row['file']: [(float(lat), float(lng)) for lat, lng in re.findall(r'<trkpt lat="([\d.-]+)" lon="([\d.-]+)"', (file.parent / code / row['file']).read_text(encoding='utf-8'))] for row in rows}
            left = sorted({city for row in rows for city in row['near'] if city not in row.get('yol', {})})
            alone = set()
            while left:
                # Sunucu yavaş, ülkenin şehirleri sığdığı kadar tek istekte sorulur.
                pairs, sources = [], []
                while left and len(sources) < 30:
                    centre = centres[code, left[0]]
                    # Rotanın merkeze en yakın noktası ölçülür, "near" da öyledir.
                    new = [(left[0], row, tuple(row['at'] if folder == 'kamp' else min(tracks[row['file']], key=lambda point: air(point, centre)))) for row in rows if left[0] in row['near']]
                    if sources and (alone & {left[0], sources[-1]} or len(sources) + 1 + len({point for *_, point in pairs + new}) > 90):
                        break
                    pairs += new
                    sources.append(left.pop(0))
                points = list(dict.fromkeys(point for *_, point in pairs))
                options = '&sources=%s&destinations=%s' % (';'.join(map(str, range(len(sources)))), ';'.join(str(len(sources) + i) for i in range(len(points))))
                data = patient(lambda: ask(ROADS, [*(centres[code, city] for city in sources), *points], options), folder + ' ' + code)
                # Ada ile anakara aynı istekte ölçülemez (Ponta Delgada, Las Palmas): adanın şehri tek başına yeniden sorulur.
                lost = {city for city in sources if len(sources) > 1 and data['sources'][sources.index(city)]['distance'] > FAR_ROAD}
                alone |= lost
                left = sorted(lost) + left
                for city, row, point in pairs:
                    if city in lost:
                        continue
                    a, b = sources.index(city), points.index(point)
                    length = data['distances'][a][b]
                    gone = length is None or data['sources'][a]['distance'] > FAR_ROAD or data['destinations'][b]['distance'] > FAR_ROAD
                    # null: yol yok, sitede kuş uçuşu yazar.
                    row.setdefault('yol', {})[city] = None if gone else round(max(length, air(centres[code, city], point)) / 1000, 1)
                look = {'separators': (', ', ': ') if folder == 'kamp' else (',', ':')}
                file.write_text('[\n' + ',\n'.join(json.dumps(row, ensure_ascii=False, **look) for row in rows) + '\n]\n', encoding='utf-8')
                print(folder, code, sources, [row.get('yol', {}).get(city) for city, row, _ in pairs], flush=True)


def notes():
    """Rota notlarındaki "merkezine yaklaşık … km" de yol mesafesini yazar."""
    for file in (ROOT / 'rotalar').glob('*.json'):
        rows = json.loads(file.read_text(encoding='utf-8'))
        for row in rows:
            found = re.search(r'(?:^|(?<=\. ))([^.]+) merkezine yaklaşık ([\d,]+) km uzaklıkta', row['note'])
            if found and row['yol'].get(found[1]):
                row['note'] = row['note'][:found.start(2)] + str(max(1, round(row['yol'][found[1]]))) + row['note'][found.end(2):]
        file.write_text('[\n' + ',\n'.join(json.dumps(row, ensure_ascii=False, separators=(',', ':')) for row in rows) + '\n]\n', encoding='utf-8')


def told(meters):
    return '%d m' % (round(max(meters, 10) / 10) * 10) if meters < 995 else ('%.1f km' % (meters / 1000 + 1e-9)).replace('.', ',')


def describe(groups, m, drives=None, need=None):
    """Durak açıklamalarındaki komşu mesafesini yürüyüş yolundan yazar. Ölçülemeyen kuş uçuşu kalır."""
    places = [place for group in groups for place in group[2]]
    names, size, count = [place[0] for place in places], len(places), [0, 0]

    def far(i, j):
        a, b = sorted((i, j))
        value = m[a * size - a * (a + 1) // 2 + b - a - 1]
        return None if value < 0 else max(value * 10, air(places[i][1:3], places[j][1:3]))
    anchors = {names.index(found[2]) for place in places if (found := DETAIL.search(place[3])) and found[2] in names}
    for i, place in enumerate(places):
        found = DETAIL.search(place[3])
        if not found or found[2] not in names:
            continue
        near = names.index(found[2])
        away = far(i, near) if near != i else None
        if away is None or away > LONG:
            options = [(length, j) for j in anchors if j != i and (length := far(i, j)) is not None]
            if options and (away is None or min(options)[0] < away):
                away, near = min(options)
        count[away is None] += 1
        if away is None and near != i and (gap := air(places[i][1:3], places[near][1:3])) > LONG:
            # Yaya yolu bağlanmıyor (otoyol kenarı, köy yolu): araba yolu varsa o yazılır.
            if need is not None:
                need.append((i, near))
            road = (drives or {}).get('%d-%d' % (i, near))
            if road and road < 4 * gap:
                place[3] = place[3][:found.start()] + found[1] + names[near] + ' ile arası arabayla ' + told(road) + '.' + place[3][found.end():]
                continue
        if away is not None and away > DRIVE:
            if need is not None:
                need.append((i, near))
            road = (drives or {}).get('%d-%d' % (i, near))
            if road:
                place[3] = place[3][:found.start()] + found[1] + names[near] + ' ile arası arabayla ' + told(road) + '.' + place[3][found.end():]
                continue
            if drives is not None:  # Yaya köprüsü, feribot veya büyük dolanma: ne yürünür ne arabayla ölçülür.
                place[3] = place[3][:found.start()] + found[1] + names[near] + ' ile kuş uçuşu yaklaşık ' + told(air(places[i][1:3], places[near][1:3])) + ' mesafede.' + place[3][found.end():]
                continue
        if away is not None:
            place[3] = place[3][:found.start()] + found[1] + names[near] + ' ile arası yürüyerek ' + told(away) + '.' + place[3][found.end():]
    return count


def drive(groups, pairs, name, m):
    """Uzak durakların araba yolu (m): {"durak-komşu": metre}. Yola uzak olanlar yazılmaz."""
    if not pairs:
        return {}
    places = [(place[1], place[2]) for group in groups for place in group[2]]
    used = sorted({i for pair in pairs for i in pair})
    data = patient(lambda: ask(ROADS, [places[i] for i in used]), name)
    found = {}
    for i, near in pairs:
        a, b = used.index(near), used.index(i)
        length = data['distances'][a][b]
        x, y = sorted((i, near))
        # Yürüyerek de ulaşılamayan durak yola yakın olmalı, yoksa patikanın başına kadar ölçülmüş olur.
        limit = FAR if m[x * len(places) - x * (x + 1) // 2 + y - x - 1] < 0 else FAR_ROAD
        if length is not None and max(data['sources'][a]['distance'], data['sources'][b]['distance']) <= limit:
            found['%d-%d' % (i, near)] = round(max(length, air(places[i], places[near])))
    return found


def texts():
    guides = json.loads((ROOT / 'guides.json').read_text(encoding='utf-8'))
    total = [0, 0]
    for code, guide in guides.items():
        known = json.loads((ROOT / 'yuru' / (code + '.json')).read_text(encoding='utf-8'))
        files = {}
        for i, row in enumerate(guide['maps']):
            if row.get('groups'):
                groups = row['groups']
            else:
                file = ROOT / ('maps' if guide.get('atlasFile') and not i else 'sehirler') / (code + '.json')
                data = files.setdefault(file, json.loads(file.read_text(encoding='utf-8')))
                groups = data if file.parent.name == 'maps' else next(item['groups'] for item in data if item['city'] == row['city'])
            walk = known[row['city']]
            if code in CARS and 'araba' not in walk:
                need = []
                describe(groups, walk['m'], None, need)
                walk['araba'] = drive(groups, need, code + ' ' + row['city'], walk['m'])
                (ROOT / 'yuru' / (code + '.json')).write_text(json.dumps(known, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
            total = [a + b for a, b in zip(total, describe(groups, walk['m'], walk.get('araba')))]
        for file, data in files.items():
            file.write_text(json.dumps(data, ensure_ascii=False, indent=2 if file.parent.name == 'maps' else 1) + '\n', encoding='utf-8')
    (ROOT / 'guides.json').write_text(json.dumps(guides, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print('Açıklamalar: %d yürüyüş yolundan, %d kuş uçuşu' % tuple(total))


def main():
    walks()
    texts()
    roads()
    notes()


if __name__ == '__main__':
    main()
