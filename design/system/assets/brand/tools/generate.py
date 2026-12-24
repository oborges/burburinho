# Generates every brand SVG from the symbol geometry and the outlined wordmark (wordmark.json, from outline.py).
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.dirname(HERE)
os.makedirs(OUT, exist_ok=True)
W = json.load(open(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "wordmark.json")))
INK, COBALT, PAPER, NIGHT, COBALT_NIGHT, WHITE = "#15171F", "#1F44D6", "#F3F1EC", "#101634", "#8CA2FF", "#FFFFFF"
DOTS = [(8,7,3.3),(16,7,3.3),(24,7,3.3),(8,15,3.3),(16,15,3.3),(24,15,3.3),(8,23,3.3),(16,23,3.3),(24,23,3.3),(3.6,29.2,2.3)]
# Optical version for 16px: 4px dots on a 5px pixel grid, a 2px tail. Every edge lands on a whole pixel.
DOTS16 = [(x,y,2) for y in (2,7,12) for x in (4,9,14)] + [(1,15,1)]
HEAD = '<svg xmlns="http://www.w3.org/2000/svg"'
def g(v): return f"{v:.2f}".rstrip("0").rstrip(".")
def dots(ds, base, centre, s=1, tx=0, ty=0):
    return "".join(f'<circle cx="{g(tx+x*s)}" cy="{g(ty+y*s)}" r="{g(r*s)}" fill="{centre if i==4 else base}"/>' for i,(x,y,r) in enumerate(ds))
def write(name, body, vb, title):
    open(f"{OUT}/{name}", "w").write(f'{HEAD} viewBox="{vb}" role="img" aria-labelledby="t"><title id="t">{title}</title>{body}</svg>\n')

TONES = {"": (INK, COBALT), "-dark": (PAPER, COBALT_NIGHT), "-mono": (INK, INK), "-mono-white": (WHITE, WHITE)}
for suf,(base,centre) in TONES.items():
    write(f"symbol{suf}.svg", dots(DOTS, base, centre), "0 0 32 32", "Burburinho")
    write(f"symbol-16{suf}.svg", dots(DOTS16, base, centre), "0 0 16 16", "Burburinho")

# wordmark: outlined glyphs, dot of the i in cobalt
TOP = -800; BOT = 16; PAD = 0
def wordmark(base, dotc, tx=0, ty=0):
    d = W["dot"]
    return f'<g transform="translate({g(tx)} {g(ty)})"><path fill="{base}" d="{W["paths"]}"/><circle cx="{g(d["cx"])}" cy="{g(d["cy"])}" r="{g(d["r"])}" fill="{dotc}"/></g>'
ww = W["width"]
for suf,(base,centre) in TONES.items():
    write(f"wordmark{suf}.svg", wordmark(base, centre), f"-10 {TOP} {g(ww+20)} {BOT-TOP}", "Burburinho")

# primary logo: horizontal lockup. Symbol box 1.15em, gap .42em, grid centred on the middle of the ascender.
S = 1150/32; GAP = 420
sym_x = 0; grid_cy = -355
sym_ty = grid_cy - 15*S
word_x = 1150 + GAP
top = min(sym_ty + 3.7*S, TOP); bot = sym_ty + 31.5*S
for suf,(base,centre) in TONES.items():
    body = dots(DOTS, base, centre, S, sym_x, sym_ty) + wordmark(base, centre, word_x, 0)
    write(f"logo{suf}.svg", body, f"0 {g(top-10)} {g(word_x+ww+10)} {g(bot-top+20)}", "Burburinho")

# stacked: symbol above the wordmark, for square spaces
SS = 2200/32
for suf,(base,centre) in TONES.items():
    sx = ww/2 - 16*SS
    body = dots(DOTS, base, centre, SS, sx, -800-2300) + wordmark(base, centre, 0, 0)
    write(f"logo-stacked{suf}.svg", body, f"-40 {-800-2300+3*SS-40} {g(ww+80)} {g(2300+800-3*SS+80+16)}", "Burburinho")

# favicon: optical 16px geometry, adapts to the browser's light or dark tab strip
fav = f'''{HEAD} viewBox="0 0 16 16"><style>circle{{fill:{INK}}}.c{{fill:{COBALT}}}@media (prefers-color-scheme:dark){{circle{{fill:{PAPER}}}.c{{fill:{COBALT_NIGHT}}}}}</style>''' + "".join(f'<circle{" class=\"c\"" if i==4 else ""} cx="{x}" cy="{y}" r="{r}"/>' for i,(x,y,r) in enumerate(DOTS16)) + "</svg>\n"
open(f"{OUT}/favicon.svg","w").write(fav)

# application icon: white crowd on cobalt; the maskable variant keeps the crowd inside the 80% safe zone.
def app(bg, base, centre, rx, name, scale=.62):
    s = 512*scale/32; tx = 256 - 16*s + 0.6*s; ty = 256 - 17.6*s
    body = (f'<rect width="512" height="512" rx="{rx}" fill="{bg}"/>' if rx is not None else f'<rect width="512" height="512" fill="{bg}"/>') + dots(DOTS, base, centre, s, tx, ty)
    write(name, body, "0 0 512 512", "Burburinho")
app(COBALT, WHITE, WHITE, 112, "app-icon.svg")
app(COBALT, WHITE, WHITE, None, "app-icon-maskable.svg", .5)
app(NIGHT, PAPER, COBALT_NIGHT, 112, "app-icon-dark.svg")
app(PAPER, INK, COBALT, 112, "app-icon-light.svg")
print(sorted(os.listdir(OUT)))
