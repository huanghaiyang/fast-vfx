from PIL import Image, ImageDraw
import json, math

CAM = (0.916, 0.5696, 2.9005)
TGT = (0.0, 0.02, 0.0)
FOV = 46.0
W = H = 1024

def norm(v):
    l = math.sqrt(sum(x*x for x in v)) or 1.0
    return tuple(x/l for x in v)

def cross(a, b):
    return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])

def dot(a, b):
    return sum(x*y for x, y in zip(a, b))

f = norm(tuple(t-c for t, c in zip(TGT, CAM)))
r = norm(cross(f, (0, 1, 0)))
u = cross(r, f)
half = math.tan(math.radians(FOV) / 2)

def project(p):
    d = tuple(p[i]-CAM[i] for i in range(3))
    z = dot(d, f)
    if z <= 0:
        return None
    x = dot(d, r) / (z * half)
    y = dot(d, u) / (z * half)
    return (W/2 + x * W/2, H/2 - y * H/2)

probe = json.load(open('docs/probe-simple_flames.json', encoding='utf-8'))
im = Image.open('docs/unity-fire-solo-cam/simple_flames_04.png').convert('RGB')
dr = ImageDraw.Draw(im)
for s in probe['systems']:
    if not s['name'].startswith('Fire_Flames'):
        continue
    for p in s['particles']:
        q = project(tuple(p['p']))
        if not q:
            continue
        x, y = q
        # 半个尺寸 1.0 单位在屏幕上的像素半径（估算用）
        dr.line([(x-6, y), (x+6, y)], fill=(0, 255, 255), width=2)
        dr.line([(x, y-6), (x, y+6)], fill=(0, 255, 255), width=2)
im.save('docs/tmp-probe-overlay.png')
print('ok')
