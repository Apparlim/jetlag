"""Make data/cities.txt, data/airports.txt and src/world-outline.js, for checking logins from anywhere.

  cities      GeoNames, CC BY 4.0, through the npm package all-the-cities
  airports    OurAirports, public domain
  coastlines  Natural Earth, public domain

Usage: python tools/build_world.py FOLDER
FOLDER needs cities.json, which is the package printed as JSON:
  npm i all-the-cities && node -e "console.log(JSON.stringify(require('all-the-cities')))" > cities.json
The rest is downloaded.
"""

import csv
import json
import sys
import urllib.request
from pathlib import Path

from shapely import STRtree
from shapely.geometry import LineString, Point, shape
from shapely.ops import unary_union

RAW = "https://raw.githubusercontent.com"
FILES = {
    "airports.csv": f"{RAW}/davidmegginson/ourairports-data/main/airports.csv",
    "land.json": f"{RAW}/nvkelso/natural-earth-vector/master/geojson/ne_10m_land.geojson",
}
SMALLEST_CITY = 15_000
# Water narrower than about 6 km counts as crossed by a bridge or a short ferry. These crossings are longer.
CROSSINGS = {
    "Channel Tunnel": [(1.1, 51.1), (1.8, 50.9)],
    "Seikan Tunnel, Honshu to Hokkaido": [(140.3, 41.15), (140.25, 41.5)],
    "King Fahd Causeway, Bahrain": [(50.2, 26.2), (50.5, 26.15)],
    "Confederation Bridge, Prince Edward Island": [(-63.8, 46.15), (-63.7, 46.27)],
}


def polygons(geometry) -> list:
    return list(getattr(geometry, "geoms", [geometry]))


def main(folder: Path) -> None:
    for name, url in FILES.items():
        if not (folder / name).exists():
            urllib.request.urlretrieve(url, folder / name)

    pieces = [p for f in json.loads((folder / "land.json").read_text())["features"] for p in polygons(shape(f["geometry"]))]
    bridges = [LineString(line).buffer(0.02) for line in CROSSINGS.values()]
    lands = polygons(unary_union([p.buffer(0.03) for p in pieces] + bridges))
    lands.sort(key=lambda p: -p.area)
    tree = STRtree(lands)

    def land_of(lon: float, lat: float) -> str:
        point = Point(lon, lat)
        nearest = int(tree.nearest(point))
        # too small to be on the map: let it be its own island, one per 0.2 degrees
        return str(nearest) if lands[nearest].distance(point) < 0.1 else f"{round(lat * 5)}/{round(lon * 5)}"

    airports = []
    with open(folder / "airports.csv", encoding="utf-8") as file:
        for row in csv.DictReader(file):
            if row["scheduled_service"] == "yes" and row["iata_code"] and row["type"] in ("large_airport", "medium_airport"):
                lat, lon = float(row["latitude_deg"]), float(row["longitude_deg"])
                airports.append(f"{row['iata_code']}|{lat:.3f}|{lon:.3f}|{land_of(lon, lat)}")

    cities = []
    for city in sorted(json.loads((folder / "cities.json").read_text()), key=lambda c: -c["population"]):
        # PPLX is a part of a city. The city itself is on the list too.
        if city["population"] >= SMALLEST_CITY and city["featureCode"] != "PPLX":
            lon, lat = city["loc"]["coordinates"]
            state = city["adminCode"] if city["country"] == "US" else ""
            cities.append(f"{city['name']}|{city['country']}|{state}|{lat:.2f}|{lon:.2f}|{land_of(lon, lat)}")

    Path("data/airports.txt").write_text("\n".join(sorted(airports)) + "\n", encoding="utf-8")
    Path("data/cities.txt").write_text("\n".join(cities) + "\n", encoding="utf-8")

    path = ""
    for piece in pieces:
        if piece.area > 0.03:
            path += "M" + "L".join(f"{x:.2f} {-y:.2f}" for x, y in piece.simplify(0.07).exterior.coords) + "Z"
    Path("src/world-outline.js").write_text(
        f"// Made by tools/build_world.py from Natural Earth. x is longitude, y is minus latitude.\nexport default '{path}';\n"
    )
    print(len(cities), "cities,", len(airports), "airports,", len(lands), "pieces of land")


main(Path(sys.argv[1]))
