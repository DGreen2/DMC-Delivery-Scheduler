"""Converts one of the guide .md files to Word. Normally run through tools/build-docs.py.
Requires: pip install python-docx"""
import re, sys
from docx import Document
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_BREAK
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

src, out = sys.argv[1], sys.argv[2]
lines = open(src, encoding="utf-8").read().split("\n")
# The first line of the markdown ("# Title - Subtitle") supplies the Word title block and footer.
_first = lines[0][2:].strip() if lines and lines[0].startswith("# ") else "User Guide"
TITLE, _, SUB = _first.partition(" - ")
FOOT = SUB

doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Inches(8.5), Inches(11)
for m in ("left_margin", "right_margin", "top_margin", "bottom_margin"):
    setattr(sec, m, Inches(1))

ORANGE = RGBColor(0xC2, 0x41, 0x0C)
st = doc.styles
st["Normal"].font.name = "Calibri"; st["Normal"].font.size = Pt(11)
st["Normal"].paragraph_format.space_after = Pt(6)
for name, size, before in (("Title", 26, 0), ("Heading 1", 20, 18), ("Heading 2", 15, 14), ("Heading 3", 12.5, 10)):
    s = st[name]; s.font.name = "Calibri"; s.font.size = Pt(size); s.font.bold = True
    s.font.color.rgb = ORANGE if name != "Heading 3" else RGBColor(0x33, 0x33, 0x33)
    s.paragraph_format.space_before = Pt(before); s.paragraph_format.space_after = Pt(6)
    s.paragraph_format.keep_with_next = True
    rpr = s.element.get_or_add_rPr(); rf = rpr.find(qn("w:rFonts"))
    if rf is None:
        rf = OxmlElement("w:rFonts"); rpr.append(rf)
    for a in ("w:ascii", "w:hAnsi", "w:eastAsia", "w:cs"):
        rf.set(qn(a), "Calibri")

def shade(el_pr, fill):
    shd = OxmlElement("w:shd"); shd.set(qn("w:val"), "clear"); shd.set(qn("w:color"), "auto"); shd.set(qn("w:fill"), fill)
    el_pr.append(shd)

TOK = re.compile(r"(\*\*.+?\*\*|`.+?`|\*[^*\s][^*]*?\*)")
def inline(p, text, bold=False, color=None):
    for part in TOK.split(text):
        if not part: continue
        if part.startswith("**") and part.endswith("**"):
            r = p.add_run(part[2:-2]); r.bold = True
        elif part.startswith("`") and part.endswith("`"):
            r = p.add_run(part[1:-1]); r.font.name = "Consolas"; r.font.size = Pt(10); shade(r._r.get_or_add_rPr(), "F3F4F6")
        elif part.startswith("*") and part.endswith("*") and len(part) > 2:
            r = p.add_run(part[1:-1]); r.italic = True
        else:
            r = p.add_run(part)
        if bold: r.bold = True
        if color: r.font.color.rgb = color

def hr():
    p = doc.add_paragraph(); p.paragraph_format.space_after = Pt(0)
    pb = OxmlElement("w:pBdr"); b = OxmlElement("w:bottom")
    for k, v in (("val", "single"), ("sz", "6"), ("space", "1"), ("color", "D1D5DB")): b.set(qn("w:" + k), v)
    pb.append(b); p._p.get_or_add_pPr().append(pb)

def table(rows):
    hdr = [c.strip() for c in rows[0].strip("|").split("|")]
    body = [[c.strip() for c in r.strip("|").split("|")] for r in rows[2:]]
    t = doc.add_table(rows=1, cols=len(hdr)); t.style = "Table Grid"
    widths = [Inches(w) for w in ([2.9, 0.8, 2.8] if len(hdr) == 3 else [3.0, 3.5] if hdr[0].startswith("I want") else [1.8, 4.7])]
    def fill(cell, text, head=False):
        cell.text = ""; p = cell.paragraphs[0]; p.paragraph_format.space_after = Pt(2)
        inline(p, text, bold=head)
        if head: shade(cell._tc.get_or_add_tcPr(), "FDE9D9")
    for i, h in enumerate(hdr): fill(t.rows[0].cells[i], h, True)
    for r in body:
        cells = t.add_row().cells
        for i, c in enumerate(r): fill(cells[i], c)
    for row in t.rows:
        for i, c in enumerate(row.cells): c.width = widths[i]
    doc.add_paragraph().paragraph_format.space_after = Pt(2)

