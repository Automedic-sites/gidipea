#!/usr/bin/env python3
"""Validate vehicle/gidipea-car.json against the rules in vehicle/SCHEMA.md.

Usage:  python3 vehicle/validate.py [path/to/gidipea-car.json]
Exit code 0 = pass (warnings allowed), 1 = errors.
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CAR = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "gidipea-car.json")
DTC_FILE = os.path.join(ROOT, "data", "obdex", "gidipea-dtc-en.json")

errors, warnings = [], []
def err(m): errors.append(m)
def warn(m): warnings.append(m)

# 1. parses
try:
    car = json.load(open(CAR))
except Exception as e:
    print(f"FAIL: JSON does not parse: {e}"); sys.exit(1)
dtcs = {d["code"] for d in json.load(open(DTC_FILE))}

REQUIRED = ["meta", "sources", "configs", "systems", "modules", "buses", "terminators", "gateway", "connectors", "grounds",
            "splices", "fuses", "relays", "circuits", "components", "pids", "test_points", "expected_values", "fault_types",
            "faults", "scenarios", "safety"]
for k in REQUIRED:
    if k not in car: err(f"missing top-level key '{k}'")
if errors:
    print("\n".join("ERROR " + e for e in errors)); sys.exit(1)

def index(name):
    out = {}
    for o in car[name]:
        if o["id"] in out: err(f"duplicate id in {name}: {o['id']}")
        out[o["id"]] = o
    return out

SRC = index("sources"); MODS = index("modules"); BUS = index("buses"); TERM = index("terminators")
CONN = index("connectors"); GND = index("grounds"); SPL = index("splices"); FUS = index("fuses"); REL = index("relays")
CIR = index("circuits"); COMP = index("components"); PID = index("pids"); TP = index("test_points")
EV = index("expected_values"); FLT = index("faults"); SCN = index("scenarios"); SYS = index("systems")
ENG = {e["id"]: e for e in car["configs"]["engines"]}
DRV = {d["id"]: d for d in car["configs"]["drives"]}
TRN = {t["id"]: t for t in car["configs"]["transmissions"]}
CFG = {c["id"]: c for c in car["configs"]["list"]}
SYS_IDS = set(SYS)

# global node id collisions (splice/ground/fuse/relay/connector share one namespace in paths)
seen = {}
for coll, d in [("splices", SPL), ("grounds", GND), ("fuses", FUS)]:
    for i in d:
        if i in seen or i in CONN: err(f"node id {i} reused across {coll} and {seen.get(i, 'connectors')}")
        seen[i] = coll

# 2. naming conventions (spec section 6)
pat = {
    "circuit": re.compile(r"^(STR|CHG|IGN|FUE|AIR|EVP|EXH|COL|LGT|BDY|NET|BRK|STE|DRV|SRS|HVS)\d{3}$"),
    "ground": re.compile(r"^G[1-6]\d\d$"), "splice": re.compile(r"^(S|SP)[1-6]\d\d$"),
    "inline": re.compile(r"^C[1-6]\d\d$"), "fuse": re.compile(r"^(F\d\d|MF[1-4])$"), "relay": re.compile(r"^K(0[1-9]|[12]\d|30)$"),
    "tp": re.compile(r"^TP-(STR|CHG|IGN|FUE|AIR|EVP|EXH|COL|LGT|BDY|NET|BRK|STE|DRV|SRS|HVS)-\d\d$"),
}
for i, c in CIR.items():
    if not pat["circuit"].match(i): err(f"circuit id {i} breaks SYS+3 digits")
    if c["system"] not in SYS_IDS: err(f"circuit {i} system {c['system']} unknown")
    if not i.startswith(c["system"]): err(f"circuit {i} id does not start with its system {c['system']}")
for i in GND:
    if not pat["ground"].match(i): err(f"ground id {i} bad")
    if int(i[1]) != GND[i]["zone"]: err(f"ground {i} zone mismatch")
for i in SPL:
    if not pat["splice"].match(i): err(f"splice id {i} bad")
for i, c in CONN.items():
    if c["kind"] == "inline":
        if not pat["inline"].match(i): err(f"inline connector id {i} bad")
        if int(i[1]) != c["zone"]: err(f"inline connector {i} zone mismatch")
for i in FUS:
    if not pat["fuse"].match(i): err(f"fuse id {i} bad")
for i in REL:
    if not pat["relay"].match(i): err(f"relay id {i} bad")
    if i not in CONN: err(f"relay {i} has no socket connector")
for i in TP:
    if not pat["tp"].match(i): err(f"test point id {i} bad")

# wire colours
COL = {"BK", "BN", "RD", "OG", "YE", "GN", "BU", "VT", "GY", "WH", "PK", "LG", "TN"}
for i, c in CIR.items():
    parts = c["color"].split()
    if len(parts) != 2: err(f"circuit {i} colour '{c['color']}' must be '<mm2> <BASE>[/TRACER]'"); continue
    try: float(parts[0])
    except ValueError: err(f"circuit {i} size '{parts[0]}' not a number")
    cols = parts[1].split("/")
    for x in cols:
        if x not in COL: err(f"circuit {i} colour code {x} unknown")
    if cols[0] == "OG" and c["feed_type"] != "HV": err(f"circuit {i}: solid/base orange is reserved for HV cable")
    if c["feed_type"] == "HV" and cols != ["OG"]: err(f"HV circuit {i} must be solid OG")
    if c["feed_type"] == "GND" and cols[0] != "BK": err(f"ground circuit {i} must have BK base")

# 3. sources: exist, banned domains
BANNED = ["lemon-manuals", "lemonmanuals"]
for s in SRC.values():
    if any(b in s["url"].lower() for b in BANNED): err(f"source {s['id']} uses a banned domain")

# 4. expected values: every value has a source or usable:false
for v in EV.values():
    srcs = v.get("sources", [])
    for s in srcs:
        if s not in SRC: err(f"expected value {v['id']} cites unknown source {s}")
    if v.get("usable") is True and not srcs: err(f"expected value {v['id']} is usable but has no source")
    if v.get("usable") is False and v.get("status") != "TBD-source": err(f"expected value {v['id']} unusable but not marked TBD-source")
    if "usable" not in v: err(f"expected value {v['id']} missing usable flag")
    for d in v.get("derived_from", []):
        if d not in EV: err(f"expected value {v['id']} derived_from unknown {d}")

def ref_ok(ref, where, need_usable=False):
    refs = ref.values() if isinstance(ref, dict) else [ref]
    for r in refs:
        if r not in EV: err(f"{where}: expected-value ref {r} unknown"); continue
        if not EV[r]["usable"]:
            (err if need_usable else warn)(f"{where}: refers to TBD-source value {r}")

# 5. presence expressions
def check_pif(p, where):
    if p is None: return
    if not isinstance(p, dict): err(f"{where}: present_if must be an object"); return
    for k, vals in p.items():
        dom = {"engine": ENG, "drive": DRV, "trans": TRN}.get(k)
        if dom is None: err(f"{where}: present_if key {k} unknown"); continue
        for x in vals:
            if x not in dom: err(f"{where}: present_if {k} value {x} unknown")

def present(p, cfg):
    if not p: return True
    return all(cfg[k] in v for k, v in p.items())

for coll in ("modules", "circuits", "components", "pids", "test_points", "buses"):
    for o in car[coll]:
        check_pif(o.get("present_if"), f"{coll}:{o['id']}")
for c in CIR.values():
    for s in c["segments"]:
        check_pif(s.get("present_if"), f"segment {s['seg']}")

# 6. configs: list matches rules
calc = set()
for e in ENG:
    for d, dd in DRV.items():
        for t, tt in TRN.items():
            if e in dd["allowed_engines"] and e in tt["allowed_engines"]:
                calc.add(f"GDP-{e}-{d}-{t}")
if calc != set(CFG): err(f"config list differs from rules: extra {set(CFG)-calc}, missing {calc-set(CFG)}")
for c in CFG.values():
    fut = ENG[c["engine"]]["phase"] != "v1" or TRN[c["trans"]]["phase"] != "v1"
    if fut and c["phase"] != "future": err(f"config {c['id']} uses a future engine/trans but is not marked future")
for d in DRV.values():
    for a in d["adds"]:
        if a not in MODS and a not in COMP: err(f"drive {d['id']} adds unknown {a}")
for t in TRN.values():
    if t["module"] and t["module"] not in MODS: err(f"transmission {t['id']} module {t['module']} unknown")

# 7. modules: DTCs, connectors, buses
for m in MODS.values():
    if m["lost_comm_dtc"] not in dtcs: err(f"module {m['id']} lost_comm_dtc {m['lost_comm_dtc']} not in OBDex")
    for c in m["connectors"]:
        if c not in CONN: err(f"module {m['id']} connector {c} unknown")
    for b in m["buses"] + m["terminates"]:
        if b not in BUS: err(f"module {m['id']} bus {b} unknown")
    if m["home_system"] not in SYS_IDS: err(f"module {m['id']} system unknown")

# 8. connectors and pins: every pin's circuits exist and list the pin
pin_refs = {}
for c in CONN.values():
    if c.get("owner") and c["kind"] == "device" and c["owner"] not in MODS and c["owner"] not in COMP:
        err(f"connector {c['id']} owner {c['owner']} unknown")
    numeric = [int(p) for p in c["pins"] if p.isdigit()]
    if numeric and max(numeric) > c["cavities"]: err(f"connector {c['id']} pin {max(numeric)} > cavities {c['cavities']}")
    for p, info in c["pins"].items():
        ref = f"{c['id']}/{p}"
        if len(info["circuits"]) > 1 and not info.get("shared"): err(f"pin {ref} carries {info['circuits']} but is not shared")
        for ci in info["circuits"]:
            if ci not in CIR: err(f"pin {ref} lists unknown circuit {ci}")
        pin_refs[ref] = info

def node_ok(n, where):
    if "/" in n:
        if n not in pin_refs: err(f"{where}: pin {n} not declared on its connector"); return False
        return True
    if n in SPL or n in GND or n in FUS: return True
    err(f"{where}: node {n} unknown"); return False

# 9. circuits: segments resolve, pins agree, each circuit is one connected graph
used_by = {}
for c in CIR.values():
    if not c["segments"]: err(f"circuit {c['id']} has no segments")
    adj = {}
    for k, s in enumerate(c["segments"], 1):
        if s["seg"] != f"{c['id']}.{k}": err(f"circuit {c['id']} segment {s['seg']} out of sequence")
        for n in (s["from"], s["to"]):
            if node_ok(n, f"circuit {c['id']}") and "/" in n:
                if c["id"] not in pin_refs[n]["circuits"]: err(f"pin {n} used by {c['id']} but lists {pin_refs[n]['circuits']}")
                used_by.setdefault(n, set()).add(c["id"])
        adj.setdefault(s["from"], set()).add(s["to"]); adj.setdefault(s["to"], set()).add(s["from"])
    start = c["segments"][0]["from"]; stack = [start]; seen_n = {start}
    while stack:
        x = stack.pop()
        for y in adj[x]:
            if y not in seen_n: seen_n.add(y); stack.append(y)
    if seen_n != set(adj): err(f"circuit {c['id']} is not one connected path/tree")
for ref, info in pin_refs.items():
    for ci in info["circuits"]:
        if ref not in [n for s in CIR[ci]["segments"] for n in (s["from"], s["to"])]:
            err(f"pin {ref} claims circuit {ci} but that circuit never reaches it")
for f in FUS.values():
    for ci in f["feeds"]:
        if ci not in CIR: err(f"fuse {f['id']} feeds unknown circuit {ci}")

# 10. buses and terminators
for b in BUS.values():
    for n in b["backbone"]:
        if n not in MODS and n not in SPL and n != "DLC": err(f"bus {b['id']} backbone node {n} unknown")
    for m, sp in b["stubs"].items():
        if (m not in MODS and m != "DLC") or sp not in SPL: err(f"bus {b['id']} stub {m}->{sp} unknown")
    for side, ci in b["circuits"].items():
        if ci not in CIR: err(f"bus {b['id']} circuit {ci} unknown")
    terms = [TERM[t] for t in b["terminators"] if t in TERM]
    if len(terms) != 2: err(f"bus {b['id']} must have exactly 2 terminators, has {len(terms)}")
    ends = {b["backbone"][0], b["backbone"][-1]}
    for t in terms:
        if t["module"] not in ends: err(f"terminator {t['id']} not at a backbone end")
        if t["bus"] != b["id"]: err(f"terminator {t['id']} bus mismatch")
    if len(terms) == 2:
        r = 1 / sum(1 / t["ohm"] for t in terms)
        lo, hi = EV["NET-3"]["healthy"]
        if not lo <= r <= hi: err(f"bus {b['id']} healthy H-L {r:.0f} ohm outside NET-3")
    if b["on_dlc"]:
        for p in b["dlc_pins"]:
            if f"DLC/{p}" not in pin_refs or not pin_refs[f"DLC/{p}"]["circuits"]:
                err(f"bus {b['id']} DLC pin {p} not wired")
    for e in b.get("expected", []):
        if "ref" in e: ref_ok(e["ref"], f"bus {b['id']}")
        elif not e.get("design_choice"): err(f"bus {b['id']} expected entry without ref or design_choice")
for t in TERM.values():
    ref_ok(t["ref"], f"terminator {t['id']}")
    if t["bus"] not in MODS[t["module"]]["terminates"]: err(f"terminator {t['id']} not listed on module {t['module']}")
g = car["gateway"]
if g["module"] not in MODS: err("gateway module unknown")
for r in g["routes"]:
    for b in r:
        if b not in BUS: err(f"gateway route bus {b} unknown")

# 11. components, pids, test points
for c in COMP.values():
    if c["system"] not in SYS_IDS: err(f"component {c['id']} system unknown")
    if c.get("connector") and c["connector"] not in CONN: err(f"component {c['id']} connector unknown")
    for e in c.get("expected", []):
        ref_ok(e["ref"], f"component {c['id']}")
    if c["system"] == "SRS" and "SRS" not in c.get("safety", []): err(f"SRS component {c['id']} lacks SRS safety flag")
    if c["system"] == "HVS" and c["type"].startswith("hv") and "HV" not in c.get("safety", []): err(f"HV component {c['id']} lacks HV safety flag")
for c in CIR.values():
    if c["system"] == "SRS" and "SRS" not in c.get("safety", []): err(f"SRS circuit {c['id']} lacks SRS safety flag")
    if c["feed_type"] == "HV" and "HV" not in c.get("safety", []): err(f"HV circuit {c['id']} lacks HV safety flag")
for p in PID.values():
    if p["module"] not in MODS: err(f"pid {p['id']} module unknown")
    if p.get("expected_ref"): ref_ok(p["expected_ref"], f"pid {p['id']}")
for t in TP.values():
    for b in t["binds"]:
        if "pin" in b: node_ok(b["pin"], f"test point {t['id']}")
        elif "pid" in b:
            if b["pid"] not in PID: err(f"test point {t['id']} pid {b['pid']} unknown")
        elif "component" in b:
            if b["component"] not in COMP: err(f"test point {t['id']} component {b['component']} unknown")
        else: err(f"test point {t['id']} bind {b} has no pin/pid/component")
    if t.get("expected_ref"): ref_ok(t["expected_ref"], f"test point {t['id']}")
    elif not t.get("qualitative"): err(f"test point {t['id']} has neither expected_ref nor qualitative text")
for s in SYS.values():
    for k, d in (("components", COMP), ("modules", MODS), ("circuits", CIR)):
        for x in s[k]:
            if x not in d: err(f"system {s['id']} lists unknown {k[:-1]} {x}")

# 12. faults
for f in FLT.values():
    if f["type"] not in car["fault_types"]: err(f"fault {f['id']} type {f['type']} unknown")
    check_pif(f.get("applies_to"), f"fault {f['id']}")
    tgt = f["target"]
    (k, v), = tgt.items()
    dom = {"component": COMP, "circuit": CIR, "module": MODS, "bus": BUS, "connector": CONN}.get(k)
    if dom is None or v not in dom: err(f"fault {f['id']} target {tgt} unknown")
    for d in f["dtcs"]:
        if d["code"] not in dtcs: err(f"fault {f['id']} DTC {d['code']} not in OBDex")
        if d["set"] not in ("required", "possible"): err(f"fault {f['id']} DTC {d['code']} set must be required/possible")
        check_pif(d.get("if"), f"fault {f['id']} dtc {d['code']}")
        if d.get("ref"): ref_ok(d["ref"], f"fault {f['id']} dtc {d['code']}", need_usable=True)
    for e in f["effects"]:
        if e["tp"] not in TP: err(f"fault {f['id']} effect test point {e['tp']} unknown")
        if e["basis"] not in ("sourced", "generated", "qualitative"): err(f"fault {f['id']} effect basis {e['basis']} invalid")
        has_val = "reading" in e or "per_config" in e
        if not has_val: err(f"fault {f['id']} effect on {e['tp']} has no reading")
        for s in e.get("sources", []):
            if s not in SRC: err(f"fault {f['id']} effect cites unknown source {s}")
        if e.get("ref"): ref_ok(e["ref"], f"fault {f['id']} effect {e['tp']}", need_usable=True)
        if e["basis"] in ("sourced", "generated") and not e.get("ref") and not e.get("sources"):
            err(f"fault {f['id']} effect on {e['tp']}: numeric reading without a ref or source")
        if e["basis"] == "qualitative" and "reading" in e and "value" in e["reading"]:
            err(f"fault {f['id']} effect on {e['tp']}: qualitative effect carries a number")
    for tp in f["solution_path"]:
        if tp not in TP: err(f"fault {f['id']} solution step {tp} unknown")

# 13. scenarios
for s in SCN.values():
    cfg = CFG.get(s["config"])
    if not cfg: err(f"scenario {s['id']} config {s['config']} unknown"); continue
    if cfg["phase"] != "v1": err(f"scenario {s['id']} uses a future config")
    possible = set()
    for fid in s["faults"]:
        f = FLT.get(fid)
        if not f: err(f"scenario {s['id']} fault {fid} unknown"); continue
        if not present(f.get("applies_to"), cfg): err(f"scenario {s['id']}: fault {fid} does not apply to {cfg['id']}")
        for d in f["dtcs"]:
            if present(d.get("if"), cfg): possible.add(d["code"])
        for e in f["effects"]:
            t = TP[e["tp"]]
            if not present(t.get("present_if"), cfg): err(f"scenario {s['id']}: test point {t['id']} absent on {cfg['id']}")
    for d in s["dtcs"]:
        if d not in dtcs: err(f"scenario {s['id']} DTC {d} not in OBDex")
        if d not in possible: err(f"scenario {s['id']} DTC {d} not settable by its faults on this config")

# 14. per-config wiring consistency (v1 configs): a present circuit segment never lands on an absent device
def owner_present(conn_id, cfg):
    c = CONN[conn_id]
    if c["kind"] != "device": return True
    o = c.get("owner")
    obj = MODS.get(o) or COMP.get(o)
    if obj is None: return True
    if obj.get("phase") == "future": return False
    return present(obj.get("present_if"), cfg)
for cfg in [c for c in CFG.values() if c["phase"] == "v1"]:
    for c in CIR.values():
        if c.get("phase") == "future" or not present(c.get("present_if"), cfg): continue
        for s in c["segments"]:
            if not present(s.get("present_if"), cfg): continue
            for n in (s["from"], s["to"]):
                if "/" in n and not owner_present(n.split("/")[0], cfg):
                    err(f"{cfg['id']}: circuit {c['id']} segment {s['seg']} lands on absent device {n}")
    for m in MODS.values():
        if m["phase"] == "v1" and present(m["present_if"], cfg):
            for b in m["buses"]:
                if BUS[b].get("present_if") and not present(BUS[b]["present_if"], cfg) and m["id"] != "GWM":
                    err(f"{cfg['id']}: module {m['id']} on absent bus {b}")

# 15. safety block
for k in ("SRS", "HV"):
    if not car["safety"].get(k): err(f"safety notes for {k} missing")
if "Educational model" not in car["meta"]["disclaimer"]: err("meta.disclaimer missing")

# report
for w in sorted(set(warnings)): print("WARN ", w)
for e in errors: print("ERROR", e)
counts = {k: len(car[k]) for k in ("modules", "buses", "connectors", "circuits", "components", "grounds", "splices", "fuses", "relays",
                                     "test_points", "expected_values", "faults", "scenarios")}
counts["configs_v1"] = sum(1 for c in CFG.values() if c["phase"] == "v1")
counts["configs_future"] = sum(1 for c in CFG.values() if c["phase"] == "future")
counts["pins"] = len(pin_refs)
counts["segments"] = sum(len(c["segments"]) for c in CIR.values())
counts["dtc_refs_checked"] = len({m["lost_comm_dtc"] for m in MODS.values()} | {d["code"] for f in FLT.values() for d in f["dtcs"]} | {d for s in SCN.values() for d in s["dtcs"]})
print("COUNTS", json.dumps(counts))
print(f"RESULT {'PASS' if not errors else 'FAIL'}: {len(errors)} errors, {len(set(warnings))} warnings")
sys.exit(1 if errors else 0)
