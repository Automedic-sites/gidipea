#!/usr/bin/env python3
"""Generate vehicle/gidipea-car.json (Gidipea Reference Vehicle, step 2).

Source of truth for the data model. Edit this script, re-run it, then run
validate.py.  Spec: vehicle/gidipea-car.md.  Format: vehicle/SCHEMA.md.

All names, pin numbers, wire colours, fuse ratings and harness routing here
are Gidipea design choices.  Nothing is copied from OEM service information.
Every expected value cites a source id from spec section 10, or is marked
usable:false (TBD-source).

Run:  python3 vehicle/gen_car.py
"""
import json, os
from collections import OrderedDict

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "gidipea-car.json")

DISCLAIMER = ("Educational model. Real vehicles differ: follow the manufacturer's "
              "procedure and specs.")

# ---------------------------------------------------------------- sources (spec section 10)
SOURCES = [
 ("S1", "Fluke, How to Measure Battery Voltage with a Multimeter", "https://www.fluke.com/en-us/learn/blog/digital-multimeters/how-to-test-a-battery-with-a-multimeter"),
 ("S2", "Crown Battery, open-circuit voltage vs state-of-charge chart", "https://www.crownbattery.com/hs-fs/hub/435823/file-2580924738.pdf"),
 ("S3", "MOTOR Magazine, Driveability Corner: Unmetered Air Leaks (Oct 2005)", "https://www.motor.com/magazine-summary/driveability-corner-october-2005/"),
 ("S4", "Apex TechNation, Charging System Diagnosis", "https://apextechnation.com/articles/diagnosing-charging-system-concerns"),
 ("S5", "MK Battery, OCV vs SOC (flooded/gel/AGM)", "https://mkbattery.com/wp-content/uploads/2024/01/Open_Circuit_Voltage_vs_State_of_Charge_2-10-1.pdf"),
 ("S6", "DENSO, Visual & Performance Testing for Starters & Alternators", "https://densoautoparts.com/battery-visual-inspection-performance-testing-for-starters-alternators"),
 ("S7", "MOTOR Magazine, Quelling Quiescent Current Consumption", "https://www.motor.com/magazine-summary/quelling-quiescent-current-consumption/"),
 ("S8", "Fluke, How to Check Starter Circuit Voltage Drop with a Multimeter", "https://www.fluke.com/en-us/learn/blog/digital-multimeters/how-to-check-starter-circuit-voltage-drop-with-a-multimeter"),
 ("S9", "Fluke app note 2418158, Diagnosing voltage drop", "https://media.fluke.com/d2ea9167-56d8-4bc4-b4cb-b1060066c4e0_original%20file.pdf"),
 ("S10", "Kvaser, How to test if your CAN termination works correctly", "https://kvaser.com/developer-blog/how-to-test-your-can-termination-works-correctly"),
 ("S11", "Texas Instruments SLLA109A, A System Evaluation of CAN Transceivers", "https://www.ti.com/lit/an/slla109a/slla109a.pdf"),
 ("S12", "MOTOR Magazine, A New Twist on Network Diagnosis", "https://www.motor.com/magazine-summary/new-twist-network-diagnosis"),
 ("S13", "Johansson, Torngren, Nielsen (KTH), Vehicle Applications of Controller Area Network", "https://people.kth.se/~kallej/papers/can_necs_handbook05.pdf"),
 ("S14", "Delphi Technologies, How to service ignition coils (cross-check HELLA Tech World)", "https://www.delphiautoparts.com/resource-center/article/how-to-service-ignition-coils"),
 ("S15", "Fluke, How to Measure Fuel Injector Pulse Width and Resistance", "https://www.fluke.com/en-us/learn/blog/digital-multimeters/how-to-measure-fuel-injector-pulse-width-and-resistance-with-a-multimeter"),
 ("S16", "MIT OCW 2.61 Internal Combustion Engines, Lecture 7", "https://ocw.mit.edu/courses/2-61-internal-combustion-engines-spring-2017/ea6fff400434e4163a91c1579ccf7236_MIT2_61S17_lec7.pdf"),
 ("S17", "Bosch Mobility, Gasoline direct injection", "https://www.bosch-mobility.com/en/solutions/powertrain/gasoline/gasoline-direct-injection"),
 ("S18", "Vehicle Service Pros, Fuel trim: How it works", "https://www.vehicleservicepros.com/industry-news/article/53089900/fuel-trim-how-it-works-and-how-to-make-it-work-for-you-2015-02-11"),
 ("S19", "ASE, xEV High-Voltage Electrical Safety Standards v2.1", "http://www.ase.com/wp-content/uploads/ASE_xEV_Electrical_Safety_Standards_Industry.pdf"),
 ("S20", "49 CFR 571.305a S6.1.2 (orange HV cable covering)", "https://www.ecfr.gov/current/title-49/section-571.305a"),
 ("S21", "MOTOR Magazine, Mastering the Basics: Reading a Vacuum Gauge", "https://www.motor.com/magazine-summary/mastering-the-basics-reading-a-vacuum-gauge"),
 ("S22", "MOTOR Magazine, Driveability Corner: How MAP Systems Work", "https://www.motor.com/magazine-summary/driveability-corner-dec-2016/"),
 ("S23", "Fluke, How to Monitor Oxygen Sensor Voltage with a Multimeter", "https://www.fluke.com/en-us/learn/blog/digital-multimeters/how-to-monitor-oxygen-sensor-voltage-with-a-multimeter"),
 ("S24", "US EPA, OBD Regulations and Requirements: Questions and Answers, EPA-420-F-03-042", "https://nepis.epa.gov/Exe/ZyPURL.cgi?Dockey=P100LW9G.TXT"),
 ("S25", "40 CFR 86.1806-17 (0.020 in leak detection, MY2017+)", "https://www.ecfr.gov/current/title-40/section-86.1806-17"),
 ("S26", "Snap-on EELD700A EVAP leak detector manual", "https://public.snapon.com/R_RRD/pdfs/EELD700A_Owners_Manual_English%205_22_25.pdf"),
 ("S27", "Halderman, Automotive Engines: Theory and Servicing (Pearson), thermostat chart", "https://www.pearson.de/media/muster/ext/9781292053448.pdf"),
 ("S28", "NATCO, Radiator pressure caps", "https://natco.co/dms_auto_site/cooling_system/pressure_cap.php"),
 ("S29", "MACS, Mind the cap!", "http://macsmobileairclimate.org/2017/03/13/mind-the-cap"),
 ("S30", "SAE J1962 summary/pinout (iMatrix reference)", "https://imatrixsys.com/engineering/can-bus-connectors/obd2-pinout"),
 ("J1930", "SAE J1930 diagnostic terms, definitions, abbreviations and acronyms", "https://www.sae.org/standards/j1930_202408-electrical-electronic-systems-diagnostic-terms-definitions-abbreviations-acronyms-equivalent-iso-15031-2"),
 ("OBDEX", "OBDex generic OBD-II code data (CC0-1.0), local copy data/obdex/gidipea-dtc-en.json", "https://github.com/foerbsnavi/OBDex"),
 # added 2026-12-02 from vehicle/SOURCED-SPECS-2026-12-02.md (all opened and read; values paraphrased, never copied)
 ("S31", "Bosch Motorsport PSS-10 pressure sensor datasheet (sensor supply 4.75-5.25 V)", "https://www.bosch-motorsport.com/media/catalog_content/downloads_catalog/pdf_catalog/data_sheet_69547659_pressure_sensor_fluid_pss-10.pdf", "2026-12-02"),
 ("S32", "Halderman, Automotive Technology ch. 25 (Pearson): sensors, ECT/IAT tables, TPS", "https://www.pearsoned.ca/highered/divisions/virtual_tours/halderman/data/Halderman_AutoTec_ch25.pdf", "2026-12-02"),
 ("S33", "ASE L1 Composite Vehicle Type 4 Reference Booklet (made-up teaching vehicle)", "https://ase.com/wp-content/uploads/L1_CV4.pdf", "2026-12-02"),
 ("S34", "Wikipedia, Idle (engine)", "https://en.wikipedia.org/wiki/Idle_(engine)", "2026-12-02"),
 ("S35", "Bosch Motorsport HDEV 6 high-pressure injection valve datasheet", "https://www.bosch-motorsport.com/media/catalog_content/downloads_catalog/pdf_catalog/datasheet_420215179_hp_injection_valve_hdev_6.pdf", "2026-12-02"),
 ("S36", "Halderman ASE task sheet A6-C-1, starter voltage drop and current draw", "https://jameshalderman.com/wp-content/uploads/2022/12/A6_Task_Sheet_Starter_Voltage_Drop_Current_Draw.pdf", "2026-12-02"),
 ("S37", "NXP/Philips AN98087, KMI15 wheel speed sensor application note", "https://www.nxp.com/docs/en/application-note/AN98087.pdf", "2026-12-02"),
 ("S38", "Infineon TLE4953 wheel speed sensor datasheet (Table 3-4 current levels)", "https://www.infineon.com/assets/row/public/documents/30/49/infineon-tle4953-datasheet-en.pdf", "2026-12-02"),
 ("S39", "Merit Automotive Electronics datasheet, part 15373508 coolant temperature sensor", "https://resources.ampheo.com/static/datasheets/merit-automotive-electronics-systems/15373508.pdf", "2026-12-02"),
 ("S40", "49 CFR 571.305 (FMVSS 305) electric-powered vehicles, electrolyte spillage and electrical shock protection", "https://www.ecfr.gov/current/title-49/subtitle-B/chapter-V/part-571/subpart-B/section-571.305", "2026-12-02"),
 ("S41", "Bendix WS-20 wheel speed sensor service data SD-13-4754 (commercial truck example)", "https://www.bendixvrc.com/itemDisplay.asp?documentID=4474", "2026-12-02"),
 ("S42", "Ford 2013 MY HEV/PHEV OBD System Operation Summary, pp. 29-31 (public OBD summary; paraphrased)", "http://www.fordservicecontent.com/ford_content/catalog/motorcraft/OBDSM1303_HEV.pdf", "2026-12-02"),
]
SRC_URL = {t[0]: t[2] for t in SOURCES}

# ---------------------------------------------------------------- configurations (spec section 1)
ENGINES = [
 dict(id="I4P", name="2.0 L inline-4, naturally aspirated, port injection", displacement_l=2.0, cylinders=4, banks=1, injection=["PFI"], air_metering=["MAF", "MAP"], thermostat_f=195, phase="v1"),
 dict(id="V6D", name="3.5 L V6, naturally aspirated, dual injection (PFI + GDI)", displacement_l=3.5, cylinders=6, banks=2, injection=["PFI", "GDI"], air_metering=["MAF", "MAP"], thermostat_f=195, phase="v1"),
 dict(id="V8G", name="5.0 L V8, naturally aspirated, gasoline direct injection", displacement_l=5.0, cylinders=8, banks=2, injection=["GDI"], air_metering=["MAF", "MAP"], thermostat_f=180, phase="v1"),
 dict(id="HEV", name="I4P engine + traction motor + HV pack", displacement_l=2.0, cylinders=4, banks=1, injection=["PFI"], air_metering=["MAF", "MAP"], thermostat_f=195, phase="future", note="stub; HV pack nominal (HV-4, design inside the sourced range), isolation (HV-5, FMVSS 305) and hybrid EVAP handling (EVAP-4) are in expected_values"),
 dict(id="EV4", name="Battery-electric, 400 V class", displacement_l=None, cylinders=0, banks=0, injection=[], air_metering=[], thermostat_f=None, phase="future", note="stub; no engine"),
 dict(id="EV8", name="Battery-electric, 800 V class", displacement_l=None, cylinders=0, banks=0, injection=[], air_metering=[], thermostat_f=None, phase="future", note="stub; no engine"),
]
DRIVES = [
 dict(id="FWD", name="Front-wheel drive", allowed_engines=["I4P", "V6D", "HEV", "EV4"], adds=[]),
 dict(id="RWD", name="Rear-wheel drive", allowed_engines=["V6D", "V8G", "EV4", "EV8"], adds=[]),
 dict(id="AWD", name="All-wheel drive (on-demand rear coupling)", allowed_engines=["I4P", "V6D", "V8G", "HEV", "EV4", "EV8"], adds=["AWDM", "AWD_CPL"]),
 dict(id="4WD", name="Four-wheel drive with transfer case (2H/4H/4L)", allowed_engines=["V6D", "V8G"], adds=["TCCM", "XFER"]),
]
TRANS = [
 dict(id="AT", name="Planetary automatic", allowed_engines=["I4P", "V6D", "V8G"], module="TCM", phase="v1"),
 dict(id="MT", name="6-speed manual", allowed_engines=["I4P", "V8G"], module=None, phase="v1", note="CPP and neutral switches wired to ECM"),
 dict(id="DCT", name="Dual-clutch", allowed_engines=["I4P"], module="TCM", phase="v1"),
 dict(id="CVT", name="Continuously variable", allowed_engines=["I4P"], module="TCM", phase="v1"),
 dict(id="eCVT", name="Power-split (hybrid)", allowed_engines=["HEV"], module="HPCM", phase="future"),
 dict(id="1SPD", name="Single reduction (EV)", allowed_engines=["EV4", "EV8"], module="VCU", phase="future"),
]
ICE = ["I4P", "V6D", "V8G", "HEV"]
ICE_V1 = ["I4P", "V6D", "V8G"]
XEV = ["HEV", "EV4", "EV8"]
BANK2 = ["V6D", "V8G"]
PFI = ["I4P", "V6D", "HEV"]
GDI = ["V6D", "V8G"]


def cyl_engines(n):
    return [e["id"] for e in ENGINES if e["cylinders"] >= n]


def config_list():
    out = []
    eng = {e["id"]: e for e in ENGINES}
    for e in ENGINES:
        for d in DRIVES:
            if e["id"] not in d["allowed_engines"]:
                continue
            for t in TRANS:
                if e["id"] not in t["allowed_engines"]:
                    continue
                phase = "v1" if (e["phase"] == "v1" and t["phase"] == "v1") else "future"
                out.append(dict(id=f"GDP-{e['id']}-{d['id']}-{t['id']}", engine=e["id"], drive=d["id"], trans=t["id"], phase=phase))
    return out

# ---------------------------------------------------------------- harness map (design choice)
# Harness segments and the inline connector that joins neighbours.
HARNESS_ZONE = {"ENG": 1, "FRT": 1, "IP": 2, "BODY": 3, "DOOR_L": 4, "DOOR_R": 4, "REAR": 5, "HV": 6}
HARNESS_LINKS = {("ENG", "FRT"): "C101", ("FRT", "IP"): "C202", ("IP", "BODY"): "C201",
                 ("BODY", "REAR"): "C501", ("IP", "DOOR_L"): "C401", ("IP", "DOOR_R"): "C402",
                 ("BODY", "HV"): "C601"}
INLINE_DESC = {"C101": "engine harness to front body harness (engine bay)",
               "C202": "front body harness to instrument-panel harness (bulkhead)",
               "C201": "instrument-panel harness to body/floor harness",
               "C501": "body/floor harness to rear harness",
               "C401": "instrument-panel harness to driver door harness",
               "C402": "instrument-panel harness to passenger door harness",
               "C601": "body harness to HV-zone 12 V harness (future trims)"}


def harness_path(a, b):
    """Shortest list of inline connectors between harness a and b (tree)."""
    adj = {}
    for (x, y), c in HARNESS_LINKS.items():
        adj.setdefault(x, []).append((y, c)); adj.setdefault(y, []).append((x, c))
    prev = {a: None}; q = [a]
    while q:
        n = q.pop(0)
        for m, c in adj.get(n, []):
            if m not in prev:
                prev[m] = (n, c); q.append(m)
    seq = []; n = b
    while prev[n] is not None:
        p, c = prev[n]; seq.append(c); n = p
    return list(reversed(seq))

# ---------------------------------------------------------------- registries
connectors = OrderedDict()   # id -> dict
COMP = {}
circuits = []
splices = OrderedDict()
grounds = OrderedDict()
fuses = OrderedDict()
relays = OrderedDict()
node_harness = {}            # splice/ground/fuse/relay id -> harness


