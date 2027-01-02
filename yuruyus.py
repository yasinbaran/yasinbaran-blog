"""Sitedeki mesafeleri OpenStreetMap yollarından bir kez toplar, eksik veya değişmiş olanları tamamlar.

python3 yuruyus.py  -> duraklar arası yürüyüş: yuru/ÜLKE.json ve durak açıklamaları
                       kamp alanı ve rotaların şehir merkezine kara yolu: kamp/ ve rotalar/ içinde "yol"
Kaynak: OpenStreetMap yolları. Hesap bu bilgisayarda yapılır (yol.py), sunucuya yalnızca yolları indirmek için sorulur.
"""
import json
import re
from hashlib import sha256
from math import cos, hypot, radians
from pathlib import Path

from sayfalar import city_groups

ROOT = Path(__file__).resolve().parent
FAR = 400  # Yola bundan (m) uzak durak için yol mesafesi yanıltır, boş bırakılır.
FAR_ROAD = 1000  # Kamp alanı ve rota için aynı sınır: yaya merkezine ve patikaya araba giremez.
CARS = {'TUR', 'ITA', 'ESP', 'FRA', 'DEU', 'PRT', 'GRC', 'CHE', 'NLD', 'GBR', 'USA', 'CAN', 'MEX', 'BRA', 'ARG', 'JPN', 'CHN',
        'KOR', 'IND', 'THA', 'VNM', 'AUS', 'EGY', 'MAR', 'POL', 'AUT', 'CZE', 'BEL', 'ROU', 'HRV', 'BGR', 'IRL', 'NOR', 'GEO', 'MYS', 'PHL', 'LKA', 'TUN', 'PER', 'CRI', 'NZL', 'IDN', 'CHL', 'COL', 'SVN', 'ZAF', 'TWN'}  # Bu ülkelerde DRIVE'dan uzak duraklar araba yoluyla yazılır.
DRIVE = 10000  # Kimse bundan (m) uzağa yürümez.
# İl rehberlerinde duraklar ilçelere dağılır, ortanca kırsala düşer: merkez, il merkezinin kendisidir.
MERKEZ = {
    'Adıyaman': (37.7603, 38.2773), 'Afyonkarahisar': (38.75686, 30.5387), 'Aksaray': (38.37054, 34.02691), 'Ardahan': (41.1103, 42.70356), 'Artvin':
    (41.18308, 41.82874), 'Aydın': (37.84838, 27.84359), 'Ağrı': (39.71912, 43.05049), 'Bartın': (41.63505, 32.33662), 'Batman': (37.88357, 41.12776),
    'Bayburt': (40.25516, 40.2205), 'Bilecik': (40.14351, 29.97529), 'Bingöl': (38.88613, 40.49723), 'Bitlis': (38.40205, 42.10846), 'Bolu': (40.7333,
    31.61105), 'Burdur': (37.72484, 30.28873), 'Düzce': (40.83915, 31.15954), 'Elazığ': (38.6745, 39.223), 'Erzincan': (39.74676, 39.49103),
    'Erzurum': (39.90632, 41.27277), 'Giresun': (40.91763, 38.38415), 'Gümüşhane': (40.46178, 39.47573), 'Hakkâri': (37.5767, 43.73779), 'Hatay':
    (36.20365, 36.16376), 'Isparta': (37.76367, 30.55506), 'Iğdır': (39.92188, 44.0468), 'Kahramanmaraş': (37.58127, 36.92751), 'Karaman': (37.18085,
    33.21946), 'Kastamonu': (41.37654, 33.77701), 'Kilis': (36.71656, 37.11461), 'Kocaeli': (40.77211, 29.95056), 'Kütahya': (39.41991, 29.98579),
    'Kırklareli': (41.73702, 27.22355), 'Kırıkkale': (39.84105, 33.50585), 'Kırşehir': (39.14611, 34.16056), 'Malatya': (38.34868, 38.31913),
    'Manisa': (38.61258, 27.4334), 'Mersin': (36.79784, 34.62984), 'Muş': (38.73222, 41.48989), 'Niğde': (37.96985, 34.67645), 'Ordu': (40.98523,
    37.87977), 'Osmaniye': (37.07336, 36.25077), 'Sakarya': (40.77552, 30.40203), 'Samsun': (41.29461, 36.33206), 'Siirt': (37.92736, 41.94218),
    'Tekirdağ': (40.97812, 27.51078), 'Tokat': (40.32335, 36.55216), 'Tunceli': (39.10606, 39.54827), 'Uşak': (38.67404, 29.40584), 'Yalova':
    (40.65825, 29.26999), 'Yozgat': (39.8222, 34.8081), 'Zonguldak': (41.45268, 31.7876), 'Çankırı': (40.59719, 33.62127), 'Çorum': (40.54991,
    34.95373), 'Şırnak': (37.52196, 42.45703)}
