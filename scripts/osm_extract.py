"""Geofabrik 한국 지도에서 코스 둘레의 길만 잘라 .cache/osm/<코스>.json 으로 적는다.

  python3 -m venv .cache/venv && .cache/venv/bin/pip install osmium
  curl -L -o .cache/korea.osm.pbf https://download.geofabrik.de/asia/south-korea-latest.osm.pbf
  node scripts/boxes.ts | .cache/venv/bin/python scripts/osm_extract.py
"""
import json
import os
import sys

import osmium

KINDS = {"path", "footway", "steps", "track", "pedestrian", "service", "unclassified", "residential", "living_street", "tertiary"}
# 지도에는 막힌 길로 적혔지만 국립공원공단이 동학사1코스로 안내하는 동학사~은선폭포 길 (2026-12-24 통제 없음 확인)
OPEN = {655284528, 1262379445, 452971445}
boxes = json.load(sys.stdin)
out = {slug: {"nodes": {}, "ways": []} for slug in boxes}
reader = osmium.FileProcessor(".cache/korea.osm.pbf").with_locations().with_filter(osmium.filter.KeyFilter("highway"))
for way in reader:
    if not way.is_way() or way.tags.get("highway") not in KINDS:
        continue
    if way.tags.get("access") in ("private", "no") and way.id not in OPEN:
        continue
    line = [(n.ref, n.lat, n.lon) for n in way.nodes if n.location.valid()]
    if len(line) < 2:
        continue
    for slug, (s, w, n, e) in boxes.items():
        if any(s <= lat <= n and w <= lon <= e for _, lat, lon in line):
            out[slug]["ways"].append({"kind": way.tags["highway"], "nodes": [i for i, _, _ in line]})
            for i, lat, lon in line:
                out[slug]["nodes"][i] = [round(lat, 7), round(lon, 7)]
os.makedirs(".cache/osm", exist_ok=True)
for slug, data in out.items():
    with open(f".cache/osm/{slug}.json", "w") as f:
        json.dump(data, f)
    print(slug, len(data["ways"]))
