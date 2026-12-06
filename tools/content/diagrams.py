"""tools/content/diagrams.py · CONTENT-02 (2026-12-06, Hark)
The animated diagrams for the six shop-floor lessons (GDP-SHOP-101..106). Each function returns one SVG string
in the house style (see svg.py). Reveal groups g(1), g(2) ... set the order the Watch player and reading view show them.
Diagrams are schematic and not to scale; they show where to look, never a specification.
Used by tools/content/build_shop_lessons.py.
"""
import math
from svg import (svg, g, rect, circle, ellipse, line, path, text, label, tag, arrow, box,
                 INK, PAPER, STEEL, GRAY, MANGO, DARK, WHITE)


def lines(x, y, items, size=12, lh=17, fill=INK, bullet=True, weight="normal"):
    out = []
    for i, s in enumerate(items):
        yy = y + i * lh
        if bullet and s.startswith("  "):
            out.append(text(x + 11, yy, s.strip(), size=size, fill=fill, weight=weight))
        elif bullet:
            out.append(rect(x, yy - 7, 5, 5, fill=MANGO, stroke="none", sw=0))
            out.append(text(x + 11, yy, s, size=size, fill=fill, weight=weight))
        else:
            out.append(text(x, yy, s, size=size, fill=fill, weight=weight))
    return "".join(out)


def head(x, y, s):
    return text(x, y, s, size=11, fill=GRAY, weight="bold")


# ------------------------------------------------------------------ tire helpers
def tread(x, y, w, ribs, worn_color=MANGO, base_h=14, max_h=30):
    """Tread cross-section: carcass band + 5 ribs whose heights are ribs[i] (0..max_h). Low ribs outlined mango."""
    n = len(ribs); gap = w * 0.06; rw = (w - gap * (n - 1)) / n
    by = y + max_h
    out = [rect(x - 6, by, w + 12, base_h, fill=DARK, stroke=INK, sw=1.2, rx=5)]
    for i, hgt in enumerate(ribs):
        rx = x + i * (rw + gap)
        low = hgt < max_h * 0.66
        out.append(rect(round(rx, 1), round(by - hgt, 1), round(rw, 1), hgt, fill=STEEL if not low else "#F2C6B2",
                        stroke=worn_color if low else INK, sw=2 if low else 1.2, rx=3 if i in (0, n - 1) else 1))
    # new-tread reference line
    out.append(line(x - 10, y, x + w + 10, y, stroke=GRAY, sw=1, dash="4 3"))
    return "".join(out)


def tire_side(cx, cy, r, scallop=0, flat=0):
    """Tire seen from the side (circle with wheel). scallop = number of cupped dips; flat = chord depth."""
    out = []
    if scallop:
        pts = []
        for k in range(0, 361, 4):
            a = math.radians(k)
            rr = r - (5 * (0.5 + 0.5 * math.cos(a * scallop)) if True else 0)
            pts.append(f"{cx + rr * math.cos(a):.1f},{cy + rr * math.sin(a):.1f}")
        out.append(f"<polygon points='{' '.join(pts)}' fill='{DARK}' stroke='{INK}' stroke-width='1.5'/>")
    elif flat:
        a = math.acos((r - flat) / r)
        x1 = cx - r * math.sin(a); x2 = cx + r * math.sin(a); yb = cy + r - flat
        out.append(path(f"M{x1:.1f},{yb:.1f} A{r},{r} 0 1 1 {x2:.1f},{yb:.1f} Z", fill=DARK, stroke=INK, sw=1.5))
    else:
        out.append(circle(cx, cy, r, fill=DARK, stroke=INK))
    out.append(circle(cx, cy, r * 0.62, fill=STEEL, stroke=INK, sw=1.2))
    out.append(circle(cx, cy, r * 0.16, fill=GRAY, stroke=INK, sw=1))
    for k in range(5):
        a = math.radians(k * 72 - 90)
        out.append(circle(cx + r * 0.36 * math.cos(a), cy + r * 0.36 * math.sin(a), 3, fill=INK, stroke="none", sw=0))
    return "".join(out)


# ================================================================== SHOP-101 tire wear
def t1_three_grooves():
    return svg(
        g(1, tread(70, 70, 320, [30, 30, 30, 30, 30]), label(230, 150, "Tread cross-section (schematic, not to scale)", anchor="middle", fill=GRAY, size=11)),
        g(2, arrow(122, 32, 122, 66), arrow(230, 32, 230, 66), arrow(338, 32, 338, 66)),
        g(3, tag(122, 26, "INNER", anchor="middle"), tag(230, 26, "CENTER", anchor="middle"), tag(338, 26, "OUTER", anchor="middle")),
        g(4, label(40, 186, "Same tire, three depth readings, every corner.", weight="bold"),
          lines(40, 210, ["Inner and outer: the grooves nearest each shoulder", "Write them per corner on Worksheet 04", "The difference between them is the pattern"], size=12)),
    )


def t2_edges_center():
    return svg(
        g(1, tag(30, 30, "BOTH EDGES WORN"), tread(30, 50, 180, [10, 24, 30, 24, 10])),
        g(2, head(30, 128, "CHECK"), lines(30, 148, ["Pressure vs door placard", "Slow leak: valve, bead, nail", "Load the vehicle carries"], size=11.5)),
        g(3, tag(250, 30, "CENTER WORN"), tread(250, 50, 180, [30, 22, 10, 22, 30])),
        g(4, head(250, 128, "CHECK"), lines(250, 148, ["Pressure vs door placard", "Who set it, and to what?", "Tire size vs placard"], size=11.5)),
        g(5, rect(30, 200, 400, 52, fill=WHITE, stroke=GRAY, sw=1, rx=4),
          text(44, 222, "Pressure is the first suspect, not the only one.", size=12, weight="bold"),
          text(44, 240, "Measure it cold, correct it, and record what you found.", size=11.5, fill=GRAY)),
    )


def t3_camber():
    # tilted tire (front view) with camber angle
    cx, cy = 120, 140
    tire = f"<g transform='rotate(-8 {cx} 220)'>" + rect(cx - 34, 70, 68, 150, fill=DARK, stroke=INK, rx=16) + rect(cx - 24, 92, 48, 106, fill=STEEL, stroke=INK, sw=1.2, rx=6) + "</g>"
    worn = f"<g transform='rotate(-8 {cx} 220)'>" + rect(cx + 18, 196, 16, 24, fill=MANGO, stroke="none", sw=0, rx=4) + "</g>"
    return svg(
        g(1, line(30, 222, 220, 222, stroke=INK, sw=2), line(cx, 50, cx, 222, stroke=GRAY, sw=1.2, dash="5 4"), label(cx + 6, 46, "true vertical", fill=GRAY, size=11)),
        g(2, tire, label(36, 252, "Front view, wheel tilted (camber)", fill=GRAY, size=11)),
        g(3, path(f"M{cx},{120} A100,100 0 0 0 {cx - 14},{122}", stroke=MANGO, sw=2.5, draw=True), worn, tag(150, 214, "WORN SHOULDER")),
        g(4, head(250, 60, "ONE EDGE WORN: CHECK"), lines(250, 84, ["Camber out of spec (measure it)", "Ride height low: sagging spring", "Worn control-arm bushings", "Worn ball joint (play check)", "Bent strut, knuckle or arm"], size=12, lh=19)),
        g(5, text(250, 196, "Also ask about driving: hard cornering", size=11.5, fill=GRAY), text(250, 212, "can scrub the outer shoulders.", size=11.5, fill=GRAY),
          text(250, 236, "Verify: alignment reading vs OEM.", size=12, weight="bold")),
    )


