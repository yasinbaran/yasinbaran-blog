"""Şehir durakları arasındaki yürüyüş mesafelerini OpenStreetMap yollarından bir kez toplar.

python3 yuruyus.py  -> eksik veya durakları değişmiş şehirleri tamamlar, yuru/ÜLKE.json dosyalarını yazar.
Kaynak: FOSSGIS yönlendirme sunucusu. Koşulları tek bağlantı ve saniyede en çok bir istek ister.
"""
import json
import sys
import time
from hashlib import sha256
from pathlib import Path
from urllib.request import Request, urlopen

from sayfalar import city_groups

ROOT = Path(__file__).resolve().parent
SERVER = 'https://routing.openstreetmap.de/routed-foot/table/v1/foot/'
FAR = 400  # Yola bundan (m) uzak durak için yol mesafesi yanıltır, boş bırakılır.


def cities():
    """(ülke, şehir, [(enlem, boylam), …]) duraklar sitedeki sırayla."""
    for code, guide in json.loads((ROOT / 'guides.json').read_text(encoding='utf-8')).items():
        for city, _, groups in city_groups(code, guide):
            yield code, city, [(place[1], place[2]) for group in groups for place in group[2]]


def key(points):
    return sha256(json.dumps(points).encode()).hexdigest()[:8]


def table(points):
    url = SERVER + ';'.join('%s,%s' % (lng, lat) for lat, lng in points) + '?annotations=distance'
    with urlopen(Request(url, headers={'User-Agent': 'travel-guide-walk-table/1.0'}), timeout=90) as response:
        data = json.load(response)
    if data['code'] != 'Ok':
        raise ValueError(data['code'])
    off = [place['distance'] > FAR for place in data['sources']]
    meters = []
    # Yürüyüşte gidiş ve dönüş aynıdır, her çift bir kez yazılır: (0,1) (0,2) … (1,2) …
    for i in range(len(points)):
        for j in range(i + 1, len(points)):
            length = data['distances'][i][j]
            gone = off[i] or off[j] or length is None
            meters.append(-1 if gone else round(length / 10))
    return meters


def main():
    (ROOT / 'yuru').mkdir(exist_ok=True)
    failed = 0
    for code, city, points in cities():
        file = ROOT / 'yuru' / (code + '.json')
        saved = json.loads(file.read_text(encoding='utf-8')) if file.exists() else {}
        if saved.get(city, {}).get('key') == key(points):
            continue
        for attempt in range(4):
            start = time.monotonic()
            try:
                meters = table(points)
                break
            except Exception as error:
                print(code, city, 'hata', error, flush=True)
                time.sleep(30 * (attempt + 1))
        else:
            failed += 1
            if failed > 5:
                sys.exit('Sunucu yanıt vermiyor, sonra yeniden çalıştır.')
            continue
        failed = 0
        saved[city] = {'key': key(points), 'm': meters}
        file.write_text(json.dumps(saved, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        print(code, city, len(points), 'boş', meters.count(-1), '%.1f sn' % (time.monotonic() - start), flush=True)
        time.sleep(max(0, 1.2 - (time.monotonic() - start)))


if __name__ == '__main__':
    main()