def connector(cid, harness, kind, owner=None, desc=None, named_pins=None, cavities=None, hv=False):
    if cid in connectors:
        return connectors[cid]
    c = OrderedDict(id=cid, kind=kind, zone=HARNESS_ZONE[harness], harness=harness)
    if owner: c["owner"] = owner
    if desc: c["description"] = desc
    c["view"] = "mating face of the device, pins numbered left-to-right, top row first (design choice)" if kind == "device" else "mating face, cavity numbers moulded on both halves (design choice)"
    if hv: c["hv"] = True
    c["pins"] = OrderedDict()
    if named_pins:
        for p, role in named_pins.items():
            c["pins"][p] = {"circuits": [], "role": role}
    if cavities: c["cavities"] = cavities
    c["_next"] = 1
    connectors[cid] = c
    return c


for (a, b), cid in HARNESS_LINKS.items():
    _c = connector(cid, b, "inline", desc=INLINE_DESC[cid])
    _c["zone"] = int(cid[1]); _c["harness"] = f"{a}|{b}"; _c["joins"] = [a, b]
connectors["C601"]["phase"] = "future"


def splice(sid, harness, desc, pack=False):
    splices[sid] = OrderedDict(id=sid, zone=HARNESS_ZONE[harness], harness=harness, kind="splice_pack" if pack else "splice", description=desc)
    node_harness[sid] = harness


def ground(gid, harness, location):
    grounds[gid] = OrderedDict(id=gid, zone=int(gid[1]), harness=harness, location=location)
    node_harness[gid] = harness


def fuse(fid, box, rating, supply, desc):
    fuses[fid] = OrderedDict(id=fid, box=box, rating_a=rating, supply=supply, description=desc, feeds=[], note="rating is a design choice sized to load")
    node_harness[fid] = "FRT" if box == "PDC-U" else ("IP" if box == "PDC-I" else "FRT")


def relay(kid, name, box, desc):
    relays[kid] = OrderedDict(id=kid, name=name, box=box, description=desc, terminals={"30": "switched feed in", "87": "switched output", "85": "coil control (low side)", "86": "coil supply"})
    node_harness[kid] = "FRT" if box == "PDC-U" else "IP"
    connector(kid, node_harness[kid], "relay", owner=kid, desc=f"{name} relay socket (ISO mini-relay terminal numbers)",
              named_pins={"30": "switch in", "87": "switch out", "85": "coil -", "86": "coil +"})


def pin(conn_id, role, pin_id=None):
    c = connectors[conn_id]
    if pin_id is None:
        pin_id = str(c["_next"]); c["_next"] += 1
        while pin_id in c["pins"]:
            pin_id = str(c["_next"]); c["_next"] += 1
    c["pins"].setdefault(pin_id, {"circuits": [], "role": role})
    if role:
        c["pins"][pin_id]["role"] = role
    return ("pin", conn_id, pin_id)


def N(node_id):
    return ("node", node_id)


def _ref_harness(spec):
    if spec[0] == "pin":
        return f"{spec[1]}/{spec[2]}", connectors[spec[1]]["harness"]
    nid = spec[1]
    return nid, node_harness[nid]


def _mark(spec, cid):
    if spec[0] == "pin":
        p = connectors[spec[1]]["pins"][spec[2]]
        if cid in p["circuits"]:
            return
        if p["circuits"] and not p.get("shared"):
            raise SystemExit(f"pin clash {spec[1]}/{spec[2]}: {p['circuits']} vs {cid}")
        p["circuits"].append(cid)


def _branch_pif(br):
    """A branch that ends on an optional device inherits that device's presence rule."""
    ch = br["chain"] if isinstance(br, dict) else br
    for spec in ch:
        if spec[0] == "pin":
            owner = connectors[spec[1]].get("owner")
            o = COMP.get(owner) if owner else None
            if o and o.get("present_if"):
                return o["present_if"]
    return None


def wire(cid, function, color, gauge, feed_type, system, chain, present_if=None, branches=(), safety=None, phase=None):
    """chain: list of node specs. branches: extra chains whose first node is already in the circuit."""
    segs = []
    n = [0]

    def run(ch, pif=None):
        if isinstance(ch, dict):
            ch, pif = ch["chain"], ch.get("present_if")
        for spec in ch:
            _mark(spec, cid)
        for a, b in zip(ch, ch[1:]):
            ra, ha = _ref_harness(a); rb, hb = _ref_harness(b)
            hops = [ra]
            for ic in harness_path(ha, hb):
                p = pin(ic, f"pass-through {cid}")
                _mark(p, cid)
                hops.append(f"{ic}/{p[2]}")
            hops.append(rb)
            for x, y in zip(hops, hops[1:]):
                n[0] += 1
                sg = OrderedDict(seg=f"{cid}.{n[0]}", **{"from": x, "to": y})
                if pif: sg["present_if"] = pif
                segs.append(sg)
    run(chain)
    for br in branches:
        run(br, _branch_pif(br))
    c = OrderedDict(id=cid, system=system, function=function, color=f"{gauge} {color}", feed_type=feed_type, segments=segs)
    if present_if: c["present_if"] = present_if
    if safety: c["safety"] = safety
    if phase: c["phase"] = phase
    circuits.append(c)
    for spec in list(chain) + [s for br in branches for s in (br["chain"] if isinstance(br, dict) else br)]:
        if spec[0] == "node" and spec[1] in fuses and cid not in fuses[spec[1]]["feeds"]:
            fuses[spec[1]]["feeds"].append(cid)
    return c

# ---------------------------------------------------------------- power distribution, grounds, splices
for g, h, loc in [
    ("G100", "FRT", "battery negative cable to body, left front apron"),
    ("G101", "FRT", "engine block to body ground strap (body end)"),
    ("G102", "FRT", "transmission case to body ground strap (body end)"),
    ("G103", "ENG", "engine harness ground stud, cylinder head (ECM, coils, sensors)"),
    ("G104", "FRT", "front body ground, left radiator support (left lamps, fans)"),
    ("G105", "FRT", "front body ground, right radiator support (right lamps, horn)"),
    ("G106", "FRT", "ABS modulator ground, left frame rail"),
    ("G107", "FRT", "steering gear ground, front crossmember"),
    ("G201", "IP", "instrument-panel ground, left kick panel (BCM, GWM, DLC)"),
    ("G202", "IP", "instrument-panel ground, centre stack (IPC, HVAC, ACM)"),
    ("G301", "BODY", "floor ground under centre console (RCM)"),
    ("G302", "BODY", "floor ground, rear of tunnel (transfer case module)"),
    ("G401", "DOOR_L", "driver door ground"),
    ("G402", "DOOR_R", "passenger door ground"),
    ("G501", "REAR", "rear body ground, left rear quarter (fuel pump, tail lamps, AWD module)"),
    ("G601", "HV", "12 V ground for HV-zone modules (HV system itself is isolated from chassis)"),
]:
    ground(g, h, loc)
grounds["G601"]["phase"] = "future"

for s, h, d, pk in [
    ("S101", "ENG", "PFI injector IGN-RUN feed splice", False),
    ("S102", "ENG", "ignition coil IGN-RUN feed splice", False),
    ("S103", "ENG", "ignition coil ground splice", False),
    ("S104", "ENG", "O2 heater IGN-RUN feed splice", False),
    ("S105", "ENG", "EVAP purge/HP pump IGN-RUN feed splice", False),
    ("S110", "ENG", "5VREF-A splice (MAP, TP, FRP, FTP, APP1)", False),
    ("S111", "ENG", "SIG-RTN-A splice", False),
    ("S112", "ENG", "5VREF-B splice (CKP, CMP, APP2)", False),
    ("S113", "ENG", "SIG-RTN-B splice", False),
    ("S120", "FRT", "front park lamp feed splice", False),
    ("S501", "REAR", "tail lamp feed splice", False),
    ("S502", "REAR", "stop lamp feed splice", False),
    ("SP101", "FRT", "HS-CAN splice pack, engine bay", True),
    ("SP201", "IP", "HS-CAN splice pack, instrument panel", True),
    ("SP202", "IP", "MS-CAN splice pack, left IP (doors, BCM end)", True),
    ("SP203", "IP", "MS-CAN splice pack, centre IP (DLC, IPC, HVAC, ACM)", True),
    ("SP601", "HV", "HS2-CAN splice pack, HV zone", True),
]:
    splice(s, h, d, pk)
splices["SP601"]["phase"] = "future"

FUSES = [
 ("MF1", "PDC-U", 250, "BATT", "main battery feed to PDC-U"),
 ("MF2", "PDC-U", 175, "BATT", "generator output"),
 ("MF3", "PDC-U", 60, "BATT", "ABS pump motor"),
 ("MF4", "PDC-U", 80, "BATT", "electric power steering"),
 ("F01", "PDC-U", 40, "BATT", "cooling fan 1"),
 ("F02", "PDC-U", 40, "BATT", "cooling fan 2"),
 ("F03", "PDC-U", 30, "BATT", "start relay feed"),
 ("F04", "PDC-U", 25, "BATT", "ABS valves / EBCM"),
 ("F05", "PDC-U", 20, "BATT", "fuel pump relay feed"),
 ("F06", "PDC-U", 15, "BATT", "ECM keep-alive"),
 ("F07", "PDC-U", 15, "BATT", "horn"),
 ("F08", "PDC-U", 15, "BATT", "headlamp left"),
 ("F09", "PDC-U", 15, "BATT", "headlamp right"),
 ("F10", "PDC-U", 20, "IGN-RUN", "ignition coils"),
 ("F11", "PDC-U", 15, "IGN-RUN", "PFI injectors"),
 ("F12", "PDC-U", 15, "IGN-RUN", "O2 heaters"),
 ("F13", "PDC-U", 10, "IGN-RUN", "MAF, EVAP purge, HP pump"),
 ("F14", "PDC-U", 10, "IGN-RUN", "relay coils (K-FP, K-FAN, K-START)"),
 ("F15", "PDC-U", 15, "BATT", "TCM"),
 ("F16", "PDC-U", 10, "IGN-RUN", "ECM / TCM / EBCM / PSCM run feed"),
 ("F17", "PDC-U", 10, "BATT", "generator sense / battery current sensor"),
 ("F18", "PDC-U", 15, "IGN-RUN", "AWD coupling / transfer case"),
 ("F19", "PDC-U", 10, "BATT", "AWD / transfer case module"),
 ("F20", "PDC-U", 30, "BATT", "run relay feed (IGN-RUN bus)"),
 ("F50", "PDC-I", 25, "BATT", "BCM lamp outputs"),
 ("F51", "PDC-I", 10, "BATT", "BCM logic"),
 ("F52", "PDC-I", 10, "BATT", "GWM and DLC pin 16"),
 ("F53", "PDC-I", 10, "BATT", "IPC"),
 ("F54", "PDC-I", 10, "BATT", "HVAC module"),
 ("F55", "PDC-I", 15, "BATT", "audio/infotainment"),
 ("F56", "PDC-I", 25, "BATT", "driver door module"),
 ("F57", "PDC-I", 25, "BATT", "passenger door module"),
 ("F58", "PDC-I", 10, "IGN-RUN", "RCM"),
 ("F59", "PDC-I", 10, "IGN-RUN", "IPC / HVAC / ACM / GWM run feed"),
 ("F60", "PDC-I", 25, "BATT", "wiper motor"),
 ("F61", "PDC-I", 10, "BATT", "interior lamps"),
 ("F62", "PDC-I", 15, "BATT", "stop lamps (via brake pedal switch)"),
 ("F70", "PDC-I", 10, "BATT", "HV-zone 12 V modules (future)"),
]
for f in FUSES:
    fuse(*f)
fuses["F70"]["phase"] = "future"

for kid, name, box, d in [
    ("K01", "K-START", "PDC-U", "starter solenoid relay, coil driven by ECM"),
    ("K02", "K-FP", "PDC-U", "fuel pump relay, coil driven by ECM"),
    ("K03", "K-FAN1", "PDC-U", "cooling fan 1 relay, coil driven by ECM"),
    ("K04", "K-FAN2", "PDC-U", "cooling fan 2 relay, coil driven by ECM"),
    ("K05", "K-ECM-PWR", "PDC-U", "ECM main power relay, coil driven by ECM"),
    ("K06", "K-HORN", "PDC-U", "horn relay, coil driven by BCM"),
    ("K07", "K-AC", "PDC-U", "A/C compressor clutch relay, coil driven by ECM"),
    ("K08", "K-RUN", "PDC-U", "IGN-RUN bus relay, coil driven by BCM (design choice addition to the spec's K01-K07)"),
]:
    relay(kid, name, box, d)

# ---------------------------------------------------------------- modules (spec section 3)
MODULES = [
 # id, name, buses, present_if, lost_comm_dtc, harness, system, ground, batt fuse, run fuse, phase, dtc_note
 ("ECM", "Engine Control Module", ["HS"], {"engine": ICE}, "U0100", "FRT", "FUE", "G103", "F06", "F16", "v1", None),
 ("TCM", "Transmission Control Module", ["HS"], {"trans": ["AT", "DCT", "CVT"]}, "U0101", "FRT", "DRV", "G102", "F15", "F16", "v1", None),
 ("EBCM", "Electronic Brake Control Module (ABS)", ["HS"], {}, "U0121", "FRT", "BRK", "G106", "F04", "F16", "v1", None),
 ("PSCM", "Power Steering Control Module", ["HS"], {}, "U0131", "FRT", "STE", "G107", "MF4", "F16", "v1", None),
 ("RCM", "Restraints Control Module", ["HS"], {}, "U0151", "BODY", "SRS", "G301", None, "F58", "v1", None),
 ("AWDM", "Four-Wheel Drive Clutch Control Module (AWD)", ["HS"], {"drive": ["AWD"]}, "U0114", "REAR", "DRV", "G501", "F19", "F18", "v1", None),
 ("TCCM", "Transfer Case Control Module", ["HS"], {"drive": ["4WD"]}, "U0102", "BODY", "DRV", "G302", "F19", "F18", "v1", None),
 ("GWM", "Serial Data Gateway Module", ["HS", "MS", "HS2"], {}, "U0146", "IP", "NET", "G201", "F52", "F59", "v1", None),
 ("BCM", "Body Control Module", ["MS"], {}, "U0140", "IP", "BDY", "G201", "F51", None, "v1", None),
 ("IPC", "Instrument Panel Cluster", ["MS"], {}, "U0155", "IP", "BDY", "G202", "F53", "F59", "v1", None),
 ("HVAC", "HVAC Control Module", ["MS"], {}, "U0164", "IP", "BDY", "G202", "F54", "F59", "v1", None),
 ("DDM", "Driver Door Module", ["MS"], {}, "U0199", "DOOR_L", "BDY", "G401", "F56", None, "v1", "spec had TBD; OBDex U0199 'Lost Communication With Door Control Module A' chosen in step 2"),
 ("PDM", "Passenger Door Module", ["MS"], {}, "U0200", "DOOR_R", "BDY", "G402", "F57", None, "v1", "spec had TBD; OBDex U0200 'Lost Communication With Door Control Module B' chosen in step 2"),
 ("ACM", "Audio/Infotainment Control Module", ["MS"], {}, "U0184", "IP", "BDY", "G202", "F55", "F59", "v1", "spec had TBD; OBDex U0184 'Lost Communication With Radio' is the closest generic title"),
 ("BECM", "Battery Energy Control Module", ["HS2"], {"engine": XEV}, "U0111", "HV", "HVS", "G601", "F70", None, "future", None),
 ("HPCM", "Hybrid/EV Powertrain Control Module", ["HS2", "HS"], {"engine": ["HEV"]}, "U0293", "HV", "HVS", "G601", "F70", None, "future", None),
 ("VCU", "Vehicle Control Unit (EV supervisor)", ["HS2", "HS"], {"engine": ["EV4", "EV8"]}, "U0293", "HV", "HVS", "G601", "F70", None, "future", "shares U0293 with HPCM (same supervisory role)"),
 ("PIM", "Power Inverter Module (motor control)", ["HS2"], {"engine": XEV}, "U0110", "HV", "HVS", "G601", "F70", None, "future", "spec had TBD; OBDex U0110 'Lost Communication With Drive Motor Control Module A' chosen in step 2"),
 ("DCDC", "DC/DC Converter Module", ["HS2"], {"engine": XEV}, "U0298", "HV", "HVS", "G601", "F70", None, "future", "spec had TBD; OBDex U0298 'Lost Communication With DC/DC Converter Control Module A' chosen in step 2"),
 ("OBCM", "On-Board Charger Module", ["HS2"], {"engine": ["EV4", "EV8"]}, "U019B", "HV", "HVS", "G601", "F70", None, "future", "spec had TBD; OBDex U019B 'Lost Communication With Battery Charger Control Module A' chosen in step 2"),
]
TERMINATES = {"ECM": ["HS"], "GWM": ["HS", "MS", "HS2"], "BCM": ["MS"], "BECM": ["HS2"]}

