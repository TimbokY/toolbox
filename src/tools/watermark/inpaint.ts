import type * as OrtTypes from 'onnxruntime-web'

export type ModelProgress =
  | { stage: 'model'; loaded: number; total: number; cached: boolean }
  | { stage: 'session' }
  | { stage: 'inference' }

const CACHE_NAME = 'toolbox-migan-v1'
const MODEL_PATH = 'models/migan_pipeline_v2.onnx'
const ORT_PATH = 'ort/'

let ortPromise: Promise<typeof OrtTypes> | null = null
let sessionPromise: Promise<OrtTypes.InferenceSession> | null = null

const resolveAsset = (relative: string) => new URL(relative, document.baseURI).href

async function loadOrt() {
  if (!ortPromise) {
    ortPromise = (async () => {
      // bundle 自带加载器；这里用 URL 动态加载，避免 Vite 处理 /public 下的文件。
      const ort = (await import(
        /* @vite-ignore */ resolveAsset(`${ORT_PATH}ort.wasm.bundle.min.mjs`)
      )) as typeof OrtTypes

      ort.env.wasm.wasmPaths = resolveAsset(ORT_PATH)
      // GitHub Pages 没有 COOP/COEP，无法使用 SharedArrayBuffer 多线程。
      ort.env.wasm.numThreads = 1
      ort.env.wasm.simd = true
      ort.env.logLevel = 'error'
      return ort
    })().catch((error) => {
      ortPromise = null
      throw error
    })
  }
  return ortPromise
}

export async function isModelCached() {
  if (typeof caches === 'undefined') return false
  try {
    const cache = await caches.open(CACHE_NAME)
    return Boolean(await cache.match(resolveAsset(MODEL_PATH)))
  } catch {
    return false
  }
}

async function fetchModel(onProgress: (progress: ModelProgress) => void) {
  const url = resolveAsset(MODEL_PATH)

  let cache: Cache | null = null
  try {
    cache = typeof caches === 'undefined' ? null : await caches.open(CACHE_NAME)
  } catch {
    cache = null
  }

  if (cache) {
    const cached = await cache.match(url)
    if (cached) {
      const buffer = await cached.arrayBuffer()
      onProgress({ stage: 'model', loaded: buffer.byteLength, total: buffer.byteLength, cached: true })
      return new Uint8Array(buffer)
    }
  }

  const response = await fetch(url)
  if (!response.ok) throw new Error(`模型下载失败（HTTP ${response.status}）`)

  const total = Number(response.headers.get('content-length')) || 0
  let buffer: Uint8Array

  if (response.body && total > 0) {
    const reader = response.body.getReader()
    const chunks: Uint8Array[] = []
    let loaded = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      loaded += value.byteLength
      onProgress({ stage: 'model', loaded, total, cached: false })
    }
    buffer = new Uint8Array(loaded)
    let offset = 0
    for (const chunk of chunks) {
      buffer.set(chunk, offset)
      offset += chunk.byteLength
    }
  } else {
    buffer = new Uint8Array(await response.arrayBuffer())
    onProgress({ stage: 'model', loaded: buffer.byteLength, total: buffer.byteLength, cached: false })
  }

  if (cache) {
    try {
      await cache.put(url, new Response(buffer.slice(0), { headers: { 'content-type': 'application/octet-stream' } }))
    } catch {
      // 配额不足或隐私模式：忽略缓存失败，下次重新下载即可
    }
  }

  return buffer
}

/** 复用同一个 ONNX Runtime 会话；失败时清空以便重试。 */
async function getSession(onProgress: (progress: ModelProgress) => void) {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const ort = await loadOrt()
      const model = await fetchModel(onProgress)
      onProgress({ stage: 'session' })
      return ort.InferenceSession.create(model, { executionProviders: ['wasm'] })
    })().catch((error) => {
      sessionPromise = null
      throw error
    })
  }
  return sessionPromise
}

const MAX_INPUT_SIDE = 2400

function clampInputSize(width: number, height: number) {
  const scale = Math.min(1, MAX_INPUT_SIDE / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    scale,
  }
}

export interface InpaintResult {
  imageData: ImageData
  /** 推理尺寸相对原图的缩放比例，用于把结果映射回原图 */
  scale: number
  /** 单次推理耗时（毫秒） */
  duration: number
}

/**
 * 用 MI-GAN 修复被 mask 标记的区域。
 * @param image 原图（会按最大边长缩放）
 * @param mask 与 image 同尺寸的掩膜，1 表示要移除，0 表示保留
 */
export async function inpaint(
  image: ImageData,
  mask: Uint8Array,
  onProgress: (progress: ModelProgress) => void,
): Promise<InpaintResult> {
  const ort = await loadOrt()
  const session = await getSession(onProgress)
  const size = clampInputSize(image.width, image.height)

  let source = image
  if (size.scale < 1) {
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('无法创建画布')
    ctx.imageSmoothingQuality = 'high'
    ctx.putImageData(image, 0, 0)
    const scaled = document.createElement('canvas')
    scaled.width = size.width
    scaled.height = size.height
    const scaledCtx = scaled.getContext('2d')
    if (!scaledCtx) throw new Error('无法创建画布')
    scaledCtx.imageSmoothingQuality = 'high'
    scaledCtx.drawImage(canvas, 0, 0, size.width, size.height)
    source = scaledCtx.getImageData(0, 0, size.width, size.height)
  } else {
    size.width = image.width
    size.height = image.height
  }

  const { width, height } = size
  const area = width * height

  if (mask.length !== area) {
    throw new Error('掩膜尺寸与图片不一致')
  }

  const chw = new Uint8Array(3 * area)
  for (let i = 0; i < area; i++) {
    const r = source.data[i * 4]
    const g = source.data[i * 4 + 1]
    const b = source.data[i * 4 + 2]
    chw[i] = r
    chw[area + i] = g
    chw[2 * area + i] = b
  }

  // MI-GAN 约定：mask 中 255 表示保留，0 表示需要修复
  const maskTensor = new Uint8Array(area)
  for (let i = 0; i < area; i++) {
    maskTensor[i] = mask[i] ? 0 : 255
  }

  const feeds: Record<string, OrtTypes.Tensor> = {
    image: new ort.Tensor('uint8', chw, [1, 3, height, width]),
    mask: new ort.Tensor('uint8', maskTensor, [1, 1, height, width]),
  }

  onProgress({ stage: 'inference' })
  const startedAt = performance.now()
  const outputs = await session.run(feeds)
  const duration = performance.now() - startedAt

  const output = outputs[session.outputNames[0]]
  const data = output.data as Uint8Array
  if (data.length !== 3 * area) {
    throw new Error('模型输出尺寸异常')
  }

  const result = new ImageData(width, height)
  for (let i = 0; i < area; i++) {
    result.data[i * 4] = data[i]
    result.data[i * 4 + 1] = data[area + i]
    result.data[i * 4 + 2] = data[2 * area + i]
    result.data[i * 4 + 3] = 255
  }

  return { imageData: result, scale: size.scale, duration }
}

