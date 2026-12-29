"""Make src/places.js: cities, airports and coastlines for Korea and Japan.

Both sources are public domain:
  OurAirports    https://github.com/davidmegginson/ourairports-data
  Natural Earth  https://github.com/nvkelso/natural-earth-vector

Usage: python tools/build_places.py FOLDER   (downloads go to FOLDER)
"""

import csv
import json
import sys
import urllib.request
from pathlib import Path

from shapely.geometry import LineString, Point, box, shape
from shapely.ops import unary_union

RAW = "https://raw.githubusercontent.com"
FILES = {
    "airports.csv": f"{RAW}/davidmegginson/ourairports-data/main/airports.csv",
    "places.json": f"{RAW}/nvkelso/natural-earth-vector/master/geojson/ne_10m_populated_places_simple.geojson",
    "countries.json": f"{RAW}/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson",
}
VIEW = box(123.6, 25.4, 147.2, 46.2)
CITIES = {
    # Natural Earth name: (our name, name on the map)
    "Seoul": ("Seoul", "서울"),
    "Incheon": ("Incheon", "인천"),
    "Daejeon": ("Daejeon", "대전"),
    "Daegu": ("Daegu", "대구"),
    "Gwangju": ("Gwangju", "광주"),
    "Busan": ("Busan", "부산"),
    "Jeju": ("Jeju", "제주"),
    "Sapporo": ("Sapporo", "札幌"),
    "Sendai": ("Sendai", "仙台"),
    "Niigata": ("Niigata", "新潟"),
    "Kanazawa": ("Kanazawa", "金沢"),
    "Tokyo": ("Tokyo", "東京"),
    "Nagoya": ("Nagoya", "名古屋"),
    "Ōsaka": ("Osaka", "大阪"),
    "Hiroshima": ("Hiroshima", "広島"),
    "Fukuoka": ("Fukuoka", "福岡"),
    "Kagoshima": ("Kagoshima", "鹿児島"),
    "Naha": ("Naha", "那覇"),
}
# Land counts as one piece if the water between is under about 6 km, because then there is a bridge or a
# short ferry. Incheon airport needs this. The tunnel to Hokkaido is longer, so it is added by hand.
SEIKAN_TUNNEL = LineString([(140.3, 41.15), (140.25, 41.5)])
TOKYO, SEOUL = Point(139.7, 35.7), Point(127.0, 37.5)


def download(folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    for name, url in FILES.items():
        if not (folder / name).exists():
            urllib.request.urlretrieve(url, folder / name)


def polygons(geometry) -> list:
    return list(getattr(geometry, "geoms", [geometry]))


def rings(geometry) -> list:
    """Outlines as flat [lon, lat, lon, lat...] lists, two decimals (about 1 km)."""
    out = []
    for part in polygons(geometry.simplify(0.025)):
        flat = [round(v, 2) for point in part.exterior.coords for v in point]
        if len(flat) >= 8:
            out.append(flat)
    return out


def main(folder: Path) -> None:
    download(folder)
    parts, others = [], []
    for feature in json.loads((folder / "countries.json").read_text())["features"]:
        code, geometry = feature["properties"]["ADM0_A3"], shape(feature["geometry"])
        if not geometry.intersects(VIEW):
            continue
        if code not in ("KOR", "JPN"):
            others.append(geometry.intersection(VIEW))
            continue
        parts += [part for part in polygons(geometry) if part.intersects(VIEW) and part.area >= 0.004]

    land = {}
    joined = polygons(unary_union([part.buffer(0.03) for part in parts] + [SEIKAN_TUNNEL.buffer(0.02)]))
    for number, whole in enumerate(sorted(joined, key=lambda p: -p.area)):
        name = "japan" if whole.contains(TOKYO) else "korea" if whole.contains(SEOUL) else f"island{number}"
        land[name] = unary_union([part for part in parts if whole.contains(part)])

    def land_of(point: Point) -> str:
        # nearest, not containing: Kansai and Haneda are on land that Natural Earth doesn't draw
        return min(land, key=lambda name: land[name].distance(point))

    airports = []
    with open(folder / "airports.csv", encoding="utf-8") as file:
        for row in csv.DictReader(file):
            point = Point(float(row["longitude_deg"]), float(row["latitude_deg"]))
            if row["iso_country"] in ("KR", "JP") and row["scheduled_service"] == "yes" and row["iata_code"] and VIEW.contains(point):
                name = land_of(point)
                if land[name].distance(point) < 0.1:
                    airports.append([row["iata_code"], round(point.y, 3), round(point.x, 3), name])

    cities = []
    for feature in json.loads((folder / "places.json").read_text())["features"]:
        p = feature["properties"]
        if p["adm0name"] in ("South Korea", "Japan") and p["name"] in CITIES:
            name, local = CITIES.pop(p["name"])
            point = Point(p["longitude"], p["latitude"])
            country = "KR" if p["adm0name"] == "South Korea" else "JP"
            cities.append([name, local, country, round(point.y, 3), round(point.x, 3), land_of(point)])
    assert not CITIES, f"not found: {list(CITIES)}"
    cities.sort(key=lambda c: (c[2] != "KR", -c[3]))

    def js(name, rows):
        return f"export const {name} = [\n" + "".join(f"  {json.dumps(r, ensure_ascii=False)},\n" for r in rows) + "];\n"

    Path("src/places.js").write_text(
        "// Made by tools/build_places.py from OurAirports and Natural Earth. Don't edit by hand.\n\n"
        "// name, name on the map, country, latitude, longitude, land\n" + js("CITY_ROWS", cities)
        + "\n// code, latitude, longitude, land\n" + js("AIRPORT_ROWS", sorted(airports)),
        encoding="utf-8",
    )
    outlines = {"land": {n: rings(g) for n, g in land.items()}, "others": [r for g in others for r in rings(g)]}
    Path("src/coast.js").write_text(
        "// Made by tools/build_places.py from Natural Earth. Don't edit by hand.\n"
        f"export default {json.dumps(outlines, separators=(',', ':'))};\n"
    )
    print(len(cities), "cities,", len(airports), "airports,", len(land), "pieces of land")


main(Path(sys.argv[1]))
