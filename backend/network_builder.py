import json
import shutil
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

import requests

DATA_DIR = Path("data/jobs")
OSM_API = "https://api.openstreetmap.org/api/0.6/map"
HEADERS = {"User-Agent": "traffic-sim-student-project/0.1 (college major project)"}
MAX_SPAN_DEG = 0.03  # about 3 km, keeps downloads and builds quick


class NetworkBuildError(Exception):
    """A problem we can explain to the user."""


def validate_bounds(b: dict):
    if b["north"] <= b["south"] or b["east"] <= b["west"]:
        raise NetworkBuildError("The selected area is not valid.")
    if (b["north"] - b["south"]) > MAX_SPAN_DEG or (b["east"] - b["west"]) > MAX_SPAN_DEG:
        raise NetworkBuildError("The selected area is too large. Please select an area of about 3 km or less.")


def fetch_osm(b: dict, out_file: Path):
    bbox = f"{b['west']},{b['south']},{b['east']},{b['north']}"
    try:
        r = requests.get(OSM_API, params={"bbox": bbox}, headers=HEADERS, timeout=90)
    except requests.RequestException:
        raise NetworkBuildError("Could not reach OpenStreetMap. Please try again.")
    if r.status_code == 400:
        raise NetworkBuildError("This area has too many map objects. Please select a smaller area.")
    if r.status_code != 200:
        raise NetworkBuildError(f"OpenStreetMap returned an error ({r.status_code}). Please try again.")
    out_file.write_bytes(r.content)


def convert_to_sumo(osm_file: Path, net_file: Path, b: dict):
    exe = shutil.which("netconvert")
    if not exe:
        raise NetworkBuildError("SUMO is not installed on the server (netconvert not found).")
    cmd = [
        exe,
        "--osm-files", str(osm_file),
        "-o", str(net_file),
        "--geometry.remove",
        "--roundabouts.guess",
        "--junctions.join",
        "--tls.guess-signals",
        "--tls.join",
        "--remove-edges.isolated",
        "--keep-edges.by-vclass", "passenger,bus,truck,motorcycle",
        "--keep-edges.in-geo-boundary", f"{b['west']},{b['south']},{b['east']},{b['north']}",
    ]
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
    if result.returncode != 0 or not net_file.exists():
        print("netconvert error:", result.stderr[-1500:])
        raise NetworkBuildError("Could not build a road network for this area.")


def network_stats(net_file: Path) -> dict:
    edges = junctions = 0
    for _, el in ET.iterparse(net_file, events=("end",)):
        if el.tag == "edge" and el.get("function") != "internal":
            edges += 1
        elif el.tag == "junction" and el.get("type") != "internal":
            junctions += 1
        el.clear()
    return {"edges": edges, "junctions": junctions}


def export_geojson(net_file: Path, out_file: Path) -> dict:
    """Write the roads as GeoJSON (lon/lat) and report how connected the network is."""
    import sumolib

    net = sumolib.net.readNet(str(net_file))
    features = []
    adj = {}
    for e in net.getEdges():
        eid = e.getID()
        adj.setdefault(eid, set())
        for o in e.getOutgoing():
            adj[eid].add(o.getID())
            adj.setdefault(o.getID(), set()).add(eid)
        coords = [list(net.convertXY2LonLat(x, y)) for x, y in e.getShape()]
        features.append({
            "type": "Feature",
            "geometry": {"type": "LineString", "coordinates": coords},
            "properties": {
                "id": eid,
                "name": e.getName() if hasattr(e, "getName") else "",
                "lanes": e.getLaneNumber(),
                "speedKmh": round(e.getSpeed() * 3.6),
            },
        })
    out_file.write_text(json.dumps({"type": "FeatureCollection", "features": features}))

    # connectivity: group edges that are linked to each other
    seen, sizes = set(), []
    for start in adj:
        if start in seen:
            continue
        seen.add(start)
        stack, n = [start], 0
        while stack:
            cur = stack.pop()
            n += 1
            for nxt in adj[cur]:
                if nxt not in seen:
                    seen.add(nxt)
                    stack.append(nxt)
        sizes.append(n)
    total = sum(sizes) or 1
    return {"components": len(sizes), "largestShare": round(max(sizes, default=0) / total, 3)}


def build_network(job_id: str, b: dict, on_stage=lambda i: None) -> dict:
    job_dir = DATA_DIR / job_id
    job_dir.mkdir(parents=True, exist_ok=True)
    osm_file = job_dir / "map.osm"
    net_file = job_dir / "net.xml"

    on_stage(0)  # fetching roads
    fetch_osm(b, osm_file)

    on_stage(1)  # building the SUMO network
    convert_to_sumo(osm_file, net_file, b)

    stats = network_stats(net_file)
    if stats["edges"] == 0:
        raise NetworkBuildError("No roads were found in this area.")

    extra = {}
    try:
        geojson_file = job_dir / "net.geojson"
        extra = export_geojson(net_file, geojson_file)
        extra["geojsonFile"] = str(geojson_file)
    except Exception as e:
        print("geojson export failed:", repr(e))  # not fatal, the network itself is fine
    return {"netFile": str(net_file), **stats, **extra}