def t4_feather():
    car = rect(40, 60, 150, 150, fill="none", stroke=GRAY, sw=1.2, dash="6 4", rx=18)
    lt = "<g transform='rotate(8 52 100)'>" + rect(38, 70, 26, 62, fill=DARK, stroke=INK, rx=5) + "</g>"
    rt = "<g transform='rotate(-8 178 100)'>" + rect(165, 70, 26, 62, fill=DARK, stroke=INK, rx=5) + "</g>"
    saw = "M262,150 " + " ".join(f"L{262 + i * 16 + 12},{132} L{262 + i * 16 + 16},{150}" for i in range(10))
    return svg(
        g(1, car, label(115, 50, "FRONT", anchor="middle", weight="bold", fill=GRAY), arrow(115, 46, 115, 22, stroke=GRAY, sw=1.5, draw=False), label(70, 232, "Top view: toe-in (exaggerated)", fill=GRAY, size=11)),
        g(2, lt, rt, line(51, 60, 64, 140, stroke=MANGO, sw=1.5, dash="4 3"), line(178, 60, 165, 140, stroke=MANGO, sw=1.5, dash="4 3")),
        g(3, rect(256, 150, 176, 16, fill=DARK, stroke=INK, sw=1.2, rx=3), path(saw + " L422,150 Z", fill=STEEL, stroke=INK, sw=1.2), label(256, 120, "Rib edges feathered (side view)", fill=GRAY, size=11)),
        g(4, arrow(270, 190, 420, 190, stroke=MANGO, both=True), text(345, 210, "Rub across: smooth one way,", size=11.5, anchor="middle"), text(345, 226, "sharp the other = toe", size=11.5, anchor="middle", weight="bold")),
        g(5, head(256, 40, "CHECK"), lines(256, 62, ["Toe reading vs OEM", "Tie rod ends, inner tie rods", "Bent steering arm or link"], size=12, lh=18)),
    )


def t5_cupping():
    return svg(
        g(1, tire_side(120, 135, 92, scallop=9), label(40, 252, "Side view: cupped / scalloped dips", fill=GRAY, size=11)),
        g(2, *[circle(120 + 92 * math.cos(math.radians(a)), 135 + 92 * math.sin(math.radians(a)), 7, fill="none", stroke=MANGO, sw=2.2) for a in (20, 60, 100, 140)]),
        g(3, head(250, 54, "CUPPING OFTEN POINTS TO"), lines(250, 78, ["Worn dampers (shocks / struts)", "Worn or loose joints, bushings", "Wheel bearing play", "Wheel / tire balance, runout"], size=12, lh=19)),
        g(4, text(250, 178, "Feel it: run a hand around the tread.", size=11.5, fill=GRAY), text(250, 194, "Hear it: a hum that tracks speed.", size=11.5, fill=GRAY)),
        g(5, text(250, 228, "New tires will cup again if the", size=12, weight="bold"), text(250, 244, "cause is not found and fixed.", size=12, weight="bold")),
    )


def t6_flat_diag():
    stripes = "".join(path(f"M{262 + i * 30},{70} L{292 + i * 30},{170}", stroke=MANGO, sw=6) for i in range(5))
    return svg(
        g(1, tire_side(110, 115, 70, flat=12), tag(52, 214, "FLAT SPOT")),
        g(2, lines(30, 238, ["Lock-up skid? sticking brake? ABS?"], size=11.5), text(41, 256, "Or it sat parked a long time.", size=11.5, fill=GRAY)),
        g(3, rect(256, 64, 170, 112, fill=DARK, stroke=INK, rx=6), stripes, tag(256, 200, "DIAGONAL WIPE")),
        g(4, lines(256, 224, ["Often rear tires, front-drive cars"], size=11.5), text(267, 242, "Check rear toe, bushings, rotation.", size=11.5, fill=GRAY)),
        g(5, label(256, 40, "Tread face, unrolled", fill=GRAY, size=11), label(30, 40, "Side view", fill=GRAY, size=11)),
    )


def t7_flow():
    bw, bh = 128, 50
    return svg(
        g(1, box(20, 40, bw, bh, "1 Pattern", "what you see"), arrow(150, 65, 166, 65, draw=False)),
        g(2, box(168, 40, bw, bh, "2 Measure", "3 grooves + PSI"), arrow(298, 65, 314, 65, draw=False)),
        g(3, box(316, 40, bw - 4, bh, "3 Suspects", "parts to check")),
        g(4, path("M378,92 L378,118 L84,118 L84,142", stroke=MANGO, sw=2.5, draw=True), box(20, 144, bw, bh, "4 Verify", "OEM spec / test", accent=True), arrow(150, 169, 166, 169, draw=False)),
        g(5, box(168, 144, bw, bh, "5 Fix the cause", "then the tires"), arrow(298, 169, 314, 169, draw=False), box(316, 144, bw - 4, bh, "6 Record", "WS 04 + WS 10")),
        g(6, text(230, 232, "A wear pattern is a clue. It does not prove a failed part.", size=12, anchor="middle", weight="bold"),
          text(230, 250, "Prove the cause with a measurement before you recommend.", size=11.5, anchor="middle", fill=GRAY)),
    )


# ================================================================== SHOP-102 brake pad wear
def caliper(cx, cy, inner=26, outer=26, tilt=0):
    """Floating caliper section: rotor (vertical), inner pad (left, piston side), outer pad (right)."""
    out = []
    out.append(rect(cx - 6, cy - 70, 12, 140, fill=GRAY, stroke=INK, sw=1.5, rx=2))  # rotor
    # pads (lining + backing)
    out.append(rect(cx - 8 - inner, cy - 44, inner, 88, fill="#F2C6B2" if inner < 18 else STEEL, stroke=MANGO if inner < 18 else INK, sw=2 if inner < 18 else 1.2, rx=2))
    out.append(rect(cx - 16 - inner, cy - 48, 8, 96, fill=DARK, stroke=INK, sw=1))
    out.append(rect(cx + 8, cy - 44, outer, 88, fill="#F2C6B2" if outer < 18 else STEEL, stroke=MANGO if outer < 18 else INK, sw=2 if outer < 18 else 1.2, rx=2))
    out.append(rect(cx + 8 + outer, cy - 48, 8, 96, fill=DARK, stroke=INK, sw=1))
    # piston + housing
    out.append(rect(cx - 60 - inner, cy - 30, 44, 60, fill=WHITE, stroke=INK, sw=1.5, rx=3))
    out.append(path(f"M{cx - 66 - inner},{cy - 56} L{cx - 66 - inner},{cy + 56} M{cx - 66 - inner},{cy - 56} L{cx + 24 + outer},{cy - 56} L{cx + 24 + outer},{cy + 56}", stroke=INK, sw=3))
    out.append(rect(cx - 40, cy - 78, 80, 10, fill=STEEL, stroke=INK, sw=1.2, rx=4))  # slide pin
    return "".join(out)


