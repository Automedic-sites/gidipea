#!/usr/bin/env python3
"""Gidipea Reference Vehicle: SVG schematic generator (ROADMAP step 3).

Reads vehicle/gidipea-car.json and draws wiring sheets in Gidipea notation
(our own layout and symbols; nothing is copied from OEM service information).

Usage
  python3 vehicle/gen_svg.py                       # default set -> vehicle/svg/
  python3 vehicle/gen_svg.py --config GDP-V8G-RWD-MT --sheet IGN-01
  python3 vehicle/gen_svg.py --config GDP-I4P-FWD-AT --sheet FUE-01 --fault F-FUE-INJ1-OPEN-01
  python3 vehicle/gen_svg.py --list                # sheet ids
  add --png to also write PNG previews (needs cairosvg or rsvg-convert)

Sheet layout ("ladder", left to right):
  battery | PDC fuse & relay column | feed zone | DEVICE column | control/ground zone | MODULE column
Every wire is its own horizontal row, so wires never run on top of each other.
Splices join rows with a vertical bar; a wire that crosses another hops over it.

Interactive hooks for the simulator UI
  <g class="tp" id="tp-TP-IGN-02" data-tp="TP-IGN-02">  every test point (probe dots + legend row)
  data-circuit="IGN101" on every wire, data-component / data-module on boxes,
  data-pin="COIL1/2" on pin terminals, class "fault" on whatever a fault targets.
"""
import argparse, json, os, re, shutil, subprocess, sys
from html import escape

HERE = os.path.dirname(os.path.abspath(__file__))
CAR = os.path.join(HERE, "gidipea-car.json")
OUT = os.path.join(HERE, "svg")

# ---------------------------------------------------------------- palette
INK = "#16181B"      # charcoal lines
PAPER = "#F6F3EE"    # paper
MANGO = "#E85920"    # Go Mango: highlights only (faults, active test points)
MUTED = "#6B6F76"    # secondary text
FAINT = "#C9C4BB"    # rules, ghosted parts
TINT = "#ECE7DF"     # box headers
MANGO_TINT = "#FBE3D8"
HV_ORANGE = "#F28A00"  # solid orange = HV cable only

WIRE_RGB = {"BK": "#1d1d1d", "BN": "#7a4a22", "RD": "#c8262b", "OG": "#f28a00", "YE": "#f2c81b",
            "GN": "#2f8f3a", "BU": "#2a62b8", "VT": "#7c3fa6", "GY": "#8e9196", "WH": "#ffffff",
            "PK": "#f19cc0", "LG": "#9fd38a", "TN": "#cfb48a"}

SANS = "Inter, 'Helvetica Neue', Arial, sans-serif"
MONO = "'JetBrains Mono', 'DejaVu Sans Mono', Menlo, Consolas, monospace"

# ---------------------------------------------------------------- text metrics
_FONTS = {}
def _font(kind, size):
    key = (kind, size)
    if key in _FONTS:
        return _FONTS[key]
    f = None
    try:
        from PIL import ImageFont
        cands = {"mono": ["/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"],
                 "monob": ["/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"],
                 "sans": [os.path.expanduser("~/.fonts/Inter-Regular.ttf"),
                          os.path.join(HERE, "..", "video", "fonts", "Inter-Regular.ttf"),
                          "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"],
                 "sansb": [os.path.expanduser("~/.fonts/Inter-SemiBold.ttf"),
                           os.path.join(HERE, "..", "video", "fonts", "Inter-SemiBold.ttf"),
                           "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"]}[kind]
        for p in cands:
            if os.path.exists(p):
                f = ImageFont.truetype(p, int(round(size * 4)))
                break
    except Exception:
        f = None
    _FONTS[key] = f
    return f

def tw(text, size, kind="sans"):
    """Width of text in px (+8 % slack for browser font differences)."""
    f = _font(kind, size)
    if f is None:
        k = 0.62 if kind.startswith("mono") else 0.56
        return len(text) * size * k * 1.08
    return f.getlength(text) / 4.0 * 1.08

def fit(text, size, maxw, kind="sans"):
    if tw(text, size, kind) <= maxw:
        return text
    while text and tw(text + "…", size, kind) > maxw:
        text = text[:-1]
    return text + "…"

def T(x, y, s, size=11, kind="sans", anchor="start", fill=INK, weight=None, extra=""):
    fam = MONO if kind.startswith("mono") else SANS
    w = weight or ("600" if kind.endswith("b") else "400")
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-family="{fam}" font-size="{size}" font-weight="{w}" '
            f'fill="{fill}" text-anchor="{anchor}"{extra}>{escape(str(s))}</text>')

# ---------------------------------------------------------------- data model
class Car:
    def __init__(self, path=CAR):
        d = json.load(open(path))
        self.d = d
        self.meta = d["meta"]
        self.conn = {c["id"]: c for c in d["connectors"]}
        self.mod = {m["id"]: m for m in d["modules"]}
        self.comp = {c["id"]: c for c in d["components"]}
        self.circ = {c["id"]: c for c in d["circuits"]}
        self.fuse = {f["id"]: f for f in d["fuses"]}
        self.gnd = {g["id"]: g for g in d["grounds"]}
        self.spl = {s["id"]: s for s in d["splices"]}
        self.relay = {r["id"]: r for r in d["relays"]}
        self.tp = {t["id"]: t for t in d["test_points"]}
        self.fault = {f["id"]: f for f in d["faults"]}
        self.bus = {b["id"]: b for b in d["buses"]}
        self.term = {t["id"]: t for t in d["terminators"]}
        self.sys = {s["id"]: s for s in d["systems"]}
        self.configs = {c["id"]: c for c in d["configs"]["list"]}
        self.engines = {e["id"]: e for e in d["configs"]["engines"]}
        self.ev = {e["id"]: e for e in d["expected_values"]}
        self.pids = {p["id"]: p for p in d["pids"]}

    @staticmethod
    def parse_cfg(cid):
        p = cid.split("-")
        if len(p) != 4 or p[0] != "GDP":
            raise SystemExit(f"bad config id {cid}")
        return {"engine": p[1], "drive": p[2], "trans": p[3]}

    @staticmethod
    def present(obj, cfg):
        pi = (obj or {}).get("present_if") or {}
        return all(cfg.get(k) in v for k, v in pi.items())

    def kind(self, node):
        if "/" in node:
            c = node.split("/")[0]
            cn = self.conn.get(c)
            if not cn:
                return "unknown"
            if cn["kind"] == "inline":
                return "inline"
            if cn["kind"] == "relay":
                return "relay"
            if cn.get("owner") in self.mod:
                return "module"
            if c == "BAT":
                return "battery"
            return "device"
        if node in self.fuse:
            return "fuse"
        if node in self.gnd:
            return "ground"
        if node in self.spl:
            return "splice"
        return "unknown"

    def owner(self, node):
        c = node.split("/")[0]
        cn = self.conn.get(c)
        return cn.get("owner", c) if cn else c

    def segs(self, cid, cfg):
        c = self.circ[cid]
        if not self.present(c, cfg):
            return []
        return [s for s in c["segments"] if self.present(s, cfg)]

    def adj(self, cid, cfg):
        a = {}
        for s in self.segs(cid, cfg):
            a.setdefault(s["from"], []).append(s["to"])
            a.setdefault(s["to"], []).append(s["from"])
        return a

    def path(self, cid, cfg, a, b):
        adj = self.adj(cid, cfg)
        prev = {a: None}
        q = [a]
        while q:
            n = q.pop(0)
            if n == b:
                break
            for m in adj.get(n, []):
                if m not in prev:
                    prev[m] = n
                    q.append(m)
        if b not in prev:
            return None
        out = [b]
        while prev[out[-1]] is not None:
            out.append(prev[out[-1]])
        return out[::-1]

    def terminals_from(self, cid, cfg, start):
        adj = self.adj(cid, cfg)
        seen = {start}
        q = [start]
        while q:
            n = q.pop(0)
            for m in adj.get(n, []):
                if m not in seen:
                    seen.add(m)
                    q.append(m)
        return [n for n in seen if n != start and self.kind(n) not in ("inline", "splice")]

    def circuits_at(self, node, cfg):
        out = []
        for cid, c in self.circ.items():
            for s in self.segs(cid, cfg):
                if node in (s["from"], s["to"]):
                    out.append(cid)
                    break
        return out

    def trace(self, start, cid, cfg, depth=0):
        """Walk one circuit from a pin to the far terminal.
        Returns a list of (node, circuit_id_of_edge_leading_here) items; first item edge is None."""
        c = self.circ[cid]
        segs = self.segs(cid, cfg)
        if not segs:
            return None
        root = segs[0]["from"] if c["segments"][0] in segs else c["segments"][0]["from"]
        terms = self.terminals_from(cid, cfg, start)
        prio = {"fuse": 0, "battery": 0, "relay": 1, "ground": 2, "module": 3, "device": 4}
        if root != start and root in terms:
            tgt = root
        elif terms:
            # prefer a feed/ground/module end over a sibling device on a shared splice
            tgt = sorted(terms, key=lambda n: (prio.get(self.kind(n), 9), n))[0]
        elif root != start and self.kind(root) == "splice":
            tgt = root  # branch hangs off a splice fed by another circuit
        else:
            return None
        p = self.path(cid, cfg, start, tgt)
        if not p:
            return None
        items = [(p[0], None)] + [(n, cid) for n in p[1:]]
        last = p[-1]
        # stitch through a splice fed by another circuit
        if self.kind(last) == "splice" and depth < 3:
            for c2 in self.circuits_at(last, cfg):
                if c2 == cid:
                    continue
                s2 = self.segs(c2, cfg)
                if s2 and s2[0]["from"] != last:
                    more = self.trace(last, c2, cfg, depth + 1)
                    if more:
                        return items + more[1:]
        # through a relay switch: 87 -> 30 -> feed
        if self.kind(last) == "relay" and last.endswith("/87") and depth < 3:
            k = last.split("/")[0]
            p30 = f"{k}/30"
            for c2 in self.circuits_at(p30, cfg):
                more = self.trace(p30, c2, cfg, depth + 1)
                if more:
                    return items + [(p30, "RELAY")] + more[1:]
        return items

# ---------------------------------------------------------------- geometry
W = 1920
X_BAT = (40, 168)
X_BUS_B, X_BUS_I = 194, 218
X_FUSE = (240, 292)
X_RLY = (392, 484)
X_DEV = (850, 1110)
X_GND = 1560
X_MOD = (1626, 1880)
ROW = 40
DEV_HEAD = 44
L_SLOTS = [X_DEV[0] - 110, X_DEV[0] - 225, X_DEV[0] - 340, X_DEV[0] - 420]
R_SLOTS = [X_DEV[1] + 110, X_DEV[1] + 225, X_DEV[1] + 340, X_DEV[1] + 420]
TOP = 150

# ---------------------------------------------------------------- sheets
LADDER_SHEETS = {
    "STR-01": {"title": "Starting & charging", "systems": ["STR", "CHG"],
               "devices": ["BAT", "STARTER", "ENGBLK", "GEN", "BCS", "IGNSW", "PNP", "CPP"],
               "tp_prefix": ["TP-STR-", "TP-CHG-"]},
    "IGN-01": {"title": "Ignition: coil power & control", "systems": ["IGN"],
               "devices": [f"COIL{i}" for i in range(1, 9)], "tp_prefix": ["TP-IGN-"]},
    "IGN-02": {"title": "Ignition: crank, cam & knock sensors", "systems": ["IGN"],
               "devices": ["CKP", "CMP1", "CMP2", "KS1", "KS2"], "tp_prefix": []},
    "FUE-01": {"title": "Fuel injection: injectors", "systems": ["FUE"],
               "devices": [f"INJ{i}" for i in range(1, 7)] + [f"DI{i}" for i in range(1, 9)],
               "module_power": ["ECM"], "tp_prefix": ["TP-FUE-05", "TP-FUE-06", "TP-FUE-07"]},
    "FUE-02": {"title": "Fuel delivery: pump, level, high-pressure pump", "systems": ["FUE"],
               "devices": ["FP", "FLS", "HPP", "FRP"], "tp_prefix": ["TP-FUE-01", "TP-FUE-02"]},
    "AIR-01": {"title": "Intake air metering & throttle", "systems": ["AIR"],
               "devices": ["MAF", "MAP", "ETB", "APP"], "tp_prefix": ["TP-AIR-"]},
    "EVP-01": {"title": "EVAP purge, vent & tank pressure", "systems": ["EVP"],
               "devices": ["PURGE_V", "VENT_V", "FTP"], "tp_prefix": ["TP-EVP-"]},
    "EXH-01": {"title": "Oxygen sensors & heaters", "systems": ["EXH"],
               "devices": ["O2-B1S1", "O2-B1S2", "O2-B2S1", "O2-B2S2"], "tp_prefix": ["TP-EXH-"]},
    "COL-01": {"title": "Cooling fans & coolant temperature", "systems": ["COL"],
               "devices": ["ECT", "FAN1", "FAN2"], "tp_prefix": ["TP-COL-"]},
}
SPECIAL_SHEETS = {"NET-00": "Network overview: modules, buses & gateway",
                  "NET-01": "CAN topology: backbones, stubs, terminators & DLC"}
