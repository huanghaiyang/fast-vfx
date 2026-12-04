// 一次性只读诊断脚本（缺口 24）。不修改任何工程文件，不启动浏览器/服务。
// 用途：从 unity-api / effects 两份 dump 里抽取 StretchedBillBoard 层的
//       lengthScale / size3D / sizeXYZ / mode / spin.stretch，供 shader 长度公式推导。
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname ?? path.dirname(new URL(import.meta.url).pathname), '..');
const files = [
    'public/unity-presets/unity-api/holy_trail.json',
    'public/unity-presets/effects/holy_trail.vfx.json',
    'public/unity-presets/unity-api/rock_pulsing_wall.json',
    'public/unity-presets/effects/rock_pulsing_wall.vfx.json',
];

const num = (v) => (typeof v === 'number' ? v : Array.isArray(v) ? undefined : undefined);
const cv = (c) => {
    if (c == null) return undefined;
    if (typeof c === 'number') return c;
    return c.constant ?? c.max ?? c.constantMax ?? undefined;
};

for (const f of files) {
    const abs = path.join(root, f);
    if (!fs.existsSync(abs)) { console.log(`[MISS] ${f}`); continue; }
    const j = JSON.parse(fs.readFileSync(abs, 'utf8'));
    const systems = Array.isArray(j) ? j : (j.systems ?? j.effects ?? j.objects ?? []);
    console.log(`\n===== ${f} =====`);
    console.log('topKeys:', Object.keys(j).slice(0, 20).join(','), ' systems:', systems.length);
    if (systems.length) console.log('sys0 keys:', Object.keys(systems[0]).slice(0, 60).join(','));

    systems.forEach((s, i) => {
        const r = s.render ?? s.renderer ?? {};
        const spin = s.spin ?? {};
        const mode = r.mode ?? s.renderMode ?? s.mode;
        // 只打印疑似 Stretch(mode=1) 或带 stretch/lengthScale 非零的层
        const ls = r.lengthScale ?? r.lengthScale2D ?? s.lengthScale;
        const isStretch = mode === 1 || mode === 'StretchedBillBoard' || mode === 'stretch'
            || (typeof spin.stretch === 'number' && spin.stretch > 0)
            || (typeof ls === 'number' && ls !== 0 && ls !== 1);
        if (!isStretch) return;
        const size3D = s.size3D ?? r.size3D;
        console.log(
            `idx=${i} name=${s.name ?? s.goPath ?? '?'} mode=${mode} ls=${ls} spinStretch=${spin.stretch}`,
            `size3D=${size3D}`,
            `size=${cv(s.size)} sizeX=${cv(s.sizeX)} sizeY=${cv(s.sizeY)} sizeZ=${cv(s.sizeZ)}`,
            `align=${r.align ?? s.align} hidden=${r.hidden}`,
            `startSpeed=${cv(s.startSpeed ?? s.speed)} rate=${cv(s.rateOverTime ?? s.emission?.rateOverTime)}`,
        );
    });
}