def b1_read_sets():
    return svg(
        g(1, caliper(130, 140), label(130, 236, "Floating caliper, top section (schematic)", anchor="middle", fill=GRAY, size=11)),
        g(2, tag(30, 46, "INNER"), label(30, 64, "piston side", fill=GRAY, size=11), tag(170, 46, "OUTER"), label(110, 82, "slide pin", fill=GRAY, size=10, anchor="middle")),
        g(3, arrow(118, 200, 118, 186, draw=False), text(118, 214, "measure", size=11, anchor="middle", fill=MANGO, weight="bold")),
        g(4, head(258, 54, "READ PADS AS A SET"), lines(258, 78, ["Inner vs outer, same caliper", "Left vs right, same axle", "Lining only, at the thinnest point", "Compare with the OEM minimum"], size=12, lh=19)),
        g(5, text(258, 180, "Record all four corners on", size=12), text(258, 196, "Worksheet 04 before you decide.", size=12, weight="bold")),
    )


def b2_inner():
    return svg(
        g(1, caliper(120, 140, inner=10, outer=28)),
        g(2, tag(24, 46, "INNER THIN"), label(150, 46, "outer good", fill=GRAY, size=11)),
        g(3, head(250, 54, "CHECK THIS (LIKELY CAUSES)"), lines(250, 78, ["Slide pins sticking or dry", "Pin boots torn, corrosion", "Piston slow to retract", "Pad binding in the bracket", "Hose not releasing (verify)"], size=12, lh=19)),
        g(4, text(250, 196, "On a floating caliper the piston pushes", size=11.5, fill=GRAY), text(250, 212, "the inner pad; if the housing can't slide,", size=11.5, fill=GRAY), text(250, 228, "the inner pad does most of the work.", size=11.5, fill=GRAY)),
    )


def b3_outer():
    return svg(
        g(1, caliper(120, 140, inner=28, outer=10)),
        g(2, tag(150, 46, "OUTER THIN"), label(24, 46, "inner good", fill=GRAY, size=11)),
        g(3, head(250, 54, "CHECK THIS (LIKELY CAUSES)"), lines(250, 78, ["Housing binding on its pins", "Outer pad seized in abutments", "Corroded or missing clips", "Fixed caliper: outer piston", "Bent bracket or housing"], size=12, lh=19)),
        g(4, text(250, 196, "Less common than inner wear, so look", size=11.5, fill=GRAY), text(250, 212, "for what holds the outer pad on the", size=11.5, fill=GRAY), text(250, 228, "rotor after the pedal is released.", size=11.5, fill=GRAY)),
    )


def b4_taper():
    pad_side = path("M40,120 L220,120 L220,150 L40,138 Z", fill="#F2C6B2", stroke=MANGO, sw=2)
    back = rect(36, 150, 188, 10, fill=DARK, stroke=INK, sw=1)
    return svg(
        g(1, back, pad_side, label(40, 186, "Pad seen edge-on: thick end vs thin end", fill=GRAY, size=11)),
        g(2, arrow(40, 100, 220, 100, stroke=GRAY, sw=1.5, draw=True), label(130, 92, "rotor rotation", anchor="middle", fill=GRAY, size=11), tag(38, 222, "THIN END"), tag(160, 222, "THICK END")),
        g(3, head(258, 54, "TAPER USUALLY POINTS TO"), lines(258, 78, ["Pad ears binding in abutments", "Worn pin bushings: caliper cocks", "Missing / wrong hardware", "Bracket or caliper bent"], size=12, lh=19)),
        g(4, text(258, 172, "Some designs allow a little taper.", size=12, weight="bold"), text(258, 190, "Check the OEM taper limit before", size=11.5, fill=GRAY), text(258, 206, "calling it a fault.", size=11.5, fill=GRAY)),
    )


def b5_side():
    def corner(x, y, thin):
        return rect(x, y, 34, 64, fill=DARK, stroke=INK, rx=6) + rect(x + 40, y + 10, 10 if thin else 18, 44, fill="#F2C6B2" if thin else STEEL, stroke=MANGO if thin else INK, sw=2 if thin else 1.2, rx=2)
    return svg(
        g(1, rect(40, 40, 170, 190, fill="none", stroke=GRAY, sw=1.2, dash="6 4", rx=18), label(125, 32, "FRONT", anchor="middle", fill=GRAY, weight="bold"), line(60, 82, 190, 82, stroke=GRAY, sw=2)),
        g(2, corner(22, 50, True), tag(18, 136, "LF THIN")),
        g(3, "<g transform='translate(250 0) scale(-1 1)'>" + corner(22, 50, False) + "</g>", label(178, 136, "RF good", fill=GRAY, size=11)),
        g(4, head(250, 54, "ONE SIDE WORN FASTER"), lines(250, 78, ["That side's caliper piston", "That side's slide pins", "Brake hose holding pressure", "Pull while braking? (road test)"], size=12, lh=19)),
        g(5, text(250, 176, "Compare rotor temperatures after a", size=11.5, fill=GRAY), text(250, 192, "safe test drive (Brakes lesson).", size=11.5, fill=GRAY),
          text(250, 220, "Front vs rear rates differ by design:", size=12, weight="bold"), text(250, 236, "compare with what is normal for it.", size=11.5, fill=GRAY)),
    )


def b6_lining():
    tiles = [("GLAZED", "shiny, hard face", "Heat or drag: why so hot?"), ("CONTAMINATED", "oil, grease, fluid", "Find the leak first"),
             ("CRACKED", "lining cracks", "Heat / age: replace"), ("LIFTING", "lining separating", "Replace, find heat source")]
    parts = []
    for i, (t, s, c) in enumerate(tiles):
        x = 22 + i * 108
        tile = rect(x, 50, 96, 70, fill=STEEL, stroke=INK, rx=8)
        if t == "GLAZED":
            tile += path(f"M{x + 14},{100} L{x + 40},{64} M{x + 30},{108} L{x + 60},{66}", stroke=WHITE, sw=4)
        elif t == "CONTAMINATED":
            tile += ellipse(x + 50, 86, 26, 16, fill=DARK, stroke="none", sw=0)
        elif t == "CRACKED":
            tile += path(f"M{x + 20},{60} L{x + 36},{84} L{x + 30},{110} M{x + 64},{56} L{x + 56},{82} L{x + 74},{112}", stroke=INK, sw=1.6)
        else:
            tile += path(f"M{x},{120} Q{x + 50},{104} {x + 96},{120}", fill=PAPER, stroke=MANGO, sw=2)
        parts.append(g(i + 1, tile, text(x + 48, 140, t, size=11, anchor="middle", weight="bold", mono=True), text(x + 48, 158, s, size=11, anchor="middle", fill=GRAY), text(x + 48, 182, c, size=10.5, anchor="middle")))
    parts.append(g(5, text(230, 226, "Contaminated pads are replaced as a set per OEM.", size=12, anchor="middle", weight="bold"),
                   text(230, 244, "Cleaning does not fix the leak that caused it.", size=11.5, anchor="middle", fill=GRAY)))
    return svg(*parts)