modules = []
pwr_counter = {}
for (mid, name, buses, pif, dtc, harn, sysid, gnd, bf, rf, phase, dnote) in MODULES:
    conn = f"{mid}-A"
    connector(conn, harn, "device", owner=mid, desc=f"{name} main connector")
    m = OrderedDict(id=mid, name=name, buses=buses, present_if=pif, phase=phase, lost_comm_dtc=dtc,
                    terminates=TERMINATES.get(mid, []), harness=harn, home_system=sysid, connectors=[conn])
    if dnote: m["dtc_note"] = dnote
    modules.append(m)
    # power and ground circuits (x9nn)
    k = pwr_counter.get(sysid, 900)
    fut = "future" if phase == "future" else None
    msafe = ["SRS"] if sysid == "SRS" else None
    if bf:
        k += 1
        wire(f"{sysid}{k}", f"{mid} battery feed (BATT)", "RD/" + ("WH" if mid != "PSCM" else "BK"), "2.0" if mid in ("PSCM",) else "0.75", "BATT", sysid,
             [N(bf), pin(conn, "BATT feed")], present_if=pif or None, phase=fut, safety=msafe)
    if rf:
        k += 1
        wire(f"{sysid}{k}", f"{mid} ignition run feed (IGN-RUN)", "PK/BU", "0.5", "IGN-RUN", sysid,
             [N(rf), pin(conn, "IGN-RUN feed")], present_if=pif or None, phase=fut, safety=msafe)
    k += 1
    wire(f"{sysid}{k}", f"{mid} ground", "BK", "2.0" if mid in ("PSCM", "EBCM") else "0.75", "GND", sysid,
         [pin(conn, "ground"), N(gnd)], present_if=pif or None, phase=fut, safety=msafe)
    pwr_counter[sysid] = k
MOD = {m["id"]: m for m in modules}
# extra ECM connectors (engine side)
connector("ECM-B", "ENG", "device", owner="ECM", desc="ECM engine-harness connector: injectors, coils, HP pump")
connector("ECM-C", "ENG", "device", owner="ECM", desc="ECM engine-harness connector: sensors, 5 V refs, throttle")
MOD["ECM"]["connectors"] += ["ECM-B", "ECM-C"]
MOD["ECM"]["harness"] = "FRT"

# ---------------------------------------------------------------- components
components = []


def comp(cid, name, ctype, system, harness=None, present_if=None, expected=None, pins=None, phase=None, safety=None, note=None, connector_id=None, named=None):
    c = OrderedDict(id=cid, name=name, type=ctype, system=system)
    if harness:
        conn = connector_id or cid
        connector(conn, harness, "device", owner=cid, desc=f"{name} connector", named_pins=named, hv=(system == "HVS" and ctype.startswith("hv")))
        c["connector"] = conn
    if present_if: c["present_if"] = present_if
    if phase: c["phase"] = phase
    if expected: c["expected"] = expected
    if safety: c["safety"] = safety
    if note: c["note"] = note
    components.append(c)
    COMP[cid] = c
    return c


def E(param, ref, **kw):
    d = OrderedDict(param=param, ref=ref); d.update(kw); return d

ECM_A, ECM_B, ECM_C = "ECM-A", "ECM-B", "ECM-C"


def shared(conn, *pins_):
    for p in pins_:
        connectors[conn]["pins"][p]["shared"] = True

# --- STR / CHG
comp("BAT", "12 V battery (flooded lead-acid; AGM optional)", "battery", "STR", "FRT", named={"POS": "positive post", "NEG": "negative post"},
     note="battery posts are shared terminals (several cables land on each)",
     expected=[E("rest_voltage_v", "BAT-1", between=["POS", "NEG"]), E("rest_voltage_soc_v", "BAT-2", between=["POS", "NEG"]),
               E("rest_voltage_agm_v", "BAT-3", between=["POS", "NEG"], note="AGM option only"),
               E("load_test_v", "BAT-4"), E("parasitic_draw_ma", "BAT-5"), E("charging_voltage_v", "CHG-1", between=["POS", "NEG"])])
shared("BAT", "POS", "NEG")
comp("ENGBLK", "Engine block ground point", "ground_point", "STR", "ENG", present_if={"engine": ICE}, named={"GND": "engine block / starter case"})
comp("STARTER", "Starter motor with solenoid", "starter", "STR", "ENG", present_if={"engine": ICE_V1}, named={"B": "battery stud", "S": "solenoid S terminal"},
     expected=[E("cranking_current_a", "STR-3")])
comp("IGNSW", "Ignition switch / start button assembly", "switch", "STR", "IP")
comp("PNP", "Park/neutral position switch", "switch", "STR", "ENG", present_if={"trans": ["AT", "DCT", "CVT"]})
comp("CPP", "Clutch pedal position switch", "switch", "STR", "IP", present_if={"trans": ["MT"]})
comp("NSW", "Neutral position switch (manual)", "switch", "DRV", "ENG", present_if={"trans": ["MT"]})
comp("GEN", "Generator (alternator) with ECM field control", "generator", "CHG", "ENG", present_if={"engine": ICE_V1}, named={"B": "output stud"},
     expected=[E("charging_voltage_v", "CHG-1")])
comp("BCS", "Battery current/temperature sensor", "sensor", "CHG", "FRT")

wire("STR001", "battery positive main cable to MF1 / PDC-U", "RD", "25", "BATT", "STR", [pin("BAT", "", "POS"), N("MF1")])
wire("STR002", "battery positive cable to starter stud", "RD", "25", "BATT", "STR", [pin("BAT", "", "POS"), pin("STARTER", "", "B")], present_if={"engine": ICE_V1})
wire("STR003", "start relay output to starter solenoid S", "VT/WH", "2.0", "IGN-START", "STR", [pin("K01", "", "87"), pin("STARTER", "", "S")], present_if={"engine": ICE_V1})
wire("STR004", "start relay coil control (ECM low side)", "VT/BK", "0.5", "driver_low_side", "STR", [pin(ECM_A, "K-START control"), pin("K01", "", "85")], present_if={"engine": ICE_V1})
wire("STR005", "start relay switch feed", "RD/VT", "2.0", "BATT", "STR", [N("F03"), pin("K01", "", "30")], present_if={"engine": ICE_V1})
wire("STR006", "ignition switch START request to BCM", "VT/YE", "0.35", "IGN-START", "STR", [pin("IGNSW", "START out"), pin("BCM-A", "START request in")])
wire("STR007", "park/neutral switch to ECM", "VT/GN", "0.35", "signal", "STR", [pin("PNP", "signal"), pin(ECM_C, "PNP in")], present_if={"trans": ["AT", "DCT", "CVT"]})
wire("STR008", "clutch pedal switch to ECM", "VT/BU", "0.35", "signal", "STR", [pin("CPP", "signal"), pin(ECM_A, "CPP in")], present_if={"trans": ["MT"]})
wire("STR009", "start relay coil supply", "PK/VT", "0.5", "IGN-RUN", "STR", [N("F14"), pin("K01", "", "86")], present_if={"engine": ICE_V1})
wire("STR010", "battery negative cable to body ground", "BK", "25", "GND", "STR", [pin("BAT", "", "NEG"), N("G100")])
wire("STR011", "engine block to body ground strap", "BK", "25", "GND", "STR", [pin("ENGBLK", "", "GND"), N("G101")], present_if={"engine": ICE})
wire("STR012", "ignition switch RUN sense to BCM", "PK/YE", "0.35", "signal", "STR", [pin("IGNSW", "RUN out"), pin("BCM-A", "RUN sense in")])
wire("STR013", "ignition switch ground", "BK/YE", "0.35", "GND", "STR", [pin("IGNSW", "ground"), N("G201")])
wire("STR014", "PNP switch supply (5 V pull-up return)", "BN/VT", "0.35", "SIG-RTN", "STR", [pin("PNP", "return"), pin(ECM_C, "PNP return")], present_if={"trans": ["AT", "DCT", "CVT"]})
wire("STR015", "CPP switch ground", "BK/VT", "0.35", "GND", "STR", [pin("CPP", "ground"), N("G201")], present_if={"trans": ["MT"]})
wire("STR016", "IGN-RUN bus relay feed", "RD/PK", "4.0", "BATT", "STR", [N("F20"), pin("K08", "", "30")])
wire("STR017", "IGN-RUN bus relay coil control (BCM)", "PK/BK", "0.5", "driver_low_side", "STR", [pin("BCM-A", "K-RUN control"), pin("K08", "", "85")])
wire("STR018", "IGN-RUN bus relay coil supply", "RD/YE", "0.5", "BATT", "STR", [N("F51"), pin("K08", "", "86")])

wire("CHG001", "generator output to MF2", "RD", "16", "BATT", "CHG", [pin("GEN", "", "B"), N("MF2")], present_if={"engine": ICE_V1})
wire("CHG002", "generator field control (ECM)", "GN/VT", "0.5", "signal", "CHG", [pin(ECM_A, "GEN field control"), pin("GEN", "field control L")], present_if={"engine": ICE_V1})
wire("CHG003", "battery current sensor data to ECM", "GN/YE", "0.35", "signal", "CHG", [pin("BCS", "data"), pin(ECM_A, "BCS data in")], present_if={"engine": ICE})
wire("CHG004", "battery current sensor feed", "RD/GN", "0.35", "BATT", "CHG", [N("F17"), pin("BCS", "feed")])
wire("CHG005", "battery current sensor ground (battery negative post)", "BK/GN", "0.35", "GND", "CHG", [pin("BCS", "ground"), N("G100")])

# --- 5 V references (AIR09x, design choice: sensor supplies grouped under AIR)
wire("AIR090", "5VREF-A (MAP, TP1/TP2, FRP, FTP, APP1)", "GY/RD", "0.35", "5VREF", "AIR", [pin(ECM_C, "5VREF-A out"), N("S110")], present_if={"engine": ICE})
wire("AIR091", "SIG-RTN-A", "BN/GY", "0.35", "SIG-RTN", "AIR", [pin(ECM_C, "SIG-RTN-A"), N("S111")], present_if={"engine": ICE})
wire("AIR092", "5VREF-B (CKP, CMP, APP2)", "GY/BU", "0.35", "5VREF", "AIR", [pin(ECM_C, "5VREF-B out"), N("S112")], present_if={"engine": ICE})
wire("AIR093", "SIG-RTN-B", "BN/BU", "0.35", "SIG-RTN", "AIR", [pin(ECM_C, "SIG-RTN-B"), N("S113")], present_if={"engine": ICE})

# --- IGN
comp("CKP", "Crankshaft position sensor (3-wire Hall)", "sensor", "IGN", "ENG", present_if={"engine": ICE})
wire("IGN120", "CKP signal", "YE/GN", "0.35", "signal", "IGN", [pin("CKP", "signal"), pin(ECM_C, "CKP in")], present_if={"engine": ICE},
     branches=[])
ref_b_br = [[N("S112"), pin("CKP", "5VREF-B")]]
rtn_b_br = [[N("S113"), pin("CKP", "SIG-RTN-B")]]
cmp_specs = [("CMP1", "Camshaft position sensor bank 1", ICE, "IGN121"), ("CMP2", "Camshaft position sensor bank 2", BANK2, "IGN122")]
for cid, nm, pif, circ in cmp_specs:
    comp(cid, nm + " (3-wire Hall)", "sensor", "IGN", "ENG", present_if={"engine": pif})
    wire(circ, f"{cid} signal", "YE/BU" if cid == "CMP1" else "YE/VT", "0.35", "signal", "IGN", [pin(cid, "signal"), pin(ECM_C, f"{cid} in")], present_if={"engine": pif})
    ref_b_br.append([N("S112"), pin(cid, "5VREF-B")])
    rtn_b_br.append([N("S113"), pin(cid, "SIG-RTN-B")])
for i, (ks, pif) in enumerate([("KS1", ICE), ("KS2", BANK2)]):
    comp(ks, f"Knock sensor {i+1}" + (" (bank 2)" if i else " (bank 1)"), "sensor", "IGN", "ENG", present_if={"engine": pif})
    wire(f"IGN13{2*i}", f"{ks} signal", "WH/GN" if i == 0 else "WH/VT", "0.35", "signal", "IGN", [pin(ks, "signal"), pin(ECM_C, f"{ks} in")], present_if={"engine": pif})
    wire(f"IGN13{2*i+1}", f"{ks} low reference", "BN/WH", "0.35", "SIG-RTN", "IGN", [pin(ks, "low ref"), pin(ECM_C, f"{ks} low")], present_if={"engine": pif})

coil_feed_br, coil_gnd_br = [], []
for n in range(1, 9):
    pif = {"engine": [e for e in cyl_engines(n) if e in ICE]}
    comp(f"COIL{n}", f"Ignition coil-on-plug, cylinder {n}", "coil_cop", "IGN", "ENG", present_if=pif,
         note="Two-terminal primary driven directly by the ECM (no integrated igniter), so primary ohms can be measured (design choice).",
         expected=[E("primary_resistance_ohm", "IGN-1", between=["1", "2"], condition="unplugged, room temp"),
                   E("secondary_resistance_ohm", "IGN-2", between=["1", "tower"], condition="removed from engine")])
    c = connectors[f"COIL{n}"]
    pin(f"COIL{n}", "IGN-RUN feed", "1"); pin(f"COIL{n}", "ECM driver (primary low side)", "2"); pin(f"COIL{n}", "ground (noise suppression / shield)", "3")
    wire(f"IGN1{n:02d}", f"coil {n} primary control (ECM)", ["GN", "GN/WH", "GN/YE", "GN/RD", "GN/BU", "GN/BK", "GN/GY", "GN/PK"][n-1], "0.5",
         "driver_low_side", "IGN", [pin(ECM_B, f"coil {n} driver"), ("pin", f"COIL{n}", "2")], present_if=pif)
    coil_feed_br.append([N("S102"), ("pin", f"COIL{n}", "1")])
    coil_gnd_br.append([("pin", f"COIL{n}", "3"), N("S103")])
wire("IGN100", "ignition coil IGN-RUN feed", "PK", "1.0", "IGN-RUN", "IGN", [N("F10"), N("S102")], present_if={"engine": ICE}, branches=coil_feed_br)
wire("IGN110", "ignition coil ground", "BK/GN", "1.0", "GND", "IGN", [N("S103"), N("G103")], present_if={"engine": ICE}, branches=coil_gnd_br)

# --- FUE
inj_feed_br = []
for n in range(1, 7):
    pif = {"engine": [e for e in cyl_engines(n) if e in PFI]}
    comp(f"INJ{n}", f"Port fuel injector, cylinder {n} (high-impedance)", "injector_pfi", "FUE", "ENG", present_if=pif,
         expected=[E("resistance_ohm", "FUE-1", between=["1", "2"], condition="unplugged")])
    pin(f"INJ{n}", "IGN-RUN feed", "1"); pin(f"INJ{n}", "ECM driver (low side)", "2")
    wire(f"FUE2{n:02d}", f"INJ{n} control", ["GN/WH", "BU/WH", "VT/WH", "YE/WH", "TN/WH", "GY/WH"][n-1], "0.5", "driver_low_side", "FUE",
         [pin(ECM_B, f"INJ{n} driver"), ("pin", f"INJ{n}", "2")], present_if=pif)
    inj_feed_br.append([N("S101"), ("pin", f"INJ{n}", "1")])
