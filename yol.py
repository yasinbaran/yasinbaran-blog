"""Mesafeleri bu bilgisayarda, OpenStreetMap yollarından hesaplar.

Yollar şehir başına bir kez Overpass'tan iner (YOLLAR klasörü, depoya girmez). Herkese açık yönlendirme
sunucusu tablodaki her sayıyı ayrı istek sayar; onlarca duraklı şehirler için uygun değil.
"""
import gzip
import json
import time
from hashlib import sha256
from math import cos, radians
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree

YOLLAR = Path.home() / 'Library/Caches/yasinbaran-yollar'
OVERPASS = 'https://overpass-api.de/api/interpreter'
GENIS = 'motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|road|pedestrian|path|track'
ARABA = GENIS.removesuffix('|pedestrian|path|track')
DAR = 'footway|service|steps|cycleway'  # Yalnızca durakların çevresinde iner, şehrin kalanında dosyayı büyütür.
KUCUK_YOL = {'residential', 'living_street', 'pedestrian', 'path', 'track'}
YAYA = {'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'unclassified', 'residential', 'living_street', 'road', 'pedestrian', 'path', 'track', 'footway', 'service', 'steps'}
HIZ = {'motorway': 90, 'motorway_link': 45, 'trunk': 85, 'trunk_link': 40, 'primary': 65, 'primary_link': 30, 'secondary': 55, 'secondary_link': 25, 'tertiary': 40, 'tertiary_link': 20, 'unclassified': 25, 'residential': 25, 'living_street': 10, 'road': 25, 'service': 15}
KAPALI = {'no', 'private', 'agricultural', 'forestry', 'delivery', 'customers', 'military', 'emergency', 'psv'}
KUCUK = 1000  # Bundan az düğümlü kopuk parçaya (site içi yol, iskele) bağlanılmaz.


def indir(points, car=False):
    """Durakları içine alan kutunun yolları: [(sınıf, etiketler, düğümler, [(enlem, boylam), …]), …]"""
    YOLLAR.mkdir(parents=True, exist_ok=True)
    file = YOLLAR / (sha256(json.dumps([sorted(points), *(['araba'] if car else [])]).encode()).hexdigest()[:16] + '.json.gz')
    if not file.exists():
        lats, lngs = zip(*points)
        pay = max(.03, .15 * (max(lats) - min(lats)), .15 * (max(lngs) - min(lngs)))
        box = (min(lats) - pay, min(lngs) - pay / cos(radians(lats[0])), max(lats) + pay, max(lngs) + pay / cos(radians(lats[0])))
        wide, narrow = ARABA if car else GENIS, 'service' if car else DAR
        near = ''.join('way(around:1200,%.5f,%.5f)[highway~"^(%s)$"];' % (*point, narrow) for point in points)
        if max(box[2] - box[0], box[3] - box[1]) > .7:  # İl genişliği: küçük sokak ve patikalar yalnızca durakların çevresinde iner.
            small = [kind for kind in wide.split('|') if kind in KUCUK_YOL]
            wide = '|'.join(kind for kind in wide.split('|') if kind not in KUCUK_YOL)
            near += ''.join('way(around:5000,%.5f,%.5f)[highway~"^(%s)$"];' % (*point, '|'.join(small)) for point in points)
        query = '[out:json][timeout:180][maxsize:1000000000];(way[highway~"^(%s)$"](%.5f,%.5f,%.5f,%.5f);%s);out body geom qt;' % (wide, *box, near)
        for attempt in range(7):
            try:
                request = Request(OVERPASS, urlencode({'data': query}).encode(), {'User-Agent': 'travel-guide-walk-table/1.0', 'Accept-Encoding': 'gzip'})
                with urlopen(request, timeout=240) as response:
                    body = response.read()
                    body = gzip.decompress(body) if response.headers.get('Content-Encoding') == 'gzip' else body
                data = json.loads(body)
                if data.get('remark'):
                    raise ValueError(data['remark'][:120])
                break
            except Exception as error:
                print('yollar bekliyor', str(error)[:100], flush=True)
                time.sleep(20 * (attempt + 1))
        else:
            raise SystemExit('Yollar inmedi, sonra yeniden çalıştır.')
        keep = {'access', 'foot', 'motor_vehicle', 'motorcar', 'vehicle', 'oneway', 'junction', 'maxspeed', 'service', 'area', 'sidewalk'}
        rows = [(w['tags']['highway'], {k: v for k, v in w['tags'].items() if k in keep}, w['nodes'], [(g['lat'], g['lon']) for g in w['geometry']]) for w in data['elements'] if len(w['nodes']) > 1]
        file.write_bytes(gzip.compress(json.dumps(rows, separators=(',', ':')).encode(), 5))
        time.sleep(2)
    return json.loads(gzip.decompress(file.read_bytes()))


def gecer(kind, tags, car):
    if car:
        if kind not in HIZ or tags.get('service') == 'emergency_access':
            return None
        rule = next((tags[key] for key in ('motorcar', 'motor_vehicle', 'vehicle', 'access') if key in tags), 'yes')
        if rule in KAPALI:
            return None
        limit = tags.get('maxspeed', '')
        number = ''.join(c for c in limit.split(';')[0] if c.isdigit())
        speed = min(140, int(number) * (1.609 if 'mph' in limit else 1)) * .8 if number and int(number) else HIZ[kind]
        one = tags.get('oneway') or ('yes' if tags.get('junction') == 'roundabout' or kind == 'motorway' else 'no')
        return speed, {'yes': 1, 'true': 1, '1': 1, '-1': -1}.get(one, 0)
    foot = tags.get('foot')
    if foot in ('no', 'private', 'use_sidepath') and foot != 'use_sidepath':
        return None
    if foot in ('yes', 'designated', 'permissive', 'official'):
        return 5, 0
    if kind not in YAYA or tags.get('access') in KAPALI - {'customers', 'delivery', 'psv'}:
        return None
    return 5, 0


def tablo(points, car=False, sources=None, yollar=None):
    """Yönlendirme sunucusuyla aynı biçim: distances (m) ve her noktanın yola uzaklığı."""
    rows = yollar or indir(points, car)
    index, at, edges = {}, [], []
    for kind, tags, nodes, line in rows:
        rule = gecer(kind, tags, car)
        if not rule:
            continue
        ids = []
        for node, place in zip(nodes, line):
            if node not in index:
                index[node] = len(at)
                at.append(place)
            ids.append(index[node])
        edges += [(a, b, *rule) for a, b in zip(ids, ids[1:]) if a != b]
    count = len(points)
    if not edges:
        return {'code': 'Ok', 'distances': [[None] * count for _ in points], 'sources': [{'distance': 9e9}] * count, 'destinations': [{'distance': 9e9}] * count}
    mid = cos(radians(points[0][0]))
    xy = np.array(at) * (111200, 111200 * mid)
    edge = np.array(edges, dtype=float)
    a, b = edge[:, 0].astype(int), edge[:, 1].astype(int)
    length = np.maximum(.1, np.hypot(*(xy[a] - xy[b]).T))
    size = len(at)
    _, part = connected_components(coo_matrix((np.ones(len(a)), (a, b)), shape=(size, size)), directed=False)
    big = np.bincount(part)
    good = big[part[a]] >= min(KUCUK, big.max())
    # Nokta en yakın yol parçasına dik iner: parça boyunca 20 m'de bir örnek alınır, en yakını ince ayarlanır.
    live = np.flatnonzero(good)
    steps = np.maximum(1, np.ceil(length[live] / 20)).astype(int)
    owner = np.repeat(live, steps + 1)
    start = np.repeat(np.cumsum(steps + 1) - (steps + 1), steps + 1)
    share = (np.arange(len(owner)) - start) / np.repeat(steps, steps + 1)
    tree = cKDTree(xy[a[owner]] + (xy[b[owner]] - xy[a[owner]]) * share[:, None])
    here = np.array(points) * (111200, 111200 * mid)
    extra, off = [], []
    for i, point in enumerate(here):
        best = None
        for e in {int(owner[k]) for k in tree.query(point, 12)[1] if k < len(owner)}:
            way = xy[b[e]] - xy[a[e]]
            t = min(1, max(0, float((point - xy[a[e]]) @ way / max(way @ way, .01))))
            gap = float(np.hypot(*(xy[a[e]] + way * t - point)))
            if best is None or gap < best[0]:
                best = gap, e, t
        gap, e, t = best
        off.append(gap)
        extra.append((i, e, t))
    one, speed = edge[:, 3], edge[:, 2]
    rows_, cols, weight, real = [], [], [], []

    def add(u, v, meters, rate):
        rows_.append(np.atleast_1d(u)), cols.append(np.atleast_1d(v))
        real.append(np.atleast_1d(np.maximum(meters, .01))), weight.append(np.atleast_1d(np.maximum(meters, .01) / rate))
    add(a[one >= 0], b[one >= 0], length[one >= 0], speed[one >= 0])
    add(b[one <= 0], a[one <= 0], length[one <= 0], speed[one <= 0])
    for i, e, t in extra:
        me = size + i
        for end, part_, out in ((a[e], t, one[e] <= 0), (b[e], 1 - t, one[e] >= 0)):
            if out:
                add(me, end, length[e] * part_, speed[e])
            if (one[e] <= 0 and end == b[e]) or (one[e] >= 0 and end == a[e]):
                add(end, me, length[e] * part_, speed[e])
        for j, f, s in extra:  # Aynı yol parçasındaki iki nokta doğrudan bağlanır.
            if f == e and j != i and (one[e] == 0 or (s - t) * one[e] >= 0):
                add(me, size + j, length[e] * abs(s - t), speed[e])
    u, v, w, r = map(np.concatenate, (rows_, cols, weight, real))
    order = np.lexsort((w, v, u))
    u, v, w, r = u[order], v[order], w[order], r[order]
    first = np.r_[True, (u[1:] != u[:-1]) | (v[1:] != v[:-1])]
    u, v, w, r = u[first], v[first], w[first], r[first]
    total = size + count
    graph = coo_matrix((w, (u, v)), shape=(total, total)).tocsr()
    code = u.astype(np.int64) * total + v
    out = []
    for i in sources if sources is not None else range(count):
        cost, before = dijkstra(graph, indices=size + i, return_predecessors=True)
        line = []
        for j in range(count):
            node, meters = size + j, 0.
            if not np.isfinite(cost[node]):
                line.append(None)
                continue
            if not car:
                line.append(float(cost[node] * 5))
                continue
            while node != size + i:
                prev = int(before[node])
                meters += r[np.searchsorted(code, prev * total + node)]
                node = prev
            line.append(float(meters))
        out.append(line)
    spots = [{'distance': gap} for gap in off]
    return {'code': 'Ok', 'distances': out, 'sources': spots, 'destinations': spots}