def b7_flow():
    bw, bh = 128, 50
    return svg(
        g(1, box(20, 40, bw, bh, "1 Measure all", "4 corners, in + out"), arrow(150, 65, 166, 65, draw=False)),
        g(2, box(168, 40, bw, bh, "2 Compare", "in/out, L/R, F/R"), arrow(298, 65, 314, 65, draw=False)),
        g(3, box(316, 40, bw - 4, bh, "3 Inspect", "slides, piston, hose")),
        g(4, path("M378,92 L378,118 L84,118 L84,142", stroke=MANGO, sw=2.5, draw=True), box(20, 144, bw, bh, "4 Rotor", "measure (DRV-102)"), arrow(150, 169, 166, 169, draw=False)),
        g(5, box(168, 144, bw, bh, "5 Verify cause", "OEM procedure", accent=True), arrow(298, 169, 314, 169, draw=False), box(316, 144, bw - 4, bh, "6 Record", "WS 04 + WS 10")),
        g(6, text(230, 232, "New pads on a sticking caliper wear the same way again.", size=12, anchor="middle", weight="bold"),
          text(230, 250, "Fix the cause you proved, then the parts it damaged.", size=11.5, anchor="middle", fill=GRAY)),
    )


# ================================================================== SHOP-103 wheel play
def wheel_face(cx, cy, r, hands=(), arrows_dir="v"):
    out = [circle(cx, cy, r, fill=DARK, stroke=INK), circle(cx, cy, r * 0.64, fill=STEEL, stroke=INK, sw=1.2), circle(cx, cy, r * 0.16, fill=GRAY, stroke=INK, sw=1)]
    for k, lab in ((0, "12"), (90, "3"), (180, "6"), (270, "9")):
        a = math.radians(k - 90)
        out.append(text(cx + (r + 30) * math.cos(a), cy + (r + 30) * math.sin(a) + 4, lab, size=12, anchor="middle", weight="bold", mono=True))
    return "".join(out)


def hand(x, y, rot=0):
    return f"<g transform='rotate({rot} {x} {y})'>" + ellipse(x, y, 16, 10, fill="#F2C6B2", stroke=MANGO, sw=2) + "</g>"


def w1_setup():
    body = path("M24,150 L50,112 L100,98 L190,98 L240,118 L276,124 L286,150 Z", fill=STEEL, stroke=INK, sw=1.5)
    return svg(
        g(1, line(14, 222, 300, 222, stroke=INK, sw=2), body),
        g(2, circle(80, 170, 30, fill=DARK, stroke=INK), circle(235, 170, 30, fill=DARK, stroke=INK), label(20, 248, "Tire off the ground: vehicle on stands or a lift", fill=GRAY, size=11)),
        g(3, path("M60,222 L70,200 L90,200 L100,222", fill=MANGO, stroke=INK, sw=1), path("M215,222 L225,200 L245,200 L255,222", fill=MANGO, stroke=INK, sw=1), tag(108, 214, "RATED STANDS")),
        g(4, head(312, 40, "BEFORE YOU ROCK IT"), lines(312, 64, ["Supported safely", "Know the layout", "Which joint", "  carries load?", "Unload it only if", "  the OEM says so"], size=11.5, lh=18)),
    )


def w2_12_6():
    cx, cy, r = 120, 135, 74
    return svg(
        g(1, wheel_face(cx, cy, r)),
        g(2, hand(cx, cy - r + 4, 0), hand(cx, cy + r - 4, 0)),
        g(3, arrow(cx + 34, cy - r - 14, cx + 34, cy - r + 14, both=True), arrow(cx + 34, cy + r - 14, cx + 34, cy + r + 14, both=True), label(cx + 44, cy - r + 4, "push / pull", fill=MANGO, size=11, weight="bold")),
        g(4, head(250, 54, "12 & 6 PLAY USUALLY POINTS TO"), lines(250, 78, ["Wheel bearing / hub", "Ball joints (upper / lower)", "Control-arm bushings", "Strut mount (look at it)"], size=12, lh=19)),
        g(5, text(250, 176, "Next: split bearing vs joint", size=12, weight="bold"), text(250, 194, "with the brake applied.", size=12, weight="bold"), text(250, 222, "Movement is a symptom, not a verdict.", size=11.5, fill=GRAY)),
    )


def w3_brake_split():
    return svg(
        g(1, box(150, 24, 160, 44, "Play at 12 & 6", None)),
        g(2, path("M230,68 L230,84 L110,84 L110,100", stroke=INK, sw=2, draw=True), path("M230,84 L350,84 L350,100", stroke=INK, sw=2, draw=True), text(230, 98, "helper holds the brake pedal", size=11, anchor="middle", fill=GRAY)),
        g(3, box(20, 104, 180, 50, "Play goes away", "brake locks hub to knuckle", accent=True), arrow(110, 156, 110, 176, draw=False),
          box(20, 178, 180, 50, "Bearing / hub likely", "verify per OEM")),
        g(4, box(260, 104, 180, 50, "Play stays", "movement is elsewhere"), arrow(350, 156, 350, 176, draw=False),
          box(260, 178, 180, 50, "Watch the joints", "ball joints, bushings")),
        g(5, text(230, 254, "Watch where the movement happens; feel each joint while a helper rocks.", size=11.5, anchor="middle", fill=GRAY)),
    )


def w4_3_9():
    cx, cy, r = 112, 135, 74
    return svg(
        g(1, wheel_face(cx, cy, r)),
        g(2, hand(cx - r + 4, cy, 90), hand(cx + r - 4, cy, 90)),
        g(3, arrow(cx - r - 14, cy + 34, cx - r + 14, cy + 34, both=True), arrow(cx + r - 14, cy + 34, cx + r + 14, cy + 34, both=True)),
        g(4, head(250, 54, "3 & 9 PLAY USUALLY POINTS TO"), lines(250, 78, ["Outer tie rod ends", "Inner tie rods (boot!)", "Rack / gear mounting", "Non-steer axle: toe links,", "  bushings, bearing (verify)"], size=12, lh=19)),
        g(5, text(250, 198, "Hold each joint while you rock:", size=12, weight="bold"), text(250, 216, "movement between stud and socket", size=11.5, fill=GRAY), text(250, 232, "is where the play lives.", size=11.5, fill=GRAY)),
    )


def w5_find_joint():
    return svg(
        g(1, path("M150,60 L190,60 L210,140 L190,220 L150,220 L170,140 Z", fill=STEEL, stroke=INK, sw=1.5), label(176, 248, "knuckle", anchor="middle", fill=GRAY, size=11)),
        g(2, line(40, 64, 150, 64, stroke=INK, sw=6), circle(150, 64, 9, fill=WHITE, stroke=INK), label(40, 54, "upper arm", fill=GRAY, size=11),
          line(40, 216, 150, 216, stroke=INK, sw=6), circle(150, 216, 9, fill=WHITE, stroke=INK), label(40, 238, "lower arm", fill=GRAY, size=11)),
        g(3, line(200, 150, 300, 150, stroke=INK, sw=5), circle(200, 150, 8, fill=WHITE, stroke=INK), label(240, 140, "tie rod", fill=GRAY, size=11)),
        g(4, circle(150, 64, 16, fill="none", stroke=MANGO, sw=2.2), circle(150, 216, 16, fill="none", stroke=MANGO, sw=2.2), circle(200, 150, 15, fill="none", stroke=MANGO, sw=2.2), tag(56, 150, "BALL JOINTS"), tag(214, 182, "TIE ROD END")),
        g(5, head(318, 54, "AT EACH JOINT"), lines(318, 76, ["Hand on the joint", "Stud vs socket move?", "Boot torn or wet?", "Dry-park check:", "  weight on wheels"], size=11.5, lh=18)),
    )


