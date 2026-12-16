# SPDX-License-Identifier: MIT
"""Rebuild the offline road layer from the campus parser's base.json."""
import argparse
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
APPROACH = {614119176, 854849167, 914308010, 1039497749, 205482909}
WALK = {"steps", "footway", "pedestrian", "path"}


def make_layer(base):
    meta = base["meta"]
    if meta["origin"] != [113.353, 23.16] or meta["metres_per_degree"] != [102400, 110750]:
        raise ValueError("Expected Wushan local metres")
    records = []
    for group in ("roads", "context_roads"):
        for r in base[group]:
            if group == "context_roads" and r["id"] not in APPROACH:
                continue
            tags = r["tags"]
            kind = tags["highway"]
            path = [[round(x, 3), round(y, 3)] for x, y in r["xy"]]
            reverse = tags.get("oneway") == "-1"
            if reverse:
                path.reverse()
            way = dict(id=r["id"], name=r["name"], kind=kind, width=r["width_m"], xy=path)
            if kind in WALK:
                way["walk"] = True
            if reverse or tags.get("oneway") in ("yes", "1", "true"):
                way["oneway"] = True
            if tags.get("lanes", "").isdigit():
                way["lanes"] = int(tags["lanes"])
            if tags.get("bridge", "no") != "no" or tags.get("tunnel", "no") != "no" or tags.get("layer", "0") != "0":
                way["separate"] = True
            if group == "context_roads":
                way["outside"] = True
            records.append(way)
    return {"source": {k: meta[k] for k in ("source", "source_sha256", "copyright", "osm_id", "origin", "metres_per_degree")},
            "ways": records}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", type=Path)
    parser.add_argument("--date", required=True, help="OSM retrieval date, YYYY-MM-DD")
    args = parser.parse_args()
    layer = make_layer(json.loads(args.base.read_text(encoding="utf-8")))
    layer["source"]["retrieved"] = args.date
    output = HERE / "src" / "network.json"
    output.write_text(json.dumps(layer, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
                      .replace('},{"id":', '},\n{"id":') + "\n", encoding="utf-8")
    print(len(layer["ways"]), "OSM segments ->", output)