wire("FUE100", "PFI injector IGN-RUN feed", "PK/WH", "1.0", "IGN-RUN", "FUE", [N("F11"), N("S101")], present_if={"engine": PFI}, branches=inj_feed_br)
for n in range(1, 9):
    pif = {"engine": [e for e in cyl_engines(n) if e in GDI]}
    comp(f"DI{n}", f"Direct injector (GDI), cylinder {n}", "injector_gdi", "FUE", "ENG", present_if=pif,
         expected=[E("resistance_ohm", "FUE-7", between=["1", "2"], condition="unplugged")],
         note="GDI injectors are driven high side and low side by the ECM at boosted voltage; resistance value is TBD-source.")
    pin(f"DI{n}", "high side", "1"); pin(f"DI{n}", "low side", "2")
    wire(f"FUE3{n:02d}", f"DI{n} high-side drive", "RD/GN", "0.75", "driver_high_side", "FUE", [pin(ECM_B, f"DI{n} high"), ("pin", f"DI{n}", "1")], present_if=pif)
    wire(f"FUE3{10+n:02d}", f"DI{n} low-side drive", "BN/GN", "0.75", "driver_low_side", "FUE", [pin(ECM_B, f"DI{n} low"), ("pin", f"DI{n}", "2")], present_if=pif)
comp("HPP", "High-pressure fuel pump control solenoid", "actuator", "FUE", "ENG", present_if={"engine": GDI})
comp("FRP", "Fuel rail pressure sensor (GDI rail)", "sensor", "FUE", "ENG", present_if={"engine": GDI}, expected=[E("rail_pressure_bar", "FUE-4")])
wire("FUE401", "HP pump solenoid high side", "RD/BU", "0.75", "driver_high_side", "FUE", [pin(ECM_B, "HPP high"), pin("HPP", "high")], present_if={"engine": GDI})
wire("FUE402", "HP pump solenoid low side", "BN/BU", "0.75", "driver_low_side", "FUE", [pin(ECM_B, "HPP low"), pin("HPP", "low")], present_if={"engine": GDI})
wire("FUE410", "FRP signal", "YE/RD", "0.35", "signal", "FUE", [pin("FRP", "signal"), pin(ECM_C, "FRP in")], present_if={"engine": GDI})
ref_a_br = [[N("S110"), pin("FRP", "5VREF-A")]]
rtn_a_br = [[N("S111"), pin("FRP", "SIG-RTN-A")]]
comp("FP", "Fuel pump (in-tank module)", "pump", "FUE", "REAR", present_if={"engine": ICE})
comp("FLS", "Fuel level sender", "sensor", "FUE", "REAR", present_if={"engine": ICE})
comp("FUE-TP1", "PFI fuel rail pressure test port (Schrader)", "service_port", "FUE", present_if={"engine": PFI}, expected=[E("fuel_pressure_bar", "FUE-3")])
wire("FUE500", "fuel pump relay coil control (ECM)", "GY/GN", "0.5", "driver_low_side", "FUE", [pin(ECM_A, "K-FP control"), pin("K02", "", "85")], present_if={"engine": ICE})
wire("FUE501", "fuel pump relay output to pump", "GY/RD", "2.0", "BATT", "FUE", [pin("K02", "", "87"), pin("FP", "feed")], present_if={"engine": ICE})
wire("FUE502", "fuel pump ground", "BK", "2.0", "GND", "FUE", [pin("FP", "ground"), N("G501")], present_if={"engine": ICE})
wire("FUE503", "fuel level sender signal to IPC", "VT/GY", "0.35", "signal", "FUE", [pin("FLS", "signal"), pin("IPC-A", "fuel level in")], present_if={"engine": ICE})
wire("FUE504", "fuel level sender return", "BN/GN", "0.35", "SIG-RTN", "FUE", [pin("FLS", "return"), pin("IPC-A", "fuel level return")], present_if={"engine": ICE})
wire("FUE505", "fuel pump relay switch feed", "RD/GY", "2.0", "BATT", "FUE", [N("F05"), pin("K02", "", "30")], present_if={"engine": ICE})
wire("FUE506", "fuel pump relay coil supply", "PK/GY", "0.5", "IGN-RUN", "FUE", [N("F14"), pin("K02", "", "86")], present_if={"engine": ICE})

# --- AIR
comp("MAF", "Mass air flow sensor with integrated IAT", "sensor", "AIR", "ENG", present_if={"engine": ICE},
     expected=[E("maf_gps_hot_idle", "AIR-1"), E("iat_resistance_ohm", "THERM-1")])
comp("MAP", "Manifold absolute pressure sensor", "sensor", "AIR", "ENG", present_if={"engine": ICE},
     expected=[E("map_kpa_idle", "AIR-3"), E("map_kpa_koeo", "AIR-4")])
comp("ETB", "Electronic throttle body (motor + TP1/TP2)", "actuator", "AIR", "ENG", present_if={"engine": ICE}, expected=[E("tp_voltage_v", "TPS-1")])
comp("APP", "Accelerator pedal position sensor (2 tracks)", "sensor", "AIR", "IP", present_if={"engine": ICE}, expected=[E("app_voltage_v", "TPS-1")])
comp("INT-MAN", "Intake manifold (vacuum test port)", "service_port", "AIR", present_if={"engine": ICE}, expected=[E("vacuum_inhg_idle", "AIR-2")])
wire("AIR001", "MAF IGN-RUN feed", "PK/BU", "0.5", "IGN-RUN", "AIR", [N("F13"), N("S105")], present_if={"engine": ICE},
     branches=[[N("S105"), pin("MAF", "IGN-RUN feed")]])
wire("AIR002", "MAF signal (frequency)", "YE/BK", "0.35", "signal", "AIR", [pin("MAF", "signal"), pin(ECM_C, "MAF in")], present_if={"engine": ICE})
wire("AIR003", "MAF ground", "BK/BU", "0.5", "GND", "AIR", [pin("MAF", "ground"), N("G103")], present_if={"engine": ICE})
wire("AIR004", "IAT signal", "TN", "0.35", "signal", "AIR", [pin("MAF", "IAT signal"), pin(ECM_C, "IAT in")], present_if={"engine": ICE})
wire("AIR010", "MAP signal", "LG", "0.35", "signal", "AIR", [pin("MAP", "signal"), pin(ECM_C, "MAP in")], present_if={"engine": ICE})
wire("AIR020", "throttle motor +", "BU/RD", "0.75", "driver_h_bridge", "AIR", [pin(ECM_C, "ETB motor +"), pin("ETB", "motor +")], present_if={"engine": ICE})
wire("AIR021", "throttle motor -", "BU/BK", "0.75", "driver_h_bridge", "AIR", [pin(ECM_C, "ETB motor -"), pin("ETB", "motor -")], present_if={"engine": ICE})
wire("AIR022", "TP1 signal", "LG/BK", "0.35", "signal", "AIR", [pin("ETB", "TP1"), pin(ECM_C, "TP1 in")], present_if={"engine": ICE})
wire("AIR023", "TP2 signal", "LG/WH", "0.35", "signal", "AIR", [pin("ETB", "TP2"), pin(ECM_C, "TP2 in")], present_if={"engine": ICE})
wire("AIR030", "APP1 signal", "LG/RD", "0.35", "signal", "AIR", [pin("APP", "APP1"), pin(ECM_A, "APP1 in")], present_if={"engine": ICE})
wire("AIR031", "APP2 signal", "LG/BU", "0.35", "signal", "AIR", [pin("APP", "APP2"), pin(ECM_A, "APP2 in")], present_if={"engine": ICE})
ref_a_br += [[N("S110"), pin("MAP", "5VREF-A")], [N("S110"), pin("ETB", "5VREF-A")], [N("S110"), pin("APP", "5VREF-A (track 1)")]]
rtn_a_br += [[N("S111"), pin("MAP", "SIG-RTN-A")], [N("S111"), pin("ETB", "SIG-RTN-A")], [N("S111"), pin("APP", "SIG-RTN-A (track 1)")],
             [N("S111"), pin("MAF", "IAT return")]]
ref_b_br += [[N("S112"), pin("APP", "5VREF-B (track 2)")]]
rtn_b_br += [[N("S113"), pin("APP", "SIG-RTN-B (track 2)")]]

# --- EVP
comp("CANISTER", "Charcoal canister", "canister", "EVP", present_if={"engine": ICE})
comp("PURGE_V", "EVAP purge valve (normally closed)", "actuator", "EVP", "ENG", present_if={"engine": ICE})
comp("VENT_V", "EVAP vent valve (normally open)", "actuator", "EVP", "REAR", present_if={"engine": ICE})
comp("VENT_HOSE", "EVAP vent hose, canister to vent valve", "hose", "EVP", present_if={"engine": ICE})
comp("FTP", "Fuel tank pressure sensor", "sensor", "EVP", "REAR", present_if={"engine": ICE})
comp("FILLER", "Fuel filler neck and cap", "filler", "EVP", present_if={"engine": ICE})
comp("EVP-SP1", "EVAP service/smoke port on purge line (green cap, design choice)", "service_port", "EVP", present_if={"engine": ICE},
     expected=[E("smoke_test_pressure", "EVAP-3"), E("leak_detection_small_in", "EVAP-1"), E("leak_detection_very_small_in", "EVAP-2")])
comp("EVP-SP2", "Fuel filler neck smoke-test entry (cap off / capless adapter)", "service_port", "EVP", present_if={"engine": ICE},
     expected=[E("smoke_test_pressure", "EVAP-3")])
comp("HEV-EVAP", "Hybrid sealed-tank EVAP arrangement (stub)", "stub", "EVP", present_if={"engine": ["HEV"]}, phase="future", expected=[E("sealing_method", "EVAP-4")])
wire("EVP001", "purge valve IGN-RUN feed", "PK/GN", "0.5", "IGN-RUN", "EVP", [N("S105"), pin("PURGE_V", "IGN-RUN feed")], present_if={"engine": ICE})
wire("EVP002", "purge valve control (ECM)", "GN/BU", "0.5", "driver_low_side", "EVP", [pin(ECM_A, "purge control"), pin("PURGE_V", "control")], present_if={"engine": ICE})
wire("EVP003", "vent valve IGN-RUN feed", "PK/GN", "0.5", "IGN-RUN", "EVP", [N("F13"), pin("VENT_V", "IGN-RUN feed")], present_if={"engine": ICE})
wire("EVP004", "vent valve control (ECM)", "GN/GY", "0.5", "driver_low_side", "EVP", [pin(ECM_A, "vent control"), pin("VENT_V", "control")], present_if={"engine": ICE})
wire("EVP005", "FTP signal", "LG/GN", "0.35", "signal", "EVP", [pin("FTP", "signal"), pin(ECM_A, "FTP in")], present_if={"engine": ICE})
ref_a_br += [[N("S110"), pin("FTP", "5VREF-A")]]
rtn_a_br += [[N("S111"), pin("FTP", "SIG-RTN-A")]]
# HP pump feed from S105 (GDI)
# (HPP is driven high/low by ECM; no separate feed)

# now emit 5 V ref branch circuits (refs/returns already defined above with trunk; add branches as separate trunk-sharing circuits)
for c in circuits:
    if c["id"] in ("AIR090", "AIR091", "AIR092", "AIR093"):
        pass
_extra = {"AIR090": ref_a_br, "AIR091": rtn_a_br, "AIR092": ref_b_br, "AIR093": rtn_b_br}
for cid, brs in _extra.items():
    c = next(x for x in circuits if x["id"] == cid)
    k = len(c["segments"])
    for br in brs:
        for spec in br: _mark(spec, cid)
        for a, b in zip(br, br[1:]):
            ra, ha = _ref_harness(a); rb, hb = _ref_harness(b)
            hops = [ra]
            for ic in harness_path(ha, hb):
                p = pin(ic, f"pass-through {cid}"); _mark(p, cid); hops.append(f"{ic}/{p[2]}")
            hops.append(rb)
            bp = _branch_pif(br)
            for x, y in zip(hops, hops[1:]):
                k += 1
                sg = OrderedDict(seg=f"{cid}.{k}", **{"from": x, "to": y})
                if bp: sg["present_if"] = bp
                c["segments"].append(sg)

# --- EXH
o2 = [("O2-B1S1", "Upstream O2 sensor bank 1 (narrowband, heated)", ICE, "01"), ("O2-B1S2", "Downstream O2 sensor bank 1", ICE, "02"),
      ("O2-B2S1", "Upstream O2 sensor bank 2", BANK2, "03"), ("O2-B2S2", "Downstream O2 sensor bank 2", BANK2, "04")]
heat_br = []
for cid, nm, pif, k in o2:
    comp(cid, nm, "sensor", "EXH", "ENG", present_if={"engine": pif}, expected=[E("signal_v", "EXH-1")] if cid.endswith("S1") else None)
    heat_br.append([N("S104"), pin(cid, "heater feed")])
    wire(f"EXH{k}1", f"{cid} heater control (ECM)", "WH/BK", "0.5", "driver_low_side", "EXH", [pin(ECM_A if False else ECM_C, f"{cid} heater ctl"), pin(cid, "heater control")], present_if={"engine": pif})
    wire(f"EXH{k}2", f"{cid} signal", "GY/BK" if False else "BU/YE", "0.35", "signal", "EXH", [pin(cid, "signal"), pin(ECM_C, f"{cid} signal")], present_if={"engine": pif})
    wire(f"EXH{k}3", f"{cid} signal low", "BN/YE", "0.35", "SIG-RTN", "EXH", [pin(cid, "signal low"), pin(ECM_C, f"{cid} low")], present_if={"engine": pif})
wire("EXH000", "O2 heater IGN-RUN feed", "PK/BK", "1.0", "IGN-RUN", "EXH", [N("F12"), N("S104")], present_if={"engine": ICE}, branches=heat_br)
comp("TWC1", "Three-way catalyst bank 1", "catalyst", "EXH", present_if={"engine": ICE})
comp("TWC2", "Three-way catalyst bank 2", "catalyst", "EXH", present_if={"engine": BANK2})

# --- COL
comp("ECT", "Engine coolant temperature sensor (thermistor)", "sensor", "COL", "ENG", present_if={"engine": ICE}, expected=[E("resistance_ohm", "THERM-1", between=["1", "2"], condition="unplugged, cold engine at 20 C ambient (design)"), E("signal_v", "THERM-1")])
comp("TSTAT", "Wax thermostat", "thermostat", "COL", present_if={"engine": ICE},
     expected=[E("opening_temp_f", {"I4P": "COL-2", "V6D": "COL-2", "V8G": "COL-1", "HEV": "COL-2"})], note="195 F on I4P/V6D, 180 F on V8G (design choice, spec 9.4)")
comp("RADCAP", "Pressure cap / degas bottle cap", "cap", "COL", present_if={"engine": ICE}, expected=[E("cap_rating_psi", "COL-3"), E("boil_rise_f_per_psi", "COL-4")])
comp("WPUMP", "Water pump (belt driven)", "pump_mech", "COL", present_if={"engine": ICE})
comp("RAD", "Radiator", "heat_exchanger", "COL")
for i, (fan, k, f, g) in enumerate([("FAN1", "K03", "F01", "G104"), ("FAN2", "K04", "F02", "G104")]):
    comp(fan, f"Electric cooling fan {i+1}", "motor", "COL", "FRT")
    b = 10 * (i + 1)
    wire(f"COL0{b}", f"{k} coil control (ECM)", "BU/GN" if i == 0 else "BU/VT", "0.5", "driver_low_side", "COL", [pin(ECM_A, f"{k} control"), pin(k, "", "85")])
    wire(f"COL0{b+1}", f"{k} output to {fan}", "BU", "4.0", "BATT", "COL", [pin(k, "", "87"), pin(fan, "feed")])
    wire(f"COL0{b+2}", f"{fan} ground", "BK", "4.0", "GND", "COL", [pin(fan, "ground"), N(g)])
    wire(f"COL0{b+3}", f"{k} switch feed", "RD/BU", "4.0", "BATT", "COL", [N(f), pin(k, "", "30")])
    wire(f"COL0{b+4}", f"{k} coil supply", "PK/BU", "0.5", "IGN-RUN", "COL", [N("F14"), pin(k, "", "86")])
