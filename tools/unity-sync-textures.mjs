// 已废弃：早期版本把 Unity 侧 TexExport 用 RenderTexture + ReadPixels + EncodeToPNG
// 重新编码的 PNG 当唯一真源，会引入白边、sRGB/线性色偏，并把法线图/遮罩重采样坏掉。
// 现在直接拷贝 Unity 包 <guid>/asset 里的原始字节，见 tools/unity-sync-textures.py。
console.error('请改用: python tools/unity-sync-textures.py')
process.exit(1)
