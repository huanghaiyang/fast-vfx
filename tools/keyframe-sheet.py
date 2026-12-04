"""把一串关键帧拼成对照条带图。

python tools/keyframe-sheet.py <out.png> <cell 像素> <img1> <img2> ... 
"""
import sys, os
from PIL import Image, ImageDraw

out, cell = sys.argv[1], int(sys.argv[2])
files = sys.argv[3:]
cols = len(files)
img = Image.new("RGB", (cell * cols, cell), (8, 8, 10))
d = ImageDraw.Draw(img)
for i, f in enumerate(files):
    im = Image.open(f).convert("RGB").resize((cell, cell), Image.LANCZOS)
    img.paste(im, (i * cell, 0))
    d.text((i * cell + 8, 6), os.path.basename(f), fill=(255, 255, 0))
    d.rectangle([i * cell, 0, i * cell + cell - 1, cell - 1], outline=(40, 40, 50))
img.save(out)
print(out, img.size)
