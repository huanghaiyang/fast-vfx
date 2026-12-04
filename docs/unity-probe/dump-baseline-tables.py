import json, math
d = json.load(open(r'D:\sgames\fast-vfx\docs\unity-probe\regression-baseline.json', encoding='utf-8'))
M = ['meanLum', 'bright60', 'cover', 'maskMean', 'peak', 'bboxW', 'bboxH']
for slug, p in d['presets'].items():
    u, ua, o, s = p['unity']['cam46'], p['unity']['auto'], p['ours']['full'], p['ours']['solo']
    r = p['ours_r21_baseline']['full']
    print('###', slug)
    print('metric      UnityCam46 UnityAuto OursFull OursSolo R21ours  | dCam46  dAuto')
    for k in M:
        rv = r.get(k)
        rs = f'{rv:8.4f}' if rv is not None else '     n/a'
        du = abs(o[k] - u[k]); da = abs(o[k] - ua[k])
        print(f'{k:10} {u[k]:9.4f} {ua[k]:9.4f} {o[k]:9.4f} {s[k]:9.4f} {rs} | {du:7.4f} {da:7.4f}')
    print('L1 cam46', p['deviation_cam46']['sumAbs'], ' L1 auto', p['deviation_auto']['sumAbs'])
    print()
