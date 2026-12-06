#!/usr/bin/env python3
"""tools/content/build_cue_cards.py · CONTENT-02 (2026-12-06, Hark)

Builds the six Job Cue Card PDFs (one A4 page each) in the Edition 3 worksheet visual style
(same palette, Helvetica, rounded panels, numbered step circles, footer band, logo space left blank;
approach reused from worksheets-ed3/build_edition3.py). Rows come from tools/content/cue_cards.json,
which build_shop_lessons.py writes from the lesson source.

Outputs:
  /workspace/work/worksheets-ed3/cue-cards/cue_1xx_*.pdf  (+ QA previews in cue-cards/previews/)
  public/worksheets/cue-cards/cue_1xx_*.pdf and public/worksheets/cue-cards/img/*.webp (360 px thumbnails)
Needs: reportlab, pymupdf, pillow.   Run: python3 tools/content/build_cue_cards.py
Cue cards are prompts, not service procedures or specifications; no numbers are asserted.
"""
import io, json, os, re, shutil
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.colors import HexColor
from reportlab.pdfbase.pdfmetrics import stringWidth

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
PACK = os.environ.get("CUE_PACK_DIR", "/workspace/work/worksheets-ed3/cue-cards")
PUB = os.path.join(ROOT, "public", "worksheets", "cue-cards")
FILES = {"GDP-SHOP-101": "cue_101_tire_wear_reading", "GDP-SHOP-102": "cue_102_brake_pad_wear_reading", "GDP-SHOP-103": "cue_103_wheel_play_checks",
         "GDP-SHOP-104": "cue_104_steering_suspension_noise", "GDP-SHOP-105": "cue_105_fluid_leak_id", "GDP-SHOP-106": "cue_106_belt_hose_condition"}
WS_TITLES = {1: "Vehicle condition & walk-around", 3: "Noise & vibration workup", 4: "Brake & tire measurements", 5: "Maintenance service check",
             6: "Multi-point condition inspection", 10: "Recommendation & customer decision", 14: "Diagnostic evidence record"}

# Edition 3 palette (build_edition3.py)
W, H = A4; M = 28
DARK = HexColor('#173A31'); GREEN = HexColor('#28745C'); MINT = HexColor('#E9F2ED'); PALE = HexColor('#F5F8F6')
INK = HexColor('#202B2D'); SLATE = HexColor('#4F5E60'); MUTED = HexColor('#687678'); LINE = HexColor('#CFD9D4')
AMBER = HexColor('#C78C2C'); WHITE = colors.white


def wrap(text, font, size, w):
    words = text.split(); out = []; cur = ''
    for word in words:
        t = (cur + ' ' + word).strip()
        if stringWidth(t, font, size) <= w: cur = t
        else:
            if cur: out.append(cur)
            cur = word
    if cur: out.append(cur)
    return out


def fit(text, font, w, size, minsize=6):
    while size > minsize and stringWidth(text, font, size) > w: size -= 0.2
    return size


def txt(c, s, x, y, size=7, font='Helvetica', color=INK):
    c.setFillColor(color); c.setFont(font, size); c.drawString(x, y, s)


def slug(s): return re.sub(r'[^a-z0-9]+', '_', s.lower()).strip('_')[:30]


