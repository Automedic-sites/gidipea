"""tools/content/svg.py · CONTENT-02 (2026-12-06, Hark)
Tiny SVG helpers for the shop-floor lesson diagrams, in the house diagram style of gidipea-lessons.js:
viewBox 460x270, paper #F6F3EE background, ink #1A1A1A, steel #C9CDD2, gray #6B6F76, Go Mango #E85920 accents,
Inter 12 px labels. Single-quoted attributes (the lesson file stores SVG inside JSON strings).

Reveal order: wrap elements in g(n, ...) -> <g data-r='n'>. The Watch player and the reading-view reveal
(public/gdp-watch.js) show groups 1, 2, 3 ... one after another; without JS everything is visible.
Lines/paths drawn with draw=True get pathLength='1' so the player can draw them along their length.
Used by tools/content/build_shop_lessons.py.
"""
INK = "#1A1A1A"; PAPER = "#F6F3EE"; STEEL = "#C9CDD2"; GRAY = "#6B6F76"; MANGO = "#E85920"; DARK = "#3A3F45"; WHITE = "#FFFDF9"


def svg(*parts, w=460, h=270):
    return (f"<svg viewBox='0 0 {w} {h}' xmlns='http://www.w3.org/2000/svg' font-family='Inter,sans-serif'>"
            f"<rect width='{w}' height='{h}' fill='{PAPER}'/>" + "".join(parts) + "</svg>")


def g(n, *parts):
    return f"<g data-r='{n}'>" + "".join(parts) + "</g>"


def _a(**kw):
    out = []
    for k, v in kw.items():
        if v is None:
            continue
        out.append(f"{k.replace('_', '-')}='{v}'")
    return " ".join(out)


def rect(x, y, w, h, fill=STEEL, stroke=INK, sw=1.5, rx=0, dash=None):
    return f"<rect {_a(x=x, y=y, width=w, height=h, rx=rx or None, fill=fill, stroke=stroke, stroke_width=sw, stroke_dasharray=dash)}/>"


def circle(cx, cy, r, fill=STEEL, stroke=INK, sw=1.5, dash=None):
    return f"<circle {_a(cx=cx, cy=cy, r=r, fill=fill, stroke=stroke, stroke_width=sw, stroke_dasharray=dash)}/>"


def ellipse(cx, cy, rx, ry, fill=STEEL, stroke=INK, sw=1.5):
    return f"<ellipse {_a(cx=cx, cy=cy, rx=rx, ry=ry, fill=fill, stroke=stroke, stroke_width=sw)}/>"


def line(x1, y1, x2, y2, stroke=INK, sw=2, draw=False, dash=None, cap=None):
    return f"<line {_a(x1=x1, y1=y1, x2=x2, y2=y2, stroke=stroke, stroke_width=sw, stroke_dasharray=dash, stroke_linecap=cap, pathLength='1' if draw else None)}/>"


def path(d, fill="none", stroke=INK, sw=2, draw=False, dash=None, join=None):
    return f"<path {_a(d=d, fill=fill, stroke=stroke, stroke_width=sw, stroke_dasharray=dash, stroke_linejoin=join, pathLength='1' if draw else None)}/>"


def text(x, y, s, size=12, fill=INK, anchor="start", weight="normal", mono=False):
    fam = " font-family='JetBrains Mono,monospace'" if mono else ""
    s = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    return f"<text x='{x}' y='{y}' font-size='{size}' fill='{fill}' text-anchor='{anchor}' font-weight='{weight}'{fam}>{s}</text>"


def label(x, y, s, anchor="start", weight="normal", fill=INK, size=12):
    return text(x, y, s, size=size, fill=fill, anchor=anchor, weight=weight)


def tag(x, y, s, fill=MANGO, color=WHITE, w=None, anchor="start"):
    """Small filled label chip (mono caps)."""
    w = w or (len(s) * 7.4 + 14)
    x0 = x - w / 2 if anchor == "middle" else x
    return rect(x0, y - 13, w, 18, fill=fill, stroke="none", sw=0, rx=3) + text(x0 + w / 2, y, s, size=11, fill=color, anchor="middle", weight="bold", mono=True)


def arrow(x1, y1, x2, y2, stroke=MANGO, sw=2.5, head=7, draw=True, both=False):
    import math
    a = math.atan2(y2 - y1, x2 - x1)

    def hd(x, y, ang):
        p1 = (x - head * math.cos(ang - 0.45), y - head * math.sin(ang - 0.45))
        p2 = (x - head * math.cos(ang + 0.45), y - head * math.sin(ang + 0.45))
        return f"<path d='M{p1[0]:.1f},{p1[1]:.1f} L{x},{y} L{p2[0]:.1f},{p2[1]:.1f}' fill='none' stroke='{stroke}' stroke-width='{sw}' stroke-linejoin='round'/>"
    out = line(x1, y1, x2, y2, stroke=stroke, sw=sw, draw=draw) + hd(x2, y2, a)
    if both:
        out += hd(x1, y1, a + math.pi)
    return out


def box(x, y, w, h, title, sub=None, fill=WHITE, stroke=INK, accent=False):
    """Flow box: title (bold) + optional sub line."""
    out = rect(x, y, w, h, fill=fill, stroke=MANGO if accent else stroke, sw=2 if accent else 1.5, rx=4)
    if sub:
        out += text(x + w / 2, y + h / 2 - 3, title, size=12, anchor="middle", weight="bold")
        out += text(x + w / 2, y + h / 2 + 13, sub, size=11, fill=GRAY, anchor="middle")
    else:
        out += text(x + w / 2, y + h / 2 + 4, title, size=12, anchor="middle", weight="bold")
    return out
