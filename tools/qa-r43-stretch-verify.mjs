// 缺口 24 一次性只读静态自检。不启动浏览器/服务，不修改任何工程文件。
// 验证唯一被改的 shader 在【未定义 ZERO_SPEED_STRETCH】时与 r42(git HEAD) 逐字一致，
// 且【定义后】非零速公式一字未改、零速分支方向/长度建模符合 QuadProbe 真值。
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';

const REL = 'src/vendor/quarks/three/shaders/stretched_bb_particle_vert.glsl.ts';
const root = path.resolve(import.meta.dirname ?? path.dirname(new URL(import.meta.url).pathname), '..');
// git 仓库存 LF、Windows 工作区是 CRLF：统一归一化后再做逐字对比，避免把换行转换误判为内容改动。
const cur = fs.readFileSync(path.join(root, REL), 'utf8').replace(/\r\n/g, '\n');
const r42 = execFileSync('git', ['show', `HEAD:${REL}`], {cwd: root, encoding: 'utf8'}).replace(/\r\n/g, '\n');

// 取出 GLSL 模板字符串内容（末尾的 /* ... */ 是 TS 块注释，不在模板内，含伪 #ifndef，不参与预处理）
function extractGlsl(ts) {
    const m = /export default \/\* glsl \*\/ `([\s\S]*?)`;/.exec(ts);
    if (!m) throw new Error('无法定位 GLSL 模板字符串');
    return m[1];
}

// 极简 GLSL 条件预处理器：仅处理 #ifdef/#ifndef/#else/#endif，输出 active 分支的原文行。
// 指令行本身不输出（等价于编译前的条件裁切），其余行（含 #include / #define）原样保留。
function pp(glsl, defines) {
    const out = [];
    const stack = [];
    let active = true;
    for (const raw of glsl.split('\n')) {
        const line = raw.replace(/\r$/, ''); // 工程文件为 CRLF，JS 正则的 . 不吃 \r
        const m = /^\s*#\s*(ifdef|ifndef|else|endif)\b\s*(.*)$/.exec(line);
        if (m) {
            const dir = m[1], name = m[2].trim().split(/\s+/)[0];
            if (dir === 'ifdef' || dir === 'ifndef') {
                const cond = defines.has(name) !== (dir === 'ifndef');
                stack.push({parent: active, taken: cond});
                active = active && cond;
            } else if (dir === 'else') {
                const top = stack[stack.length - 1];
                active = top.parent && !top.taken;
                top.taken = true;
            } else if (dir === 'endif') {
                active = stack.pop().parent;
            }
            continue; // 指令行不进入输出
        }
        if (active) out.push(line); // 输出归一化后的行，两版本同一处理，逐字可比
    }
    if (stack.length) throw new Error('#ifdef/#endif 未配对');
    return out.join('\n');
}

let pass = 0, fail = 0;
const check = (name, cond, extra = '') => {
    console.log(`${cond ? '[PASS]' : '[FAIL]'} ${name}${extra ? ' :: ' + extra : ''}`);
    cond ? pass++ : fail++;
};

const gCur = extractGlsl(cur);
const g42 = extractGlsl(r42);

// 1) 核心：未定义 ZERO_SPEED_STRETCH 时，四种 define 组合下与 r42 逐字一致
for (const defs of [[], ['USE_SKEW'], ['SOMETHING_ELSE'], ['USE_SKEW', 'SOMETHING_ELSE']]) {
    const D = new Set(defs);
    const a = pp(gCur, D), b = pp(g42, D);
    check(`逐字等价 defines={${defs.join(',') || '∅'}}`, a === b,
        a === b ? `${a.length} chars` : `cur=${a.length} r42=${b.length}`);
}

// 2) 模板外(TS 包装 + 末尾块注释)也逐字未动
const outsideCur = cur.replace(extractGlsl(cur), '<<GLSL>>');
const outside42 = r42.replace(extractGlsl(r42), '<<GLSL>>');
check('TS 包装 / 末尾注释块逐字未动', outsideCur === outside42);

