// quarks 在构造粒子系统时会把 settings 深拷贝一遍，Texture 会被拍平成普通对象
// （uuid/name/image 都丢了 image，绑给 sampler2D 就是个死 uniform，采样恒 0）。
// 所以贴图不能随 settings 走，统一放进模块级注册表，settings 里只带 uuid 字符串。
export const uberfxTextures = new Map<string, any>()

export function uberfxTexKey(tex: any): string | null {
  if (!tex) return null
  if (typeof tex === 'string') return tex
  const id = tex.uuid || 'tex'
  uberfxTextures.set(id, tex)
  return id
}

export function uberfxTexGet(v: any): any {
  if (!v) return null
  if (typeof v === 'string') return uberfxTextures.get(v) || null
  return v.isTexture ? v : null
}