wire("COL001", "ECT signal", "YE", "0.35", "signal", "COL", [pin("ECT", "signal"), pin(ECM_C, "ECT in")], present_if={"engine": ICE})
wire("COL002", "ECT return", "BN", "0.35", "SIG-RTN", "COL", [pin("ECT", "return"), N("S111")], present_if={"engine": ICE})

# --- LGT (BCM outputs)
comp("BPP", "Brake pedal position switch", "switch", "BRK", "IP")

lamps = [("HL-L", "Headlamp left (low/high)", "FRT", "G104"), ("HL-R", "Headlamp right (low/high)", "FRT", "G105"),
         ("PL-LF", "Park/turn lamp left front", "FRT", "G104"), ("PL-RF", "Park/turn lamp right front", "FRT", "G105"),
         ("TL-L", "Tail/stop/turn lamp left rear", "REAR", "G501"), ("TL-R", "Tail/stop/turn lamp right rear", "REAR", "G501"),
         ("RVL", "Reverse lamp", "REAR", "G501"), ("DOME", "Interior dome lamp", "IP", "G202"), ("CHMSL", "Centre high-mount stop lamp", "REAR", "G501")]
for lid, nm, h, g in lamps:
    comp(lid, nm, "lamp", "LGT", h)
wire("LGT001", "left low beam (BCM)", "WH/RD", "1.0", "driver_high_side", "LGT", [pin("BCM-A", "LH low beam"), pin("HL-L", "low beam")])
wire("LGT002", "right low beam (BCM)", "WH/GN", "1.0", "driver_high_side", "LGT", [pin("BCM-A", "RH low beam"), pin("HL-R", "low beam")])
wire("LGT003", "left high beam (BCM)", "WH/VT", "1.0", "driver_high_side", "LGT", [pin("BCM-A", "LH high beam"), pin("HL-L", "high beam")])
wire("LGT004", "right high beam (BCM)", "WH/YE", "1.0", "driver_high_side", "LGT", [pin("BCM-A", "RH high beam"), pin("HL-R", "high beam")])
wire("LGT010", "park/tail lamp feed (BCM)", "GY/YE", "0.75", "driver_high_side", "LGT", [pin("BCM-A", "park lamps"), N("S120")],
     branches=[[N("S120"), pin("PL-LF", "park")], [N("S120"), pin("PL-RF", "park")], [N("S120"), N("S501")], [N("S501"), pin("TL-L", "tail")], [N("S501"), pin("TL-R", "tail")]])
wire("LGT020", "stop lamp feed (brake pedal switch output)", "GN/RD", "0.75", "BATT", "LGT", [pin("BPP", "stop lamp out"), N("S502")],
     branches=[[N("S502"), pin("TL-L", "stop")], [N("S502"), pin("TL-R", "stop")], [N("S502"), pin("CHMSL", "feed")]])
for k, (lid, side) in enumerate([("PL-LF", "left front"), ("PL-RF", "right front"), ("TL-L", "left rear"), ("TL-R", "right rear")]):
    wire(f"LGT03{k}", f"turn signal {side} (BCM)", ["GN/WH", "GN/YE", "GN/BU", "GN/VT"][k], "0.75", "driver_high_side", "LGT", [pin("BCM-A", f"turn {side}"), pin(lid, "turn")])
wire("LGT040", "reverse lamp feed", "VT/WH", "0.75", "driver_high_side", "LGT", [pin("BCM-A", "reverse lamp"), pin("RVL", "feed")])
wire("LGT050", "dome lamp control (BCM)", "WH/BN", "0.5", "driver_low_side", "LGT", [pin("BCM-A", "dome lamp"), pin("DOME", "control")])
wire("LGT051", "dome lamp feed", "RD/WH", "0.5", "BATT", "LGT", [N("F61"), pin("DOME", "feed")])
for lid, nm, h, g in lamps:
    if lid == "DOME":
        continue
    pass
lamp_gnds = {"HL-L": "G104", "HL-R": "G105", "PL-LF": "G104", "PL-RF": "G105", "TL-L": "G501", "TL-R": "G501", "RVL": "G501", "CHMSL": "G501"}
for i, (lid, g) in enumerate(lamp_gnds.items()):
    wire(f"LGT06{i}", f"{lid} ground", "BK", "1.0", "GND", "LGT", [pin(lid, "ground"), N(g)])
wire("LGT070", "BCM lamp-output supply", "RD/GY", "2.0", "BATT", "LGT", [N("F50"), pin("BCM-A", "lamp output supply")])
wire("LGT071", "brake pedal switch feed", "RD/GN", "0.75", "BATT", "LGT", [N("F62"), pin("BPP", "feed")])

# --- BDY
for cid, nm, h in [("HORN", "Horn", "FRT"), ("WIPER", "Front wiper motor (low/high/park)", "FRT"), ("LOCK-DR", "Driver door lock actuator", "DOOR_L"),
                   ("LOCK-PS", "Passenger door lock actuator", "DOOR_R"), ("WIN-DR", "Driver window motor", "DOOR_L"), ("WIN-PS", "Passenger window motor", "DOOR_R"),
                   ("IMMO", "Immobilizer / keyless antenna", "IP")]:
    comp(cid, nm, "actuator" if cid != "IMMO" else "antenna", "BDY", h)
wire("BDY001", "horn relay coil control (BCM)", "VT/RD", "0.5", "driver_low_side", "BDY", [pin("BCM-A", "K-HORN control"), pin("K06", "", "85")])
wire("BDY002", "horn relay output to horn", "VT/GN", "1.0", "BATT", "BDY", [pin("K06", "", "87"), pin("HORN", "feed")])
wire("BDY003", "horn ground", "BK", "1.0", "GND", "BDY", [pin("HORN", "ground"), N("G105")])
wire("BDY004", "horn relay switch feed", "RD/VT", "1.0", "BATT", "BDY", [N("F07"), pin("K06", "", "30")])
wire("BDY005", "horn relay coil supply", "RD/BN", "0.5", "BATT", "BDY", [N("F07"), pin("K06", "", "86")])
wire("BDY010", "wiper low speed (BCM)", "BU/WH", "1.5", "driver_high_side", "BDY", [pin("BCM-A", "wiper low"), pin("WIPER", "low")])
wire("BDY011", "wiper high speed (BCM)", "BU/YE", "1.5", "driver_high_side", "BDY", [pin("BCM-A", "wiper high"), pin("WIPER", "high")])
wire("BDY012", "wiper park switch to BCM", "BU/BN", "0.35", "signal", "BDY", [pin("WIPER", "park switch"), pin("BCM-A", "wiper park in")])
wire("BDY013", "wiper ground", "BK", "1.5", "GND", "BDY", [pin("WIPER", "ground"), N("G105")])
wire("BDY014", "wiper motor supply to BCM", "RD/BU", "2.0", "BATT", "BDY", [N("F60"), pin("BCM-A", "wiper supply")])
wire("BDY020", "driver lock motor lock (DDM)", "TN/BK", "1.0", "driver_h_bridge", "BDY", [pin("DDM-A", "lock"), pin("LOCK-DR", "lock")])
wire("BDY021", "driver lock motor unlock (DDM)", "TN/WH", "1.0", "driver_h_bridge", "BDY", [pin("DDM-A", "unlock"), pin("LOCK-DR", "unlock")])
wire("BDY022", "passenger lock motor lock (PDM)", "TN/BK", "1.0", "driver_h_bridge", "BDY", [pin("PDM-A", "lock"), pin("LOCK-PS", "lock")])
wire("BDY023", "passenger lock motor unlock (PDM)", "TN/WH", "1.0", "driver_h_bridge", "BDY", [pin("PDM-A", "unlock"), pin("LOCK-PS", "unlock")])
wire("BDY030", "driver window up (DDM)", "VT/YE", "2.0", "driver_h_bridge", "BDY", [pin("DDM-A", "window up"), pin("WIN-DR", "up")])
wire("BDY031", "driver window down (DDM)", "VT/BN", "2.0", "driver_h_bridge", "BDY", [pin("DDM-A", "window down"), pin("WIN-DR", "down")])
wire("BDY032", "passenger window up (PDM)", "VT/YE", "2.0", "driver_h_bridge", "BDY", [pin("PDM-A", "window up"), pin("WIN-PS", "up")])
wire("BDY033", "passenger window down (PDM)", "VT/BN", "2.0", "driver_h_bridge", "BDY", [pin("PDM-A", "window down"), pin("WIN-PS", "down")])
wire("BDY040", "immobilizer antenna data", "WH/VT", "0.35", "signal", "BDY", [pin("IMMO", "data"), pin("BCM-A", "IMMO data")])
wire("BDY041", "immobilizer antenna ground", "BK/WH", "0.35", "GND", "BDY", [pin("IMMO", "ground"), N("G201")])

# --- BRK
wire("BRK050", "brake pedal switch signal to EBCM", "GN/BK", "0.35", "signal", "BRK", [pin("BPP", "EBCM signal"), pin("EBCM-A", "BPP in")])
wire("BRK051", "brake pedal switch signal to ECM", "GN/BK", "0.35", "signal", "BRK", [pin("BPP", "ECM signal"), pin(ECM_A, "BPP in")], present_if={"engine": ICE})
wire("BRK052", "brake pedal switch signal to BCM", "GN/BK", "0.35", "signal", "BRK", [pin("BPP", "BCM signal"), pin("BCM-A", "BPP in")])
wire("BRK060", "ABS pump motor feed", "RD", "6.0", "BATT", "BRK", [N("MF3"), pin("EBCM-A", "pump motor feed")])
for k, (w, h) in enumerate([("WSS-LF", "FRT"), ("WSS-RF", "FRT"), ("WSS-LR", "REAR"), ("WSS-RR", "REAR")]):
    comp(w, f"Wheel speed sensor {w[-2:]}", "sensor", "BRK", h, expected=[E("output", "WSS-1")],
         note="passive (AC) or active (2-wire current) type not chosen until WSS-1 is sourced")
    wire(f"BRK0{k+1}1", f"{w} signal high", ["YE/RD", "YE/GN", "YE/BU", "YE/WH"][k], "0.5", "signal", "BRK", [pin(w, "signal +"), pin("EBCM-A", f"{w} +")])
    wire(f"BRK0{k+1}2", f"{w} signal low", ["BN/RD", "BN/GN", "BN/BU", "BN/WH"][k], "0.5", "SIG-RTN", "BRK", [pin(w, "signal -"), pin("EBCM-A", f"{w} -")])
comp("MODULATOR", "ABS hydraulic modulator (integral with EBCM)", "hydraulic", "BRK")
comp("BOOSTER", "Brake booster (vacuum on ICE, electric on HEV/EV)", "booster", "BRK")

# --- STE
comp("EPS", "Electric power steering gear (with PSCM)", "motor", "STE")
comp("SAS", "Steering angle sensor (reports on HS-CAN via PSCM)", "sensor", "STE")

# --- DRV
comp("TRANS", "Transmission (AT/MT/DCT/CVT per config)", "transmission", "DRV")
comp("AWD_CPL", "AWD rear coupling solenoid", "actuator", "DRV", "REAR", present_if={"drive": ["AWD"]})
comp("XFER", "Transfer case shift motor and mode switch", "actuator", "DRV", "BODY", present_if={"drive": ["4WD"]})
comp("XFER-SW", "4WD mode switch (2H/4H/4L)", "switch", "DRV", "IP", present_if={"drive": ["4WD"]})
wire("DRV010", "AWD coupling solenoid +", "OG/BU" if False else "BU/GN", "1.0", "driver_high_side", "DRV", [pin("AWDM-A", "coupling +"), pin("AWD_CPL", "+")], present_if={"drive": ["AWD"]})
wire("DRV011", "AWD coupling solenoid -", "BN/BK", "1.0", "driver_low_side", "DRV", [pin("AWDM-A", "coupling -"), pin("AWD_CPL", "-")], present_if={"drive": ["AWD"]})
wire("DRV020", "transfer case motor A", "BU/OG", "2.0", "driver_h_bridge", "DRV", [pin("TCCM-A", "motor A"), pin("XFER", "motor A")], present_if={"drive": ["4WD"]})
wire("DRV021", "transfer case motor B", "BU/BN", "2.0", "driver_h_bridge", "DRV", [pin("TCCM-A", "motor B"), pin("XFER", "motor B")], present_if={"drive": ["4WD"]})
wire("DRV022", "4WD mode switch signal", "LG/VT", "0.35", "signal", "DRV", [pin("XFER-SW", "signal"), pin("TCCM-A", "mode switch in")], present_if={"drive": ["4WD"]})
wire("DRV023", "4WD mode switch return", "BN/VT", "0.35", "SIG-RTN", "DRV", [pin("XFER-SW", "return"), pin("TCCM-A", "mode switch rtn")], present_if={"drive": ["4WD"]})
wire("DRV030", "neutral switch to ECM (manual)", "VT/GY", "0.35", "signal", "DRV", [pin("NSW", "signal"), pin(ECM_C, "neutral in")], present_if={"trans": ["MT"]})
wire("DRV031", "neutral switch ground", "BK/GY", "0.35", "GND", "DRV", [pin("NSW", "ground"), N("G103")], present_if={"trans": ["MT"]})

# --- SRS (safety flagged; never probe squib circuits)
SRS_SAFE = "SRS"
for cid, nm, h in [("AB-DR", "Driver frontal airbag module", "IP"), ("AB-PS", "Passenger frontal airbag module", "IP"),
                   ("CLKSPR", "Clock spring", "IP"), ("PT-DR", "Driver belt pretensioner", "BODY"), ("PT-PS", "Passenger belt pretensioner", "BODY"),
                   ("FIS-L", "Front impact sensor left", "FRT"), ("FIS-R", "Front impact sensor right", "FRT")]:
    comp(cid, nm, "srs_squib" if cid[:2] in ("AB", "PT") else ("srs_sensor" if cid.startswith("FIS") else "srs_clockspring"), "SRS", h, safety=[SRS_SAFE],
         note="never back-probe or ohm-test; disarm per procedure")
sq = [("SRS001", "SRS002", "AB-DR", "driver airbag"), ("SRS003", "SRS004", "AB-PS", "passenger airbag"),
      ("SRS005", "SRS006", "PT-DR", "driver pretensioner"), ("SRS007", "SRS008", "PT-PS", "passenger pretensioner")]
for hi, lo, dev, nm in sq:
    via = [pin("CLKSPR", f"{nm} {'high' if True else ''}")] if dev == "AB-DR" else []
    wire(hi, f"{nm} squib high", "VT/YE", "0.5", "srs_squib", "SRS", [pin("RCM-A", f"{nm} high")] + via + [pin(dev, "squib high")], safety=[SRS_SAFE])
    via2 = [pin("CLKSPR", f"{nm} low")] if dev == "AB-DR" else []
    wire(lo, f"{nm} squib low", "VT/BK", "0.5", "srs_squib", "SRS", [pin("RCM-A", f"{nm} low")] + via2 + [pin(dev, "squib low")], safety=[SRS_SAFE])
for k, (dev, a, b) in enumerate([("FIS-L", "SRS010", "SRS011"), ("FIS-R", "SRS012", "SRS013")]):
    wire(a, f"{dev} signal high", "VT/GN", "0.5", "signal", "SRS", [pin(dev, "+"), pin("RCM-A", f"{dev} +")], safety=[SRS_SAFE])
    wire(b, f"{dev} signal low", "VT/BU", "0.5", "SIG-RTN", "SRS", [pin(dev, "-"), pin("RCM-A", f"{dev} -")], safety=[SRS_SAFE])