LONG = 3000  # Yürüyerek bundan (m) uzaksa durağa daha yakın bir komşu aranır.
DETAIL = re.compile(r'(.* · |^)([^·]+?) ile (?:kuş uçuşu yaklaşık [\d,]+ k?m mesafede|arası (?:yürüyerek|arabayla) [\d,]+ k?m)\.')


def cities():
    """(ülke, şehir, [(enlem, boylam), …]) duraklar sitedeki sırayla."""
    for code, guide in json.loads((ROOT / 'guides.json').read_text(encoding='utf-8')).items():
        for city, _, groups in city_groups(code, guide):
            yield code, city, [(place[1], place[2]) for group in groups for place in group[2]]


def key(points):
    return sha256(json.dumps(points).encode()).hexdigest()[:8]


def air(a, b):
    return 111200 * hypot(a[0] - b[0], (a[1] - b[1]) * cos(radians((a[0] + b[0]) / 2)))


def table(points):
    import yol  # scipy ister, yalnızca yeniden hesaplarken gerekir
    data = yol.tablo(points)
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
        meters = table(points)
        saved[city] = {'key': key(points), 'm': meters}
        file.write_text(json.dumps(saved, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        print(code, city, len(points), 'boş', meters.count(-1), flush=True)


def roads():
    """Kamp alanlarının ve rotaların şehir merkezine kara yolu (km). Merkez, durakların ortancasıdır."""
    centres = {}
    for code, city, points in cities():
        centres[code, city] = MERKEZ.get(city) if code == 'TUR' and city in MERKEZ else tuple(sorted(side)[len(side) // 2] for side in zip(*points))
    for folder in ('kamp', 'rotalar'):
        for file in sorted((ROOT / folder).glob('*.json')):
            rows, code = json.loads(file.read_text(encoding='utf-8')), file.stem
            tracks = {} if folder == 'kamp' else {row['file']: [(float(lat), float(lng)) for lat, lng in re.findall(r'<trkpt lat="([\d.-]+)" lon="([\d.-]+)"', (file.parent / code / row['file']).read_text(encoding='utf-8'))] for row in rows}
            left = sorted({city for row in rows for city in row['near'] if city not in row.get('yol', {})})
            for city in left:
                centre = centres[code, city]
                # Rotanın merkeze en yakın noktası ölçülür, "near" da öyledir.
                pairs = [(row, tuple(row['at'] if folder == 'kamp' else min(tracks[row['file']], key=lambda point: air(point, centre)))) for row in rows if city in row['near']]
                import yol
                data = yol.tablo([centre, *(point for _, point in pairs)], car=True, sources=[0])
                for i, (row, point) in enumerate(pairs, 1):
                    length = data['distances'][0][i]
                    gone = length is None or max(data['sources'][0]['distance'], data['sources'][i]['distance']) > FAR_ROAD
                    # null: yol yok, sitede kuş uçuşu yazar.
                    row.setdefault('yol', {})[city] = None if gone else round(max(length, air(centre, point)) / 1000, 1)
                look = {'separators': (', ', ': ') if folder == 'kamp' else (',', ':')}
                file.write_text('[\n' + ',\n'.join(json.dumps(row, ensure_ascii=False, **look) for row in rows) + '\n]\n', encoding='utf-8')
                print(folder, code, city, [row['yol'][city] for row, _ in pairs], flush=True)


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
    import yol
    data = yol.tablo([places[i] for i in used], car=True, yollar=yol.indir(places))
    found = {}
    for i, near in pairs:
        a, b = used.index(near), used.index(i)
        length = data['distances'][a][b]
        x, y = sorted((i, near))
        # Yürüyerek de ulaşılamayan durak yola yakın olmalı, yoksa patikanın başına kadar ölçülmüş olur.
        gap = air(places[i], places[near])
        # Göl, dağ, kanyon: uzun yolculukta yolun bittiği yer ölçülür, eksik kalan en çok sekizde birdir.
        limit = max(gap / 8, FAR if m[x * len(places) - x * (x + 1) // 2 + y - x - 1] < 0 else FAR_ROAD)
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
                if code == 'TUR' and row['city'] in MERKEZ:  # İlde öne çıkan duraklar arası da arabayla gidilir.
                    walk['il'] = 1
                    names = [place[0] for group in groups for place in group[2]]
                    need += [(names.index(a), names.index(b)) for k, a in enumerate(row['top']) for b in row['top'][:k]]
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
