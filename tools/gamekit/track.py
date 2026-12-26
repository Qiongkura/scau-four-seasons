# SPDX-License-Identifier: MIT
"""Optional local closed course, installed alongside an assembled --rides game."""
import gzip
import json
import os
import shutil
import struct
from pathlib import Path

from runtime import ROOT, regular
from vehicle_catalog import catalog, describe


def parcel_truck(dest, vehicles, ids, folder):
    """Use the installed Huashan rig or its standalone truck_ride.py export."""
    key = "hsparcel42"
    row = next((v for v in vehicles if v["asset"] == key), None)
    if row is None and folder:
        source = Path(folder)
        entity = json.loads((source / (key + ".json")).read_text("utf8"))
        if entity["view"].get("asset") != key or entity["id"] in ids:
            raise ValueError("请指定华山 4.2 米厢式货车的独立导出目录")
        raw = (source / (key + ".glb")).read_bytes()
        row = describe(entity, key, raw)
        if row["kind"] != "heavy" or len(row["wheels"]) != 4:
            raise ValueError("货车需要两个前轮及两组后双胎")
        (dest / (key + ".glb")).write_bytes(raw)
        vehicles.append(row)
        ids[entity["id"]] = key
    if row is not None:
        # An experimental unladen mass. Preserve any measured mass in the rig.
        if row["estimatedMass"]:
            row["mass"] = 3000
        row["crossbar"] = True
        row["crash"] = {"front": {"rate": .34, "knee": .41, "packing": 4.3},
                        "side": {"rate": .57, "shear": .76},
                        "rear": {"rate": .57, "packing": 3.6}}


def install(site, three, su7=None, *, world=None, aliases=None):
    package = Path(three).resolve()
    if json.loads(regular(package, "package.json").read_text("utf8"))["version"] != "0.180.0":
        raise ValueError("试车场需要 three@0.180.0")
    dest = site.root / "track"
    dest.mkdir()
    for name in ("index.html", "aero.mjs", "material.mjs", "truss.mjs", "cooler.mjs", "belt.mjs", "world.mjs", "manifold.mjs", "pair.mjs",
                 "mass.mjs", "trial.mjs", "barrier.mjs", "column.mjs", "face-view.mjs", "loads.mjs", "payload.mjs", "rider.mjs",
                 "mannequin.mjs", "hub.mjs", "sled.mjs", "sled-view.mjs",
                 "boundary.mjs", "fleet.mjs", "cart.mjs", "tumble.mjs", "vehicle.mjs", "structure.mjs", "frame.mjs", "shell.mjs", "fascia.mjs",
                 "contact.mjs", "crease.mjs", "wing.mjs", "foil.mjs", "bonds.mjs", "cluster.mjs", "nose.mjs", "panels.mjs", "metal.mjs",
                 "kit.mjs", "mounts.mjs", "cohesion.mjs", "envelope.mjs", "carrier.mjs", "fracture.mjs", "laminate.mjs", "fixtures.mjs", "release.mjs", "debris.mjs", "shards.mjs",
                 "owner.mjs", "islands.mjs", "chip.mjs", "scatter.mjs", "interlock.mjs",
                 "run.mjs", "runner.mjs", "pose.mjs", "stream.mjs", "painter.mjs", "project.mjs", "fold.mjs",
                 "surface.mjs", "view.mjs", "skin.mjs", "signal.mjs", "main.mjs", "course.mjs", "sound.mjs"):
        shutil.copyfile(regular(ROOT, "game/rides/track/" + name), dest / name)
    for name in ("build/three.module.js", "build/three.core.js", "LICENSE",
                 "examples/jsm/loaders/GLTFLoader.js", "examples/jsm/utils/BufferGeometryUtils.js"):
        (dest / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(regular(package, name), dest / name)
    paths = site.manifest["maps"]["campus"]["paths"]
    vehicles, ids = catalog(site, dest, world or site.world, aliases or {"wsformula": "formula"})
    parcel_truck(dest, vehicles, ids, os.environ.get('WUSHAN_PARCEL42'))
    definitions = json.loads(regular(ROOT, "game/rides/track/mounts.json").read_text("utf8"))
    poses = json.loads(regular(ROOT, "game/rides/vehicles.json").read_text("utf8"))
    riders = {item["id"]: {key: item[key] for key in ("seat", "grip", "foot")}
              for item in poses["vehicles"] if item["category"] in ("电动两轮车", "配送电动车")}
    for row in vehicles:
        if row["kind"] == "single" and row["id"] in riders:
            row["rider"] = riders[row["id"]]
        if row["id"] in definitions:
            row["attachments"] = definitions[row["id"]]
    for key in ("arena", "dingying"):
        raw = gzip.decompress(regular(site.root, paths[key]).read_bytes())
        (dest / (key + ".glb")).write_bytes(raw)
    if su7:
        raw = Path(su7).read_bytes()
        if raw[:8] != b"glTF\x02\0\0\0":
            raise ValueError("需要用 bake_su7.py 转换的 SU7 模型")
        model = json.loads(raw[20:20 + struct.unpack_from("<I", raw, 12)[0]])
        if not {"body", "wheelFL", "wheelFR", "wheelRL", "wheelRR"}.issubset(
            n.get("name") for n in model["nodes"]
        ) or model.get("images") or any("uri" in b for b in model["buffers"]):
            raise ValueError("SU7 需要独立轮组和自包含网格")
        (dest / "su7.glb").write_bytes(raw)
    data = {"schema": 2, "su7": bool(su7), "vehicles": vehicles, "ids": ids}
    if source := os.environ.get("WUSHAN_ROR_SOURCE"):
        from softbody import build as solver
        solver.install(dest, source, os.environ.get("WUSHAN_ZIG"))
        data["truss"] = True
        data["simd"] = True
    (dest / "models.json").write_text(json.dumps(data, ensure_ascii=False), encoding="utf8")
    return ids
