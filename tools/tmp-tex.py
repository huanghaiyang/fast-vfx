import sys
from PIL import Image

for p in sys.argv[1:]:
    im = Image.open(p)
    print(p.split('\\')[-1], im.size, im.mode)
    px = im.convert('RGBA')
    w, h = px.size
    for c, i in (('R', 0), ('G', 1), ('B', 2), ('A', 3)):
        vals = [px.getpixel((x, y))[i] for x in range(0, w, 8) for y in range(0, h, 8)]
        print('   ', c, 'mean %.1f min %d max %d' % (sum(vals) / len(vals), min(vals), max(vals)))
    print('    corners', px.getpixel((1, 1)), px.getpixel((w - 2, h - 2)), 'center', px.getpixel((w // 2, h // 2)))