def w6_measure():
    return svg(
        g(1, circle(110, 120, 52, fill=WHITE, stroke=INK, sw=2), circle(110, 120, 44, fill="none", stroke=GRAY, sw=1), line(110, 120, 140, 92, stroke=MANGO, sw=3, cap="round"), circle(110, 120, 5, fill=INK, stroke="none", sw=0),
          rect(102, 172, 16, 40, fill=STEEL, stroke=INK, sw=1.2), label(60, 236, "Dial indicator on the arm,", fill=GRAY, size=11), label(60, 250, "plunger on the knuckle", fill=GRAY, size=11)),
        g(2, head(240, 54, "MEASURE, COMPARE, DECIDE"), lines(240, 78, ["Load or unload per OEM", "Read the movement", "Compare with OEM limit", "Some joints have designed play", "Wear-indicator joints: read loaded"], size=12, lh=19)),
        g(3, box(240, 184, 96, 40, "Within limit", None), box(344, 184, 100, 40, "Beyond limit", None, accent=True)),
        g(4, text(288, 242, "record it", size=11, anchor="middle", fill=GRAY), text(394, 242, "recommend + evidence", size=11, anchor="middle", fill=GRAY)),
    )


# ================================================================== SHOP-104 noise clues
def n1_matrix():
    rows = [("Over bumps", "links, bushings, ball joint, mount"), ("Turning, parked", "strut mount bearing, tie rod"), ("Turning, moving", "outer CV joint (clicks)"),
            ("Changes with speed", "wheel bearing, tire wear"), ("Braking", "pads, bracket, bushings"), ("Drive to reverse", "arm bushings, mounts")]
    parts = [g(1, rect(20, 28, 420, 26, fill=DARK, stroke="none", sw=0, rx=3), text(32, 46, "WHEN IT HAPPENS", size=11, fill=WHITE, weight="bold", mono=True), text(190, 46, "FIRST PLACES TO LOOK (VERIFY)", size=11, fill=WHITE, weight="bold", mono=True))]
    for i, (a, b) in enumerate(rows):
        y = 58 + i * 30
        parts.append(g(i + 2, rect(20, y, 420, 28, fill=WHITE if i % 2 == 0 else PAPER, stroke=STEEL, sw=1), rect(20, y, 4, 28, fill=MANGO, stroke="none", sw=0),
                       text(32, y + 18, a, size=12, weight="bold"), text(190, y + 18, b, size=12)))
    parts.append(g(8, text(230, 258, "The motion that makes the noise narrows the search.", size=11.5, anchor="middle", fill=GRAY)))
    return svg(*parts)


def strut_corner():
    out = [rect(90, 30, 60, 18, fill=STEEL, stroke=INK, rx=4)]  # mount
    out.append(path("M120,48 L120,60 " + " ".join(f"L{110 if i % 2 == 0 else 130},{66 + i * 8}" for i in range(10)) + " L120,150", stroke=INK, sw=2))  # spring
    out.append(rect(112, 100, 16, 70, fill=GRAY, stroke=INK, sw=1.2))  # damper body
    out.append(path("M128,170 L170,210", stroke=INK, sw=6))  # knuckle
    out.append(line(40, 214, 168, 214, stroke=INK, sw=6))  # lower arm
    out.append(circle(168, 214, 8, fill=WHITE, stroke=INK))  # ball joint
    out.append(circle(44, 214, 8, fill=WHITE, stroke=INK))  # bushing
    out.append(line(70, 150, 120, 120, stroke=DARK, sw=4))  # stabilizer link
    out.append(line(30, 150, 70, 150, stroke=DARK, sw=6))  # stabilizer bar
    return "".join(out)


def n2_bumps():
    return svg(
        g(1, strut_corner(), label(30, 252, "Front corner, strut type (schematic)", fill=GRAY, size=11)),
        g(2, circle(95, 135, 13, fill="none", stroke=MANGO, sw=2.2), tag(10, 122, "LINK")),
        g(3, circle(120, 39, 15, fill="none", stroke=MANGO, sw=2.2), tag(158, 44, "MOUNT"), circle(168, 214, 14, fill="none", stroke=MANGO, sw=2.2), circle(44, 214, 14, fill="none", stroke=MANGO, sw=2.2)),
        g(4, head(232, 54, "CLUNK OR KNOCK OVER BUMPS"), lines(232, 78, ["Stabilizer links / bushings", "Lower arm bushings", "Ball joint (play check)", "Strut mount, loose fasteners", "Not chassis? exhaust, shields"], size=12, lh=19)),
        g(5, text(232, 196, "Reproduce it parked: bounce the corner,", size=11.5, fill=GRAY), text(232, 212, "pry gently, watch each joint move.", size=11.5, fill=GRAY)),
    )


def n3_steer():
    return svg(
        g(1, circle(60, 60, 30, fill="none", stroke=INK, sw=5), line(60, 90, 120, 150, stroke=INK, sw=4), label(20, 112, "column", fill=GRAY, size=11)),
        g(2, line(120, 150, 150, 180, stroke=INK, sw=4, dash="6 3"), label(52, 176, "intermediate shaft", fill=GRAY, size=11)),
        g(3, rect(110, 184, 160, 22, fill=STEEL, stroke=INK, rx=6), line(40, 195, 110, 195, stroke=INK, sw=4), line(270, 195, 340, 195, stroke=INK, sw=4), label(170, 228, "rack", anchor="middle", fill=GRAY, size=11)),
        g(4, circle(40, 195, 12, fill="none", stroke=MANGO, sw=2.2), circle(340, 195, 12, fill="none", stroke=MANGO, sw=2.2), circle(150, 180, 12, fill="none", stroke=MANGO, sw=2.2), rect(140, 40, 50, 16, fill=STEEL, stroke=INK, rx=4), circle(165, 48, 15, fill="none", stroke=MANGO, sw=2.2), label(132, 30, "strut mount", fill=GRAY, size=11)),
        g(5, head(240, 54, "POP / GROAN, TURNING PARKED"), lines(240, 78, ["Strut mount bearing", "Dry ball joint / bushing", "Tie rod end, inner tie rod", "Intermediate shaft (knock)"], size=12, lh=19), text(240, 160, "Listen at each point while a", size=11.5, fill=GRAY), text(240, 176, "helper turns the wheel.", size=11.5, fill=GRAY)),
    )