ALL_SHEETS = list(LADDER_SHEETS) + list(SPECIAL_SHEETS)

# ---------------------------------------------------------------- shared drawing bits
def swatch(x, y, color):
    """Tiny wire-colour chip: base fill with tracer stripe. y = vertical centre."""
    m = re.match(r"\s*[\d.]+\s+([A-Z]{2})(?:/([A-Z]{2}))?", color or "")
    if not m:
        return ""
    base, tr = m.group(1), m.group(2)
    s = (f'<rect x="{x:.1f}" y="{y-4:.1f}" width="16" height="8" rx="1.5" fill="{WIRE_RGB.get(base, "#999")}" '
         f'stroke="{INK}" stroke-width="0.6"/>')
    if tr:
        s += f'<rect x="{x+6:.1f}" y="{y-4:.1f}" width="4" height="8" fill="{WIRE_RGB.get(tr, "#999")}" stroke="none"/>'
        s += f'<rect x="{x:.1f}" y="{y-4:.1f}" width="16" height="8" rx="1.5" fill="none" stroke="{INK}" stroke-width="0.6"/>'
    return s

def ground_sym(x, y, label=None, fault=False):
    c = MANGO if fault else INK
    s = (f'<path d="M{x} {y} V{y+7} M{x-9} {y+7} H{x+9} M{x-6} {y+11} H{x+6} M{x-3} {y+15} H{x+3}" '
         f'stroke="{c}" stroke-width="1.6" fill="none"/>')
    return s

def fuse_sym(cx, y, fid, rating, fault=False):
    c = MANGO if fault else INK
    return (f'<g data-fuse="{fid}"><rect x="{cx-17}" y="{y-6}" width="34" height="12" rx="6" fill="{PAPER}" stroke="{c}" stroke-width="1.5"/>'
            f'<path d="M{cx-11} {y} C{cx-5} {y-6},{cx+5} {y+6},{cx+11} {y}" stroke="{c}" stroke-width="1.2" fill="none"/></g>')

def inline_sym(x, y, fault=False):
    c = MANGO if fault else INK
    return (f'<path d="M{x-7} {y-7} L{x-2} {y} L{x-7} {y+7} M{x+2} {y-7} L{x+7} {y} L{x+2} {y+7}" '
            f'stroke="{c}" stroke-width="1.5" fill="none" stroke-linejoin="round"/>')

def frame(svg_w, svg_h, sheet_id, title, cfg_id, car, notes=None):
    m = car.meta
    out = []
    out.append(f'<rect x="0" y="0" width="{svg_w}" height="{svg_h}" fill="{PAPER}"/>')
    out.append(f'<rect x="16" y="16" width="{svg_w-32}" height="{svg_h-32}" fill="none" stroke="{INK}" stroke-width="2"/>')
    out.append(f'<rect x="22" y="22" width="{svg_w-44}" height="{svg_h-44}" fill="none" stroke="{INK}" stroke-width="0.6"/>')
    # header band
    out.append(f'<line x1="22" y1="96" x2="{svg_w-22}" y2="96" stroke="{INK}" stroke-width="1.2"/>')
    out.append(T(44, 52, "GIDIPEA", 13, "sansb", fill=INK, extra=' letter-spacing="3"'))
    out.append(T(44, 74, "Reference Vehicle · wiring sheet", 11, "sans", fill=MUTED))
    out.append(T(260, 60, sheet_id, 26, "monob"))
    out.append(T(260 + tw(sheet_id, 26, "monob") + 18, 60, title, 22, "sansb"))
    out.append(T(260, 82, f"Configuration {cfg_id} · {config_desc(car, cfg_id)}", 12, "sans", fill=MUTED))
    out.append(T(svg_w - 44, 52, f"Gidipea notation · data v{m.get('version','?')}", 11, "sans", anchor="end", fill=MUTED))
    out.append(T(svg_w - 44, 70, "Pins viewed from the mating face of the device (design choice)", 11, "sans", anchor="end", fill=MUTED))
    out.append(T(svg_w - 44, 88, "Educational model. Real vehicles differ: follow the manufacturer's procedure and specs.", 11, "sans", anchor="end", fill=MUTED))
    return out

def config_desc(car, cfg_id):
    cfg = car.parse_cfg(cfg_id)
    e = car.engines.get(cfg["engine"], {})
    return f'{e.get("name", cfg["engine"])} · {cfg["drive"]} · {cfg["trans"]}'

def svg_doc(w, h, body, sheet_id, cfg_id, fault_id=None):
    title = f"Gidipea {sheet_id} {cfg_id}" + (f" fault {fault_id}" if fault_id else "")
    css = (".tp{cursor:pointer}.tp:hover .tp-dot{fill:%s;stroke:%s}.tp:hover .tp-num{fill:%s}"
           ".tp:hover .tp-row{fill:%s}" % (MANGO, MANGO, PAPER, MANGO_TINT))
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" '
            f'data-sheet="{sheet_id}" data-config="{cfg_id}"' + (f' data-fault="{fault_id}"' if fault_id else "") +
            f'>\n<title>{escape(title)}</title>\n<style>{css}</style>\n' + "\n".join(body) + "\n</svg>\n")

# ---------------------------------------------------------------- ladder sheet
class Row:
    def __init__(self):
        self.y = 0
        self.left = None    # dict(kind, node, path=[(node,cid)...] from device outwards)
        self.right = None
        self.dev = None     # device id or None for pass-through
        self.through = None  # full path left->right for rows without device
        self.occ = []       # occupied x-intervals for labels (above wire)
        self.occ_below = []

def side_of(car, term_node):
    k = car.kind(term_node)
    if k in ("fuse", "battery"):
        return "L"
    if k == "relay":
        return "L"
    return "R"