def card(c, d, n):
    c.setFillColor(WHITE); c.rect(0, 0, W, H, stroke=0, fill=1)
    # title block (logo space at upper left intentionally blank: no logo supplied)
    top = H - 25
    chip = f'JOB CUE CARD {n:02d} • {d["id"].replace("GDP-", "")}'
    cw = stringWidth(chip, 'Helvetica-Bold', 6.4) + 16
    c.setFillColor(MINT); c.roundRect(W - M - cw, top - 13, cw, 17, 5, stroke=0, fill=1)
    c.setFillColor(DARK); c.setFont('Helvetica-Bold', 6.4); c.drawCentredString(W - M - cw / 2, top - 7, chip)
    fs = fit(d['title'], 'Helvetica-Bold', W - 2 * M - cw - 10, 19, 13)
    c.setFillColor(INK); c.setFont('Helvetica-Bold', fs); c.drawString(M, H - 59, d['title'])
    txt(c, 'What you see  →  what to check  →  likely cause (verify)  →  next step', M, H - 73, 8, 'Helvetica', SLATE)
    line_y = H - 81
    c.setStrokeColor(GREEN); c.setLineWidth(1.3); c.line(M, line_y, W - M, line_y)

    # metadata row (fillable)
    y = line_y - 6; rh = 22; c.setFillColor(PALE); c.setStrokeColor(LINE); c.setLineWidth(.45); c.roundRect(M, y - rh, W - 2 * M, rh, 3, stroke=1, fill=1)
    labels = [('Year / Make / Model', 'vehicle'), ('Work order / RO', 'ro'), ('Technician', 'tech'), ('Date', 'date')]
    colw = (W - 2 * M - 15) / 4
    for i, (lab, key) in enumerate(labels):
        x = M + 5 + i * (colw + 5)
        txt(c, lab, x, y - 8, 5.6, 'Helvetica-Bold', SLATE)
        c.acroForm.textfield(name=f'cue{n:02d}_{key}', tooltip=lab, x=x, y=y - rh + 3, width=colw - 6, height=9, borderWidth=.45, borderColor=LINE, fillColor=WHITE,
                             textColor=INK, fontName='Helvetica', fontSize=6.5, borderStyle='underlined', forceBorder=True, annotationFlags='print')
    y -= rh + 8

    # table header
    cols = d['cols'] + ['Seen']
    widths = [0.20, 0.31, 0.22, 0.21, 0.06]
    tw = W - 2 * M; xs = [M]
    for w in widths: xs.append(xs[-1] + w * tw)
    c.setFillColor(DARK); c.roundRect(M, y - 18, tw, 18, 3, stroke=0, fill=1)
    for i, h in enumerate(cols):
        c.setFillColor(WHITE); c.setFont('Helvetica-Bold', 6.6); c.drawString(xs[i] + 6, y - 12, h.upper())
    y -= 21
    # rows
    fsz = 8.2; lh = 10.2
    for ri, row in enumerate(d['rows']):
        cells = [wrap(t, 'Helvetica-Bold' if k == 0 else 'Helvetica', fsz, (xs[k + 1] - xs[k]) - 12) for k, t in enumerate(row)]
        nl = max(len(x) for x in cells); h = max(26, nl * lh + 10)
        c.setFillColor(WHITE if ri % 2 == 0 else PALE); c.setStrokeColor(LINE); c.setLineWidth(.45); c.roundRect(M, y - h, tw, h, 3, stroke=1, fill=1)
        c.setFillColor(AMBER if ri % 5 == 0 else GREEN); c.roundRect(M, y - h, 2.4, h, 1, stroke=0, fill=1)
        for k, lines_ in enumerate(cells):
            if k: c.setStrokeColor(LINE); c.line(xs[k], y - h + 4, xs[k], y - 4)
            for j, t in enumerate(lines_):
                txt(c, t, xs[k] + 6, y - 11 - j * lh, fsz, 'Helvetica-Bold' if k == 0 else 'Helvetica', INK if k != 2 else SLATE)
        cx = xs[4] + (xs[5] - xs[4]) / 2 - 4
        c.acroForm.checkbox(name=f'cue{n:02d}_seen_{ri + 1}', tooltip=f'Seen: {row[0]}', x=cx, y=y - h / 2 - 4, size=8, buttonStyle='check', borderWidth=.7,
                            borderColor=GREEN, fillColor=WHITE, textColor=GREEN, forceBorder=True, annotationFlags='print')
        y -= h + 3
    y -= 6

    # process strip (numbered circles, worksheet style)
    ws = d.get('worksheets', [])
    rec = 'Record: ' + ' + '.join(f'WS {w:02d}' for w in ws[:2]) if ws else 'Record the finding'
    steps = ['See the pattern', 'Check the suspects', 'Verify vs OEM spec', 'Fix the cause', rec]
    ph = 46; c.setFillColor(PALE); c.setStrokeColor(LINE); c.roundRect(M, y - ph, tw, ph, 5, stroke=1, fill=1)
    txt(c, 'EVERY TIME', M + 8, y - 11, 6.4, 'Helvetica-Bold', DARK)
    gap = 6; bw = (tw - 16 - gap * 4) / 5
    for i, s in enumerate(steps):
        x = M + 8 + i * (bw + gap); c.setFillColor(WHITE); c.setStrokeColor(LINE); c.roundRect(x, y - ph + 7, bw, 22, 3, stroke=1, fill=1)
        c.setFillColor(GREEN); c.circle(x + 9, y - ph + 18, 5.4, stroke=0, fill=1)
        c.setFillColor(WHITE); c.setFont('Helvetica-Bold', 5.6); c.drawCentredString(x + 9, y - ph + 16, str(i + 1))
        f = fit(s, 'Helvetica-Bold', bw - 22, 7, 5.4); txt(c, s, x + 18, y - ph + 15.5, f, 'Helvetica-Bold', INK)
    y -= ph + 8

    # note + safety (pale amber box like the bundle cover handoff box)
    note_l = wrap(d['note'], 'Helvetica', 7.2, tw - 18)
    saf = [wrap('• ' + s, 'Helvetica', 6.8, tw - 18) for s in d.get('safety', [])]
    bh = 22 + len(note_l) * 9 + 14 + sum(len(s) for s in saf) * 8.4 + 6
    c.setFillColor(HexColor('#FFF7E8')); c.setStrokeColor(HexColor('#E4C98F')); c.roundRect(M, y - bh, tw, bh, 4, stroke=1, fill=1)
    txt(c, 'A PATTERN IS A CLUE, NOT A VERDICT', M + 9, y - 13, 6.6, 'Helvetica-Bold', DARK)
    yy = y - 24
    for t in note_l: txt(c, t, M + 9, yy, 7.2, 'Helvetica', INK); yy -= 9
    yy -= 4; txt(c, 'SAFETY', M + 9, yy, 6.6, 'Helvetica-Bold', DARK); yy -= 10
    for s in saf:
        for t in s: txt(c, t, M + 9, yy, 6.8, 'Helvetica', INK); yy -= 8.4
    y -= bh + 8

    # worksheet pointers
    if ws and y > 70:
        s = 'Use with: ' + ' • '.join(f'Worksheet {w:02d} {WS_TITLES.get(w, "")}'.strip() for w in ws)
        for j, t in enumerate(wrap(s, 'Helvetica-Bold', 6.6, tw)): txt(c, t, M, y - 4 - j * 8, 6.6, 'Helvetica-Bold', GREEN)

        y -= 4 + 8 * len(wrap(s, 'Helvetica-Bold', 6.6, tw))
    # finding box fills the rest of the page (fillable, multiline)
    if y - 60 > 52:
        bt = y - 6; bb = 54
        c.setFillColor(PALE); c.setStrokeColor(LINE); c.setLineWidth(.6); c.roundRect(M, bb, tw, bt - bb, 5, stroke=1, fill=1)
        txt(c, 'FINDING  •  component  •  check + conditions  •  actual vs limit / source  •  next step', M + 8, bt - 12, 6.6, 'Helvetica-Bold', GREEN)
        c.acroForm.textfield(name=f'cue{n:02d}_finding', tooltip='Finding: component, check, actual vs limit/source, next step', x=M + 8, y=bb + 6, width=tw - 16, height=bt - bb - 24,
                             borderWidth=.45, borderColor=LINE, fillColor=WHITE, textColor=INK, fontName='Helvetica', fontSize=8, fieldFlags='multiline', borderStyle='solid', forceBorder=True, annotationFlags='print')
        y = bb

    # footer (same as worksheets)
    foot = 'Educational cue card. Likely causes are possibilities to verify with current vehicle-specific OEM service information; this card is not a procedure or a specification.'
    for i, t in enumerate(wrap(foot, 'Helvetica', 4.8, W - 2 * M)): txt(c, t, M, 42 - i * 5, 4.8, 'Helvetica', MUTED)
    c.setStrokeColor(LINE); c.setLineWidth(.55); c.line(M, 31, W - M, 31)
    txt(c, 'JOB CUE CARDS • SHOP FLOOR DIAGNOSTICS • COMPANION TO EDITION 3 WORKSHEETS', M, 20, 5, 'Helvetica-Bold', DARK)
    c.setFillColor(SLATE); c.setFont('Helvetica', 5); c.drawRightString(W - M, 20, f'{d["id"]} • A4 • 1 PAGE')
    return y


