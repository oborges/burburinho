# Outlines the Burburinho wordmark from Bricolage Grotesque (OFL) at wght 800, opsz 48, tracking -0.035em.
import sys, json, io
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
import uharfbuzz as hb

src = sys.argv[1]
f = TTFont(src)
f.flavor = None
inst = instantiateVariableFont(f, {"wght": 800, "opsz": 48})
buf = io.BytesIO(); inst.save(buf); data = buf.getvalue()
upem = inst["head"].unitsPerEm
gs = inst.getGlyphSet()
cmap = inst.getBestCmap()

face = hb.Face(data); font = hb.Font(face)
b = hb.Buffer(); b.add_str("burburınho"); b.guess_segment_properties()
hb.shape(font, b, {"kern": True, "liga": True})
order = inst.getGlyphOrder()
track = -0.035 * upem
x = 0; paths = []; dotless = None
for info, pos in zip(b.glyph_infos, b.glyph_positions):
    name = order[info.codepoint]
    pen = SVGPathPen(gs)
    from fontTools.pens.transformPen import TransformPen
    gs[name].draw(TransformPen(pen, (1, 0, 0, -1, x + pos.x_offset, 0)))
    paths.append(pen.getCommands())
    if name == cmap[0x0131]:
        bp = BoundsPen(gs); gs[name].draw(bp); dotless = (x + pos.x_offset, bp.bounds)
    x += pos.x_advance + track
width = x - track

# the font's own i: find its dot (the contour with the highest minimum y)
rp = DecomposingRecordingPen(gs); gs[cmap[ord("i")]].draw(rp)
contours, cur = [], []
for op, args in rp.value:
    cur.append((op, args))
    if op in ("closePath", "endPath"): contours.append(cur); cur = []
def ys(c): return [p[1] for _, a in c for p in a]
dot = max(contours, key=lambda c: min(ys(c)))
dot_bottom = min(ys(dot))
ox, (x0, y0, x1, y1) = dotless
stem_top = y1
gap = dot_bottom - stem_top
r = 0.1 * upem  # 0.2em diameter, as in the live wordmark
cx = ox + (x0 + x1) / 2
cy = stem_top + gap + r
bp = BoundsPen(gs)
asc = max(gs[cmap[ord(c)]].draw(bp) or bp.bounds[3] for c in "bh")
out = {"upem": upem, "width": width, "paths": " ".join(paths), "dot": {"cx": cx, "cy": -cy, "r": r}, "top": -max(asc, cy + r), "bottom": 0}
json.dump(out, open(sys.argv[2], "w"))
print(upem, round(width), round(cx), round(cy), round(r), "asc", asc, "gap", gap)
