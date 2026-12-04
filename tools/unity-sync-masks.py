# 已废弃：以前会给贴图库里每张图无差别生成 <名字>_mask.png（含法线图、含透明边的图），
# 而且源图本身就是重新编码过的，白边/色偏会被一起搬进 mask。
# 现在只对 alpha-override.json 里真正当 _AlphaOverride 用的贴图生成 mask，
# 源图是包里 asset 的原始字节，见 tools/unity-sync-textures.py。
import sys

print('请改用: python tools/unity-sync-textures.py（mask 已在其中生成）', file=sys.stderr)
sys.exit(1)
