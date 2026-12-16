"""Run and optimize a RoboLab delivery project with Python 3.10+."""
from __future__ import annotations

import argparse
import heapq
import json
from pathlib import Path

WIDTH, HEIGHT, LIMIT = 11, 9, 256
ACTIONS = "URDL"
MODES = ("manual", "sensor", "map", "python")


def require(condition):
    if not condition:
        raise ValueError("Invalid RoboLab project or inconsistent trajectory")


def step(project, state, direction):
    """Return ((cell, heading, carrying), cost, quarter-turns, collision)."""
    world, robot = project["world"], project["robot"]
    cell, heading, carrying = state
    dx, dz = ((0, -1), (1, 0), (0, 1), (-1, 0))[direction]
    x, z = cell % WIDTH + dx, cell // WIDTH + dz
    target = x + z * WIDTH
    hit = not (0 <= x < WIDTH and 0 <= z < HEIGHT) or target in world["blocks"]
    if not hit:
        cell = target
    diff = abs(direction - heading)
    turns = min(diff, 4 - diff)
    cost = turns * (3, 5, 2)[robot["motor"]]
    cost += 15 if hit else (9, 11, 10)[robot["wheel"]] + robot["sensor"] + (robot["power"] + 19) // 20
    return (cell, direction, carrying or cell == world["parcel"]), cost, turns, int(hit)


def replay(project, actions, mode="python"):
    require(mode in MODES and type(actions) is str and len(actions) <= LIMIT)
    w = project["world"]
    state = w["start"], 2, False
    cost = turns = hits = 0
    delivered = False
    for action in actions:
        require(not delivered and action in ACTIONS)
        state, price, rotation, hit = step(project, state, ACTIONS.index(action))
        cost += price
        turns += rotation
        hits += hit
        delivered = state[2] and state[0] == w["dock"]
    return dict(actions=actions, mode=mode, cost=cost, turns=turns, collisions=hits, delivered=delivered)


def optimize(project):
    """Dijkstra search with heading and payload. Break ties by action count."""
    w = project["world"]
    queue = [(0, 0, "", (w["start"], 2, False))]
    seen = set()
    while queue:
        total, length, actions, state = heapq.heappop(queue)
        if state in seen:
            continue
        seen.add(state)
        if state[2] and state[0] == w["dock"]:
            return replay(project, actions)
        for d, letter in enumerate(ACTIONS):
            new, cost, _, hit = step(project, state, d)
            if not hit and new not in seen:
                heapq.heappush(queue, (total + cost, length + 1, actions + letter, new))
    raise ValueError("No route to parcel and dock")


def validate(p):
    def fields(obj, names):
        require(type(obj) is dict and set(obj) == set(names.split()))

    fields(p, "format robot world runs")
    require(p["format"] == "robolab.delivery.v1")
    w, r = p["world"], p["robot"]
    fields(w, "name start parcel dock blocks")
    fields(r, "name suit wheel motor sensor power")
    for name in (w["name"], r["name"]):
        require(type(name) is str and name.strip() and len(name) <= 32)
        require(all(ord(c) >= 32 and not 127 <= ord(c) <= 159 for c in name))
    require(type(w["blocks"]) is list)
    cells = [w["start"], w["parcel"], w["dock"], *w["blocks"]]
    require(all(type(n) is int and 0 <= n < WIDTH * HEIGHT for n in cells))
    require(len(cells) == len(set(cells)))
    for k in ("wheel", "sensor", "motor", "power", "suit"):
        require(type(r[k]) is int)
    require(all(0 <= r[k] < 3 for k in ("wheel", "sensor", "motor")))
    require(0 <= r["suit"] < 6 and 60 <= r["power"] <= 100)
    require(type(p["runs"]) is list and len(p["runs"]) <= 12)
    for run in p["runs"]:
        fields(run, "actions mode cost turns collisions delivered")
        require(type(run["delivered"]) is bool)
        require(all(type(run[k]) is int for k in ("cost", "turns", "collisions")))
        require(run == replay(p, run["actions"], run["mode"]))
    return optimize(p)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("-o", "--output", type=Path, help="Write a new project with the minimum-cost run")
    args = parser.parse_args()
    try:
        require(args.input.stat().st_size <= 65536)
        project = json.loads(args.input.read_text(encoding="utf-8"))
        best = validate(project)
        for run in project["runs"]:
            print(f"{run['mode']:8} steps={len(run['actions'])} cost={run['cost']} delivered={run['delivered']}")
        print("Optimal", json.dumps(best))
        if args.output:
            project["runs"] = [best] + [r for r in project["runs"] if r != best][:11]
            with args.output.open("x", encoding="utf-8") as out:
                json.dump(project, out, ensure_ascii=False, indent=2)
    except (ValueError, OSError, RecursionError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
