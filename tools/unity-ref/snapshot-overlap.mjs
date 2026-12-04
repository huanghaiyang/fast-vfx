// 复核 #2 Radial_Flare2_add：屏幕空间精灵两两覆盖圆重叠、alpha 叠加、近白核心占比。
import fs from 'node:fs';
const dir = 'D:/sgames/fast-vfx/docs/unity-probe/particle-snapshots/1_character_speed_buff_loop/Radial_Flare2_add/';
for (const fr of ['frame_06.json', 'frame_07.json']) {
  const j = JSON.parse(fs.readFileSync(dir + fr, 'utf8'));
  const ps = j.particles.filter(p => p.screen);
  let pairs = 0, maxSum = 0;
  const ov = [];
  for (let i = 0; i < ps.length; i++) {
    for (let k = i + 1; k < ps.length; k++) {
      const a = ps[i], b = ps[k];
      const ra = a.screen.sizePx / 2, rb = b.screen.sizePx / 2;
      const d = Math.hypot(a.screen.x - b.screen.x, a.screen.y - b.screen.y);
      if (d < ra + rb) {
        pairs++;
        const al = a.currentColor[3] + b.currentColor[3];
        maxSum = Math.max(maxSum, al);
        ov.push({ i, k, d: +d.toFixed(1), ra: +ra.toFixed(1), rb: +rb.toFixed(1), sum: +al.toFixed(2) });
      }
    }
  }
  const a1 = ps.filter(p => p.currentColor[3] >= 0.999).length;
  const aMax = Math.max(...ps.map(p => p.currentColor[3]));
  const sx = ps.map(p => p.screen.x), sy = ps.map(p => p.screen.y), sz = ps.map(p => p.screen.sizePx);
  console.log(fr, 'n=' + ps.length, 'overlapPairs=' + pairs, 'maxAlphaSum=' + maxSum.toFixed(2),
    'alpha1.0=' + a1, 'maxAlpha=' + aMax.toFixed(3),
    'x[' + Math.min(...sx).toFixed(1) + ',' + Math.max(...sx).toFixed(1) + ']',
    'y[' + Math.min(...sy).toFixed(1) + ',' + Math.max(...sy).toFixed(1) + ']',
    'sizePx[' + Math.min(...sz).toFixed(1) + ',' + Math.max(...sz).toFixed(1) + ']');
  if (ov.length) console.log(' overlaps', JSON.stringify(ov));
}