def n4_cv():
    return svg(
        g(1, rect(20, 100, 70, 70, fill=STEEL, stroke=INK, rx=6), label(26, 190, "transaxle", fill=GRAY, size=11)),
        g(2, ellipse(110, 135, 20, 24, fill=WHITE, stroke=INK), line(130, 135, 320, 135, stroke=INK, sw=6), ellipse(340, 135, 22, 26, fill=WHITE, stroke=MANGO, sw=2.5), rect(362, 105, 30, 60, fill=DARK, stroke=INK, rx=4), label(368, 190, "hub", fill=GRAY, size=11)),
        g(3, tag(300, 82, "OUTER CV"), text(300, 214, "Clicks in tight turns", size=12, weight="bold"), text(300, 230, "under power", size=11.5, fill=GRAY)),
        g(4, tag(80, 82, "INNER CV"), text(110, 214, "Clunk or shudder", size=12, weight="bold", anchor="middle"), text(110, 230, "accelerating (verify)", size=11.5, fill=GRAY, anchor="middle")),
        g(5, text(230, 40, "Look first: a torn boot flings grease around", size=12, anchor="middle", weight="bold"), text(230, 58, "the wheel well. Grit in = joint wear.", size=11.5, anchor="middle", fill=GRAY)),
    )


def n5_bearing():
    car = rect(150, 70, 90, 150, fill="none", stroke=GRAY, sw=1.2, dash="6 4", rx=16)
    return svg(
        g(1, car, label(195, 60, "FRONT", anchor="middle", fill=GRAY, weight="bold"), rect(136, 86, 18, 36, fill=DARK, stroke=INK, rx=4), rect(236, 86, 18, 36, fill=DARK, stroke=INK, rx=4), rect(136, 170, 18, 36, fill=DARK, stroke=INK, rx=4), rect(236, 170, 18, 36, fill=DARK, stroke=INK, rx=4)),
        g(2, path("M195,40 Q260,30 300,70", stroke=MANGO, sw=2.5, draw=True), label(268, 32, "right turn", fill=MANGO, size=11, weight="bold")),
        g(3, rect(132, 82, 26, 44, fill="none", stroke=MANGO, sw=2.5, rx=5), rect(132, 166, 26, 44, fill="none", stroke=MANGO, sw=2.5, rx=5), arrow(120, 150, 100, 150, stroke=MANGO, draw=False), label(20, 138, "weight shifts", fill=MANGO, size=11, weight="bold"), label(20, 154, "to the left side", fill=MANGO, size=11)),
        g(4, head(290, 104, "HUM THAT TRACKS SPEED"), lines(290, 126, ["Louder in a right sweep:", "  suspect left bearings", "Tires mimic it: check tread", "Confirm: play check,", "  chassis ears, spin test"], size=11.5, lh=18)),
        g(5, text(20, 250, "A suspect, not a verdict: confirm before you replace.", size=12, weight="bold")),
    )


def n6_whine():
    return svg(
        g(1, circle(90, 170, 40, fill=STEEL, stroke=INK), label(62, 230, "crank", fill=GRAY, size=11), circle(90, 70, 26, fill=STEEL, stroke=INK), label(46, 36, "power steering pump", fill=GRAY, size=11)),
        g(2, path("M64,70 L50,170 M116,70 L130,170", stroke=INK, sw=4), rect(126, 44, 34, 30, fill=WHITE, stroke=INK, rx=4), label(166, 64, "reservoir", fill=GRAY, size=11)),
        g(3, circle(90, 70, 34, fill="none", stroke=MANGO, sw=2.2), tag(130, 112, "WHINE")),
        g(4, head(240, 54, "WHINE OR SQUEAL WHEN STEERING"), lines(240, 78, ["Hydraulic: fluid low or foamy", "Pump noise (verify per OEM)", "Squeal at full lock: belt slip", "Electric steering: other noises,", "  check service info / bulletins"], size=11.5, lh=19)),
        g(5, text(240, 200, "Low fluid means a leak somewhere.", size=12, weight="bold"), text(240, 218, "Find it before you top it up and go.", size=11.5, fill=GRAY)),
    )


def n7_flow():
    bw, bh = 128, 50
    return svg(
        g(1, box(20, 40, bw, bh, "1 Reproduce", "road test, same roads"), arrow(150, 65, 166, 65, draw=False)),
        g(2, box(168, 40, bw, bh, "2 Conditions", "speed, load, turn"), arrow(298, 65, 314, 65, draw=False)),
        g(3, box(316, 40, bw - 4, bh, "3 Motion", "bump, turn, speed")),
        g(4, path("M378,92 L378,118 L84,118 L84,142", stroke=MANGO, sw=2.5, draw=True), box(20, 144, bw, bh, "4 Inspect", "lift: play, boots"), arrow(150, 169, 166, 169, draw=False)),
        g(5, box(168, 144, bw, bh, "5 Isolate", "ears, stethoscope", accent=True), arrow(298, 169, 314, 169, draw=False), box(316, 144, bw - 4, bh, "6 Confirm", "road test after")),
        g(6, text(230, 232, "Write the conditions on Worksheet 03 before you test.", size=12, anchor="middle", weight="bold"),
          text(230, 250, "A noise you cannot reproduce is a noise you cannot prove fixed.", size=11.5, anchor="middle", fill=GRAY)),
    )


# ================================================================== SHOP-105 fluid leaks
def car_plan(x, y, w, h):
    return rect(x, y, w, h, fill="none", stroke=INK, sw=1.5, rx=28) + rect(x + 18, y + h * 0.3, w - 36, h * 0.38, fill="none", stroke=GRAY, sw=1, rx=8)


def l1_paper():
    drops = "".join(ellipse(x, y, 7, 5, fill=c, stroke="none", sw=0) for x, y, c in ((150, 80, "#6B4A1E"), (110, 64, "#2F9E6B"), (215, 120, "#B3261E"), (150, 200, "#8C6A2F")))
    return svg(
        g(1, rect(60, 30, 180, 220, fill="#E9E1D3", stroke=GRAY, sw=1, rx=2), label(64, 264, "clean paper or cardboard", fill=GRAY, size=11)),
        g(2, car_plan(80, 40, 140, 200), label(150, 26, "FRONT", anchor="middle", fill=GRAY, weight="bold")),
        g(3, drops),
        g(4, head(268, 54, "CATCH IT BEFORE YOU GUESS"), lines(268, 78, ["Park level, overnight", "Mark front and wheels", "Note where each spot is", "Dab it on white paper:", "  color, feel, smell"], size=11.5, lh=19)),
        g(5, text(268, 196, "Where it drips is not always", size=12, weight="bold"), text(268, 212, "where it leaks.", size=12, weight="bold")),
    )


def l2_map():
    zones = [(150, 58, "1"), (150, 96, "2"), (150, 140, "3"), (96, 70, "4"), (150, 222, "5"), (184, 118, "6"), (110, 200, "7")]
    items = ["1 Front, behind bumper: coolant", "2 Under engine: oil (pan, filter)", "3 Middle: transmission", "4 At a wheel: brake fluid", "5 Rear center: differential", "6 Passenger side of firewall:", "   A/C water (normal)", "7 Along tank / lines: fuel (stop)"]
    return svg(
        g(1, car_plan(90, 30, 120, 220), label(150, 22, "FRONT", anchor="middle", fill=GRAY, weight="bold")),
        g(2, *[circle(x, y, 11, fill=MANGO, stroke="none", sw=0) + text(x, y + 4, n, size=11, fill=WHITE, anchor="middle", weight="bold", mono=True) for x, y, n in zones]),
        g(3, head(236, 40, "COMMON SOURCES BY LOCATION"), lines(236, 62, items, size=11, lh=19, bullet=False)),
        g(4, text(236, 230, "Layouts vary: check the vehicle.", size=11.5, fill=GRAY), text(236, 246, "Airflow carries drips rearward.", size=11.5, fill=GRAY)),
    )


