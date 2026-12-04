// 把 onnxruntime-web 的 wasm 运行时复制到 public/ort/，供浏览器按需加载。
// 这些文件体积较大（约 14MB），不提交到 git，由 postinstall / predev / prebuild 同步。
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const source = join(root, 'node_modules', 'onnxruntime-web', 'dist')
const target = join(root, 'public', 'ort')

const files = [
  // 入口 bundle（自带加载逻辑，运行时会按需 import 下面的 .mjs）
  'ort.wasm.bundle.min.mjs',
  'ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.wasm',
]

if (!existsSync(source)) {
  console.log('[sync-ort] node_modules/onnxruntime-web 不存在，跳过')
  process.exit(0)
}

mkdirSync(target, { recursive: true })
for (const file of files) {
  const from = join(source, file)
  const to = join(target, file)
  if (existsSync(to) && statSync(to).size === statSync(from).size) continue
  copyFileSync(from, to)
  console.log(`[sync-ort] copied ${file}`)
}