# --- HVS stubs (future)
XPIF = {"engine": XEV}
for cid, nm, typ, exp in [
    ("HVBATT", "HV battery pack", "hv_pack", [E("pack_voltage_range_v", "HV-1"), E("pack_nominal_v", "HV-4"), E("isolation_resistance", "HV-5")]),
    ("HV-CONT", "HV main contactors (+/-) and precharge", "hv_contactor", None),
    ("MSD", "Manual service disconnect", "hv_disconnect", None),
    ("HV-MOTOR", "Traction motor", "hv_motor", None),
    ("HV-CPORT", "Charge port (EV)", "hv_charge_port", None),
    ("HV-ACCOMP", "HV electric A/C compressor", "hv_compressor", None),
    ("HV-HTR", "HV coolant heater", "hv_heater", None),
]:
    comp(cid, nm, typ, "HVS", "HV", present_if=XPIF if cid != "HV-CPORT" else {"engine": ["EV4", "EV8"]}, phase="future", safety=["HV"],
         expected=(exp or []) + [E("hv_threshold", "HV-2"), E("cable_colour", "HV-3")])
wire("HVS001", "HV DC+ pack to PIM", "OG", "50", "HV", "HVS", [pin("HVBATT", "HV+"), pin("PIM-A", "HV DC+")], present_if=XPIF, safety=["HV"], phase="future")
wire("HVS002", "HV DC- pack to PIM", "OG", "50", "HV", "HVS", [pin("HVBATT", "HV-"), pin("PIM-A", "HV DC-")], present_if=XPIF, safety=["HV"], phase="future")
wire("HVS010", "HV interlock loop (12 V signal)", "GY/VT", "0.5", "signal", "HVS", [pin("BECM-A", "HVIL out"), pin("MSD", "HVIL"), pin("PIM-A", "HVIL"), pin("BECM-A", "HVIL return")],
     present_if=XPIF, safety=["HV"], phase="future")
wire("HVS020", "HV-zone 12 V body link (C601 pass-through, BCM wake)", "WH/GN", "0.35", "signal", "HVS", [pin("BCM-A", "HV wake out"), pin("BECM-A", "wake in")], present_if=XPIF, phase="future")

# ---------------------------------------------------------------- CAN buses (spec section 4)
dlc = connector("DLC", "IP", "device", owner="DLC", desc="SAE J1962 16-pin data link connector (pin use per spec 9.5 NET-6)",
                named_pins={str(i): "maker-discretionary (unused)" for i in range(1, 17)}, cavities=16)
for p in ["2", "7", "10", "15"]:
    dlc["pins"][p]["role"] = "not used on this vehicle"
comp("DLC", "Data link connector (SAE J1962)", "dlc", "NET", expected=[E("pinout", "NET-6")])
COMP["DLC"]["connector"] = "DLC"
wire("NET010", "DLC pin 16 battery +", "RD/YE", "0.5", "BATT", "NET", [N("F52"), pin("DLC", "battery +", "16")])
wire("NET011", "DLC pin 4 chassis ground", "BK", "0.5", "GND", "NET", [pin("DLC", "chassis ground", "4"), N("G201")])
wire("NET012", "DLC pin 5 signal ground", "BK/WH", "0.5", "GND", "NET", [pin("DLC", "signal ground", "5"), N("G201")])

BUSES = [
 dict(id="HS", name="High-speed CAN", bitrate_kbps=500, ref="NET-1", role="powertrain, chassis, safety", dlc_pins=[6, 14], on_dlc=True,
      backbone=["ECM", "SP101", "SP201", "GWM"], stubs={"TCM": "SP101", "EBCM": "SP101", "PSCM": "SP101", "AWDM": "SP201", "TCCM": "SP201", "RCM": "SP201", "DLC": "SP201", "HPCM": "SP201", "VCU": "SP201"},
      wire={"H": "YE/BK", "L": "YE"}, circuits={"H": "NET001", "L": "NET002"}, phase="v1"),
 dict(id="MS", name="Medium-speed CAN", bitrate_kbps=125, ref="NET-1", role="body / comfort", dlc_pins=[3, 11], on_dlc=True,
      dlc_note="design choice: SAE J1962 leaves pins 3/11 to the maker",
      backbone=["GWM", "SP203", "SP202", "BCM"], stubs={"DLC": "SP203", "IPC": "SP203", "HVAC": "SP203", "ACM": "SP203", "DDM": "SP202", "PDM": "SP202"},
      wire={"H": "WH/BU", "L": "WH"}, circuits={"H": "NET003", "L": "NET004"}, phase="v1"),
 dict(id="HS2", name="High-speed CAN 2 (HV/EV domain)", bitrate_kbps=500, ref=None, bitrate_note="design choice", role="HV/EV domain", dlc_pins=[], on_dlc=False,
      backbone=["GWM", "SP601", "BECM"], stubs={"HPCM": "SP601", "VCU": "SP601", "PIM": "SP601", "DCDC": "SP601", "OBCM": "SP601"},
      wire={"H": "GN/BK", "L": "GN"}, circuits={"H": "NET005", "L": "NET006"}, present_if={"engine": XEV}, phase="future"),
]


def mod_conn(mid):
    return "DLC" if mid == "DLC" else f"{mid}-A"


buses = []
for b in BUSES:
    for side in ("H", "L"):
        cid = b["circuits"][side]
        dlcpin = None
        if b["on_dlc"]:
            dlcpin = str(b["dlc_pins"][0] if side == "H" else b["dlc_pins"][1])

        def node(x):
            if x in splices:
                return N(x)
            if x == "DLC":
                return pin("DLC", f"{b['id']}-CAN {side}", dlcpin)
            return pin(mod_conn(x), f"{b['id']}-CAN {side}")
        chain = [node(x) for x in b["backbone"]]
        brs = []
        for m, sp in b["stubs"].items():
            if m == "DLC" and not b["on_dlc"]:
                continue
            br = {"chain": [N(sp), node(m)]}
            if m in MOD and MOD[m]["present_if"]:
                br["present_if"] = MOD[m]["present_if"]
            brs.append(br)
        wire(cid, f"{b['name']} CAN-{side}", b["wire"][side], "0.35", "CAN", "NET", chain, branches=brs,
             present_if=b.get("present_if"), phase="future" if b["phase"] == "future" else None)
    term = [m["id"] for m in modules if b["id"] in m["terminates"]]
    bb = OrderedDict(id=b["id"], name=b["name"], bitrate_kbps=b["bitrate_kbps"], role=b["role"], physical_layer="ISO 11898-2 high-speed CAN, twisted pair, backbone + short stubs",
                     on_dlc=b["on_dlc"], dlc_pins=b["dlc_pins"], backbone=b["backbone"], stubs=b["stubs"],
                     terminators=[f"TR-{b['id']}-{i+1}" for i in range(len(term))], wire=b["wire"], circuits=b["circuits"], phase=b["phase"],
                     expected=[E("bitrate", b["ref"]) if b["ref"] else OrderedDict(param="bitrate", value=500, unit="kbit/s", note="design choice (HS2 rate)", design_choice=True),
                               E("terminator_ohm", "NET-2"), E("h_l_resistance_ohm", "NET-3"), E("bus_voltages", "NET-5")])
    if b.get("present_if"): bb["present_if"] = b["present_if"]
    if b.get("dlc_note"): bb["dlc_note"] = b["dlc_note"]
    buses.append(bb)

terminators = []
for b in buses:
    term = [m["id"] for m in modules if b["id"] in m["terminates"]]
    for i, mid in enumerate(term):
        terminators.append(OrderedDict(id=f"TR-{b['id']}-{i+1}", bus=b["id"], module=mid, ohm=120, ref="NET-2",
                                       location="inside module (design choice)", end="backbone start" if b["backbone"][0] == mid else "backbone end"))

gateway = OrderedDict(module="GWM", routes=[["HS", "MS"], ["HS", "HS2"], ["MS", "HS2"]], dlc_direct=["HS", "MS"],
                      note="HS2 is not on the DLC; a scan tool reaches HS2 modules only through the GWM (teaches gateway routing). "
                           "The GWM holds one terminator per bus, so unplugging it leaves each bus with one terminator (about 120 ohm at the DLC).")

# ---------------------------------------------------------------- PIDs and test points
pids = [
 dict(id="MAF_GPS", module="ECM", name="Mass air flow", unit="g/s", expected_ref="AIR-1"),
 dict(id="MAP_KPA", module="ECM", name="Manifold absolute pressure", unit="kPa", expected_ref="AIR-3"),
 dict(id="ECT_F", module="ECM", name="Engine coolant temperature", unit="degF", expected_ref={"I4P": "COL-2", "V6D": "COL-2", "V8G": "COL-1", "HEV": "COL-2"}),
 dict(id="IAT_F", module="ECM", name="Intake air temperature", unit="degF"),
 dict(id="RPM", module="ECM", name="Engine speed", unit="rpm", expected_ref="IDLE-1"),
 dict(id="STFT_B1", module="ECM", name="Short-term fuel trim bank 1", unit="%", expected_ref="FUE-5"),
 dict(id="LTFT_B1", module="ECM", name="Long-term fuel trim bank 1", unit="%", expected_ref="FUE-5"),
 dict(id="STFT_B2", module="ECM", name="Short-term fuel trim bank 2", unit="%", expected_ref="FUE-5", present_if={"engine": BANK2}),
 dict(id="LTFT_B2", module="ECM", name="Long-term fuel trim bank 2", unit="%", expected_ref="FUE-5", present_if={"engine": BANK2}),
 dict(id="O2_B1S1_V", module="ECM", name="O2 sensor bank 1 sensor 1", unit="V", expected_ref="EXH-1"),
 dict(id="O2_B2S1_V", module="ECM", name="O2 sensor bank 2 sensor 1", unit="V", expected_ref="EXH-1", present_if={"engine": BANK2}),
 dict(id="FRP_BAR", module="ECM", name="Fuel rail pressure (GDI)", unit="bar", expected_ref="FUE-4", present_if={"engine": GDI}),
 dict(id="FTP", module="ECM", name="Fuel tank pressure", unit="inH2O"),
 dict(id="ECM_BATT_V", module="ECM", name="Module supply voltage", unit="V", expected_ref="CHG-1"),
 dict(id="EVAP_PURGE_CMD", module="ECM", name="EVAP purge valve command (bidirectional)", unit="%"),
 dict(id="EVAP_VENT_CMD", module="ECM", name="EVAP vent valve command (bidirectional)", unit="open/closed"),
]
for p in pids:
    p.setdefault("present_if", {"engine": ICE})


def B(**kw):
    return OrderedDict(kw)

test_points = [
 B(id="TP-STR-01", location="battery posts", binds=[{"pin": "BAT/POS"}, {"pin": "BAT/NEG"}], tools=["dmm_v"], precondition="key_off_rested", expected_ref="BAT-1"),
 B(id="TP-STR-02", location="battery posts under load tester", binds=[{"pin": "BAT/POS"}, {"pin": "BAT/NEG"}], tools=["load_tester"], precondition="key_off, battery >= 70 F", expected_ref="BAT-4"),
 B(id="TP-STR-03", location="B+ post to starter stud (positive-side voltage drop)", binds=[{"pin": "BAT/POS"}, {"pin": "STARTER/B"}], tools=["dmm_v"], precondition="cranking", expected_ref="STR-1", present_if={"engine": ICE_V1}),
 B(id="TP-STR-04", location="battery negative post to engine block (ground-side voltage drop)", binds=[{"pin": "BAT/NEG"}, {"pin": "ENGBLK/GND"}], tools=["dmm_v"], precondition="cranking", expected_ref="STR-2", present_if={"engine": ICE_V1}),
 B(id="TP-STR-05", location="ammeter in series at battery negative post", binds=[{"pin": "BAT/NEG"}], tools=["dmm_a", "clamp_meter"], precondition="key_off_modules_asleep", expected_ref="BAT-5"),
 B(id="TP-CHG-01", location="battery posts, engine running", binds=[{"pin": "BAT/POS"}, {"pin": "BAT/NEG"}], tools=["dmm_v"], precondition="KOER", expected_ref="CHG-1", present_if={"engine": ICE_V1}),
 B(id="TP-NET-01", location="DLC pins 6 to 14 (HS-CAN H-L)", binds=[{"pin": "DLC/6"}, {"pin": "DLC/14"}], tools=["dmm_ohm", "scope"], precondition="battery_disconnected", expected_ref="NET-3"),
 B(id="TP-NET-02", location="DLC pins 3 to 11 (MS-CAN H-L)", binds=[{"pin": "DLC/3"}, {"pin": "DLC/11"}], tools=["dmm_ohm"], precondition="battery_disconnected", expected_ref="NET-3"),
 B(id="TP-NET-03", location="DLC pins 6 and 14 to pin 5 (HS-CAN bus voltages)", binds=[{"pin": "DLC/6"}, {"pin": "DLC/14"}, {"pin": "DLC/5"}], tools=["scope", "dmm_v"], precondition="KOEO", expected_ref="NET-5"),
 B(id="TP-NET-04", location="DLC pins 3 and 11 to pin 5 (MS-CAN bus voltages)", binds=[{"pin": "DLC/3"}, {"pin": "DLC/11"}, {"pin": "DLC/5"}], tools=["scope", "dmm_v"], precondition="KOEO", expected_ref="NET-5"),
 B(id="TP-IGN-02", location="COIL1 primary pins 1-2 (coil unplugged)", binds=[{"pin": "COIL1/1"}, {"pin": "COIL1/2"}], tools=["dmm_ohm", "scope"], precondition="key_off_unplugged", expected_ref="IGN-1", present_if={"engine": ICE}),
 B(id="TP-IGN-03", location="COIL1 secondary (pin 1 to plug tower, coil removed)", binds=[{"pin": "COIL1/1"}, {"component": "COIL1", "part": "tower"}], tools=["dmm_ohm"], precondition="coil_removed", expected_ref="IGN-2", present_if={"engine": ICE}),
 B(id="TP-FUE-01", location="PFI rail Schrader test port", binds=[{"component": "FUE-TP1"}], tools=["fuel_pressure_gauge"], precondition="KOER", expected_ref="FUE-3", present_if={"engine": PFI}),
 B(id="TP-FUE-02", location="GDI rail pressure PID", binds=[{"pid": "FRP_BAR"}], tools=["scan_tool"], precondition="KOER", expected_ref="FUE-4", present_if={"engine": GDI}),
 B(id="TP-FUE-05", location="INJ1 pins 1-2 (unplugged)", binds=[{"pin": "INJ1/1"}, {"pin": "INJ1/2"}], tools=["dmm_ohm"], precondition="key_off_unplugged", expected_ref="FUE-1", present_if={"engine": PFI}),
 B(id="TP-FUE-06", location="fuel trim PIDs (STFT + LTFT), idle and 2,500 rpm", binds=[{"pid": "STFT_B1"}, {"pid": "LTFT_B1"}, {"pid": "STFT_B2"}, {"pid": "LTFT_B2"}], tools=["scan_tool"], precondition="KOER_warm_closed_loop", expected_ref="FUE-5", present_if={"engine": ICE}),
 B(id="TP-FUE-07", location="DI1 pins 1-2 (unplugged)", binds=[{"pin": "DI1/1"}, {"pin": "DI1/2"}], tools=["dmm_ohm"], precondition="key_off_unplugged", expected_ref="FUE-7", present_if={"engine": GDI}),
 B(id="TP-AIR-01", location="MAF PID at hot idle", binds=[{"pid": "MAF_GPS"}], tools=["scan_tool"], precondition="KOER_warm_idle_accessories_off", expected_ref="AIR-1", present_if={"engine": ICE}),
 B(id="TP-AIR-02", location="intake manifold vacuum port", binds=[{"component": "INT-MAN"}], tools=["vacuum_gauge"], precondition="KOER_warm_idle", expected_ref="AIR-2", present_if={"engine": ICE}),
 B(id="TP-AIR-03", location="MAP PID at idle", binds=[{"pid": "MAP_KPA"}], tools=["scan_tool"], precondition="KOER_warm_idle", expected_ref="AIR-3", present_if={"engine": ICE}),
 B(id="TP-AIR-04", location="MAP PID key on, engine off", binds=[{"pid": "MAP_KPA"}], tools=["scan_tool"], precondition="KOEO", expected_ref="AIR-4", present_if={"engine": ICE}),
 B(id="TP-AIR-05", location="intake tract smoke test (introduced after the MAF)", binds=[{"component": "INT-MAN"}], tools=["smoke_machine"], precondition="key_off", expected_ref=None, qualitative="healthy: no smoke escapes the intake tract", present_if={"engine": ICE}),
 B(id="TP-EVP-01", location="EVAP service port EVP-SP1", binds=[{"component": "EVP-SP1"}], tools=["smoke_machine_evap"], precondition="key_off, vent valve commanded closed", expected_ref="EVAP-3", present_if={"engine": ICE}),
 B(id="TP-EVP-02", location="fuel filler neck EVP-SP2", binds=[{"component": "EVP-SP2"}], tools=["smoke_machine_evap"], precondition="key_off, cap off / capless adapter", expected_ref="EVAP-3", present_if={"engine": ICE}),
 B(id="TP-EVP-03", location="scan tool purge / vent bidirectional commands", binds=[{"pid": "EVAP_PURGE_CMD"}, {"pid": "EVAP_VENT_CMD"}], tools=["scan_tool"], precondition="KOEO", expected_ref=None, qualitative="healthy: valves respond to commands (audible click, FTP changes)", present_if={"engine": ICE}),
 B(id="TP-EXH-01", location="B1S1 O2 signal PID", binds=[{"pid": "O2_B1S1_V"}], tools=["scan_tool", "scope"], precondition="KOER_warm_closed_loop", expected_ref="EXH-1", present_if={"engine": ICE}),
 B(id="TP-EXH-02", location="B2S1 O2 signal PID", binds=[{"pid": "O2_B2S1_V"}], tools=["scan_tool", "scope"], precondition="KOER_warm_closed_loop", expected_ref="EXH-1", present_if={"engine": BANK2}),
 B(id="TP-COL-01", location="ECT PID after full warm-up", binds=[{"pid": "ECT_F"}], tools=["scan_tool", "ir_thermometer"], precondition="KOER_fully_warm", expected_ref={"I4P": "COL-2", "V6D": "COL-2", "V8G": "COL-1", "HEV": "COL-2"}, present_if={"engine": ICE}),
 B(id="TP-IGN-04", location="engine speed PID at warm idle", binds=[{"pid": "RPM"}], tools=["scan_tool"], precondition="KOER_warm_idle", expected_ref="IDLE-1", present_if={"engine": ICE}),
 B(id="TP-COL-02", location="pressure cap on cap tester", binds=[{"component": "RADCAP"}], tools=["cooling_pressure_tester"], precondition="engine_cold", expected_ref="COL-3", present_if={"engine": ICE}),
]