def main():
    data = json.load(open(os.path.join(HERE, 'cue_cards.json')))
    os.makedirs(PACK, exist_ok=True); os.makedirs(os.path.join(PACK, 'previews'), exist_ok=True)
    os.makedirs(os.path.join(PUB, 'img'), exist_ok=True)
    import pymupdf
    from PIL import Image
    allp = os.path.join(PACK, 'Job_Cue_Cards_All.pdf')
    merged = pymupdf.open()
    for n, d in enumerate(data, start=1):
        fn = FILES[d['id']] + '.pdf'; path = os.path.join(PACK, fn)
        c = canvas.Canvas(path, pagesize=A4, pageCompression=1)
        c.setTitle(f'Job Cue Card {n:02d} — {d["title"]}'); c.setAuthor('Gidipea • Shop Floor Diagnostics'); c.setSubject('Pattern -> check -> likely cause (verify) -> next step')
        bottom = card(c, d, n); c.showPage(); c.save()
        assert bottom >= 52, f'{fn}: content runs into the footer ({bottom:.0f})'
        doc = pymupdf.open(path); merged.insert_pdf(doc)
        pix = doc[0].get_pixmap(dpi=110); pix.save(os.path.join(PACK, 'previews', FILES[d['id']] + '.png'))
        im = Image.open(io.BytesIO(doc[0].get_pixmap(dpi=60).tobytes('png'))).convert('RGB')
        im = im.resize((360, round(im.height * 360 / im.width)), Image.LANCZOS); im.save(os.path.join(PUB, 'img', FILES[d['id']] + '.webp'), 'WEBP', quality=76, method=6)
        shutil.copy(path, os.path.join(PUB, fn))
        print(fn, os.path.getsize(path), 'bytes; bottom y', round(bottom))
    merged.save(allp, garbage=4, deflate=True); shutil.copy(allp, os.path.join(PUB, 'Job_Cue_Cards_All.pdf'))
    with open(os.path.join(PACK, 'README.txt'), 'w') as f:
        f.write('JOB CUE CARDS — SHOP FLOOR DIAGNOSTICS (companion to the Edition 3 worksheets)\n\n'
                'Six one-page A4 cards, one per Gidipea shop-floor lesson (GDP-SHOP-101..106), plus Job_Cue_Cards_All.pdf.\n'
                'Each card: pattern -> what to check -> likely cause (verify) -> next step, an EVERY TIME strip, the pattern note and safety lines.\n'
                'Fillable: vehicle / RO / technician / date fields and a "Seen" checkbox per row (AcroForm).\n\n'
                'LIMITS: likely causes are possibilities to verify with current vehicle-specific OEM service information. A wear pattern, a noise,\n'
                'movement or a code alone does not prove a failed part. No specifications or numbers are asserted. Logo space left blank (no logo supplied).\n\n'
                'Source: gidipea repo tools/content/build_shop_lessons.py (content) and tools/content/build_cue_cards.py (layout, Edition 3 style).\n')
    print('all-in-one', os.path.getsize(allp))


if __name__ == '__main__':
    main()
