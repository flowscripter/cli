import json, sys
from PIL import Image, ImageDraw, ImageFont

CW, CH = 12, 24
ORANGE, BLUE = (0xFF, 0x6B, 0x35), (0x00, 0x5F, 0x8B)
MONO = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf", 20)
SUB = [("\u2514", ORANGE), ("(", ORANGE), ("\u25cf", BLUE), ("-", ORANGE), ("\u25cf", BLUE), (")", ORANGE), ("\u2510", ORANGE)]

# quadrant bits: 1=UL 2=UR 4=LL 8=LR
QUAD = {"\u2596": 4, "\u2597": 8, "\u2598": 1, "\u259d": 2, "\u259a": 9, "\u259e": 6,
        "\u2599": 13, "\u259b": 7, "\u259c": 11, "\u259f": 14, "\u2580": 3, "\u2584": 12,
        "\u2588": 15, "\u258c": 5, "\u2590": 10}
# light box drawing: directions N E S W
BOX = {"\u2500": "EW", "\u2502": "NS", "\u2574": "W", "\u2576": "E", "\u2575": "N", "\u2577": "S",
       "\u251c": "NES", "\u2524": "NSW", "\u252c": "ESW", "\u2534": "NEW", "\u253c": "NESW",
       "\u250c": "ES", "\u2510": "SW", "\u2514": "NE", "\u2518": "NW"}
ARC = {"\u256d": "ES", "\u256e": "SW", "\u2570": "NE", "\u256f": "NW"}
LW = 2

def cell(d, ch, x, y, fg):
    if ch == " ":
        return
    if ch in QUAD:
        b = QUAD[ch]
        for bit, (dx, dy) in ((1, (0, 0)), (2, (1, 0)), (4, (0, 1)), (8, (1, 1))):
            if b & bit:
                d.rectangle([x + dx * CW // 2, y + dy * CH // 2, x + (dx + 1) * CW // 2 - 1, y + (dy + 1) * CH // 2 - 1], fill=fg)
        return
    cx, cy = x + CW // 2 - 1, y + CH // 2 - 1
    if ch in BOX:
        for k in BOX[ch]:
            if k == "N": d.rectangle([cx, y, cx + LW - 1, cy + LW - 1], fill=fg)
            if k == "S": d.rectangle([cx, cy, cx + LW - 1, y + CH - 1], fill=fg)
            if k == "W": d.rectangle([x, cy, cx + LW - 1, cy + LW - 1], fill=fg)
            if k == "E": d.rectangle([cx, cy, x + CW - 1, cy + LW - 1], fill=fg)
        return
    if ch in ARC:
        a = ARC[ch]
        r = CW // 2
        # arc tangent to the two half-lines, then straight runs to the cell edges
        ox = cx + (r if "E" in a else -r)
        oy = cy + (r if "S" in a else -r)
        start = {"ES": 180, "SW": 270, "NE": 90, "NW": 0}[a]
        d.arc([ox - r, oy - r, ox + r + LW - 1, oy + r + LW - 1], start, start + 90, fill=fg, width=LW)
        if "E" in a: d.rectangle([ox, cy, x + CW - 1, cy + LW - 1], fill=fg)
        if "W" in a: d.rectangle([x, cy, ox + LW - 1, cy + LW - 1], fill=fg)
        if "S" in a: d.rectangle([cx, oy, cx + LW - 1, y + CH - 1], fill=fg)
        if "N" in a: d.rectangle([cx, y, cx + LW - 1, oy + LW - 1], fill=fg)
        return
    d.text((x, y + 1), ch, font=MONO, fill=fg)

def block(lines, bg):
    w = max(len(l) for l in lines)
    sub_x = (w - len(SUB)) // 2
    rows = len(lines) + 2
    im = Image.new("RGB", ((w + 4) * CW, (rows + 2) * CH), bg)
    d = ImageDraw.Draw(im)
    for r, line in enumerate(lines):
        for c, ch in enumerate(line):
            cell(d, ch, (c + 2) * CW, (r + 1) * CH, ORANGE)
    for i, (ch, col) in enumerate(SUB):
        cell(d, ch, (sub_x + i + 2) * CW, (len(lines) + 2) * CH, col)
    return im

data = json.load(open(sys.argv[1]))
outdir = sys.argv[2]
for font, texts in data.items():
    tiles = []
    for bg in ((0, 0, 0), (255, 255, 255)):
        for t in texts:
            lines = t.split("\n")
            while lines and not lines[-1].strip(): lines.pop()
            while lines and not lines[0].strip(): lines.pop(0)
            tiles.append(block(lines, bg))
    W = max(t.width for t in tiles)
    out = Image.new("RGB", (W, sum(t.height for t in tiles)), (128, 128, 128))
    y = 0
    for t in tiles:
        bgc = t.getpixel((0, 0))
        out.paste(Image.new("RGB", (W, t.height), bgc), (0, y))
        out.paste(t, (0, y)); y += t.height
    name = font.lower().replace(" ", "-")
    out.save(f"{outdir}/{name}.png")
    print(name, out.size)
