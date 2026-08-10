"""Generate src/map-data.js from public-domain us-atlas TopoJSON.

Source: us-atlas@3 states-albers-10m.json (public domain, US Census derived).
Already projected to Albers USA in a ~975x610 pixel space, so coordinates go
straight into SVG path data with no projection math.
"""
import json
import os
import urllib.request

URL = "https://cdn.jsdelivr.net/npm/us-atlas@3/states-albers-10m.json"
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CACHE = os.path.join(HERE, "states-albers-10m.json")
OUT = os.path.join(ROOT, "src", "map-data.js")
DC_FIPS = "11"
ROUND = 1

ABBR = {
    "Alabama": "AL", "Alaska": "AK", "Arizona": "AZ", "Arkansas": "AR",
    "California": "CA", "Colorado": "CO", "Connecticut": "CT",
    "Delaware": "DE", "Florida": "FL", "Georgia": "GA", "Hawaii": "HI",
    "Idaho": "ID", "Illinois": "IL", "Indiana": "IN", "Iowa": "IA",
    "Kansas": "KS", "Kentucky": "KY", "Louisiana": "LA", "Maine": "ME",
    "Maryland": "MD", "Massachusetts": "MA", "Michigan": "MI",
    "Minnesota": "MN", "Mississippi": "MS", "Missouri": "MO",
    "Montana": "MT", "Nebraska": "NE", "Nevada": "NV",
    "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM",
    "New York": "NY", "North Carolina": "NC", "North Dakota": "ND",
    "Ohio": "OH", "Oklahoma": "OK", "Oregon": "OR", "Pennsylvania": "PA",
    "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD",
    "Tennessee": "TN", "Texas": "TX", "Utah": "UT", "Vermont": "VT",
    "Virginia": "VA", "Washington": "WA", "West Virginia": "WV",
    "Wisconsin": "WI", "Wyoming": "WY",
}

# Marker-dot overrides for states where the automatic point looks wrong.
# Empty until visual review says otherwise. Values are [x, y] in map units.
DOT_OVERRIDES = {}


def fetch():
    if not os.path.exists(CACHE):
        urllib.request.urlretrieve(URL, CACHE)
    with open(CACHE) as fh:
        return json.load(fh)


def decode_arcs(topo):
    sx, sy = topo["transform"]["scale"]
    tx, ty = topo["transform"]["translate"]
    out = []
    for arc in topo["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in arc:
            x += dx
            y += dy
            pts.append((x * sx + tx, y * sy + ty))
        out.append(pts)
    return out


def ring_points(arcs, ids):
    pts = []
    for i in ids:
        seg = arcs[~i][::-1] if i < 0 else arcs[i]
        pts.extend(seg[1:] if pts else seg)
    return pts


def polygons(geom):
    return [geom["arcs"]] if geom["type"] == "Polygon" else geom["arcs"]


def path_d(arcs, geom):
    parts = []
    for poly in polygons(geom):
        for ring in poly:
            pts = ring_points(arcs, ring)
            body = "L".join(
                "%g,%g" % (round(x, ROUND), round(y, ROUND)) for x, y in pts)
            parts.append("M" + body + "Z")
    return "".join(parts)


def ring_area(pts):
    a = 0.0
    for i in range(len(pts)):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % len(pts)]
        a += x1 * y2 - x2 * y1
    return abs(a) / 2.0


def point_in_ring(x, y, ring):
    inside = False
    n = len(ring)
    for i in range(n):
        x1, y1 = ring[i]
        x2, y2 = ring[(i + 1) % n]
        if (y1 > y) != (y2 > y):
            xin = (x2 - x1) * (y - y1) / (y2 - y1) + x1
            if x < xin:
                inside = not inside
    return inside