def build_ladder(car, sheet_id, cfg_id, fault_id=None):
    spec = LADDER_SHEETS[sheet_id]
    cfg = car.parse_cfg(cfg_id)
    fault = car.fault.get(fault_id) if fault_id else None
    ftarget = (fault or {}).get("target", {})
    fault_circ = ftarget.get("circuit")
    fault_comp = ftarget.get("component")
    fault_mod = ftarget.get("module")

    devices = [d for d in spec["devices"] if d in car.comp and car.present(car.comp[d], cfg) and car.comp[d].get("connector")]
    # ------------- collect traces per device pin
    bands = []   # list of dict(dev, rows=[Row...])
    relay_coils = []
    extra_left_rows = []
    pass_rows = []
    seen_relays = set()
    for dv in devices:
        cn = car.conn[car.comp[dv]["connector"]]
        Ls, Rs = [], []
        for pin, pdata in sorted(cn["pins"].items(), key=lambda kv: (len(kv[0]), kv[0])):
            ref = f'{cn["id"]}/{pin}'
            for cid in pdata.get("circuits", []):
                tr = car.trace(ref, cid, cfg)
                if not tr:
                    continue
                term = tr[-1][0]
                if dv == "BAT":
                    # battery is a source block in the left column; its rows are handled specially
                    if car.kind(term) == "fuse":
                        extra_left_rows.append({"pin": ref, "path": tr})
                    elif car.kind(term) == "ground":
                        pass_rows.append({"path": tr, "pin": ref, "role": pdata.get("role", "")})
                    continue
                item = {"pin": ref, "pnum": pin, "role": pdata.get("role", ""), "path": tr, "term": term}
                tkind = car.kind(term)
                if tkind == "battery" or (tkind == "relay" and not term.endswith("/87")) or tkind == "fuse":
                    Ls.append(item)
                elif tkind == "relay":
                    Ls.append(item)
                else:
                    Rs.append(item)
                for n, _ in tr:
                    if car.kind(n) == "relay":
                        seen_relays.add(n.split("/")[0])
        if dv == "BAT":
            continue
        # relay-fed pin last on the left so its coil row can sit right below it
        Ls.sort(key=lambda it: any(car.kind(n) == "relay" for n, _ in it["path"]))
        n = max(len(Ls), len(Rs), 1)
        if Ls and any(car.kind(x) == "relay" for x, _ in Ls[-1]["path"]):
            Ls = Ls[:-1] + [None] * (n - len(Ls)) + [Ls[-1]]
        rows = []
        for i in range(n):
            r = Row()
            r.dev = dv
            r.left = Ls[i] if i < len(Ls) else None
            r.right = Rs[i] if i < len(Rs) else None
            rows.append(r)
        bands.append({"dev": dv, "rows": rows})
    # relay coil rows (fuse -> 86 [coil] 85 -> module)
    coil_rows = {}
    for k in sorted(seen_relays):
        p86, p85 = f"{k}/86", f"{k}/85"
        feed = None
        ctl = None
        for cid in car.circuits_at(p86, cfg):
            feed = car.trace(p86, cid, cfg)
        for cid in car.circuits_at(p85, cfg):
            ctl = car.trace(p85, cid, cfg)
        r = Row()
        r.through = {"relay": k, "feed": feed, "ctl": ctl}
        coil_rows[k] = r
    # module power rows
    for mid in spec.get("module_power", []):
        if mid not in car.mod or not car.present(car.mod[mid], cfg):
            continue
        for cxid in car.mod[mid]["connectors"]:
            for pin, pdata in sorted(car.conn[cxid]["pins"].items(), key=lambda kv: int(kv[0]) if kv[0].isdigit() else 0):
                for cid in pdata.get("circuits", []):
                    c = car.circ[cid]
                    if c["feed_type"] in ("BATT", "IGN-RUN", "GND") and re.match(r"[A-Z]{3}9\d\d", cid):
                        tr = car.trace(f"{cxid}/{pin}", cid, cfg)
                        if tr:
                            pass_rows.append({"path": tr, "pin": f"{cxid}/{pin}", "role": pdata.get("role", ""), "module_row": True})

    # ------------- vertical order
    order = []   # list of ("band", band) / ("row", Row) / ("gap", px)
    y = TOP + 40
    layout_rows = []
    bat_rows = []
    # battery rows first
    if any(d == "BAT" for d in devices):
        for it in extra_left_rows:
            r = Row(); r.through = {"bat_fuse": it}; bat_rows.append(r)
        for it in pass_rows:
            if it["pin"].startswith("BAT/"):
                r = Row(); r.through = {"pass": it}; bat_rows.append(r)
    other_pass = [it for it in pass_rows if not it["pin"].startswith("BAT/")]
    # group bands by the control module they talk to, so module boxes never overlap
    def band_mod(b):
        for r in b["rows"]:
            for it in (r.right, r.left):
                if it and car.kind(it["term"]) == "module":
                    return car.owner(it["term"])
            if r.left:
                for n, _ in r.left["path"]:
                    if car.kind(n) == "relay":
                        return "ECM"
        return None
    mod_rank = {}
    for b in bands:
        m = band_mod(b)
        if m and m not in mod_rank:
            mod_rank[m] = len(mod_rank)
    keyed = []
    last = 0
    for i, b in enumerate(bands):
        m = band_mod(b)
        k = mod_rank[m] if m else last
        last = k
        keyed.append((k, i, b))
    bands = [b for _, _, b in sorted(keyed, key=lambda t: (t[0], t[1]))]
    for b in bands:
        b["mod"] = band_mod(b)
    struct = []
    for r in bat_rows:
        struct.append(("row", r))
    for b in bands:
        struct.append(("band", b))
        last = b["rows"][-1]
        if last.left:
            for n, _ in last.left["path"]:
                if car.kind(n) == "relay":
                    k = n.split("/")[0]
                    if k in coil_rows and not getattr(coil_rows[k], "_placed", False):
                        struct.append(("row", coil_rows[k])); coil_rows[k]._placed = True
    for k, r in coil_rows.items():
        if not getattr(r, "_placed", False):
            struct.append(("row", r))
    if other_pass:
        struct.append(("gap", 24))
        for it in other_pass:
            r = Row(); r.through = {"pass": it}; struct.append(("row", r))

    # assign y
    y = TOP + (76 if bat_rows else 56)
    prev_mod = None
    placed_rows = []
    dev_boxes = []
    for kind, obj in struct:
        if kind == "gap":
            y += obj
        elif kind == "row":
            obj.y = y; placed_rows.append(obj); y += ROW
        else:
            if obj.get("mod") and prev_mod and obj["mod"] != prev_mod:
                y += 40
            prev_mod = obj.get("mod") or prev_mod
            y += 14
            top = y
            y += DEV_HEAD
            for r in obj["rows"]:
                r.y = y; placed_rows.append(r); y += ROW
            dev_boxes.append({"dev": obj["dev"], "top": top, "bot": y - ROW + 22, "rows": obj["rows"]})
            y += 6
    content_bottom = y

    body = []
    wires = []        # (x1,x2,y,cid,attrs) horizontal
    verticals = []    # (x,y1,y2,cid)
    marks = []        # svg fragments drawn on top of wires
    labels = []       # (row, text items) placed later
    dots = []
    pin_xy = {}       # pin ref -> (x, y, side, row)
    mod_rows = {}     # module -> list of (y, pin, role)
    bat_pins = {}
    fuse_first = {}   # fuse -> (y)
    fuses_used = []
    splice_groups = {}  # (side, splice) -> list of (row, idx)

    def circ_color(cid):
        c = car.circ.get(cid)
        return c["color"] if c else ""

    def is_hv(cid):
        c = car.circ.get(cid)
        return bool(c and (c.get("feed_type") == "HV" or "HV" in (c.get("safety") or [])))

    def add_wire(x1, x2, yy, cid, row=None):
        if abs(x2 - x1) < 0.5:
            return
        wires.append((min(x1, x2), max(x1, x2), yy, cid))

    # --- per-row geometry
    def layout_side(r, item, side):
        """Place elements of a device-side path. item['path'] runs device -> terminal."""
        path = item["path"]
        dev_edge = X_DEV[0] if side == "L" else X_DEV[1]
        y0 = r.y
        nodes = path[1:]   # skip device pin itself
        # find splice index
        sp_idx = next((i for i, (n, _) in enumerate(nodes) if car.kind(n) == "splice"), None)
        term_node = nodes[-1][0] if nodes else None
        tk = car.kind(term_node) if term_node else None
        # terminal x
        if side == "L":
            if tk == "fuse":
                tx = X_FUSE[1]
            elif tk == "battery":
                tx = X_BAT[1]
            elif tk == "relay":
                tx = X_RLY[1]
            else:
                tx = X_RLY[1]
        else:
            if tk == "module":
                tx = X_MOD[0]
            elif tk == "ground":
                tx = X_GND
            else:
                tx = X_GND
        # mid elements (between device and terminal) excluding relay internals
        mids = []
        for i, (n, cid) in enumerate(nodes[:-1]):
            mids.append((n, cid))
        # handle relay in path (87 ... 30): the relay sits in relay column
        relay_i = next((i for i, (n, _) in enumerate(mids) if car.kind(n) == "relay"), None)
        xs = {}
        slots = L_SLOTS if side == "L" else R_SLOTS
        if relay_i is not None:
            pre = mids[:relay_i]
            post = mids[relay_i + 2:]  # skip 87 and 30
            for j, (n, cid) in enumerate(pre):
                xs[j] = slots[min(j, len(slots) - 1)]
            xs[relay_i] = X_RLY[1]
            xs[relay_i + 1] = X_RLY[0]
            for j, (n, cid) in enumerate(post):
                xs[relay_i + 2 + j] = (X_RLY[0] + X_FUSE[1]) / 2
        else:
            spi = sp_idx if (sp_idx is not None and sp_idx < len(mids)) else None
            if spi is not None:
                if spi + 1 <= len(slots) - 1:
                    sx = slots[spi + 1]
                    for j in range(spi):
                        xs[j] = slots[j]
                else:
                    sx = slots[-1]
                    for j in range(spi):
                        xs[j] = dev_edge + (sx - dev_edge) * (j + 1) / (spi + 1)
                xs[spi] = sx
                post = list(range(spi + 1, len(mids)))
                if post:
                    span = (tx - sx)
                    for k, j in enumerate(post):
                        xs[j] = sx + span * (k + 1) / (len(post) + 1)
            else:
                if len(mids) <= len(slots) - 1:
                    for j in range(len(mids)):
                        xs[j] = slots[j]
                else:
                    span = tx - dev_edge
                    for j in range(len(mids)):
                        xs[j] = dev_edge + span * (j + 1) / (len(mids) + 1)
        return {"nodes": nodes, "mids": mids, "xs": xs, "tx": tx, "tk": tk, "term": term_node,
                "sp_idx": sp_idx if (sp_idx is not None and sp_idx < len(mids)) else None, "dev_edge": dev_edge}

    geo = {}
    for r in placed_rows:
        if r.dev:
            for side, item in (("L", r.left), ("R", r.right)):
                if item:
                    g = layout_side(r, item, side)
                    geo[(id(r), side)] = g
                    if g["sp_idx"] is not None:
                        sp = g["mids"][g["sp_idx"]][0]
                        splice_groups.setdefault((side, sp), []).append((r, g))
    # align splice x within each group (use the outermost)
    for (side, sp), members in splice_groups.items():
        xsps = [g["xs"][g["sp_idx"]] for r, g in members]
        sx = min(xsps) if side == "L" else max(xsps)
        for r, g in members:
            g["xs"][g["sp_idx"]] = sx
        members.sort(key=lambda m: m[0].y)

    # splices whose vertical bars would overlap get their own column
    placed_sp = []
    for (side, sp), members in sorted(splice_groups.items(), key=lambda kv: min(m[0].y for m in kv[1])):
        g0 = members[0][1]
        sx = g0["xs"][g0["sp_idx"]]
        ys = [m[0].y for m in members]
        y1, y2 = min(ys), max(ys)
        moved = True
        while moved:
            moved = False
            for (sd2, x2, a2, b2) in placed_sp:
                if sd2 == side and abs(x2 - sx) < 14 and not (y2 < a2 - 2 or y1 > b2 + 2):
                    sx += -26 if side == "R" else 26
                    moved = True
        placed_sp.append((side, sx, y1, y2))
        for r, g in members:
            g["xs"][g["sp_idx"]] = sx
    trunk_owner = {}
    for (side, sp), members in splice_groups.items():
        trunk_owner[(side, sp)] = members[0][0]

    fault_rows = set()

    def draw_terminal(side, g, r, cid_last):
        tk, tn, tx = g["tk"], g["term"], g["tx"]
        if tk == "fuse":
            fuses_used.append((tn, r.y))
        elif tk == "ground":
            marks.append(ground_sym(tx, r.y))
            r.occ.append((tx - tw(tn, 10.5, "monob") - 10, tx + 2))
            labels.append((tx - 6, r.y - 6, tn, 10.5, "monob", "end"))
        elif tk == "module":
            m = car.owner(tn)
            mod_rows.setdefault(m, []).append((r.y, tn, car.conn[tn.split("/")[0]]["pins"][tn.split("/")[1]].get("role", "")))
        elif tk == "battery":
            bat_pins.setdefault(tn, []).append(r.y)
        elif tk == "splice":
            # dangling splice fed elsewhere
            labels.append((tx - 6, r.y - 6, f"{tn} (fed on another sheet)", 10, "sans", "end"))
        else:
            labels.append((tx - 6, r.y - 6, f"to {tn}", 10, "mono", "end"))

    def draw_mid(n, x, yy, r, fault=False):
        k = car.kind(n)
        if k == "inline":
            marks.append(inline_sym(x, yy, fault))
            w = tw(n, 10, "mono")
            labels.append((x, yy + 17, n, 10, "mono", "middle"))
            r.occ.append((x - 10, x + 10))
            r.occ_below.append((x - w / 2 - 4, x + w / 2 + 4))
        elif k == "splice":
            dots.append((x, yy))
            r.occ.append((x - 8, x + 8))

    for r in placed_rows:
        if r.dev:
            for side, item in (("L", r.left), ("R", r.right)):
                if not item:
                    continue
                g = geo[(id(r), side)]
                pin_xy[item["pin"]] = (g["dev_edge"], r.y, side, r)
                cid0 = g["nodes"][0][1] if g["nodes"] else None
                sp_i = g["sp_idx"]
                # segment from device to first breakpoint
                pts = [(g["dev_edge"], None)]
                limit = len(g["mids"]) if sp_i is None else sp_i + 1
                for j in range(limit):
                    pts.append((g["xs"][j], g["mids"][j]))
                own_trunk = True
                if sp_i is not None:
                    sp = g["mids"][sp_i][0]
                    own_trunk = trunk_owner[(side, sp)] is r
                if own_trunk:
                    for j in range(limit, len(g["mids"])):
                        pts.append((g["xs"][j], g["mids"][j]))
                    pts.append((g["tx"], (g["term"], g["nodes"][-1][1])))
                # draw consecutive wires with their circuit ids
                relay_skip = False
                for a in range(len(pts) - 1):
                    xa, xb = pts[a][0], pts[a + 1][0]
                    cid = pts[a + 1][1][1] if pts[a + 1][1] else cid0
                    if cid == "RELAY":
                        continue  # inside relay symbol
                    add_wire(xa, xb, r.y, cid)
                    if cid == fault_circ:
                        fault_rows.add(r)
                for j in range(1, len(pts) - (1 if own_trunk else 0)):
                    n = pts[j][1][0]
                    if car.kind(n) == "relay":
                        continue
                    draw_mid(n, pts[j][0], r.y, r)
                if own_trunk:
                    draw_terminal(side, g, r, g["nodes"][-1][1])
                # circuit label request for this row-side
                if side == "L":
                    r.occ.append((0, X_FUSE[1] + 4))
                    if any(car.kind(n) == "relay" for n, _ in g["mids"]):
                        r.occ.append((X_RLY[0] - 4, X_RLY[1] + 6))
                r.__dict__.setdefault("lab", []).append((side, g, pts, own_trunk))
        elif r.through:
            th = r.through
            if "relay" in th:
                k = th["relay"]
                rx0, rx1 = X_RLY
                if th["feed"]:
                    f = th["feed"]
                    tn = f[-1][0]
                    # mids between relay 86 and fuse
                    mids = [n for n, _ in f[1:-1]]
                    add_wire(X_FUSE[1], rx0, r.y, f[1][1])
                    if car.kind(tn) == "fuse":
                        fuses_used.append((tn, r.y))
                    for j, n in enumerate(mids):
                        draw_mid(n, X_FUSE[1] + (rx0 - X_FUSE[1]) * (j + 1) / (len(mids) + 1), r.y, r)
                if th["ctl"]:
                    c = th["ctl"]
                    tn = c[-1][0]
                    mids = [n for n, _ in c[1:-1]]
                    tx = X_MOD[0] if car.kind(tn) == "module" else X_GND
                    add_wire(rx1, tx, r.y, c[1][1])
                    for j, n in enumerate(mids):
                        draw_mid(n, R_SLOTS[j], r.y, r)
                    if car.kind(tn) == "module":
                        mod_rows.setdefault(car.owner(tn), []).append((r.y, tn, "relay coil control"))
                    r.__dict__.setdefault("lab", []).append(("T", None, [(rx1, None), (tx, (tn, c[1][1]))], True))
                    r.occ.append((rx1, X_DEV[1] + 8))  # keep label off the device column
            elif "bat_fuse" in th:
                it = th["bat_fuse"]
                tn = it["path"][-1][0]
                add_wire(X_BAT[1], X_FUSE[0], r.y, it["path"][1][1])
                bat_pins.setdefault(it["pin"], []).append(r.y)
                f = car.fuse[tn]
                marks.append(fuse_sym((X_FUSE[0] + X_FUSE[1]) / 2, r.y, tn, f["rating_a"]))
                labels.append(((X_FUSE[0] + X_FUSE[1]) / 2, r.y - 10, f"{tn} {f['rating_a']}A", 10, "monob", "middle"))
                add_wire(X_FUSE[1], X_FUSE[1] + 30, r.y, it["path"][1][1])
                marks.append(f'<path d="M{X_FUSE[1]+30} {r.y-5} L{X_FUSE[1]+38} {r.y} L{X_FUSE[1]+30} {r.y+5}" fill="{INK}"/>')
                labels.append((X_FUSE[1] + 44, r.y + 4, f"{f.get('box','PDC')} BATT bus (all BATT fuses)", 10.5, "sans", "start"))
                r.__dict__.setdefault("lab", []).append(("T", None, [(X_BAT[1], None), (X_FUSE[0] - 4, (tn, it["path"][1][1]))], True))
                r.occ.append((X_FUSE[0] - 30, 9999))
            elif "pass" in th:
                it = th["pass"]
                p = it["path"]
                a, b = p[0][0], p[-1][0]
                ka, kb = car.kind(a), car.kind(b)
                # orient left->right
                if ka in ("module", "ground") and kb in ("fuse", "battery"):
                    p = p[::-1]
                    a, b, ka, kb = b, a, kb, ka
                lx = {"fuse": X_FUSE[1], "battery": X_BAT[1]}.get(ka, X_FUSE[1])
                if kb == "module":
                    rx = X_MOD[0]
                elif kb == "ground" and ka == "module":
                    lx, rx = X_GND, X_MOD[0]
                else:
                    rx = X_GND
                cid = [c for _, c in p if c][0]
                if ka == "module" and kb == "ground":
                    # module ground: short run from module to ground column
                    add_wire(X_GND, X_MOD[0], r.y, cid)
                    marks.append(ground_sym(X_GND, r.y))
                    labels.append((X_GND - 6, r.y - 6, b, 10.5, "monob", "end"))
                    mods = [n for n, _ in p[1:-1]]
                    for j, n in enumerate(mods):
                        draw_mid(n, X_GND + 32, r.y, r)
                    mod_rows.setdefault(car.owner(a), []).append((r.y, a, it.get("role", "")))
                    r.__dict__.setdefault("lab", []).append(("T", None, [(X_GND - 200, None), (X_GND - 50, (b, cid))], True))
                else:
                    add_wire(lx, rx, r.y, cid)
                    if ka == "fuse":
                        fuses_used.append((a, r.y))
                    if ka == "battery":
                        bat_pins.setdefault(a, []).append(r.y)
                    mids = [n for n, _ in p[1:-1]]
                    for j, n in enumerate(mids):
                        draw_mid(n, R_SLOTS[j], r.y, r)
                    if kb == "module":
                        mod_rows.setdefault(car.owner(b), []).append((r.y, b, car.conn[b.split("/")[0]]["pins"][b.split("/")[1]].get("role", "")))
                    elif kb == "ground":
                        marks.append(ground_sym(rx, r.y))
                        labels.append((rx - 6, r.y - 6, b, 10.5, "monob", "end"))
                        r.occ.append((rx - 50, rx + 2))
                    r.occ.append((X_DEV[0] - 10, X_DEV[1] + 10))
                    r.__dict__.setdefault("lab", []).append(("T", None, [(lx, None), (rx, (b, cid))], True))
                    if cid == fault_circ:
                        fault_rows.add(r)

    # splice verticals
    for (side, sp), members in splice_groups.items():
        sx = members[0][1]["xs"][members[0][1]["sp_idx"]]
        ys = [m[0].y for m in members]
        if len(ys) > 1:
            verticals.append((sx, min(ys), max(ys), members[0][1]["mids"][members[0][1]["sp_idx"]][1]))
        # splice id label: on the trunk row just outside the dot
        r0 = members[0][0]
        if side == "L":
            labels.append((sx + 8, r0.y - 6, sp, 10, "monob", "start"))
            r0.occ.append((sx - 2, sx + 12 + tw(sp, 10, "monob")))
        else:
            labels.append((sx - 8, r0.y - 6, sp, 10, "monob", "end"))
            r0.occ.append((sx - 12 - tw(sp, 10, "monob"), sx + 2))

    # fuses: first occurrence draws the fuse, later ones join with a vertical
    fuse_rows = {}
    for f, yy in fuses_used:
        fuse_rows.setdefault(f, []).append(yy)
    bus_need = {"BATT": [], "IGN-RUN": []}
    fx = (X_FUSE[0] + X_FUSE[1]) / 2
    for f, ys in fuse_rows.items():
        ys = sorted(set(ys))
        y0 = ys[0]
        fd = car.fuse[f]
        is_fault = False
        marks.append(fuse_sym(fx, y0, f, fd["rating_a"]))
        labels.append((fx, y0 - 10, f"{f} {fd['rating_a']}A", 10, "monob", "middle"))
        busx = X_BUS_B if fd["supply"] == "BATT" else X_BUS_I
        add_wire(busx, X_FUSE[0], y0, None)
        dots.append((busx, y0))
        bus_need[fd["supply"]].append(y0)
        if len(ys) > 1:
            jx = X_FUSE[1] + 6
            verticals.append((jx, y0, ys[-1], None))
            for yy in ys:
                dots.append((jx, yy))
                if yy != y0:
                    pass
        for yy in ys[1:]:
            # later rows start at the junction instead of the fuse body
            pass
    # trim wires that start at fuse right edge for non-first rows: they start at junction (fine visually)

    # relay symbols
    relay_boxes = []
    for k, cr in coil_rows.items():
        sw_rows = [r for r in placed_rows if r.dev and r.left and any(n == f"{k}/87" for n, _ in r.left["path"])]
        ys = [cr.y] + [r.y for r in sw_rows]
        relay_boxes.append((k, min(ys), max(ys), [r.y for r in sw_rows], cr.y))

    # buses (vertical bars)
    bus_svg = []
    bar_bottom = max([max(v) + 12 for v in bus_need.values() if v] or [0])
    for sup, x in (("BATT", X_BUS_B), ("IGN-RUN", X_BUS_I)):
        ys = bus_need[sup]
        if not ys:
            continue
        y1, y2 = min(ys) - 12, max(ys) + 12
        bus_svg.append(f'<line x1="{x}" y1="{y1}" x2="{x}" y2="{y2}" stroke="{INK}" stroke-width="3" data-bus="{sup}"/>')
        bus_svg.append(T(x, bar_bottom + (16 if sup == "BATT" else 30), sup, 9.5, "monob", "middle", fill=MUTED))
        verticals.append((x, y1, y2, "__bus"))

    # ------------- test points
    tps = [t for t in car.d["test_points"] if any(t["id"].startswith(p) for p in spec["tp_prefix"]) and car.present(t, cfg)]
    # also any TP whose pins are on this sheet
    for t in car.d["test_points"]:
        if t not in tps and car.present(t, cfg) and any(b.get("pin") in pin_xy or (b.get("pin", "").startswith("BAT/") and "BAT" in devices) for b in t["binds"]):
            tps.append(t)
    sol = set((fault or {}).get("solution_path", []))
    tp_marks = {}
    per_pin_count = {}
    for i, t in enumerate(tps, 1):
        grp = []
        for b in t["binds"]:
            pr = b.get("pin")
            if pr and pr in pin_xy:
                ex, ey, sd, rr = pin_xy[pr]
                k = per_pin_count.get(pr, 0); per_pin_count[pr] = k + 1
                cx = ex - 22 - 21 * k if sd == "L" else ex + 22 + 21 * k
                grp.append((cx, ey))
                rr.occ.append((cx - 11, cx + 11))
            elif pr and pr.startswith("BAT/") and pr in bat_pins:
                ey = bat_pins[pr][0]
                k = per_pin_count.get(pr, 0); per_pin_count[pr] = k + 1
                cx = X_BAT[0] + 16 + 19.5 * k
                grp.append((cx, ey + 1))
            elif pr and car.kind(pr) == "module":
                for m, lst in mod_rows.items():
                    for (yy, pn, _) in lst:
                        if pn == pr:
                            grp.append((X_MOD[0] - 20, yy))
            elif b.get("component"):
                cmp_ = b["component"]
                for db in dev_boxes:
                    if db["dev"] == cmp_:
                        grp.append((X_DEV[1] + 18 + 21 * per_pin_count.get(cmp_, 0), db["top"] + 15)); per_pin_count[cmp_] = per_pin_count.get(cmp_, 0) + 1
        tp_marks[t["id"]] = (i, grp)

    # keep labels clear of vertical bars (splices, fuse junctions, buses) that cross a row
    for r in placed_rows:
        for (vx, vy1, vy2, _) in verticals:
            if vy1 - 1 <= r.y <= vy2 + 1:
                r.occ.append((vx - 9, vx + 9))
    # ------------- circuit labels (placed in the widest free gap)
    for r in placed_rows:
        for side, g, pts, own in r.__dict__.get("lab", []):
            xs_ = sorted(p[0] for p in pts)
            lo, hi = xs_[0], xs_[-1]
            cids = []
            for p in pts[1:]:
                if p[1] and p[1][1] and p[1][1] not in ("RELAY",) and p[1][1] not in cids:
                    cids.append(p[1][1])
            if not cids:
                continue
            # label every distinct circuit on the row-side (usually one)
            for cid in cids[:2]:
                col = circ_color(cid)
                segx = [(a_, b_) for (a_, b_, yy_, c_) in wires if yy_ == r.y and c_ == cid]
                if segx:
                    lo = max(xs_[0], min(a_ for a_, _ in segx)); hi = min(xs_[-1], max(b_ for _, b_ in segx))
                else:
                    lo, hi = xs_[0], xs_[-1]
                text = f"{cid}  {col}"
                wfull = tw(cid, 10.5, "monob") + 9 + tw(col, 10, "mono") + 24
                gaps = free_gaps(lo + 6, hi - 6, r.occ)
                best = max(gaps, key=lambda g_: g_[1] - g_[0]) if gaps else None
                if best and best[1] - best[0] >= wfull:
                    x0 = (best[0] + best[1]) / 2 - wfull / 2
                    labels.append((x0, r.y - 6, cid, 10.5, "monob", "start"))
                    labels.append((x0 + tw(cid, 10.5, "monob") + 9, r.y - 6, col, 10, "mono", "start"))
                    labels.append(("SW", x0 + wfull - 18, r.y - 10, col))
                    r.occ.append((x0 - 2, x0 + wfull + 2))
                elif best and best[1] - best[0] >= tw(cid, 10.5, "monob") + 4:
                    x0 = (best[0] + best[1]) / 2 - tw(cid, 10.5, "monob") / 2
                    labels.append((x0, r.y - 6, cid, 10.5, "monob", "start"))
                    r.occ.append((x0 - 2, x0 + tw(cid, 10.5, "monob") + 2))

    # ------------- now draw: device boxes, module boxes, battery, relays
    boxes = []
    for db in dev_boxes:
        dv = db["dev"]
        comp = car.comp[dv]
        is_f = (dv == fault_comp)
        stroke = MANGO if is_f else INK
        fill = MANGO_TINT if is_f else "#FFFFFF"
        x0, x1 = X_DEV
        top, bot = db["top"], db["bot"]
        g = [f'<g data-component="{dv}" data-connector="{comp["connector"]}"' + (' class="fault"' if is_f else "") + ">"]
        g.append(f'<title>{escape(dv)} · {escape(comp.get("name", ""))}</title>')
        g.append(f'<rect x="{x0}" y="{top}" width="{x1-x0}" height="{bot-top}" rx="4" fill="{fill}" stroke="{stroke}" stroke-width="{2.6 if is_f else 1.6}"/>')
        g.append(f'<rect x="{x0}" y="{top}" width="{x1-x0}" height="30" rx="4" fill="{MANGO_TINT if is_f else TINT}" stroke="none"/>')
        g.append(f'<line x1="{x0}" y1="{top+30}" x2="{x1}" y2="{top+30}" stroke="{stroke}" stroke-width="0.8"/>')
        g.append(T(x0 + 10, top + 20, dv, 13, "monob", fill=INK))
        nm = fit(comp.get("name", ""), 10.5, x1 - x0 - 24 - tw(dv, 13, "monob"))
        g.append(T(x1 - 10, top + 20, nm, 10.5, "sans", "end", fill=MUTED))
        for r in db["rows"]:
            for side, item in (("L", r.left), ("R", r.right)):
                if not item:
                    continue
                ex = x0 if side == "L" else x1
                g.append(f'<rect x="{ex-3.5}" y="{r.y-3.5}" width="7" height="7" fill="{PAPER}" stroke="{stroke}" stroke-width="1.3" data-pin="{item["pin"]}"/>')
                half = (x1 - x0) / 2 - 16
                txt = f'{item["pnum"]}  {item["role"]}'
                if side == "L":
                    g.append(T(x0 + 10, r.y + 4, item["pnum"], 10.5, "monob"))
                    g.append(T(x0 + 14 + tw(item["pnum"], 10.5, "monob"), r.y + 4, fit(item["role"], 9.5, half - 10 - tw(item["pnum"], 10.5, "monob"), "sans"), 9.5, "sans", fill=MUTED))
                else:
                    g.append(T(x1 - 10, r.y + 4, item["pnum"], 10.5, "monob", "end"))
                    g.append(T(x1 - 14 - tw(item["pnum"], 10.5, "monob"), r.y + 4, fit(item["role"], 9.5, half - 10 - tw(item["pnum"], 10.5, "monob"), "sans"), 9.5, "sans", "end", fill=MUTED))
        if is_f:
            mode = (fault or {}).get("mode") or (fault or {}).get("type", "")
            g.append(fault_tag(x1 - 4, top - 4, f"FAULT · {mode.replace('_', ' ')}", anchor="end"))
        g.append("</g>")
        boxes.append("\n".join(g))

    # modules
    for m, lst in mod_rows.items():
        ys = [a for a, _, _ in lst]
        top, bot = min(ys) - 44, max(ys) + 22
        is_f = (m == fault_mod)
        stroke = MANGO if is_f else INK
        g = [f'<g data-module="{m}"' + (' class="fault"' if is_f else "") + ">"]
        g.append(f'<title>{escape(m)} · {escape(car.mod[m]["name"])}</title>')
        x0, x1 = X_MOD
        g.append(f'<rect x="{x0}" y="{top}" width="{x1-x0}" height="{bot-top}" rx="4" fill="#FFFFFF" stroke="{stroke}" stroke-width="2"/>')
        g.append(f'<rect x="{x0}" y="{top}" width="{x1-x0}" height="30" rx="4" fill="{TINT}"/>')
        g.append(f'<line x1="{x0}" y1="{top+30}" x2="{x1}" y2="{top+30}" stroke="{stroke}" stroke-width="0.8"/>')
        g.append(T(x0 + 10, top + 20, m, 13, "monob"))
        g.append(T(x1 - 10, top + 20, fit(car.mod[m]["name"], 10.5, x1 - x0 - 70), 10.5, "sans", "end", fill=MUTED))
        for yy, pn, role in sorted(lst):
            g.append(f'<rect x="{x0-3.5}" y="{yy-3.5}" width="7" height="7" fill="{PAPER}" stroke="{stroke}" stroke-width="1.3" data-pin="{pn}"/>')
            g.append(T(x0 + 10, yy + 4, pn, 10.5, "monob"))
            g.append(T(x1 - 10, yy + 4, fit(role, 9.5, x1 - x0 - 30 - tw(pn, 10.5, "monob")), 9.5, "sans", "end", fill=MUTED))
        g.append("</g>")
        boxes.append("\n".join(g))

    # battery
    if bat_pins:
        ys = [y for v in bat_pins.values() for y in v]
        top, bot = min(ys) - 44, max(ys) + 22
        x0, x1 = X_BAT
        g = ['<g data-component="BAT" data-connector="BAT">', "<title>BAT · 12 V battery</title>"]
        g.append(f'<rect x="{x0}" y="{top}" width="{x1-x0}" height="{bot-top}" rx="4" fill="#FFFFFF" stroke="{INK}" stroke-width="1.6"/>')
        g.append(f'<rect x="{x0}" y="{top}" width="{x1-x0}" height="30" rx="4" fill="{TINT}"/>')
        g.append(T(x0 + 10, top + 20, "BAT", 13, "monob"))
        g.append(T(x1 - 10, top + 20, "12 V", 10.5, "sans", "end", fill=MUTED))
        # cell symbol
        cx = (x0 + x1) / 2
        for pn, lst in bat_pins.items():
            for yy in lst:
                g.append(f'<rect x="{x1-3.5}" y="{yy-3.5}" width="7" height="7" fill="{PAPER}" stroke="{INK}" stroke-width="1.3" data-pin="{pn}"/>')
                g.append(T(x1 - 8, yy - 12, pn.split("/")[1], 10, "monob", "end"))
        g.append("</g>")
        boxes.append("\n".join(g))

    # relays
    for k, y1, y2, sw_ys, coil_y in relay_boxes:
        rl = car.relay[k]
        x0, x1 = X_RLY
        top, bot = y1 - 16, y2 + 16
        g = [f'<g data-relay="{k}"><title>{k} {escape(rl["name"])} · {escape(rl.get("description",""))}</title>']
        g.append(f'<rect x="{x0}" y="{top}" width="{x1-x0}" height="{bot-top}" rx="3" fill="#FFFFFF" stroke="{INK}" stroke-width="1.4" stroke-dasharray="0"/>')
        for sy in sw_ys:
            # switch 30 -> 87 (normally open)
            g.append(f'<path d="M{x0} {sy} H{x0+24} L{x1-26} {sy-10} M{x1-24} {sy} H{x1}" stroke="{INK}" stroke-width="1.5" fill="none"/>')
            g.append(f'<circle cx="{x0+24}" cy="{sy}" r="2.2" fill="{INK}"/><circle cx="{x1-24}" cy="{sy}" r="2.2" fill="{INK}"/>')
            g.append(T(x0 + 4, sy - 5, "30", 8.5, "mono", fill=MUTED))
            g.append(T(x1 - 4, sy - 5, "87", 8.5, "mono", "end", fill=MUTED))
        # coil 86 -> 85
        cy = coil_y
        g.append(f'<path d="M{x0} {cy} H{x0+26} M{x1-26} {cy} H{x1}" stroke="{INK}" stroke-width="1.5"/>')
        g.append(f'<rect x="{x0+26}" y="{cy-7}" width="{x1-x0-52}" height="14" fill="{PAPER}" stroke="{INK}" stroke-width="1.4"/>')
        g.append(f'<line x1="{x0+26}" y1="{cy+7}" x2="{x1-26}" y2="{cy-7}" stroke="{INK}" stroke-width="1"/>')
        g.append(T(x0 + 4, cy + 15, "86", 8.5, "mono", fill=MUTED))
        g.append(T(x1 - 4, cy + 15, "85", 8.5, "mono", "end", fill=MUTED))
        if sw_ys:
            g.append(f'<line x1="{(x0+x1)/2}" y1="{cy-7}" x2="{(x0+x1)/2}" y2="{min(sw_ys)+0}" stroke="{INK}" stroke-width="1" stroke-dasharray="3 3"/>')
        g.append(T((x0 + x1) / 2, top - 5, f"{k} {rl['name']}", 10, "monob", "middle"))
        g.append("</g>")
        boxes.append("\n".join(g))

    pdc_svg = []
    # ------------- render
    body = frame(W, 0, sheet_id, spec["title"], cfg_id, car)  # height patched below
    # zone captions
    cap_y = TOP + 18
    body.append(T(X_BUS_B - 6, cap_y, "FEEDS", 10, "sansb", fill=MUTED, extra=' letter-spacing="2"'))
    body.append(T((X_DEV[0] + X_DEV[1]) / 2, cap_y, "DEVICES", 10, "sansb", "middle", fill=MUTED, extra=' letter-spacing="2"'))
    body.append(T(X_MOD[0], cap_y, "CONTROL MODULES & GROUNDS", 10, "sansb", fill=MUTED, extra=' letter-spacing="2"'))
    body.append(f'<line x1="44" y1="{cap_y+10}" x2="{W-44}" y2="{cap_y+10}" stroke="{FAINT}" stroke-width="1"/>')

    body += pdc_svg + bus_svg
    # wires with hops at vertical crossings
    vert_x = [(x, y1, y2, c) for (x, y1, y2, c) in verticals]
    wire_svg = []
    for (x1, x2, yy, cid) in wires:
        hops = sorted(vx for (vx, vy1, vy2, vc) in vert_x if x1 + 4 < vx < x2 - 4 and vy1 < yy < vy2)
        d = f"M{x1:.1f} {yy}"
        for hx in hops:
            d += f" H{hx-5:.1f} A5 5 0 0 1 {hx+5:.1f} {yy}"
        d += f" H{x2:.1f}"
        hv = is_hv(cid)
        is_f = cid is not None and cid == fault_circ
        col = HV_ORANGE if hv else INK
        sw = 3.2 if hv else 1.6
        attrs = f' data-circuit="{cid}"' if cid else ""
        if is_f:
            wire_svg.append(f'<path d="{d}" stroke="{MANGO}" stroke-opacity="0.22" stroke-width="10" fill="none"/>')
            wire_svg.append(f'<path d="{d}" class="fault" stroke="{MANGO}" stroke-width="3" stroke-dasharray="9 4" fill="none"{attrs}/>')
        else:
            wire_svg.append(f'<path d="{d}" stroke="{col}" stroke-width="{sw}" fill="none"{attrs}/>')
    for (x, y1, y2, cid) in verticals:
        if cid == "__bus":
            continue
        is_f = cid is not None and cid == fault_circ
        wire_svg.append(f'<line x1="{x}" y1="{y1}" x2="{x}" y2="{y2}" stroke="{MANGO if is_f else INK}" stroke-width="{3 if is_f else 1.6}"' + (f' data-circuit="{cid}"' if cid else "") + "/>")
    body += wire_svg
    for x, yy in dots:
        body.append(f'<circle cx="{x}" cy="{yy}" r="3.6" fill="{INK}"/>')
    body += marks
    body += boxes
    for lab in labels:
        if lab[0] == "SW":
            body.append(swatch(lab[1], lab[2] + 6 - 2, lab[3]))
            continue
        x, yy, s, sz, kd, anc = lab
        body.append(T(x, yy, s, sz, kd, anc))

    # fault on a circuit: tag it
    if fault_circ and fault_rows:
        r = sorted(fault_rows, key=lambda r: r.y)[0]
        body.append(fault_tag(X_DEV[0] - 120, r.y - 24, f"FAULT · {fault.get('type','').replace('_',' ')} · {fault_circ}", anchor="middle"))

    # ------------- TP legend and probes
    y = content_bottom + 30
    legend_top = y
    body.append(f'<line x1="44" y1="{y-10}" x2="{W-44}" y2="{y-10}" stroke="{INK}" stroke-width="1"/>')
    body.append(T(44, y + 14, "TEST POINTS", 11, "sansb", extra=' letter-spacing="2"'))
    body.append(T(170, y + 14, "click a probe or a row to select it in the simulator", 10.5, "sans", fill=MUTED))
    y += 28
    col_w = (W - 88 - 20) / 2
    rows_needed = (len(tps) + 1) // 2
    for i, t in enumerate(tps):
        num, grp = tp_marks[t["id"]]
        cx0 = 44 + (i // max(rows_needed, 1)) * (col_w + 20)
        ry = y + (i % max(rows_needed, 1)) * 30
        hl = t["id"] in sol
        ring = MANGO if hl else INK
        g = [f'<g class="tp" id="tp-{t["id"]}" data-tp="{t["id"]}" data-binds="{escape(" ".join(b.get("pin") or b.get("pid") or b.get("component","") for b in t["binds"]))}">']
        g.append(f'<title>{t["id"]} · {escape(t["location"])}</title>')
        for (px, py) in grp:
            g.append(f'<circle class="tp-dot" cx="{px:.1f}" cy="{py}" r="9" fill="{MANGO if hl else PAPER}" stroke="{ring}" stroke-width="1.8"/>')
            g.append(f'<text class="tp-num" x="{px:.1f}" y="{py+3.6:.1f}" font-family="{SANS}" font-size="10" font-weight="700" fill="{PAPER if hl else INK}" text-anchor="middle">{num}</text>')
        g.append(f'<rect class="tp-row" x="{cx0}" y="{ry-11}" width="{col_w}" height="26" rx="4" fill="{MANGO_TINT if hl else "#FFFFFF"}" stroke="{ring}" stroke-width="{1.4 if hl else 0.8}"/>')
        g.append(f'<circle cx="{cx0+16}" cy="{ry+2}" r="9" fill="{MANGO if hl else PAPER}" stroke="{ring}" stroke-width="1.6"/>')
        g.append(f'<text x="{cx0+16}" y="{ry+5.6}" font-family="{SANS}" font-size="10" font-weight="700" fill="{PAPER if hl else INK}" text-anchor="middle">{num}</text>')
        g.append(T(cx0 + 34, ry + 6, t["id"], 11, "monob"))
        where = t["location"]
        how = " · ".join(t.get("tools", []))
        pre = t.get("precondition", "")
        exp = ref_text(t.get("expected_ref"), cfg) or ("qualitative" if t.get("qualitative") else "")
        if exp in car.ev and not car.ev[exp].get("usable", True):
            exp += " (value TBD-source)"
        detail = f"{where}  ·  {how}  ·  {pre}" + (f"  ·  ref {exp}" if exp else "")
        if not grp:
            detail = "(scan tool / component) " + detail
        g.append(T(cx0 + 40 + tw(t["id"], 11, "monob"), ry + 6, fit(detail, 10, col_w - 60 - tw(t["id"], 11, "monob")), 10, "sans", fill=MUTED))
        g.append("</g>")
        body.append("\n".join(g))
    y += rows_needed * 30 + 10
    if not tps:
        body.append(T(44, y, "No test points defined for this sheet yet.", 10.5, "sans", fill=MUTED)); y += 20

    # fault panel
    if fault:
        y = fault_panel(body, y + 6, car, fault, cfg)

    # legend strip
    y = legend_strip(body, y + 14)
    h = y + 40
    body[0] = f'<rect x="0" y="0" width="{W}" height="{h}" fill="{PAPER}"/>'
    body[1] = f'<rect x="16" y="16" width="{W-32}" height="{h-32}" fill="none" stroke="{INK}" stroke-width="2"/>'
    body[2] = f'<rect x="22" y="22" width="{W-44}" height="{h-44}" fill="none" stroke="{INK}" stroke-width="0.6"/>'
    return svg_doc(W, h, body, sheet_id, cfg_id, fault_id)

def ref_text(ref, cfg):
    if isinstance(ref, dict):
        return ref.get(cfg.get("engine"), "/".join(sorted(set(ref.values()))))
    return ref or ""

def free_gaps(lo, hi, occ):
    occ = sorted((max(a, lo), min(b, hi)) for a, b in occ if b > lo and a < hi)
    gaps = []
    cur = lo
    for a, b in occ:
        if a > cur:
            gaps.append((cur, a))
        cur = max(cur, b)
    if hi > cur:
        gaps.append((cur, hi))
    return gaps

def fault_tag(x, y, text, anchor="start"):
    w = tw(text, 10, "sansb") + 16
    x0 = x if anchor == "start" else (x - w if anchor == "end" else x - w / 2)
    return (f'<g class="fault-tag"><rect x="{x0:.1f}" y="{y-14}" width="{w:.1f}" height="18" rx="9" fill="{MANGO}"/>'
            + T(x0 + w / 2, y - 1.5, text, 10, "sansb", "middle", fill="#FFFFFF") + "</g>")

def fault_panel(body, y, car, fault, cfg):
    x0, x1 = 44, W - 44
    lines = [f'{fault["id"]} · {fault["name"]}',
             f'type {fault["type"]}' + (f' · mode {fault.get("mode")}' if fault.get("mode") else "") +
             f' · target {", ".join(f"{k} {v}" for k, v in fault["target"].items())}',
             "codes: " + ", ".join(d["code"] + ("" if d["set"] == "required" else " (possible)") for d in fault.get("dtcs", [])
                                     if car.present({"present_if": d.get("if", {})}, cfg)),
             "check in this order: " + " → ".join(fault.get("solution_path", [])),
             "repair: " + fault.get("repair", "")]
    h = 26 + 18 * len(lines)
    body.append(f'<rect x="{x0}" y="{y}" width="{x1-x0}" height="{h}" rx="6" fill="{MANGO_TINT}" stroke="{MANGO}" stroke-width="1.6"/>')
    body.append(T(x0 + 14, y + 20, "INJECTED FAULT", 10.5, "sansb", fill=MANGO, extra=' letter-spacing="2"'))
    for i, l in enumerate(lines):
        body.append(T(x0 + 150, y + 20 + 18 * i, fit(l, 11, x1 - x0 - 170), 11, "monob" if i == 0 else "sans"))
    return y + h + 6

def legend_strip(body, y, net=False):
    x = 44
    body.append(f'<line x1="44" y1="{y-4}" x2="{W-44}" y2="{y-4}" stroke="{FAINT}" stroke-width="1"/>')
    y += 18
    items = []
    def it(svg, label):
        items.append((svg, label))
    if net:
        it(lambda x, y: f'<line x1="{x}" y1="{y}" x2="{x+34}" y2="{y}" stroke="{INK}" stroke-width="11"/><line x1="{x-1}" y1="{y}" x2="{x+35}" y2="{y}" stroke="{PAPER}" stroke-width="7.2"/><path d="M{x+14} {y-3.6} L{x+20} {y+3.6}" stroke="{INK}" stroke-width="1.3"/>', "CAN twisted pair (H + L)")
        it(lambda x, y: f'<rect x="{x+6}" y="{y-10}" width="22" height="20" rx="3" fill="{INK}"/>', "splice pack")
        it(lambda x, y: f'<rect x="{x+2}" y="{y-6}" width="30" height="12" fill="{PAPER}" stroke="{INK}" stroke-width="1.2"/><path d="M{x+6} {y} l4 -4 l5 8 l5 -8 l5 8 l4 -4" stroke="{INK}" stroke-width="1" fill="none"/>', "120 Ω terminator (inside module)")
    it(lambda x, y: f'<line x1="{x}" y1="{y}" x2="{x+28}" y2="{y}" stroke="{INK}" stroke-width="1.6"/>', "12 V wire")
    it(lambda x, y: f'<line x1="{x}" y1="{y}" x2="{x+28}" y2="{y}" stroke="{HV_ORANGE}" stroke-width="3.2"/>', "HV cable (solid orange only)")
    it(lambda x, y: f'<line x1="{x}" y1="{y}" x2="{x+28}" y2="{y}" stroke="{MANGO}" stroke-width="3" stroke-dasharray="9 4"/>', "fault")
    it(lambda x, y: inline_sym(x + 14, y), "inline connector C101/7")
    it(lambda x, y: f'<line x1="{x}" y1="{y}" x2="{x+28}" y2="{y}" stroke="{INK}" stroke-width="1.6"/><circle cx="{x+14}" cy="{y}" r="3.6" fill="{INK}"/>', "splice")
    it(lambda x, y: f'<path d="M{x} {y} H{x+9} A5 5 0 0 1 {x+19} {y} H{x+28}" stroke="{INK}" stroke-width="1.6" fill="none"/>', "crossing, not joined")
    it(lambda x, y: ground_sym(x + 14, y - 8), "ground G103")
    it(lambda x, y: fuse_sym(x + 14, y, "", 0), "fuse")
    it(lambda x, y: f'<circle cx="{x+14}" cy="{y}" r="8" fill="{PAPER}" stroke="{INK}" stroke-width="1.6"/>' + T(x + 14, y + 3.5, "1", 9, "sansb", "middle"), "test point")
    it(lambda x, y: swatch(x + 6, y, "0.5 GN/WH"), "colour: base/tracer, size mm²")
    if net:
        items = [it_ for it_ in items if it_[1] in ("CAN twisted pair (H + L)", "splice pack", "120 Ω terminator (inside module)", "fault", "test point", "colour: base/tracer, size mm²")]
    for svg, label in items:
        body.append(svg(x, y))
        body.append(T(x + 36, y + 4, label, 10.5, "sans", fill=MUTED))
        x += 36 + tw(label, 10.5) + 26
    y += 22
    body.append(T(44, y, "Colour codes: BK black · BN brown · RD red · OG orange · YE yellow · GN green · BU blue · VT violet · GY grey · WH white · PK pink · LG light green · TN tan.  "
                  "Pin numbers, colours, fuse ratings and routing are Gidipea design choices, not data from any real vehicle.", 10, "sans", fill=MUTED))
    return y

# ---------------------------------------------------------------- NET-01: CAN topology
def build_net01(car, cfg_id, fault_id=None):
    """CAN topology. Each twisted pair is drawn as one cable (two parallel lines);
    T-joins at splice packs read as real junctions because all outlines are drawn first."""
    cfg = car.parse_cfg(cfg_id)
    fault = car.fault.get(fault_id) if fault_id else None
    ft = (fault or {}).get("target", {})
    body = frame(W, 0, "NET-01", SPECIAL_SHEETS["NET-01"], cfg_id, car)
    hv_cfg = cfg["engine"] in ("HEV", "EV4", "EV8")
    LANES = [("HS", 360, "up"), ("MS", 720, "down"), ("HS2", 1060, "down")]
    XB0, XB1 = 300, 1600          # backbone from end-module edge to GWM edge
    GW = (1600, 1860)
    MW, MH = 184, 70              # stub module box
    cables = []                   # (points, bus, circuits, faulty, ghost)
    cards = []
    over = []                     # drawn after cables
    term_of = {}
    for t in car.term.values():
        term_of.setdefault(t["module"], []).append(t)

    def mod_present(m):
        mm = car.mod.get(m)
        if not mm or not car.present(mm, cfg):
            return False
        return mm.get("phase", "v1") != "future" or hv_cfg

    def pins_of(b, m):
        bus = car.bus[b]
        out = {}
        for hl in ("H", "L"):
            for s in car.segs(bus["circuits"][hl], cfg):
                for n in (s["from"], s["to"]):
                    if "/" in n and car.kind(n) in ("module", "device") and car.owner(n) == m:
                        out[hl] = n
        return out

    def inlines_between(b, a, z):
        bus = car.bus[b]
        res = []
        for hl in ("H", "L"):
            p = car.path(bus["circuits"][hl], cfg, a, z) or []
            res.append([n for n in p if car.kind(n) == "inline"])
        return res  # [H inlines], [L inlines]

    def stub_inlines(b, sp, m):
        bus = car.bus[b]
        pp = pins_of(b, m)
        res = []
        for hl in ("H", "L"):
            p = car.path(bus["circuits"][hl], cfg, sp, pp.get(hl, sp)) or []
            res.append([n for n in p if car.kind(n) == "inline"])
        return res

    def module_card(m, x, y, w, h, b, ghost=False, term=None):
        is_f = ft.get("module") == m
        stroke = MANGO if is_f else (FAINT if ghost else INK)
        g = [f'<g data-module="{m}"' + (' class="fault"' if is_f else "") + ">"]
        g.append(f'<title>{m} · {escape(car.mod[m]["name"])}</title>')
        g.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="5" fill="{MANGO_TINT if is_f else ("#FFFFFF" if not ghost else PAPER)}" '
                 f'stroke="{stroke}" stroke-width="{2.6 if is_f else 1.6}"' + (' stroke-dasharray="6 4"' if ghost or is_f else "") + "/>")
        g.append(T(x + 10, y + 20, m, 13, "monob", fill=MUTED if ghost else INK))
        g.append(T(x + 10, y + 37, fit(car.mod[m]["name"], 10, w - 20 - (52 if term else 0)), 10, "sans", fill=MUTED))
        if ghost:
            g.append(T(x + 10, y + 56, "not fitted on this configuration", 10, "sans", fill=MUTED))
        else:
            p = pins_of(b, m)
            g.append(T(x + 10, y + 56, fit(f'H {p.get("H","?")}  L {p.get("L","?")}', 10, w - 20, "mono"), 10, "mono"))
        if term:
            rx, ry = x + w - 48, y + 10
            g.append(f'<rect x="{rx}" y="{ry}" width="38" height="12" rx="1" fill="{PAPER}" stroke="{INK}" stroke-width="1.2"/>')
            g.append(f'<path d="M{rx+4} {ry+6} l4 -4 l5 8 l5 -8 l5 8 l5 -8 l4 4" stroke="{INK}" stroke-width="1" fill="none"/>')
            g.append(T(rx + 19, ry + 24, "120 Ω", 9, "monob", "middle"))
        if is_f:
            g.append(fault_tag(x + w, y - 6, "FAULT · " + fault["type"].replace("_", " "), anchor="end"))
        g.append("</g>")
        return "\n".join(g)

    def inline_badge(x, y, text, vertical=True):
        if vertical:
            s = (f'<rect x="{x-13}" y="{y-8}" width="26" height="16" rx="3" fill="{PAPER}" stroke="{INK}" stroke-width="1.3"/>'
                 f'<line x1="{x-13}" y1="{y}" x2="{x+13}" y2="{y}" stroke="{INK}" stroke-width="0.9"/>')
            s += T(x + 19, y + 4, text, 10, "mono")
        else:
            s = (f'<rect x="{x-8}" y="{y-13}" width="16" height="26" rx="3" fill="{PAPER}" stroke="{INK}" stroke-width="1.3"/>'
                 f'<line x1="{x}" y1="{y-13}" x2="{x}" y2="{y+13}" stroke="{INK}" stroke-width="0.9"/>')
            s += T(x, y + 28, text, 10, "mono", "middle")
        return s

    dlc_anchor = {}
    tp_pins = {}
    for b, ly, direction in LANES:
        bus = car.bus[b]
        fitted = car.present(bus, cfg) and (b != "HS2" or hv_cfg)
        cH, cL = bus["circuits"]["H"], bus["circuits"]["L"]
        is_fb = ft.get("bus") == b
        # lane title (left column)
        ty = ly - 96
        body.append(T(44, ty, f"{b}-CAN", 17, "monob", fill=INK if fitted else MUTED))
        body.append(T(44 + tw(f"{b}-CAN", 17, "monob") + 16, ty, f"{bus['bitrate_kbps']} kbit/s", 11, "sansb", fill=MUTED))
        body.append(T(44, ty + 18, fit(bus.get("role", ""), 11, 250), 11, "sans", fill=MUTED))
        body.append(swatch(44, ty + 34, "0.35 " + bus["wire"]["H"]) + T(66, ty + 38, f"H {cH} {bus['wire']['H']}", 10, "mono"))
        body.append(swatch(44, ty + 50, "0.35 " + bus["wire"]["L"]) + T(66, ty + 54, f"L {cL} {bus['wire']['L']}", 10, "mono"))
        bb = list(bus["backbone"])
        if bb[0] == "GWM":
            bb = bb[::-1]
        end_mod = bb[0]
        sps = bb[1:-1]
        if not fitted:
            cables.append(([(XB0, ly), (XB1, ly)], b, (cH, cL), False, True))
            body.append(T((XB0 + XB1) / 2, ly + 34, f"{b}-CAN is fitted only on HEV / EV configurations (future phase). It never reaches the DLC: a scan tool talks to it through the GWM.",
                          11, "sans", "middle", fill=MUTED))
            continue
        # end module with its terminator
        tl = [t for t in term_of.get(end_mod, []) if t["bus"] == b]
        cards.append(module_card(end_mod, 44, ly - 35, XB0 - 44, MH, b, term=tl[0]["id"] if tl else None))
        # stub groups
        groups = []
        for sp in sps:
            mods = [m for m, s in bus["stubs"].items() if s == sp and m != "DLC" and m in car.mod
                    and (car.mod[m].get("phase", "v1") != "future" or hv_cfg)]
            has_dlc = bus["stubs"].get("DLC") == sp
            groups.append((sp, mods, has_dlc))
        n_mod = sum(len(g[1]) for g in groups)
        avail = XB1 - XB0 - 60 - 40 * (len(groups) - 1)
        mw = min(MW, (avail - 12 * max(n_mod - 1, 0)) / max(n_mod, 1))
        cursor = XB0 + 40
        sp_x = {}
        for sp, mods, has_dlc in groups:
            gw_ = max(len(mods), 1) * (mw + 12) - 12
            sp_x[sp] = cursor + gw_ / 2
            gx = cursor
            yb = ly - 210 if direction == "up" else ly + 110
            ym = ly - 105 if direction == "up" else ly + 70
            centres = []
            for m in mods:
                ghost = not mod_present(m)
                tl = [t for t in term_of.get(m, []) if t["bus"] == b]
                cards.append(module_card(m, gx, yb, mw, MH, b, ghost=ghost, term=tl[0]["id"] if tl else None))
                cx = gx + mw / 2
                if not ghost:
                    centres.append(cx)
                    edge = yb + MH if direction == "up" else yb
                    cables.append(([(cx, ym), (cx, edge)], b, (cH, cL), is_fb, False))
                    ih, il = stub_inlines(b, sp, m)
                    if ih:
                        iy = (ym + edge) / 2
                        cav = "/".join(x.split("/")[1] for x in ih[:1] + il[:1])
                        over.append(inline_badge(cx, iy, " › ".join(x.split("/")[0] for x in ih) + f" {cav}"))
                gx += mw + 12
            if centres:
                spx = sp_x[sp]
                lo, hi = min(centres + [spx]), max(centres + [spx])
                cables.append(([(lo, ym), (hi, ym)], b, (cH, cL), is_fb, False))
                cables.append(([(spx, ym), (spx, ly)], b, (cH, cL), is_fb, False))
            cursor += gw_ + 40
            if has_dlc:
                dlc_anchor[b] = (sp_x[sp], ly)
        # backbone
        cables.append(([(XB0, ly), (XB1, ly)], b, (cH, cL), is_fb, False))
        # splice packs + backbone inlines
        for sp in sps:
            x = sp_x[sp]
            over.append(f'<rect x="{x-17}" y="{ly-16}" width="34" height="32" rx="3" fill="{INK}" data-splice="{sp}"/>')
            over.append(T(x, ly + 4, "SP", 9.5, "monob", "middle", fill=PAPER))
            over.append(T(x - 24, ly + 30 if direction == "up" else ly - 22, sp, 10.5, "monob", "end"))
        seq = [end_mod] + sps + ["GWM"]
        xs_of = {end_mod: XB0, "GWM": XB1, **sp_x}
        for a, z in zip(seq, seq[1:]):
            aa = pins_of(b, a).get("H", a) if a in car.mod else a
            zz = pins_of(b, z).get("H", z) if z in car.mod else z
            ih, il = inlines_between(b, aa, zz)
            for k, (h_, l_) in enumerate(zip(ih, il)):
                x = xs_of[a] + (xs_of[z] - xs_of[a]) * (k + 1) / (len(ih) + 1)
                over.append(inline_badge(x, ly, f'{h_.split("/")[0]} {h_.split("/")[1]}/{l_.split("/")[1]}', vertical=False))
        if is_fb and fault["type"] == "bus_short":
            x = (XB0 + min(sp_x.values())) / 2 if sp_x else (XB0 + XB1) / 2
            over.append(f'<path d="M{x-8} {ly-16} L{x+5} {ly-2} L{x-5} {ly+2} L{x+8} {ly+16}" stroke="{MANGO}" stroke-width="3" fill="none" stroke-linejoin="round"/>')
            over.append(fault_tag(x + 14, ly - 24 if direction == "down" else ly + 62, "H shorted to L somewhere on this bus", anchor="start"))
        if is_fb and fault["type"] in ("extra_terminator", "missing_terminator"):
            over.append(fault_tag((XB0 + XB1) / 2, ly - 24, f"FAULT · {fault['type'].replace('_', ' ')} on {b}-CAN", anchor="middle"))

    # DLC between HS and MS
    dx = dlc_anchor.get("HS", (900, 0))[0]
    dw, dh = 540, 160
    dlc_top = 455
    x0 = dx - dw / 2
    if "HS" in dlc_anchor:
        cables.append(([(dx, dlc_anchor["HS"][1]), (dx, dlc_top)], "HS", (car.bus["HS"]["circuits"]["H"], car.bus["HS"]["circuits"]["L"]), ft.get("bus") == "HS", False))
    if "MS" in dlc_anchor:
        mx, my = dlc_anchor["MS"]
        tx = dx + 60
        cables.append(([(mx, my), (mx, (dlc_top + dh + my) / 2), (tx, (dlc_top + dh + my) / 2), (tx, dlc_top + dh)], "MS",
                       (car.bus["MS"]["circuits"]["H"], car.bus["MS"]["circuits"]["L"]), ft.get("bus") == "MS", False))
    # draw cables: outlines then centres
    def poly(pts):
        return "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in pts)
    for pts, b, (cH, cL), faulty, ghost in cables:
        col = MANGO if faulty else (FAINT if ghost else INK)
        body.append(f'<path' + (' class="fault"' if faulty else '') + f' d="{poly(pts)}" stroke="{col}" stroke-width="{12 if faulty else 11}" fill="none" stroke-linejoin="miter" stroke-linecap="square" data-bus="{b}" data-circuit="{cH} {cL}"/>')
    for pts, b, cc, faulty, ghost in cables:
        body.append(f'<path d="{poly(pts)}" stroke="{PAPER}" stroke-width="{6.4 if faulty else 7.2}" fill="none" stroke-linejoin="miter" stroke-linecap="square"' + (' stroke-dasharray="10 6"' if ghost else "") + "/>")
    # twist ticks on horizontal runs
    for pts, b, cc, faulty, ghost in cables:
        for (xa, ya), (xb, yb) in zip(pts, pts[1:]):
            if ya == yb and abs(xb - xa) > 120 and not ghost:
                n = int(abs(xb - xa) // 90)
                for i in range(1, n):
                    tx_ = min(xa, xb) + i * abs(xb - xa) / n
                    body.append(f'<path d="M{tx_-3} {ya-3.6} L{tx_+3} {ya+3.6}" stroke="{MANGO if faulty else INK}" stroke-width="1.3"/>')
    body += cards
    # DLC box
    dl = [f'<g data-component="DLC" data-connector="DLC"><title>DLC · SAE J1962 diagnostic link connector</title>']
    dl.append(f'<rect x="{x0}" y="{dlc_top}" width="{dw}" height="{dh}" rx="8" fill="#FFFFFF" stroke="{INK}" stroke-width="1.8"/>')
    dl.append(f'<rect x="{x0}" y="{dlc_top}" width="{dw}" height="30" rx="8" fill="{TINT}"/>')
    dl.append(T(x0 + 12, dlc_top + 20, "DLC", 13, "monob"))
    dl.append(T(x0 + dw - 12, dlc_top + 20, "J1962 diagnostic link connector · pin view", 10.5, "sans", "end", fill=MUTED))
    gx0 = x0 + dw - 8 * 36 - 14
    pinpos = {}
    for p in range(1, 17):
        col_, row_ = (p - 1) % 8, (p - 1) // 8
        px, py = gx0 + col_ * 36 + 13, dlc_top + 68 + row_ * 46
        pinpos[p] = (px, py)
        used = bool(car.conn["DLC"]["pins"].get(str(p), {}).get("circuits"))
        dl.append(f'<rect x="{px-11}" y="{py-11}" width="22" height="22" rx="3" fill="{TINT if used else PAPER}" stroke="{INK if used else FAINT}" stroke-width="1.2" data-pin="DLC/{p}"/>')
        dl.append(T(px, py + 4, str(p), 10, "monob" if used else "mono", "middle", fill=INK if used else MUTED))
    for i, s_ in enumerate(["6 / 14   HS-CAN H / L", "3 / 11   MS-CAN H / L", "4 chassis gnd · 5 signal gnd", "16 battery +"]):
        dl.append(T(x0 + 12, dlc_top + 54 + 20 * i, s_, 10.5, "mono"))
    dl.append("</g>")
    body.append("\n".join(dl))
    body += over
    # GWM spanning all lanes
    gtop, gbot = LANES[0][1] - 110, LANES[-1][1] + 60
    is_f = ft.get("module") == "GWM"
    g = [f'<g data-module="GWM"' + (' class="fault"' if is_f else "") + f'><title>GWM · {escape(car.mod["GWM"]["name"])}</title>']
    g.append(f'<rect x="{GW[0]}" y="{gtop}" width="{GW[1]-GW[0]}" height="{gbot-gtop}" rx="6" fill="{MANGO_TINT if is_f else "#FFFFFF"}" stroke="{MANGO if is_f else INK}" stroke-width="{2.8 if is_f else 2}"' + (' stroke-dasharray="8 5"' if is_f else "") + "/>")
    g.append(f'<rect x="{GW[0]}" y="{gtop}" width="{GW[1]-GW[0]}" height="54" rx="6" fill="{MANGO_TINT if is_f else TINT}"/>')
    g.append(T(GW[0] + 14, gtop + 24, "GWM", 16, "monob"))
    g.append(T(GW[0] + 14, gtop + 43, "Serial Data Gateway Module · U0146", 10.5, "sans", fill=MUTED))
    for b, ly, _ in LANES:
        tl = [t for t in car.term.values() if t["module"] == "GWM" and t["bus"] == b]
        p = pins_of(b, "GWM")
        g.append(f'<rect x="{GW[0]-4}" y="{ly-4}" width="8" height="8" fill="{PAPER}" stroke="{INK}" stroke-width="1.2"/>')
        g.append(T(GW[0] + 14, ly - 18, f"{b}-CAN", 10.5, "monob"))
        g.append(T(GW[0] + 14, ly + 22, f'H {p["H"]}  L {p["L"]}' if p.get("H") else "not fitted on this configuration", 10, "mono" if p.get("H") else "sans", fill=INK if p.get("H") else MUTED))
        if tl:
            rx = GW[1] - 56
            g.append(f'<rect x="{rx}" y="{ly-6}" width="38" height="12" rx="1" fill="{PAPER}" stroke="{INK}" stroke-width="1.2"/>')
            g.append(f'<path d="M{rx+4} {ly} l4 -4 l5 8 l5 -8 l5 8 l5 -8 l4 4" stroke="{INK}" stroke-width="1" fill="none"/>')
            g.append(T(rx + 19, ly - 12, f"{tl[0]['id']}", 9, "mono", "middle", fill=MUTED))
            g.append(T(rx + 19, ly + 22, "120 Ω", 9, "monob", "middle"))
    ny = LANES[1][1] + 110
    g.append(T(GW[0] + 14, ny, "Routes between HS, MS and HS2.", 10.5, "sans"))
    g.append(T(GW[0] + 14, ny + 18, "Holds one terminator per bus:", 10.5, "sans", fill=MUTED))
    g.append(T(GW[0] + 14, ny + 36, "unplugged, each bus reads ~120 Ω", 10.5, "sans", fill=MUTED))
    g.append(T(GW[0] + 14, ny + 54, "at the DLC (only the far-end", 10.5, "sans", fill=MUTED))
    g.append(T(GW[0] + 14, ny + 72, "terminator is left).", 10.5, "sans", fill=MUTED))
    if is_f:
        g.append(fault_tag(GW[1], gtop - 8, "FAULT · module offline", anchor="end"))
    g.append("</g>")
    body.append("\n".join(g))
    # test points at the DLC: badges stacked left of the pin grid, leader lines to pins
    tps = [t for t in car.d["test_points"] if t["id"].startswith("TP-NET-") and car.present(t, cfg)]
    sol = set((fault or {}).get("solution_path", []))
    y = LANES[-1][1] + 110
    body.append(f'<line x1="44" y1="{y-10}" x2="{W-44}" y2="{y-10}" stroke="{INK}" stroke-width="1"/>')
    body.append(T(44, y + 14, "TEST POINTS", 11, "sansb", extra=' letter-spacing="2"'))
    body.append(T(170, y + 14, "all at the DLC · click a badge or a row to select it in the simulator", 10.5, "sans", fill=MUTED))
    y += 28
    col_w = (W - 88 - 20) / 2
    rn = (len(tps) + 1) // 2
    for i, t in enumerate(tps, 1):
        hl = t["id"] in sol
        ring = MANGO if hl else INK
        g = [f'<g class="tp" id="tp-{t["id"]}" data-tp="{t["id"]}" data-binds="{" ".join(b_.get("pin","") for b_ in t["binds"])}"><title>{t["id"]} · {escape(t["location"])}</title>']
        # badges sit on the bound pins: above row 1 pins, below row 2 pins
        for b_ in t["binds"]:
            p = int(b_["pin"].split("/")[1])
            px, py = pinpos[p]
            users = [tt["id"] for tt in tps if any(bb.get("pin") == b_["pin"] for bb in tt["binds"])]
            k = users.index(t["id"])
            bx = px + (k - (len(users) - 1) / 2) * 16.5
            by = py - 21 if p <= 8 else py + 21
            g.append(f'<circle class="tp-dot" cx="{bx}" cy="{by}" r="7.5" fill="{MANGO if hl else PAPER}" stroke="{ring}" stroke-width="1.6"/>')
            g.append(f'<text class="tp-num" x="{bx}" y="{by+3.3}" font-family="{SANS}" font-size="9" font-weight="700" fill="{PAPER if hl else INK}" text-anchor="middle">{i}</text>')
        j = i - 1
        cx0 = 44 + (j // max(rn, 1)) * (col_w + 20)
        ry = y + (j % max(rn, 1)) * 30
        g.append(f'<rect class="tp-row" x="{cx0}" y="{ry-11}" width="{col_w}" height="26" rx="4" fill="{MANGO_TINT if hl else "#FFFFFF"}" stroke="{ring}" stroke-width="{1.4 if hl else 0.8}"/>')
        g.append(f'<circle cx="{cx0+16}" cy="{ry+2}" r="9" fill="{MANGO if hl else PAPER}" stroke="{ring}" stroke-width="1.6"/>')
        g.append(f'<text x="{cx0+16}" y="{ry+5.6}" font-family="{SANS}" font-size="10" font-weight="700" fill="{PAPER if hl else INK}" text-anchor="middle">{i}</text>')
        g.append(T(cx0 + 34, ry + 6, t["id"], 11, "monob"))
        detail = f'{t["location"]}  ·  {" · ".join(t.get("tools", []))}  ·  {t.get("precondition","")}  ·  ref {t.get("expected_ref","")}'
        g.append(T(cx0 + 40 + tw(t["id"], 11, "monob"), ry + 6, fit(detail, 10, col_w - 60 - tw(t["id"], 11, "monob")), 10, "sans", fill=MUTED))
        g.append("</g>")
        body.append("\n".join(g))
    y += rn * 30 + 10
    body.append(T(44, y + 8, "Healthy bus: two 120 Ω terminators in parallel read about 60 Ω between H and L at the DLC (NET-3), battery disconnected. "
                  "One terminator missing reads about 120 Ω; a third terminator about 40 Ω; H shorted to L reads near 0 Ω.", 11, "sans"))
    y += 22
    if fault:
        y = fault_panel(body, y + 6, car, fault, cfg)
    y = legend_strip(body, y + 14, net=True)
    h = y + 40
    body[0] = f'<rect x="0" y="0" width="{W}" height="{h}" fill="{PAPER}"/>'
    body[1] = f'<rect x="16" y="16" width="{W-32}" height="{h-32}" fill="none" stroke="{INK}" stroke-width="2"/>'
    body[2] = f'<rect x="22" y="22" width="{W-44}" height="{h-44}" fill="none" stroke="{INK}" stroke-width="0.6"/>'
    return svg_doc(W, h, body, "NET-01", cfg_id, fault_id)


# ---------------------------------------------------------------- NET-00: overview
def build_net00(car, cfg_id, fault_id=None):
    cfg = car.parse_cfg(cfg_id)
    fault = car.fault.get(fault_id) if fault_id else None
    ft = (fault or {}).get("target", {})
    body = frame(W, 0, "NET-00", SPECIAL_SHEETS["NET-00"], cfg_id, car)
    buses = ["HS", "MS", "HS2"]
    bar_y = {"HS": 260, "MS": 560, "HS2": 860}
    x0, x1 = 320, 1500
    hv_cfg = cfg["engine"] in ("HEV", "EV4", "EV8")
    gw = (1580, 1860)
    for b in buses:
        bus = car.bus[b]
        fitted = car.present(bus, cfg) and (b != "HS2" or cfg["engine"] in ("HEV", "EV4", "EV8"))
        y = bar_y[b]
        is_f = ft.get("bus") == b
        col = MANGO if is_f else (INK if fitted else FAINT)
        body.append(f'<rect x="{x0}" y="{y-7}" width="{gw[0]-x0}" height="14" rx="7" fill="{col}"' + ("" if fitted else ' fill-opacity="0.5"') + f' data-bus="{b}"/>')
        body.append(T(x0, y - 18, f"{b}-CAN · {bus['bitrate_kbps']} kbit/s · {bus.get('role','')}" + ("" if fitted else " · not fitted on this configuration")
                      + (" · on DLC pins " + "/".join(str(p) for p in bus.get("dlc_pins", [])) if bus.get("on_dlc") else " · reached only through the gateway"),
                      12, "sansb", fill=INK if fitted else MUTED))
        mods = [m for m in car.mod.values() if b in m.get("buses", []) and m["id"] != "GWM"
                and (b == "HS2" or m.get("phase", "v1") != "future" or hv_cfg)]
        k = len(mods)
        span = gw[0] - x0 - 30
        step = min(190, span / max(k, 1))
        cw = step - 12
        for i, m in enumerate(mods):
            pres = car.present(m, cfg) and m.get("phase", "v1") != "future" or (m.get("phase") == "future" and car.present(m, cfg) and cfg["engine"] in ("HEV", "EV4", "EV8"))
            mx = x0 + 10 + i * step
            my = y + 50
            is_fm = ft.get("module") == m["id"]
            stroke = MANGO if is_fm else (INK if pres else FAINT)
            body.append(f'<line x1="{mx+cw/2}" y1="{y+7}" x2="{mx+cw/2}" y2="{my}" stroke="{stroke}" stroke-width="1.6"' + ("" if pres else ' stroke-dasharray="4 4"') + "/>")
            term = any(t["module"] == m["id"] and t["bus"] == b for t in car.term.values())
            g = [f'<g data-module="{m["id"]}"' + ("" if pres else ' opacity="0.5"') + ">"]
            g.append(f'<rect x="{mx}" y="{my}" width="{cw}" height="92" rx="6" fill="{MANGO_TINT if is_fm else "#FFFFFF"}" stroke="{stroke}" stroke-width="1.6"' + ("" if pres else ' stroke-dasharray="5 4"') + "/>")
            g.append(T(mx + 10, my + 22, m["id"], 14, "monob", fill=INK if pres else MUTED))
            if term:
                g.append(f'<rect x="{mx+cw-50}" y="{my+11}" width="40" height="15" rx="7.5" fill="{INK if pres else FAINT}"/>')
                g.append(T(mx + cw - 30, my + 22, "120 Ω", 9, "monob", "middle", fill=PAPER))
            g.append(T(mx + 10, my + 40, fit(m["name"], 10, cw - 20), 10, "sans", fill=MUTED))
            g.append(T(mx + 10, my + 58, f'lost comm {m.get("lost_comm_dtc","")}', 10, "mono"))
            g.append(T(mx + 10, my + 76, ("fitted" if pres else "not fitted") + f' · {m.get("harness","")} harness', 10, "sans", fill=MUTED))
            g.append("</g>")
            body.append("\n".join(g))
        body.append(f'<line x1="{gw[0]-40}" y1="{y}" x2="{gw[0]}" y2="{y}" stroke="{col}" stroke-width="14"/>')
    # gateway
    is_f = ft.get("module") == "GWM"
    body.append(f'<g data-module="GWM"><rect x="{gw[0]}" y="{bar_y["HS"]-60}" width="{gw[1]-gw[0]}" height="{bar_y["HS2"]-bar_y["HS"]+120}" rx="8" fill="{MANGO_TINT if is_f else "#FFFFFF"}" stroke="{MANGO if is_f else INK}" stroke-width="2.2"/>'
                + T(gw[0] + 16, bar_y["HS"] - 30, "GWM", 18, "monob") + T(gw[0] + 16, bar_y["HS"] - 12, "gateway · terminates all three buses", 10.5, "sans", fill=MUTED)
                + "".join(T(gw[0] + 16, bar_y["HS"] + 330 + 18 * i, s, 10.5, "sans") for i, s in enumerate(
                    ["Routes between HS, MS and HS2.", "Scan tool reaches HS2", "modules only through here.", "Unplugged: each bus keeps", "one terminator, ~120 Ω."]))
                + "</g>")
    # DLC on the left, wired to the two buses it carries
    dy0, dy1 = bar_y["HS"] + 70, bar_y["MS"] - 40
    body.append(f'<g data-component="DLC"><rect x="44" y="{dy0}" width="250" height="{dy1-dy0}" rx="8" fill="#FFFFFF" stroke="{INK}" stroke-width="1.8"/>'
                + T(58, dy0 + 26, "DLC", 15, "monob") + T(58, dy0 + 46, "J1962 diagnostic connector", 10.5, "sans", fill=MUTED)
                + T(58, dy0 + 72, "HS-CAN  pins 6 / 14", 10.5, "mono") + T(58, dy0 + 90, "MS-CAN  pins 3 / 11", 10.5, "mono")
                + T(58, dy0 + 108, "16 B+ · 4 / 5 ground", 10.5, "mono")
                + T(58, dy0 + 134, "HS2 is not on the DLC:", 10.5, "sans", fill=MUTED) + T(58, dy0 + 150, "the scan tool reaches it", 10.5, "sans", fill=MUTED)
                + T(58, dy0 + 166, "through the GWM.", 10.5, "sans", fill=MUTED) + "</g>")
    body.append(f'<path d="M169 {dy0} V{bar_y["HS"]} H{x0}" stroke="{INK}" stroke-width="2" fill="none"/>')
    body.append(f'<path d="M169 {dy1} V{bar_y["MS"]} H{x0}" stroke="{INK}" stroke-width="2" fill="none"/>')
    dy = bar_y["HS2"] + 150
    y = dy + 20
    if fault:
        y = fault_panel(body, y, car, fault, cfg)
    y = legend_strip(body, y + 14, net=True)
    h = y + 40
    body[0] = f'<rect x="0" y="0" width="{W}" height="{h}" fill="{PAPER}"/>'
    body[1] = f'<rect x="16" y="16" width="{W-32}" height="{h-32}" fill="none" stroke="{INK}" stroke-width="2"/>'
    body[2] = f'<rect x="22" y="22" width="{W-44}" height="{h-44}" fill="none" stroke="{INK}" stroke-width="0.6"/>'
    return svg_doc(W, h, body, "NET-00", cfg_id, fault_id)

# ---------------------------------------------------------------- driver
def render(car, sheet, cfg_id, fault_id=None):
    if cfg_id not in car.configs:
        raise SystemExit(f"unknown config {cfg_id}")
    if fault_id and fault_id not in car.fault:
        raise SystemExit(f"unknown fault {fault_id}")
    if fault_id:
        f = car.fault[fault_id]
        if not car.present({"present_if": f.get("applies_to", {})}, car.parse_cfg(cfg_id)):
            raise SystemExit(f"fault {fault_id} does not apply to {cfg_id}")
    if sheet in LADDER_SHEETS:
        return build_ladder(car, sheet, cfg_id, fault_id)
    if sheet == "NET-01":
        return build_net01(car, cfg_id, fault_id)
    if sheet == "NET-00":
        return build_net00(car, cfg_id, fault_id)
    raise SystemExit(f"unknown sheet {sheet}; use --list")

def sheet_applies(car, sheet, cfg_id):
    if sheet in LADDER_SHEETS:
        cfg = car.parse_cfg(cfg_id)
        return any(d in car.comp and car.present(car.comp[d], cfg) for d in LADDER_SHEETS[sheet]["devices"])
    return True

def to_png(svg_path, png_path, scale=1.0):
    try:
        import cairosvg
        cairosvg.svg2png(url=svg_path, write_to=png_path, scale=scale)
        return True
    except Exception:
        pass
    if shutil.which("rsvg-convert"):
        subprocess.run(["rsvg-convert", "-z", str(scale), "-o", png_path, svg_path], check=True)
        return True
    return False

DEFAULT_CONFIGS = ["GDP-I4P-FWD-AT", "GDP-V6D-AWD-AT", "GDP-V8G-RWD-MT"]
DEFAULT_FAULTS = [("GDP-I4P-FWD-AT", "FUE-01", "F-FUE-INJ1-OPEN-01"),
                  ("GDP-V6D-AWD-AT", "NET-01", "F-NET-HSSHORT-01"),
                  ("GDP-I4P-FWD-AT", "STR-01", "F-STR-BPLUS-HR-01")]

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--config")
    ap.add_argument("--sheet")
    ap.add_argument("--fault")
    ap.add_argument("--out", default=OUT)
    ap.add_argument("--png", action="store_true")
    ap.add_argument("--list", action="store_true")
    a = ap.parse_args()
    car = Car()
    if a.list:
        for s in ALL_SHEETS:
            print(s, LADDER_SHEETS.get(s, {}).get("title") or SPECIAL_SHEETS[s])
        return
    jobs = []
    if a.config or a.sheet:
        cfgs = [a.config] if a.config else DEFAULT_CONFIGS
        sheets = [a.sheet] if a.sheet else ALL_SHEETS
        for c in cfgs:
            for s in sheets:
                if sheet_applies(car, s, c):
                    jobs.append((c, s, a.fault))
    else:
        for c in DEFAULT_CONFIGS:
            for s in ALL_SHEETS:
                if sheet_applies(car, s, c):
                    jobs.append((c, s, None))
        jobs += DEFAULT_FAULTS
    os.makedirs(a.out, exist_ok=True)
    index = []
    for c, s, f in jobs:
        svg = render(car, s, c, f)
        d = os.path.join(a.out, c)
        os.makedirs(d, exist_ok=True)
        name = f"{s}" + (f"__{f}" if f else "") + ".svg"
        p = os.path.join(d, name)
        open(p, "w").write(svg)
        index.append({"config": c, "sheet": s, "fault": f, "file": os.path.relpath(p, a.out)})
        if a.png:
            to_png(p, p[:-4] + ".png")
        print("wrote", os.path.relpath(p, HERE))
    if not (a.config or a.sheet):
        json.dump({"generated_by": "vehicle/gen_svg.py", "sheets": {s: (LADDER_SHEETS.get(s, {}).get("title") or SPECIAL_SHEETS[s]) for s in ALL_SHEETS},
                   "files": index}, open(os.path.join(a.out, "index.json"), "w"), indent=1)

if __name__ == "__main__":
    main()
