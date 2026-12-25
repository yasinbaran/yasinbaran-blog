"""Şehir haritalarındaki durakların Google Haritalar kimliklerini bulur: google/<KOD>.json → {şehir: {durak: kimlik}}.

GOOGLE_PLACES_KEY ortam değişkeni ister. Yalnızca kimlik istediği için aramalar ücretsiz türdedir
(Text Search Essentials, IDs Only); alan listesine başka bir şey eklemek ücretli türe geçirir.
Biten ülkeler atlanır, bulunamayan duraklar null kalır. python3 yerler.py GRC ITA yalnızca o ülkelere bakar."""
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from math import cos, radians
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from sayfalar import city_groups

ROOT = Path(__file__).resolve().parent
URL = os.environ.get('PLACES_URL', 'https://places.googleapis.com/v1/places:searchText')
WORKERS = 6


class Stop(Exception):
    """Anahtar veya kota sorunu, devam etmenin anlamı yok."""


def search(body):
    request = Request(URL, json.dumps(body).encode(), {
        'Content-Type': 'application/json', 'X-Goog-Api-Key': os.environ['GOOGLE_PLACES_KEY'], 'X-Goog-FieldMask': 'places.id'})
    for wait in (2, 8, 30, 60, 0):
        try:
            with urlopen(request, timeout=30) as response:
                places = json.load(response).get('places')
            return places[0]['id'] if places else None
        except HTTPError as error:
            text = error.read().decode('utf-8', 'replace')[:300]
            if error.code not in (429, 500, 503) or not wait:
                raise Stop('Google %d: %s' % (error.code, text)) from None
        except (URLError, TimeoutError) as error:
            if not wait:
                raise Stop(str(error)) from None
        time.sleep(wait)


def inside(name, lat, lng, km):
    up, side = km / 111.2, km / (111.2 * max(cos(radians(lat)), .05))
    return search({'textQuery': name, 'pageSize': 1, 'locationRestriction': {'rectangle': {
        'low': {'latitude': lat - up, 'longitude': max(lng - side, -180)}, 'high': {'latitude': lat + up, 'longitude': min(lng + side, 180)}}}})


def find(city, country, name, lat, lng):
    """Kimlik dışında bilgi istemediğimiz için ad denetlenemez; iki ayrı arama aynı yeri verirse kabul edilir.
    Kale ve köprü gibi geniş yerlerin noktası uzak düşebildiği için ikinci deneme 1,2 km içinde yapılır."""
    place = search({'textQuery': '%s, %s, %s' % (name, city, country), 'pageSize': 1, 'locationBias': {'circle': {
        'center': {'latitude': lat, 'longitude': lng}, 'radius': 500}}})
    return place if place and any(inside(name, lat, lng, km) == place for km in (.3, 1.2)) else None


def main():
    guides = json.loads((ROOT / 'guides.json').read_text(encoding='utf-8'))
    folder = ROOT / 'google'
    folder.mkdir(exist_ok=True)
    total = found = 0
    with ThreadPoolExecutor(WORKERS) as pool:
        for code in sys.argv[1:] or guides:
            file, guide = folder / (code + '.json'), guides[code]
            known = json.loads(file.read_text(encoding='utf-8')) if file.is_file() else {}
            jobs = {}
            for city, _, groups in city_groups(code, guide):
                for name, lat, lng, _ in (place for group in groups for place in group[2]):
                    if name not in known.get(city, {}):
                        jobs[city, name] = pool.submit(find, city, guide['name'], name, lat, lng)
            for (city, name), job in jobs.items():
                known.setdefault(city, {})[name] = job.result()
            for places in known.values():
                # Aynı kimliğe düşen iki duraktan ilki kalır.
                seen = set()
                for name, place in places.items():
                    if place in seen:
                        places[name] = None
                    seen.add(place)
            if jobs:
                file.write_text(json.dumps(known, ensure_ascii=False, indent=0) + '\n', encoding='utf-8')
            values = [place for places in known.values() for place in places.values()]
            total += len(values)
            found += sum(map(bool, values))
            print(code, sum(map(bool, values)), '/', len(values), flush=True)
    print('Bulunan', found, '/', total)


if __name__ == '__main__':
    if not os.environ.get('GOOGLE_PLACES_KEY'):
        sys.exit('GOOGLE_PLACES_KEY yok')
    try:
        main()
    except Stop as error:
        sys.exit(str(error))
