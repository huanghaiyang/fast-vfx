import sys, os
from PIL import Image

# 用法: python tools/cmp-sheet.py <out.png> <unityDir> <fxDir> <count>
out = sys.argv[1]
u = sys.argv[2]
f = sys.argv[3]
n = int(sys.argv[4])
cols = n
cell = 512

rows = []
for d in (u, f):
    row = []
    files = sorted(f for f in os.listdir(d) if f.lower().endswith('.png'))
    for i in range(n):
        p = os.path.join(d, files[i]) if i < len(files) else None
        im = Image.open(p).convert('RGB').resize((cell, cell)) if p else Image.new('RGB', (cell, cell))
        row.append(im)
    rows.append(row)

sheet = Image.new('RGB', (cell * cols, cell * len(rows)), (0, 0, 0))
for r, row in enumerate(rows):
    for c, im in enumerate(row):
        sheet.paste(im, (c * cell, r * cell))
sheet.save(out)
print('saved', out, sheet.size)