def l3_colors():
    rows = [("#8C6A2F", "Engine oil", "amber to brown/black, slick"), ("#2F9E6B", "Coolant", "many colors, watery, sweet smell"), ("#B3261E", "ATF", "often red / red-brown, oily"),
            ("#D9C27A", "Brake fluid", "clear to amber, slippery"), ("#C98A3A", "Power steering", "varies: red, clear or amber"), ("#5A4320", "Gear oil", "thick, strong sulfur smell"),
            ("#3E7CC9", "Washer fluid", "often blue, thin, alcohol smell"), ("#BFD6E6", "A/C water", "clear, no smell, normal"), ("#E8D9A8", "Fuel", "strong smell, evaporates: stop")]
    parts = []
    for i, (c, n, d) in enumerate(rows):
        col, row = i % 2, i // 2
        x = 20 + col * 222; y = 30 + row * 46
        sw = circle(x + 14, y + 14, 12, fill=c, stroke=INK, sw=1)
        if n == "Coolant":
            sw = (circle(x + 14, y + 14, 12, fill="#2F9E6B", stroke=INK, sw=1) + path(f"M{x + 14},{y + 2} A12,12 0 0 1 {x + 26},{y + 14} L{x + 14},{y + 14} Z", fill="#E8862F", stroke="none", sw=0)
                  + path(f"M{x + 14},{y + 26} A12,12 0 0 1 {x + 2},{y + 14} L{x + 14},{y + 14} Z", fill="#D9579A", stroke="none", sw=0))
        parts.append(g(min(i + 1, 9), sw, text(x + 34, y + 12, n, size=12, weight="bold"), text(x + 34, y + 27, d, size=10.5, fill=GRAY)))
    parts.append(g(9, text(242, 252, "Color is a clue, not proof: fluids age,", size=11.5, weight="bold"), text(242, 266, "mix and vary by brand.", size=11.5, fill=GRAY)))
    return svg(*parts, h=275)


def l4_trace():
    return svg(
        g(1, rect(60, 50, 170, 70, fill=STEEL, stroke=INK, rx=6), rect(70, 120, 150, 50, fill=STEEL, stroke=INK, rx=4), rect(80, 170, 130, 36, fill=GRAY, stroke=INK, rx=4), label(240, 66, "valve cover", fill=GRAY, size=11), label(230, 196, "oil pan", fill=GRAY, size=11)),
        g(2, line(60, 120, 230, 120, stroke=MANGO, sw=3), tag(66, 44, "HIGHEST WET POINT")),
        g(3, path("M150,122 Q146,150 152,170 Q156,190 150,206", stroke="#6B4A1E", sw=6), ellipse(150, 222, 8, 6, fill="#6B4A1E", stroke="none", sw=0), label(160, 240, "where it drips", fill=GRAY, size=11)),
        g(4, arrow(250, 120, 320, 140, stroke=GRAY, sw=1.5, draw=True), label(262, 112, "airflow moves it back", fill=GRAY, size=11)),
        g(5, head(300, 170, "TRACE IT"), lines(300, 192, ["Clean the area", "Run, then recheck", "UV dye + lamp per", "  the dye maker", "Work up to the top"], size=11.5, lh=17)),
    )


def l5_urgent():
    tri = lambda x, y: path(f"M{x},{y - 18} L{x + 18},{y + 14} L{x - 18},{y + 14} Z", fill=MANGO, stroke=INK, sw=1) + text(x, y + 10, "!", size=16, fill=WHITE, anchor="middle", weight="bold")
    rows = [("Brake fluid", "Loss of braking: do not release it until diagnosed"), ("Fuel", "Fire risk: no sparks, ventilate, stop work"),
            ("Hot coolant", "Burns: never open a hot cap"), ("Oil on exhaust", "Smoke or fire risk: find and fix the source")]
    parts = []
    for i, (a, b) in enumerate(rows):
        y = 50 + i * 50
        parts.append(g(i + 1, tri(46, y), text(80, y - 2, a, size=13, weight="bold"), text(80, y + 15, b, size=11.5, fill=GRAY)))
    parts.append(g(5, text(80, 258, "Tell the customer plainly and record it (WS 10).", size=12, weight="bold")))
    return svg(*parts)


def l6_seep():
    tiles = [("DRY", "no residue", WHITE), ("SEEP", "damp film, dirt stuck", "#E7D7BD"), ("DRIP", "active drop forms", "#C9A877")]
    parts = []
    for i, (t, s, c) in enumerate(tiles):
        x = 26 + i * 140
        t_svg = rect(x, 44, 120, 90, fill=c, stroke=INK, rx=6)
        if t == "DRIP":
            t_svg += ellipse(x + 60, 150, 7, 9, fill="#6B4A1E", stroke="none", sw=0)
        parts.append(g(i + 1, t_svg, text(x + 60, 178, t, size=12, anchor="middle", weight="bold", mono=True), text(x + 60, 196, s, size=11, anchor="middle", fill=GRAY)))
    parts.append(g(4, text(230, 230, "Record location, level and rate on Worksheet 06.", size=12, anchor="middle", weight="bold"),
                   text(230, 248, "Use the OEM's words for seep vs leak where it gives them.", size=11.5, anchor="middle", fill=GRAY)))
    return svg(*parts)


# ================================================================== SHOP-106 belts & hoses
def bh1_routing():
    pul = [(100, 200, 34, "crank"), (90, 80, 24, "alternator"), (200, 60, 22, "idler"), (300, 90, 26, "water pump"), (330, 190, 30, "A/C"), (210, 150, 18, "tensioner")]
    parts = [g(1, *[circle(x, y, r, fill=STEEL, stroke=INK) + text(x, y - r - 6, n, size=11, anchor="middle", fill=GRAY) for x, y, r, n in pul])]
    parts.append(g(2, path("M66,200 L66,80 A24,24 0 0 1 114,80 L178,60 A22,22 0 0 1 222,60 L274,90 A26,26 0 0 1 326,90 L360,190 A30,30 0 0 1 300,190 L228,150 A18,18 0 0 0 192,150 L134,200 A34,34 0 0 1 66,200", stroke=INK, sw=4, draw=True, join="round")))
    parts.append(g(3, line(210, 150, 250, 110, stroke=MANGO, sw=4), circle(250, 110, 5, fill=MANGO, stroke="none", sw=0), tag(258, 104, "ARM")))
    parts.append(g(4, text(20, 256, "Engine off, key out, engine cool. Routing differs: use the routing label or service info.", size=11, fill=GRAY)))
    return svg(*parts)


