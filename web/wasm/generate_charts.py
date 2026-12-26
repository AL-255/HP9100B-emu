"""Pack the measured box and connector coordinates into the renderer."""
import json
from pathlib import Path

CHARTS = Path(__file__).resolve().parents[1] / "charts"


def address(key):
    if key == "*":
        return 576
    if len(key) == 2:
        return 512 + int(key, 8)
    return int(key[:2], 8) * 16 + int(key[2:], 8)


def route_id(key):
    # Two address fields, then the qualifier index. Reserve 3 for >> arrivals.
    edge, _, branch = key.partition(":")
    source, destination = edge.replace(">>", ">").split(">")
    kind = 3 if ">>" in edge else int(branch or 0)
    return (address(source) * 577 + address(destination)) * 4 + kind


def collect(kind):
    return {k: v for path in sorted(CHARTS.glob(kind + "-*.json"))
            for k, v in json.loads(path.read_text()).items()}


def generate(directory):
    boxes, routes = collect("positions"), collect("routes")
    points, wires = [], []
    longest = max(map(len, routes.values()))
    for key in sorted(routes, key=route_id):
        path = routes[key]
        cut = path.index(None) if None in path else -1
        ink = [point for point in path if point is not None]
        wires.append((route_id(key), len(points), len(ink), cut))
        points.extend(ink)
    if len(points) > 65535 or longest > 127 or len(set(w[0] for w in wires)) < len(wires):
        raise ValueError("Invalid route data for renderer")
    with (directory / "charts.inc").open("w", encoding="ascii") as out:
        print(f"enum {{ LONGEST = {longest} }};", file=out)
        print("static const Box boxes[576] = {", file=out)
        for key, box in boxes.items():
            print(f"    [{address(key)}] = {{" + ", ".join(map(str, box)) + "},", file=out)
        print("};\nstatic const Coordinate points[] = {", file=out)
        for x, y in points:
            print(f"    {{{x}, {y}}},", file=out)
        print("};\nstatic const Wire wires[] = {", file=out)
        for code, start, n, cut in wires:
            print(f"    {{{code}, {start}, {n}, {cut}}},", file=out)
        print("};", file=out)