# ---------------------------------------------------------------- expected values (spec section 9)


def V(id, param, unit, sources, conditions=None, usable=True, **kw):
    d = OrderedDict(id=id, param=param, unit=unit)
    d.update(kw)
    if conditions: d["conditions"] = conditions
    d["typical"] = True
    d["sources"] = sources
    d["source_urls"] = [SRC_URL[x] for x in sources]
    d["usable"] = usable
    if not usable: d["status"] = "TBD-source"
    return d

expected_values = [
 V("BAT-1", "rest_voltage_flooded_full", "V", ["S1", "S2"], "rested, no load", nominal=12.6),
 V("BAT-2", "rest_voltage_flooded_soc", "V", ["S1", "S2"], "rested", points={"75%": 12.4, "50%": 12.2}),
 V("BAT-3", "rest_voltage_agm_full", "V", ["S5"], "rested", min=12.8),
 V("BAT-4", "load_test_min_voltage", "V", ["S6"], "15 s at half CCA, battery >= 70 F (21 C); lower limit when colder", min=9.6),
 V("BAT-5", "parasitic_draw_max", "mA", ["S7"], "key off, modules asleep; rule of thumb when no spec", max=50),
 V("CHG-1", "charging_voltage", "V", ["S1", "S4"], "engine running, conventional regulation; smart-charge systems may run outside this on purpose",
   healthy=[13.7, 14.7], borderline=[13.5, 14.7], band_note="healthy band = Fluke (S1); borderline = wider band from S4"),
 V("STR-1", "starter_positive_side_drop_max", "V", ["S8"], "cranking", max=0.3),
 V("STR-2", "starter_ground_side_drop_max", "V", ["S8"], "cranking", max=0.2),
 V("GEN-1", "max_voltage_drop_guide", "V", ["S9"], "circuit loaded", points={"connection": 0.0, "wire": 0.2, "switch": 0.3}),
 V("STR-3", "starter_current_draw", "A", ["S36"], "on-vehicle cranking draw, by cylinder count; cold weather and large displacement raise it",
   per_config={"I4P": {"max_allowed": [150, 185], "typical_below": 100}, "V6D": {"max_allowed": [160, 200], "typical_below": 125},
               "V8G": {"max_allowed": [185, 250], "typical_below": 150}, "HEV": {"max_allowed": [150, 185], "typical_below": 100}},
   bench_no_load=[60, 100], note="textbook guideline (Halderman A6-C-1): max allowable draw by engine size; bench no-load draw 60-100 A"),
 V("IGN-1", "coil_primary_resistance", "ohm", ["S14"], "coil unplugged, room temp", healthy=[0.4, 2.0], borderline=[0.2, 3.0], band_note="healthy = Delphi; borderline = HELLA cross-check (both S14)"),
 V("IGN-2", "coil_secondary_resistance", "ohm", ["S14"], "coil unplugged", healthy=[5000, 20000]),
 V("FUE-1", "injector_resistance_high_impedance", "ohm", ["S15"], "unplugged", healthy=[12, 16]),
 V("FUE-2", "injector_resistance_low_impedance", "ohm", ["S15"], "unplugged", healthy=[1, 4], note="not used by any v1 injector; do not apply to GDI"),
 V("FUE-3", "pfi_fuel_pressure", "bar", ["S16"], "engine running", healthy=[3, 7], alt_unit={"psi": [44, 102]}),
 V("FUE-4", "gdi_rail_pressure", "bar", ["S16", "S17"], "engine running, varies with load", healthy=[50, 250], max_system=350),
 V("FUE-5", "total_fuel_trim_healthy", "%", ["S3"], "closed loop, warm; STFT + LTFT", healthy=[-10, 10]),
 V("FUE-6", "lean_rich_code_threshold", "%", ["S18"], "maker-calibrated", nominal=25, note="about +/-25 %"),
 V("FUE-7", "gdi_injector_resistance", "ohm", ["S35"], "unplugged, ambient; solenoid GDI injector (piezo not covered)", healthy=[1.0, 2.0],
   example=1.83, drive={"boost_v": 65, "boost_peak_a": [12, 13], "hold_a": [2.6, 3.6]},
   note="solenoid GDI coil about 1-2 ohm (sensor-maker datasheet example 1.83 ohm); ECM opens it with a ~65 V boost then a 12 V hold. Do not apply the 12-16 ohm port-injector band (FUE-1)"),
 V("AIR-1", "maf_hot_idle", "g/s", ["S3"], "warm, idle, accessories off, naturally aspirated", rule="about 1 g/s per litre displacement",
   per_config={"I4P": {"nominal": 2.0, "healthy": [1.6, 2.4]}, "V6D": {"nominal": 3.5, "healthy": [2.8, 4.2]}, "V8G": {"nominal": 5.0, "healthy": [4.0, 6.0]}, "HEV": {"nominal": 2.0, "healthy": [1.6, 2.4]}},
   band_note="+/-20 % band around the rule of thumb is a design choice"),
 V("AIR-2", "manifold_vacuum_idle", "inHg", ["S21"], "sea level to 1,000 ft; about 1 inHg less per 1,000 ft", healthy=[18, 22]),
 V("AIR-3", "map_idle", "kPa_abs", ["S21"], "warm idle", healthy=[27, 40], derived_from=["AIR-2"], note="arithmetic: 101.3 kPa - (18..22 inHg x 3.386)"),
 V("AIR-4", "map_koeo", "kPa_abs", ["S22"], "key on, engine off", nominal=101, note="equals barometric pressure (about 101 kPa at sea level)"),
 V("SEN-1", "five_volt_reference", "V", ["S31", "S32", "S33"], "KOEO/KOER, at the sensor 5 V reference pin", nominal=5.0, healthy=[4.75, 5.25],
   note="ECM regulated 5 V sensor supply; 4.75-5.25 V is a sensor-maker supply tolerance (5 V +/-5 %). Outside the band is a fault"),
 V("SEN-2", "sensor_ground_drop_max", "V", ["S32"], "KOEO/KOER, sensor return to ground", max=0.6, note="general guide; some makers specify far less"),
 V("IDLE-1", "warm_idle_rpm", "rpm", ["S34", "S33"], "warm, no load, accessories off", healthy=[600, 1000],
   points={"composite_v6_no_load": [850, 900], "limp_in_fast_idle": [1400, 1500]},
   note="passenger-car warm idle is customarily 600-1000 rpm; the per-engine value in a scenario is a design pick inside this band"),
 V("TPS-1", "throttle_position_voltages", "V", ["S32", "S33"], "KOEO/KOER, 5 V reference; closed to wide open",
   points={"single_track_closed": 0.5, "single_track_wot": 4.5,
           "TP1_closed": 4.5, "TP1_wot": 0.5, "TP2_closed": 0.5, "TP2_wot": 4.5, "TP1_plus_TP2": 5.0,
           "APP1_released": 0.5, "APP1_floored": 3.5, "APP2_released": 1.5, "APP2_floored": 4.5},
   ranges={"TP1": [0.5, 4.5], "TP2": [0.5, 4.5], "APP1": [0.5, 3.5], "APP2": [1.5, 4.5]},
   idle_throttle_pct=[5, 10], wot_request_pedal_pct=80,
   fault_behaviour={"one_sensor_failed_throttle_limit_pct": 35, "both_failed_limp_throttle_pct": 15, "limp_idle_rpm": [1400, 1500]},
   note="single-track TPS about 0.5 V closed / 4.5 V WOT (Halderman); two-track ETC teaching values from the ASE composite vehicle: TP1 falls 4.5 to 0.5 V while TP2 rises 0.5 to 4.5 V (sum 5.0 V); APP2 = APP1 + 1.0 V"),
 V("THERM-1", "ect_iat_thermistor_curve", "ohm_vs_C", ["S39", "S32"], "NTC, about 2.8 kOhm at 25 C (GM-style); IAT uses the same curve in these teaching references",
   points_c={"-40": 100865, "-30": 52594, "-20": 28582, "-10": 16120, "0": 9399, "10": 5658, "20": 3511, "25": 2795, "30": 2240,
             "40": 1465, "50": 980, "60": 671, "70": 469, "80": 334, "90": 241.8, "100": 178.0, "110": 133.1, "120": 100.9, "130": 77.5},
   tolerance_pct=[2, 5],
   volts_5v_pullup_c={"-40": 4.95, "20": 3.89, "80": 1.25, "100": 0.75},
   healthy_at_20c=[3336, 3687], healthy_at_20c_note="3,511 ohm at 20 C (S39) +/-5 % (top of the S39 tolerance)",
   note="resistance table from a sensor-maker datasheet (S39); signal volts with the ECM 5 V pull-up from Halderman (S32). Real sensors vary (some ECTs are 10 kOhm at 25 C)"),
 V("EXH-1", "narrowband_o2_upstream", "V", ["S23"], "closed loop", healthy=[0.1, 0.9], crossing=0.45),
 V("EVAP-1", "obd_leak_detection_small", "in", ["S24"], "older federal rule", nominal=0.040),
 V("EVAP-2", "obd_leak_detection_very_small", "in", ["S24", "S25"], "MY2017+ federal; CARB earlier", nominal=0.020, example_dtc="P0456"),
 V("EVAP-3", "evap_smoke_test_pressure", "psi", ["S26"], "EVAP mode, inert gas (N2/CO2)", nominal=0.5, alt_unit={"inH2O": 13}),
 V("EVAP-4", "hybrid_evap_sealing", "text", ["S42"], "hybrid / plug-in hybrid fuel vapour handling",
   nominal="ordinary HEV: normal vented EVAP (engine runs often enough to purge); PHEV: sealed fuel tank with a normally closed tank isolation valve, a refuel-request button and a pump-based leak-check module with its own 0.020 in reference orifice",
   typical={"relief_psi": [-2.5, 5.5]}, typical_note="tank mechanical relief points are one maker's example; label as typical"),
 V("WSS-1", "wheel_speed_sensor_output", "V_ac_or_mA", ["S37", "S38", "S41"], "active 2-wire current sensor (Hall/MR) vs passive variable-reluctance",
   active_ma={"low": 7, "low_range": [5.9, 8.4], "high": 14, "high_range": [11.8, 16.8], "error_below": 3.9},
   active_note="7/14 mA current levels (NXP AN98087, Infineon TLE4953 Table 3-4); a DMM volts reading depends on the module's sense resistor",
   passive_example={"coil_ohm": [2000, 2500], "min_vac_at_5mph": 0.8, "note": "Bendix WS-20 truck sensor; passenger-car output varies with tooth count, air gap and load"},
   typical=True),
 V("COL-1", "thermostat_180F", "degF", ["S27"], "", start_open=180, full_open=200, alt_unit={"degC": [82, 93]}),
 V("COL-2", "thermostat_195F", "degF", ["S27"], "", start_open=195, full_open=215, alt_unit={"degC": [91, 102]}),
 V("COL-3", "pressure_cap_rating", "psi", ["S28"], "", healthy=[13, 16]),
 V("COL-4", "boiling_point_rise", "degF_per_psi", ["S29"], "", nominal=3),
 V("NET-1", "can_bit_rates", "kbit/s", ["S12", "S13"], "", points={"HS": 500, "MS": 125}),
 V("NET-2", "terminator_resistance", "ohm", ["S10"], "two per bus, one at each end of the backbone", nominal=120),
 V("NET-3", "h_l_resistance_healthy", "ohm", ["S10", "S12"], "battery disconnected, at DLC", nominal=60, healthy=[54, 67]),
 V("NET-4", "h_l_resistance_one_end_open", "ohm", ["S12"], "battery disconnected", nominal=120),
 V("NET-5", "can_bus_voltages", "V", ["S11"], "bus powered", points={"recessive_H": 2.5, "recessive_L": 2.5, "dominant_H": 3.5, "dominant_L": 1.5}),
 V("NET-6", "dlc_pinout", "pins", ["S30"], "", points={"4": "chassis GND", "5": "signal GND", "6": "CAN-H", "14": "CAN-L", "16": "battery +"}, maker_discretionary=[1, 3, 8, 9, 11, 12, 13]),
 V("NET-7", "h_l_resistance_shorted", "ohm", ["S12"], "CAN-H shorted to CAN-L", max=5),
 V("NET-8", "h_l_resistance_both_open", "ohm", ["S12"], "both sides open", nominal="OL"),
 V("NET-9", "h_l_resistance_three_terminators", "ohm", ["S10"], "a third 120 ohm terminator fitted", nominal=40, derived_from=["NET-2"], note="arithmetic: three 120 ohm in parallel"),
 V("HV-1", "xev_pack_voltage_range", "V_dc", ["S19"], "", healthy=[100, 400], max_system=800),
 V("HV-2", "high_voltage_threshold", "V", ["S19"], "", points={"dc_above": 60, "ac_rms_above": 30}),
 V("HV-3", "hv_cable_identification", "text", ["S20"], "", nominal="orange outer covering"),
 V("HV-4", "pack_nominal_by_trim", "V_dc", ["S19"], "design values for the Gidipea trims, chosen inside the sourced xEV range (typically 100-400 V DC, up to 800 V)",
   per_config={"HEV": {"nominal": 200}, "EV4": {"nominal": 400}, "EV8": {"nominal": 800}},
   design=True, note="the HEV/EV4/EV8 tier split is a teaching simplification (design), not a sourced split"),
 V("HV-5", "isolation_resistance_threshold", "ohm_per_V", ["S40", "S19"], "isolation resistance per volt of working voltage (FMVSS 305)",
   points={"dc_min": 100, "ac_min": 500, "ac_charge_inlet_min": 500}, meter_min_mohm=10,
   worked={"400V_dc_min_kohm": 40, "800V_dc_min_kohm": 80}, healthy_part_megohm_typical=550,
   note="AC sources may use 100 ohm/V if conductively connected to DC with physical-barrier protection. ISO 6469-3 values are not verified (paywalled); cite FMVSS 305 only. >550 MOhm on a healthy part is an ASE teaching value"),
]