// 3) r42 基线本身不含 ZERO_SPEED_STRETCH（证明这是净新增的 A/B 门禁）
check('r42 基线不含 ZERO_SPEED_STRETCH', !/ZERO_SPEED_STRETCH/.test(r42));

// 4) 定义后：非零速公式一字不改地留在 else 分支
const L1 = '    mvPosition.xyz += position.y * normalize(cross(mvPosition.xyz, viewVelocity)) * avgSize; // switch the cross to  match unity implementation';
const L2 = '    mvPosition.xyz -= (position.x + 0.5) * viewVelocity * (1.0 + lengthFactor / vlength) * avgSize; // minus position.x to match unity implementation';
const S1 = '    vec3 projVelocity =  dot(scaledPos, viewVelocity) * viewVelocity / vlength;';
const S2 = '    mvPosition.xyz += scaledPos + projVelocity * (speedFactor / avgSize + lengthFactor / vlength);';
const ppNew = pp(gCur, new Set(['ZERO_SPEED_STRETCH']));
const ppNewSkew = pp(gCur, new Set(['ZERO_SPEED_STRETCH', 'USE_SKEW']));
check('定义后非 SKEW：原第 1 行逐字保留', ppNew.includes(L1));
check('定义后非 SKEW：原第 2 行逐字保留', ppNew.includes(L2));
check('定义后 USE_SKEW：原 skew 两行逐字保留', ppNewSkew.includes(S1) && ppNewSkew.includes(S2));
check('定义后非 SKEW：vlength 阈值分支存在', /if \(vlength < ZERO_SPEED_EPS\)/.test(ppNew));
check('定义后 USE_SKEW：vlength 阈值分支存在', /if \(vlength < ZERO_SPEED_EPS\)/.test(ppNewSkew));
check('定义后 else 分支紧随零速分支（原公式在 else 内）',
    /\}\s*else\s*\{\s*\n\s*mvPosition\.xyz \+= position\.y/.test(ppNew));

// 5) 零速建模：方向 / 长度 / 面向相机 三条断言
check('长轴取本地 -Z 经 normalMatrix 变换',
    /normalize\(normalMatrix \* vec3\(0\.0, 0\.0, -1\.0\)\)/.test(gCur));
check('长边 = size.y * lengthFactor（带符号，负 lengthScale 自动镜像）',
    /\(size\.y \* lengthFactor\)/.test(gCur));
check('短边 = size.x 且由 cross(viewDir, longAxis) 面向相机',
    /position\.y \* shortDir \* size\.x/.test(gCur) && /cross\(viewDir, longAxis\)/.test(gCur));
check('短轴退化有兜底', /abs\(longAxis\.y\) < 0\.9/.test(gCur));

// 6) 预处理后的 GLSL 大括号 / 圆括号配平（粗略语法自检）
for (const [name, g] of [['r42', pp(g42, new Set())], ['新-未定义', pp(gCur, new Set())],
                         ['新-定义', ppNew], ['新-定义+USE_SKEW', ppNewSkew]]) {
    const bal = (s, a, b) => (s.split(a).length - s.split(b).length);
    const ok = bal(g, '{', '}') === 0 && bal(g, '(', ')') === 0;
    check(`括号配平 ${name}`, ok, `{}=${bal(g, '{', '}')} ()=${bal(g, '(', ')')}`);
}

// 7) 输出定义后的关键 diff 片段，供报告引用
console.log('\n----- 定义 ZERO_SPEED_STRETCH 后 main() 片段 -----');
const lines = ppNew.split('\n');
const s = lines.findIndex((l) => l.includes('void main()'));
console.log(lines.slice(s, s + 22).join('\n'));

console.log(`\n结果: ${pass} PASS / ${fail} FAIL`);
process.exitCode = fail ? 1 : 0;