def dist_to_edges(x, y, ring):
    best = float("inf")
    n = len(ring)
    for i in range(n):
        x1, y1 = ring[i]
        x2, y2 = ring[(i + 1) % n]
        dx, dy = x2 - x1, y2 - y1
        seg = dx * dx + dy * dy
        t = 0.0 if seg == 0 else max(0.0, min(1.0, ((x - x1) * dx + (y - y1) * dy) / seg))
        px, py = x1 + t * dx, y1 + t * dy
        best = min(best, ((x - px) ** 2 + (y - py) ** 2) ** 0.5)
    return best


def pole_of_inaccessibility(ring):
    """Point furthest inside the ring, by coarse-to-fine grid search."""
    xs = [p[0] for p in ring]
    ys = [p[1] for p in ring]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    best, best_d = ((x0 + x1) / 2, (y0 + y1) / 2), -1.0
    for _ in range(4):
        step_x = (x1 - x0) / 16.0
        step_y = (y1 - y0) / 16.0
        for i in range(17):
            for j in range(17):
                x, y = x0 + i * step_x, y0 + j * step_y
                if not point_in_ring(x, y, ring):
                    continue
                d = dist_to_edges(x, y, ring)
                if d > best_d:
                    best, best_d = (x, y), d
        # zoom in around the current best
        x0, x1 = best[0] - step_x, best[0] + step_x
        y0, y1 = best[1] - step_y, best[1] + step_y
    return best, best_d


def main():
    topo = fetch()
    arcs = decode_arcs(topo)
    geoms = [g for g in topo["objects"]["states"]["geometries"]
             if g["id"] != DC_FIPS]
    assert len(geoms) == 50, "expected 50 states, got %d" % len(geoms)

    all_x, all_y = [], []
    rows = []
    for g in geoms:
        name = g["properties"]["name"]
        assert name in ABBR, "unknown state name: %s" % name
        rings = [ring_points(arcs, r) for poly in polygons(g) for r in poly]
        for r in rings:
            all_x.extend(p[0] for p in r)
            all_y.extend(p[1] for p in r)
        biggest = max(rings, key=ring_area)
        dot, _ = pole_of_inaccessibility(biggest)
        dot = DOT_OVERRIDES.get(name, [round(dot[0], 1), round(dot[1], 1)])
        # The dot must land inside the state, not in a lake, the ocean, or a
        # neighbor. This is what catches Michigan, Florida, Maryland, Hawaii.
        assert any(point_in_ring(dot[0], dot[1], r) for r in rings), \
            "marker dot fell outside %s -- add it to DOT_OVERRIDES" % name
        rows.append({
            "name": name, "abbr": ABBR[name], "d": path_d(arcs, g),
            "dot": list(dot),
        })

    pad = 12
    minx, maxx = min(all_x) - pad, max(all_x) + pad
    miny, maxy = min(all_y) - pad, max(all_y) + pad
    mid = (minx + maxx) / 2

    for row in rows:
        # Leader line runs horizontally to whichever side is nearer. Identical
        # treatment for every state -- never conditional on size, which would
        # leak that the answer is a small state.
        edge = minx if row["dot"][0] < mid else maxx
        row["line"] = [round(edge, 1), row["dot"][1]]

    rows.sort(key=lambda r: r["name"])
    data = {
        "viewBox": "%g %g %g %g" % (round(minx, 1), round(miny, 1),
                                    round(maxx - minx, 1), round(maxy - miny, 1)),
        "states": rows,
    }
    with open(OUT, "w") as fh:
        fh.write("// GENERATED by tools/build_map.py -- do not edit by hand.\n")
        fh.write("// Geometry: us-atlas@3 states-albers-10m (public domain).\n")
        fh.write("globalThis.MAP_DATA = ")
        json.dump(data, fh, separators=(",", ":"))
        fh.write(";\n")
    print("wrote %s (%.1f KB, %d states)"
          % (OUT, os.path.getsize(OUT) / 1024.0, len(rows)))


if __name__ == "__main__":
    main()