def add_numbering_instance():
    numbering = doc.part.numbering_part.numbering_definitions._numbering
    base = None
    for n in numbering.findall(qn("w:num")):
        sid = n.find(qn("w:abstractNumId")).get(qn("w:val"))
    # find abstract for List Number style
    style = st["List Number"]
    numid = style.element.pPr.numPr.numId.val
    absid = [n for n in numbering.findall(qn("w:num")) if n.get(qn("w:numId")) == str(numid)][0].find(qn("w:abstractNumId")).get(qn("w:val"))
    ids = [int(n.get(qn("w:numId"))) for n in numbering.findall(qn("w:num"))]
    new = max(ids) + 1
    num = OxmlElement("w:num"); num.set(qn("w:numId"), str(new))
    a = OxmlElement("w:abstractNumId"); a.set(qn("w:val"), absid); num.append(a)
    ov = OxmlElement("w:lvlOverride"); ov.set(qn("w:ilvl"), "0")
    so = OxmlElement("w:startOverride"); so.set(qn("w:val"), "1"); ov.append(so); num.append(ov)
    numbering.append(num)
    return new

def set_num(p, numid, lvl=0):
    ppr = p._p.get_or_add_pPr(); numpr = OxmlElement("w:numPr")
    i = OxmlElement("w:ilvl"); i.set(qn("w:val"), str(lvl)); n = OxmlElement("w:numId"); n.set(qn("w:val"), str(numid))
    numpr.append(i); numpr.append(n); ppr.append(numpr)

# title block
doc.add_paragraph(TITLE, style="Title")
sub = doc.add_paragraph(); r = sub.add_run(SUB); r.font.size = Pt(14); r.font.color.rgb = RGBColor(0x55, 0x55, 0x55)
sub.paragraph_format.space_after = Pt(4)
hr()

i = 0; cur_num = None
if lines and lines[0].startswith("# "): i = 1
while i < len(lines):
    ln = lines[i]
    if not ln.strip(): cur_num = None if not (i + 1 < len(lines) and re.match(r"\s*\d+\. ", lines[i + 1])) else cur_num; i += 1; continue
    if ln.strip() == "---":
        hr(); i += 1; continue
    m = re.match(r"(#{2,4}) (.*)", ln)
    if m:
        lvl = len(m.group(1)) - 1; txt = m.group(2)
        if txt.startswith("Part 2"): doc.add_page_break()
        doc.add_paragraph(re.sub(r"[*`]", "", txt), style=f"Heading {min(lvl,3)}"); cur_num = None; i += 1; continue
    if ln.startswith("|"):
        rows = []
        while i < len(lines) and lines[i].startswith("|"): rows.append(lines[i]); i += 1
        table(rows); continue
    m = re.match(r"(\s*)- (.*)", ln)
    if m:
        lvl = 1 if len(m.group(1)) >= 2 else 0
        txt = m.group(2); i += 1
        while i < len(lines) and re.match(r"\s{2,}\S", lines[i]) and not re.match(r"\s*(- |\d+\. )", lines[i]):
            txt += " " + lines[i].strip(); i += 1
        p = doc.add_paragraph(style="List Bullet 2" if lvl else "List Bullet"); p.paragraph_format.space_after = Pt(3)
        inline(p, txt); continue
    m = re.match(r"(\s*)(\d+)\. (.*)", ln)
    if m:
        if cur_num is None: cur_num = add_numbering_instance()
        txt = m.group(3); i += 1
        while i < len(lines) and re.match(r"\s{2,}\S", lines[i]) and not re.match(r"\s*(- |\d+\. )", lines[i]):
            txt += " " + lines[i].strip(); i += 1
        p = doc.add_paragraph(style="List Number"); p.paragraph_format.space_after = Pt(3)
        set_num(p, cur_num); inline(p, txt)
        # nested bullets
        while i < len(lines) and re.match(r"\s{2,}- ", lines[i]):
            t2 = re.match(r"\s+- (.*)", lines[i]).group(1); i += 1
            while i < len(lines) and re.match(r"\s{4,}\S", lines[i]) and not re.match(r"\s*- ", lines[i]):
                t2 += " " + lines[i].strip(); i += 1
            q = doc.add_paragraph(style="List Bullet 2"); q.paragraph_format.space_after = Pt(2); inline(q, t2)
        continue
    # paragraph (join soft-wrapped lines)
    txt = ln.strip(); i += 1
    while i < len(lines) and lines[i].strip() and not re.match(r"\s*(- |\d+\. |#|\||---)", lines[i]):
        txt += " " + lines[i].strip(); i += 1
    p = doc.add_paragraph(); inline(p, txt); cur_num = None

# footer page numbers
fp = sec.footer.paragraphs[0]; fp.alignment = 1
def fld(p, instr):
    r = p.add_run(); r.font.size = Pt(9)
    for t, txt in (("begin", None), (None, instr), ("end", None)):
        if t:
            e = OxmlElement("w:fldChar"); e.set(qn("w:fldCharType"), t)
        else:
            e = OxmlElement("w:instrText"); e.set(qn("xml:space"), "preserve"); e.text = txt
        r._r.append(e)
rr = fp.add_run("DMC Delivery Scheduler - " + FOOT + "   |   Page "); rr.font.size = Pt(9)
fld(fp, "PAGE")
doc.save(out)
print("saved", out)