def bh2_condition():
    def ribs(x, y, worn):
        out = rect(x, y, 140, 14, fill=DARK, stroke=INK, sw=1)
        for i in range(6):
            rx = x + 6 + i * 22
            out += path(f"M{rx},{y + 14} L{rx + 10},{y + (34 if not worn else 26)} L{rx + 20},{y + 14}", fill=STEEL if not worn else "#F2C6B2", stroke=MANGO if worn else INK, sw=1.4)
        return out
    tiles = [("CRACKS", 0), ("CHUNKS", 1), ("GLAZED", 2), ("FRAYED", 3)]
    tparts = []
    for t, i in tiles:
        x = 24 + i * 106
        tl = rect(x, 150, 94, 44, fill=DARK, stroke=INK, rx=4)
        if t == "CRACKS":
            tl += "".join(line(x + 12 + k * 14, 154, x + 12 + k * 14, 172, stroke=STEEL, sw=1.4) for k in range(6))
        elif t == "CHUNKS":
            tl += rect(x + 30, 150, 22, 16, fill=PAPER, stroke="none", sw=0)
        elif t == "GLAZED":
            tl += path(f"M{x + 10},{186} L{x + 40},{158} M{x + 34},{190} L{x + 70},{156}", stroke=WHITE, sw=3)
        else:
            tl += path(f"M{x + 94},{150} l6,6 l-6,6 l6,6 l-6,6 l6,6 l-6,6 l6,8", stroke=MANGO, sw=1.6)
        tparts.append(g(3 + i, tl, text(x + 47, 212, t, size=11, anchor="middle", weight="bold", mono=True)))
    return svg(
        g(1, ribs(24, 40, False), text(94, 98, "ribs: good profile", size=11, anchor="middle", fill=GRAY)),
        g(2, ribs(250, 40, True), text(320, 98, "ribs worn: gauge it", size=11, anchor="middle", fill=MANGO, weight="bold")),
        *tparts,
        g(7, text(230, 244, "Newer belt materials can wear without cracking: use a rib-wear gauge.", size=11.5, anchor="middle", fill=GRAY)),
        g(7, text(230, 128, "Belt section, ribs down", size=11, anchor="middle", fill=GRAY)),
    )


def bh3_noise():
    rows = [("Squeal", "slip: tension, glazing, contamination, stiff accessory"), ("Chirp", "misaligned pulley, worn ribs"), ("Rumble / growl", "pulley or tensioner bearing"), ("Slap / flutter", "tensioner not holding, stretched belt")]
    parts = [g(1, rect(20, 28, 420, 26, fill=DARK, stroke="none", sw=0, rx=3), text(32, 46, "SOUND", size=11, fill=WHITE, weight="bold", mono=True), text(150, 46, "USUALLY POINTS TO (VERIFY)", size=11, fill=WHITE, weight="bold", mono=True))]
    for i, (a, b) in enumerate(rows):
        y = 58 + i * 34
        parts.append(g(i + 2, rect(20, y, 420, 32, fill=WHITE if i % 2 == 0 else PAPER, stroke=STEEL, sw=1), rect(20, y, 4, 32, fill=MANGO, stroke="none", sw=0), text(32, y + 20, a, size=12, weight="bold"), text(150, y + 20, b, size=11.5)))
    parts.append(g(6, text(230, 218, "Belt off: spin each pulley by hand. Rough, noisy or wobbly =", size=11.5, anchor="middle"), text(230, 236, "a suspect. Never test with your hands near a running belt.", size=11.5, anchor="middle", weight="bold")))
    return svg(*parts)


def bh4_tensioner():
    return svg(
        g(1, circle(110, 150, 54, fill=STEEL, stroke=INK), circle(110, 150, 10, fill=GRAY, stroke=INK, sw=1), label(70, 226, "tensioner body", fill=GRAY, size=11)),
        g(2, line(110, 150, 170, 96, stroke=INK, sw=8, cap="round"), circle(176, 90, 24, fill=WHITE, stroke=INK), label(188, 60, "pulley", fill=GRAY, size=11)),
        g(3, path("M84,108 A54,54 0 0 1 132,98", stroke=MANGO, sw=6), line(98, 98, 98, 112, stroke=INK, sw=2), line(124, 96, 124, 110, stroke=INK, sw=2), tag(40, 88, "WEAR RANGE")),
        g(4, arrow(206, 74, 214, 104, stroke=MANGO, both=True), label(220, 92, "wobble / flutter?", fill=MANGO, size=11, weight="bold")),
        g(5, head(260, 140, "CHECK"), lines(260, 162, ["Indicator inside OEM marks", "Arm steady at idle", "Pulley quiet, no wobble", "Pulleys in line (straightedge)"], size=11.5, lh=18)),
    )


def bh5_hose():
    return svg(
        g(1, path("M30,150 C90,150 110,90 180,90 S300,150 400,150", stroke=DARK, sw=26), path("M30,150 C90,150 110,90 180,90 S300,150 400,150", stroke=GRAY, sw=1, dash="3 6"), rect(24, 136, 12, 28, fill=STEEL, stroke=INK, sw=1), rect(394, 136, 12, 28, fill=STEEL, stroke=INK, sw=1)),
        g(2, ellipse(58, 150, 22, 18, fill="none", stroke=MANGO, sw=2.2), tag(28, 194, "SWOLLEN AT CLAMP")),
        g(3, path("M168,82 l4,8 l-4,6 M182,80 l-3,10 l4,6", stroke=WHITE, sw=1.6), tag(140, 60, "CRACKS")),
        g(4, ellipse(300, 132, 18, 16, fill="none", stroke=MANGO, sw=2.2), tag(276, 104, "CHAFE")),
        g(5, ellipse(390, 172, 14, 8, fill="#E9E1D3", stroke=GRAY, sw=1), tag(316, 210, "CRUST AT JOINT")),
        g(6, text(30, 252, "Engine cold: squeeze along it. Soft and spongy or hard and crunchy are both suspects.", size=11, fill=GRAY)),
    )


def bh6_root():
    bw, bh = 128, 50
    return svg(
        g(1, box(20, 40, bw, bh, "Oil on belt", "valve cover, seal?"), arrow(150, 65, 166, 65, draw=False), box(168, 40, bw, bh, "Fix the leak", None, accent=True), arrow(298, 65, 314, 65, draw=False), box(316, 40, bw - 4, bh, "New belt", "contaminated")),
        g(2, box(20, 110, bw, bh, "Coolant on belt", "water pump, hose?"), arrow(150, 135, 166, 135, draw=False), box(168, 110, bw, bh, "Find the source", "pressure test", accent=True), arrow(298, 135, 314, 135, draw=False), box(316, 110, bw - 4, bh, "Repair + belt", "per OEM")),
        g(3, box(20, 180, bw, bh, "Edge wear", "belt walks off"), arrow(150, 205, 166, 205, draw=False), box(168, 180, bw, bh, "Pulley alignment", "bracket, bearing", accent=True), arrow(298, 205, 314, 205, draw=False), box(316, 180, bw - 4, bh, "Correct, recheck", None)),
        g(4, text(230, 254, "A new belt on an old cause is a comeback.", size=12, anchor="middle", weight="bold")),
    )