# ---------------------------------------------------------------- faults and scenarios (spec section 8)
fault_types = OrderedDict([
 ("open", "circuit or winding open; reads OL across the break"),
 ("short_to_ground", "conductor touches ground"),
 ("short_to_power", "conductor touches a battery or IGN feed"),
 ("high_resistance", "added series resistance (ohm) causing voltage drop under load"),
 ("component_internal", "internal failure of a part; 'mode' names how"),
 ("mechanical", "non-electrical fault (vacuum leak, stuck thermostat, cracked hose)"),
 ("module_offline", "module unplugged, unpowered or dead"),
 ("missing_terminator", "a bus terminator absent"),
 ("extra_terminator", "a third terminator on a bus"),
 ("bus_short", "CAN-H shorted to CAN-L"),
])


def eff(tp, reading, basis, ref=None, sources=None, when=None, note=None, per_config=None):
    d = OrderedDict(tp=tp)
    if when: d["when"] = when
    if per_config: d["per_config"] = per_config
    else: d["reading"] = reading
    d["basis"] = basis
    if ref: d["ref"] = ref
    if sources: d["sources"] = sources
    if note: d["note"] = note
    return d

faults = [
 OrderedDict(id="F-AIR-VACLEAK-01", name="Unmetered air leak after the MAF", type="mechanical", mode="vacuum_leak",
   applies_to={"engine": ICE_V1}, target={"component": "INT-MAN"},
   dtcs=[{"code": "P0171", "set": "required"}, {"code": "P0174", "set": "required", "if": {"engine": BANK2}, "note": "common plenum leak leans both banks"}],
   symptoms_extra=["Rough idle that smooths out at higher rpm", "Possible hissing from the engine bay"],
   effects=[
     eff("TP-AIR-01", None, "sourced", ref="AIR-1", sources=["S3"], when="hot idle",
         per_config={"I4P": {"value": 1.4, "unit": "g/s", "note": "mirrors MOTOR's known-good vs leak comparison (S3)"},
                     "V6D": {"below_band": True, "unit": "g/s", "note": "generated: below the AIR-1 band"},
                     "V8G": {"below_band": True, "unit": "g/s", "note": "generated: below the AIR-1 band"}}),
     eff("TP-FUE-06", {"value": 28, "unit": "%"}, "generated", ref="FUE-6", when="hot idle, total trim", note="above FUE-5 (+10 %) and past the about +25 % code threshold (FUE-6), so P0171 sets"),
     eff("TP-FUE-06", {"value": 8, "unit": "%"}, "generated", ref="FUE-5", when="2,500 rpm, total trim", note="improves toward normal as the fixed leak becomes a smaller share of total airflow"),
     eff("TP-AIR-05", {"text": "smoke escapes at the leak point"}, "qualitative"),
   ],
   solution_path=["TP-AIR-01", "TP-FUE-06", "TP-AIR-05"], repair="Replace the cracked intake hose / leaking gasket at the smoke exit point; clear codes; confirm trims back within +/-10 %."),
 OrderedDict(id="F-NET-GWM-01", name="Serial Data Gateway Module unplugged or failed", type="module_offline",
   applies_to={}, target={"module": "GWM"}, params={"mode": ["unplugged", "internal_failure"]},
   dtcs=[{"code": "U0146", "set": "required"}, {"code": "U0100", "set": "possible", "note": "set by MS-CAN modules that lose ECM data through the gateway"},
         {"code": "U0140", "set": "possible", "note": "set by HS-CAN modules that lose BCM data through the gateway"},
         {"code": "U0155", "set": "possible"}, {"code": "U0121", "set": "possible"}],
   symptoms_extra=["Several warning lamps on at once", "Scan tool reaches HS and MS modules at the DLC, but nothing crosses between buses"],
   effects=[
     eff("TP-NET-01", {"value": 120, "unit": "ohm"}, "sourced", ref="NET-4", when="mode=unplugged", note="GWM holds one HS terminator; only the ECM terminator remains"),
     eff("TP-NET-02", {"value": 120, "unit": "ohm"}, "sourced", ref="NET-4", when="mode=unplugged", note="GWM holds one MS terminator; only the BCM terminator remains"),
     eff("TP-NET-01", {"value": 60, "unit": "ohm"}, "sourced", ref="NET-3", when="mode=internal_failure", note="terminator resistors still in circuit; the ohm test passes, so the learner must check power/ground and comms"),
   ],
   solution_path=["TP-NET-01", "TP-NET-02"], repair="Reconnect or replace the GWM (programming per maker); clear codes in all modules."),
 OrderedDict(id="F-COL-TSTAT-01", name="Thermostat stuck open", type="mechanical", mode="stuck_open",
   applies_to={"engine": ICE_V1}, target={"component": "TSTAT"},
   dtcs=[{"code": "P0128", "set": "required"}],
   symptoms_extra=["Temperature gauge reads low", "Heater output weak"],
   effects=[
     eff("TP-COL-01", None, "generated", ref={"I4P": "COL-2", "V6D": "COL-2", "V8G": "COL-1"}, when="after 20+ min of driving",
         per_config={"I4P": {"max": 175, "unit": "degF"}, "V6D": {"max": 175, "unit": "degF"}, "V8G": {"max": 160, "unit": "degF"}},
         note="generated: stays at least 20 F below the thermostat's start-to-open temperature"),
   ],
   solution_path=["TP-COL-01"], repair="Replace the thermostat (correct rating for the engine); bleed the cooling system."),
 OrderedDict(id="F-STR-BPLUS-HR-01", name="High resistance in the battery-to-starter cable", type="high_resistance",
   applies_to={"engine": ICE_V1}, target={"circuit": "STR002"}, params={"added_ohm": "design choice per scenario"},
   dtcs=[{"code": "P0562", "set": "possible", "note": "only if system voltage dips long enough for the ECM to log it"}],
   symptoms_extra=["Slow crank", "Click or hesitation when starting", "Battery tests good"],
   effects=[
     eff("TP-STR-01", {"value": 12.6, "unit": "V"}, "sourced", ref="BAT-1", note="battery itself is healthy"),
     eff("TP-STR-03", {"value": 1.2, "unit": "V"}, "generated", ref="STR-1", when="cranking", note="well above the about 0.3 V guideline"),
     eff("TP-STR-04", {"value": 0.1, "unit": "V"}, "generated", ref="STR-2", when="cranking", note="ground side is fine (below 0.2 V)"),
   ],
   solution_path=["TP-STR-01", "TP-STR-03", "TP-STR-04"], repair="Clean or replace the corroded terminal / damaged B+ cable; re-test the positive-side drop."),
 OrderedDict(id="F-EVP-VENTHOSE-01", name="EVAP vent hose cracked", type="mechanical", mode="hose_crack",
   applies_to={"engine": ICE_V1}, target={"component": "VENT_HOSE"}, params={"leak_size_in": [0.020, 0.040]},
   dtcs=[{"code": "P0456", "set": "required", "if_param": {"leak_size_in": 0.020}, "ref": "EVAP-2"},
         {"code": "P0442", "set": "required", "if_param": {"leak_size_in": 0.040}, "ref": "EVAP-1"}],
   symptoms_extra=["Check engine light only; drives normally", "Possible faint fuel smell near the rear"],
   effects=[
     eff("TP-EVP-01", {"text": "smoke exits at the vent hose crack"}, "sourced", ref="EVAP-3", note="test at EVAP-3 pressure with inert gas"),
     eff("TP-EVP-03", {"text": "purge and vent commands work normally"}, "qualitative"),
   ],
   solution_path=["TP-EVP-03", "TP-EVP-01"], repair="Replace the vent hose; clear codes; run the EVAP monitor."),
 OrderedDict(id="F-NET-HSSHORT-01", name="HS-CAN H shorted to L", type="bus_short",
   applies_to={}, target={"bus": "HS"},
   dtcs=[{"code": "U0001", "set": "possible"}, {"code": "U0073", "set": "possible"}, {"code": "U0100", "set": "possible"}, {"code": "U0121", "set": "possible"}],
   symptoms_extra=["No communication with any HS-CAN module", "No start possible (ECM silent)"],
   effects=[eff("TP-NET-01", {"max": 5, "unit": "ohm"}, "sourced", ref="NET-7")],
   solution_path=["TP-NET-01"], repair="Find the chafed twisted pair by unplugging splice packs SP101/SP201 to split the bus."),
 OrderedDict(id="F-NET-EXTRATERM-01", name="Third terminator on HS-CAN (wrong module fitted)", type="extra_terminator",
   applies_to={}, target={"bus": "HS"},
   dtcs=[{"code": "U0002", "set": "possible"}],
   symptoms_extra=["Intermittent communication faults after a module replacement"],
   effects=[eff("TP-NET-01", {"value": 40, "unit": "ohm"}, "sourced", ref="NET-9")],
   solution_path=["TP-NET-01"], repair="Fit the correct (non-terminating) module variant."),
 OrderedDict(id="F-FUE-INJ1-OPEN-01", name="Injector 1 winding open", type="component_internal", mode="open_winding",
   applies_to={"engine": ["I4P", "V6D"]}, target={"component": "INJ1"},
   dtcs=[{"code": "P0201", "set": "required"}, {"code": "P0301", "set": "possible"}],
   symptoms_extra=["Misfire, rough running"],
   effects=[eff("TP-FUE-05", {"text": "OL"}, "qualitative", ref="FUE-1", note="healthy would be 12-16 ohm")],
   solution_path=["TP-FUE-05"], repair="Replace injector 1."),
]

scenarios = [
 OrderedDict(id="SCN-001", example=1, config="GDP-I4P-FWD-CVT", faults=["F-AIR-VACLEAK-01"], dtcs=["P0171"],
             key_readings=["TP-AIR-01 about 1.4 g/s at hot idle (rule about 2 g/s)", "TP-FUE-06 total trim +28 % at idle, +8 % at 2,500 rpm"]),
 OrderedDict(id="SCN-002", example=2, config="GDP-V6D-AWD-AT", faults=["F-NET-GWM-01"], params={"mode": "unplugged"}, dtcs=["U0146", "U0100", "U0140"],
             key_readings=["TP-NET-01 about 120 ohm", "TP-NET-02 about 120 ohm"]),
 OrderedDict(id="SCN-003", example=3, config="GDP-V8G-RWD-AT", faults=["F-COL-TSTAT-01"], dtcs=["P0128"],
             key_readings=["TP-COL-01 tops out about 160 F on a 180 F thermostat", "heater weak"]),
 OrderedDict(id="SCN-004", example=4, config="GDP-I4P-FWD-MT", faults=["F-STR-BPLUS-HR-01"], dtcs=["P0562"], dtcs_note="P0562 possible, not guaranteed",
             key_readings=["TP-STR-01 12.6 V (battery fine)", "TP-STR-03 1.2 V while cranking (guide 0.3 V)"]),
 OrderedDict(id="SCN-005", example=5, config="GDP-V6D-FWD-AT", faults=["F-EVP-VENTHOSE-01"], params={"leak_size_in": 0.020}, dtcs=["P0456"],
             key_readings=["TP-EVP-01 smoke exits at the vent hose", "TP-EVP-03 purge/vent commands OK"]),
]

# ---------------------------------------------------------------- systems
SYSTEMS = [("STR", "Starting"), ("CHG", "Charging"), ("IGN", "Ignition (COP)"), ("FUE", "Fuel delivery & injection"), ("AIR", "Intake / air metering"),
           ("EVP", "EVAP"), ("EXH", "Exhaust / emissions"), ("COL", "Cooling"), ("LGT", "Lighting"), ("BDY", "Body / BCM"), ("NET", "Networks"),
           ("BRK", "Brakes / ABS"), ("STE", "Steering / suspension"), ("DRV", "Driveline"), ("SRS", "Restraints"), ("HVS", "High-voltage (HEV/EV)")]
systems = []
for sid, nm in SYSTEMS:
    s = OrderedDict(id=sid, name=nm, components=[c["id"] for c in components if c["system"] == sid],
                    modules=[m["id"] for m in modules if m["home_system"] == sid],
                    circuits=[c["id"] for c in circuits if c["system"] == sid])
    if sid in ("SRS", "HVS"): s["safety"] = [sid if sid == "SRS" else "HV"]
    if sid == "HVS": s["phase"] = "future"
    systems.append(s)

# ---------------------------------------------------------------- finalise connectors
SIZES = [2, 3, 4, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 56, 64, 80, 96, 104, 120, 140]
for c in connectors.values():
    c.pop("_next", None)
    nums = [int(p) for p in c["pins"] if p.isdigit()]
    if "cavities" not in c:
        if nums and len(nums) == len(c["pins"]):
            need = max(nums)
            c["cavities"] = next(s for s in SIZES if s >= need)
        else:
            c["cavities"] = len(c["pins"])
    c["pins"] = OrderedDict(sorted(c["pins"].items(), key=lambda kv: (0, int(kv[0])) if kv[0].isdigit() else (1, kv[0])))
    if c["id"] in ("HVBATT", "PIM-A") or c.get("hv"):
        c["hv"] = True

# inline connectors carry phase future when every pin is future
circ_by = {c["id"]: c for c in circuits}

safety = OrderedDict(
    SRS=["Never back-probe or ohm-test squib circuits (airbags, pretensioners, clock spring).",
         "Disarm the SRS per the maker's procedure (battery disconnected, wait time) before touching SRS parts.",
         "OBDex SRS safety notes ride along with every SRS code."],
    HV=["High voltage is more than 60 V DC or more than 30 V AC rms (ASE xEV standards, S19).",
        "All HV cable is orange (49 CFR 571.305a, S20).",
        "Before any HV measurement: PPE, service-disconnect removal, wait time, and absence-of-voltage verification.",
        "Learners never probe live HV in the simulator without the lock-out sequence."],
    general=[DISCLAIMER])

car = OrderedDict(
  meta=OrderedDict(name="Gidipea Reference Vehicle", version="0.1", spec="vehicle/gidipea-car.md", schema="vehicle/SCHEMA.md",
                   generator="vehicle/gen_car.py", generated="2026-12-02", disclaimer=DISCLAIMER,
                   dtc_source="data/obdex/gidipea-dtc-en.json",
                   notation="Gidipea notation (spec section 6). Pin numbers, colours, fuse ratings, routing and terminator placement are design choices, not facts about any real car."),
  sources=[OrderedDict(id=t[0], title=t[1], url=t[2], retrieved=(t[3] if len(t) > 3 else "2026-12-01")) for t in SOURCES],
  configs=OrderedDict(engines=ENGINES, drives=DRIVES, transmissions=TRANS,
                      rules=["A config is one engine + one drive + one transmission; id GDP-<engine>-<drive>-<trans>.",
                             "Drive and transmission each list allowed_engines; a config is valid only if both allow its engine.",
                             "MT has no TCM: CPP and neutral switches wire to the ECM.",
                             "AWD adds AWDM + AWD coupling; 4WD adds TCCM + transfer case and requires V6D or V8G.",
                             "Bank-dependent items (O2 B2, fuel trim B2, CMP2, KS2) and bank-2 DTCs exist only on 2-bank engines.",
                             "Configs whose engine or transmission phase is 'future' are stubs and never used by v1 scenarios."],
                      list=config_list()),
  systems=systems,
  modules=modules,
  buses=buses,
  terminators=terminators,
  gateway=gateway,
  connectors=list(connectors.values()),
  grounds=list(grounds.values()),
  splices=list(splices.values()),
  fuses=list(fuses.values()),
  relays=list(relays.values()),
  circuits=circuits,
  components=components,
  pids=pids,
  test_points=test_points,
  expected_values=expected_values,
  fault_types=fault_types,
  faults=faults,
  scenarios=scenarios,
  safety=safety,
)

with open(OUT, "w") as f:
    json.dump(car, f, indent=1, ensure_ascii=False)
print("wrote", OUT, os.path.getsize(OUT), "bytes")
