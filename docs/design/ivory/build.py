import os
from PIL import Image, ImageDraw, ImageFont

font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 44)


def page(n):
    full = Image.open(n + ".png").convert("RGB")
    end = Image.open(n + "-end.png").convert("RGB")
    full.paste(end, (0, full.height - end.height))
    return full


def board(items, out, scale=0.5):
    ims = []
    for lab, n in items:
        if n.startswith("o-"):
            if not os.path.exists(n + ".png"):
                continue
            ims.append((lab, Image.open(n + ".png").convert("RGB")))
        else:
            ims.append((lab, page(n)))
    g, top = 44, 96
    o = Image.new("RGB", (sum(i.width for _, i in ims) + g * (len(ims) + 1), max(i.height for _, i in ims) + top + g), (220, 216, 208))
    d = ImageDraw.Draw(o)
    x = g
    for lab, i in ims:
        d.text((x + 6, 26), lab, fill=(38, 34, 27), font=font)
        o.paste(i, (x, top))
        x += i.width + g
    o = o.resize((int(o.width * scale), int(o.height * scale)))
    o.save(out)
    print(out, o.size)


board([("Home", "home"), ("This month", "month"), ("Compare months", "months")], "app-1.png")
board([("Projects", "projects"), ("One project", "project"), ("New project", "project-new"), ("Settings", "settings"), ("Import", "import")], "app-2.png")
board([("Add a transaction", "o-add"), ("Search", "o-search"), ("Settings, a section open", "o-settings-open")], "app-3.png", scale=0.6)
