import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Download,
  Eraser,
  ImagePlus,
  Paintbrush,
  RotateCcw,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react'
import { inpaint, isModelCached, type ModelProgress } from './inpaint'
import './watermark.css'

type Phase = 'empty' | 'editing' | 'running' | 'done'
type Tool = 'brush' | 'eraser'

interface Source {
  url: string
  name: string
  width: number
  height: number
}

interface RunState {
  progress: ModelProgress | null
  startedAt: number
  elapsed: number
}

const MAX_DISPLAY_SIDE = 1400
const MAX_UNDO = 20

const clampInputSize = (width: number, height: number) => {
  const scale = Math.min(1, 2400 / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

const makeFilename = (date = new Date()) => {
  const pad = (value: number) => String(value).padStart(2, '0')
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}`
  return `去水印_${stamp}.jpg`
}

export default function WatermarkTool() {
  const [phase, setPhase] = useState<Phase>('empty')
  const [source, setSource] = useState<Source | null>(null)
  const [tool, setTool] = useState<Tool>('brush')
  const [brushSize, setBrushSize] = useState(28)
  const [hasMask, setHasMask] = useState(false)
  const [undoCount, setUndoCount] = useState(0)
  const [modelCached, setModelCached] = useState(false)
  const [run, setRun] = useState<RunState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [resultImage, setResultImage] = useState<ImageData | null>(null)
  const [resultSize, setResultSize] = useState<{ width: number; height: number } | null>(null)
  const [showOriginal, setShowOriginal] = useState(false)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const imageCanvasRef = useRef<HTMLCanvasElement>(null)
  const maskCanvasRef = useRef<HTMLCanvasElement>(null)
  const resultCanvasRef = useRef<HTMLCanvasElement>(null)
  const cursorRef = useRef<HTMLSpanElement>(null)
  const preparedRef = useRef<{ url: string; width: number; height: number } | null>(null)
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null)
  const undoStackRef = useRef<ImageData[]>([])
  const drawingRef = useRef<{ pointerId: number; lastX: number; lastY: number } | null>(null)
  const sourceRef = useRef<Source | null>(null)
  const errorTimerRef = useRef<number | null>(null)

  const displaySize = source
    ? (() => {
        const scale = Math.min(1, MAX_DISPLAY_SIDE / Math.max(source.width, source.height))
        return {
          width: Math.max(1, Math.round(source.width * scale)),
          height: Math.max(1, Math.round(source.height * scale)),
        }
      })()
    : null

  useEffect(() => {
    sourceRef.current = source
  }, [source])

  useEffect(() => {
    void isModelCached().then(setModelCached)
  }, [])

  useEffect(
    () => () => {
      if (sourceRef.current) URL.revokeObjectURL(sourceRef.current.url)
      if (errorTimerRef.current) window.clearTimeout(errorTimerRef.current)
    },
    [],
  )

  const resetMask = useCallback(() => {
    const canvas = maskCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    undoStackRef.current = []
    setUndoCount(0)
    setHasMask(false)
  }, [])

  const loadFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('image/')) {
        setError('请选择图片文件')
        return
      }
      if (sourceRef.current) URL.revokeObjectURL(sourceRef.current.url)
      const url = URL.createObjectURL(file)
      try {
        const image = await new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image()
          img.onload = () => resolve(img)
          img.onerror = () => reject(new Error('图片解码失败'))
          img.src = url
        })
        if (!image.naturalWidth || !image.naturalHeight) throw new Error('图片尺寸无效')
        undoStackRef.current = []
        setUndoCount(0)
        setHasMask(false)
        setResultSize(null)
        setResultImage(null)
        setError(null)
        setPhase('editing')
        setSource({
          url,
          name: file.name.replace(/\.[^.]+$/, '') || '图片',
          width: image.naturalWidth,
          height: image.naturalHeight,
        })
      } catch (err) {
        URL.revokeObjectURL(url)
        setError((err as Error).message)
      }
    },
    [],
  )

  // 把图片和画布尺寸对齐到显示尺寸。
  // 用 preparedRef 记录「已经为哪张图准备过」，而不是只看尺寸：
  // 否则换一张同尺寸的图、或画布重新挂载时会误判为已就绪，导致涂抹坐标错位。
  useEffect(() => {
    if (!source || !displaySize) return
    const imageCanvas = imageCanvasRef.current
    const maskCanvas = maskCanvasRef.current
    if (!imageCanvas || !maskCanvas) return
    const prepared = preparedRef.current
    const ready =
      prepared &&
      prepared.url === source.url &&
      prepared.width === displaySize.width &&
      prepared.height === displaySize.height &&
      imageCanvas.width === displaySize.width &&
      imageCanvas.height === displaySize.height &&
      maskCanvas.width === displaySize.width &&
      maskCanvas.height === displaySize.height
    if (ready) return

    preparedRef.current = { url: source.url, width: displaySize.width, height: displaySize.height }
    imageCanvas.width = displaySize.width
    imageCanvas.height = displaySize.height
    maskCanvas.width = displaySize.width
    maskCanvas.height = displaySize.height
    const imageCtx = imageCanvas.getContext('2d')
    const maskCtx = maskCanvas.getContext('2d')
    if (!imageCtx || !maskCtx) return
    const image = new Image()
    image.onload = () => {
      imageCtx.imageSmoothingQuality = 'high'
      imageCtx.clearRect(0, 0, imageCanvas.width, imageCanvas.height)
      imageCtx.drawImage(image, 0, 0, imageCanvas.width, imageCanvas.height)
    }
    image.src = source.url
    maskCtx.clearRect(0, 0, maskCanvas.width, maskCanvas.height)
    undoStackRef.current = []
    setUndoCount(0)
    setHasMask(false)
  }, [source, displaySize])

  // 结果画布在「完成」阶段才挂载，挂载后把结果画上去
  useEffect(() => {
    if (phase !== 'done' || !resultImage) return
    const canvas = resultCanvasRef.current
    if (!canvas) return
    canvas.width = resultImage.width
    canvas.height = resultImage.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.putImageData(resultImage, 0, 0)
  }, [phase, resultImage])

  const pushUndo = useCallback(() => {
    const canvas = maskCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    undoStackRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height))
    if (undoStackRef.current.length > MAX_UNDO) undoStackRef.current.shift()
    setUndoCount(undoStackRef.current.length)
  }, [])

  const undo = useCallback(() => {
    const canvas = maskCanvasRef.current
    const snapshot = undoStackRef.current.pop()
    if (!canvas || !snapshot) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.putImageData(snapshot, 0, 0)
    setUndoCount(undoStackRef.current.length)
    setHasMask(undoStackRef.current.length > 0)
  }, [])

  const updateCursor = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      const stage = stageRef.current
      const cursor = cursorRef.current
      if (!stage || !cursor) return
      const rect = stage.getBoundingClientRect()
      const x = event.clientX - rect.left
      const y = event.clientY - rect.top
      lastPointerRef.current = { x, y }
      cursor.style.width = `${brushSize}px`
      cursor.style.height = `${brushSize}px`
      cursor.style.left = `${x}px`
      cursor.style.top = `${y}px`
      cursor.style.opacity = '1'
    },
    [brushSize],
  )

  const hideCursor = useCallback(() => {
    lastPointerRef.current = null
    if (cursorRef.current) cursorRef.current.style.opacity = '0'
  }, [])

  // 拖动滑杆时，如果指针仍在画布上，同步更新圆环大小
  useEffect(() => {
    const cursor = cursorRef.current
    const point = lastPointerRef.current
    if (!cursor || !point) return
    cursor.style.width = `${brushSize}px`
    cursor.style.height = `${brushSize}px`
  }, [brushSize])

  const pointFromEvent = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = maskCanvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
      scaleX,
    }
  }

  const startStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (phase !== 'editing') return
    updateCursor(event)
    const point = pointFromEvent(event)
    if (!point) return
    event.currentTarget.setPointerCapture(event.pointerId)
    pushUndo()
    drawingRef.current = { pointerId: event.pointerId, lastX: point.x, lastY: point.y }

    const ctx = maskCanvasRef.current?.getContext('2d')
    if (!ctx) return
    ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over'
    ctx.strokeStyle = 'rgba(226, 87, 59, 0.55)'
    ctx.fillStyle = 'rgba(226, 87, 59, 0.55)'
    ctx.lineWidth = brushSize * point.scaleX
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.arc(point.x, point.y, ctx.lineWidth / 2, 0, Math.PI * 2)
    ctx.fill()
    setHasMask(true)
  }

  const moveStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (phase === 'editing') updateCursor(event)
    const drawing = drawingRef.current
    if (!drawing || drawing.pointerId !== event.pointerId) return
    const point = pointFromEvent(event)
    const ctx = maskCanvasRef.current?.getContext('2d')
    if (!point || !ctx) return
    ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over'
    ctx.strokeStyle = 'rgba(226, 87, 59, 0.55)'
    ctx.lineWidth = brushSize * point.scaleX
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(drawing.lastX, drawing.lastY)
    ctx.lineTo(point.x, point.y)
    ctx.stroke()
    drawing.lastX = point.x
    drawing.lastY = point.y
  }

  const endStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drawing = drawingRef.current
    if (!drawing || drawing.pointerId !== event.pointerId) return
    drawingRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const runInpaint = async () => {
    const maskCanvas = maskCanvasRef.current
    const imageCanvas = imageCanvasRef.current
    if (!source || !maskCanvas || !imageCanvas) return

    setPhase('running')
    setError(null)
    setShowOriginal(false)
    const startedAt = performance.now()
    setRun({ progress: null, startedAt, elapsed: 0 })
    const onProgress = (progress: ModelProgress) => {
      setRun((current) => (current ? { ...current, progress } : current))
    }

    try {
      const inference = clampInputSize(source.width, source.height)

      // 原图缩放到推理尺寸
      const sourceCanvas = document.createElement('canvas')
      sourceCanvas.width = inference.width
      sourceCanvas.height = inference.height
      const sourceCtx = sourceCanvas.getContext('2d')
      if (!sourceCtx) throw new Error('无法创建画布')
      const image = new Image()
      image.src = source.url
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve()
        image.onerror = () => reject(new Error('图片加载失败'))
      })
      sourceCtx.imageSmoothingQuality = 'high'
      sourceCtx.drawImage(image, 0, 0, inference.width, inference.height)
      const imageData = sourceCtx.getImageData(0, 0, inference.width, inference.height)

      // 掩膜缩放到推理尺寸，alpha > 8 视为要移除
      const maskCanvasFull = document.createElement('canvas')
      maskCanvasFull.width = inference.width
      maskCanvasFull.height = inference.height
      const maskCtx = maskCanvasFull.getContext('2d')
      if (!maskCtx) throw new Error('无法创建画布')
      maskCtx.imageSmoothingQuality = 'high'
      maskCtx.drawImage(maskCanvas, 0, 0, inference.width, inference.height)
      const maskData = maskCtx.getImageData(0, 0, inference.width, inference.height).data
      const mask = new Uint8Array(inference.width * inference.height)
      for (let i = 0; i < mask.length; i++) {
        mask[i] = maskData[i * 4 + 3] > 8 ? 1 : 0
      }

      const result = await inpaint(imageData, mask, onProgress)

      setResultImage(result.imageData)
      setResultSize({ width: result.imageData.width, height: result.imageData.height })
      setRun(null)
      setPhase('done')
      setModelCached(true)
    } catch (err) {
      setRun(null)
      setPhase('editing')
      setError((err as Error).message || '处理失败，请重试')
    }
  }

  const download = () => {
    const canvas = resultCanvasRef.current
    if (!canvas) return
    canvas.toBlob(
      (blob) => {
        if (!blob) return
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = makeFilename()
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 4000)
      },
      'image/jpeg',
      0.92,
    )
  }

  const backToEdit = () => {
    setPhase('editing')
    setShowOriginal(false)
    setError(null)
  }

  const clearPhoto = () => {
    if (source) URL.revokeObjectURL(source.url)
    setSource(null)
    setPhase('empty')
    setResultSize(null)
    setResultImage(null)
    setRun(null)
    setError(null)
    setHasMask(false)
    undoStackRef.current = []
    setUndoCount(0)
    preparedRef.current = null
    lastPointerRef.current = null
  }

  // 计时器
  useEffect(() => {
    if (phase !== 'running') return
    const timer = window.setInterval(() => {
      setRun((current) => (current ? { ...current, elapsed: performance.now() - current.startedAt } : current))
    }, 200)
    return () => window.clearInterval(timer)
  }, [phase])

  // 支持粘贴图片
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (phase === 'running') return
      const file = Array.from(event.clipboardData?.files ?? []).find((item) => item.type.startsWith('image/'))
      if (file) {
        event.preventDefault()
        void loadFile(file)
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [loadFile, phase])

  const flashError = useCallback((message: string) => {
    setError(message)
    if (errorTimerRef.current) window.clearTimeout(errorTimerRef.current)
    errorTimerRef.current = window.setTimeout(() => setError(null), 6000)
  }, [])

  const onDrop = (event: React.DragEvent) => {
    event.preventDefault()
    if (phase === 'running') return
    const file = Array.from(event.dataTransfer.files).find((item) => item.type.startsWith('image/'))
    if (file) void loadFile(file)
    else flashError('请拖入图片文件')
  }

  return (
    <div className="wm-tool" onDragOver={(event) => event.preventDefault()} onDrop={onDrop}>
      <div className="wm-app">
        {phase === 'empty' && (
          <section className="wm-panel" aria-labelledby="wmUploadTitle">
            <button type="button" className="wm-dropzone" onClick={() => fileInputRef.current?.click()}>
              <span className="wm-drop-icon" aria-hidden="true">
                <ImagePlus size={26} strokeWidth={1.7} />
              </span>
              <span className="wm-drop-title" id="wmUploadTitle">
                添加图片
              </span>
              <span className="wm-drop-sub">点击选择、拖入图片，或直接粘贴</span>
            </button>
            <p className="wm-note">
              <Sparkles size={13} strokeWidth={1.8} aria-hidden="true" />
              涂抹水印区域后由本地 AI 模型修复；首次使用需下载约 40 MB 推理资源（仅一次）
            </p>
          </section>
        )}

        {(phase === 'editing' || phase === 'running' || phase === 'done') && source && displaySize && (
          <>
            <section className="wm-stage-section" aria-label="图片编辑区">
              <div className="wm-stage" ref={stageRef}>
                <canvas
                  ref={imageCanvasRef}
                  className="wm-canvas wm-canvas-original"
                  style={{
                    aspectRatio: `${displaySize.width} / ${displaySize.height}`,
                    display: phase === 'done' && !showOriginal ? 'none' : 'block',
                  }}
                  aria-label="原图"
                />
                {/* 涂抹层始终挂载：这样「继续编辑」时画布不会重建，蒙版和坐标都保持原样 */}
                <canvas
                  ref={maskCanvasRef}
                  className={`wm-canvas wm-canvas-mask${tool === 'eraser' ? ' is-eraser' : ''}`}
                  style={{
                    aspectRatio: `${displaySize.width} / ${displaySize.height}`,
                    display: phase === 'editing' ? 'block' : 'none',
                  }}
                  aria-label="涂抹水印区域"
                  onPointerDown={startStroke}
                  onPointerMove={moveStroke}
                  onPointerUp={endStroke}
                  onPointerCancel={endStroke}
                  onPointerEnter={(event) => updateCursor(event)}
                  onPointerLeave={hideCursor}
                />
                {phase === 'editing' && (
                  <span ref={cursorRef} className="wm-brush-cursor" aria-hidden="true" />
                )}
                {phase === 'done' && (
                  <>
                    <canvas
                      ref={resultCanvasRef}
                      className="wm-canvas wm-canvas-result"
                      style={{
                        aspectRatio: resultSize ? `${resultSize.width} / ${resultSize.height}` : undefined,
                        display: showOriginal ? 'none' : 'block',
                      }}
                      aria-label="修复结果"
                    />
                    <button
                      type="button"
                      className="wm-compare"
                      aria-label="按住查看原图"
                      onPointerDown={() => setShowOriginal(true)}
                      onPointerUp={() => setShowOriginal(false)}
                      onPointerLeave={() => setShowOriginal(false)}
                      onPointerCancel={() => setShowOriginal(false)}
                    >
                      {showOriginal ? '松开返回修复结果' : '按住查看原图'}
                    </button>
                  </>
                )}
                {phase === 'running' && run && (
                  <div className="wm-running" role="status" aria-live="polite">
                    <span className="wm-spinner" aria-hidden="true" />
                    <span className="wm-running-text">{describeProgress(run)}</span>
                    <span className="wm-running-time">{(run.elapsed / 1000).toFixed(1)}s</span>
                  </div>
                )}
              </div>
            </section>

            {phase === 'editing' && (
              <section className="wm-toolbar" aria-label="涂抹工具">
                <div className="wm-tool-switch" role="group" aria-label="画笔模式">
                  <button
                    type="button"
                    className={`wm-tool-btn${tool === 'brush' ? ' is-active' : ''}`}
                    aria-pressed={tool === 'brush'}
                    onClick={() => setTool('brush')}
                  >
                    <Paintbrush size={15} strokeWidth={1.8} aria-hidden="true" />
                    画笔
                  </button>
                  <button
                    type="button"
                    className={`wm-tool-btn${tool === 'eraser' ? ' is-active' : ''}`}
                    aria-pressed={tool === 'eraser'}
                    onClick={() => setTool('eraser')}
                  >
                    <Eraser size={15} strokeWidth={1.8} aria-hidden="true" />
                    擦除
                  </button>
                </div>
                <label className="wm-size">
                  <span>笔刷</span>
                  <span className="wm-size-preview" aria-hidden="true">
                    <span
                      className="wm-size-dot"
                      style={{ width: brushSize, height: brushSize }}
                    />
                  </span>
                  <input
                    type="range"
                    min={8}
                    max={80}
                    value={brushSize}
                    onChange={(event) => setBrushSize(Number(event.target.value))}
                    aria-label="笔刷大小"
                  />
                  <span className="wm-size-value">{brushSize}</span>
                </label>
                <div className="wm-toolbar-actions">
                  <button
                    type="button"
                    className="wm-icon-btn"
                    disabled={undoCount === 0}
                    onClick={undo}
                    aria-label="撤销"
                    title="撤销"
                  >
                    <Undo2 size={16} strokeWidth={1.8} />
                  </button>
                  <button
                    type="button"
                    className="wm-icon-btn"
                    disabled={!hasMask}
                    onClick={resetMask}
                    aria-label="清空涂抹"
                    title="清空涂抹"
                  >
                    <RotateCcw size={16} strokeWidth={1.8} />
                  </button>
                </div>
              </section>
            )}

            {phase === 'editing' && (
              <section className="wm-actions">
                <p className="wm-hint">
                  {hasMask ? '红色区域会被修复，可继续补充涂抹' : '用画笔涂抹要去掉的水印，再点「去除水印」'}
                </p>
                <button
                  type="button"
                  className="wm-primary"
                  disabled={!hasMask || phase !== 'editing'}
                  onClick={() => void runInpaint()}
                >
                  <Sparkles size={16} strokeWidth={1.9} aria-hidden="true" />
                  去除水印
                </button>
              </section>
            )}

            {phase === 'done' && (
              <section className="wm-actions">
                <p className="wm-hint">如果不满意，可以返回继续涂抹，再修复一次。</p>
                <div className="wm-action-row">
                  <button type="button" className="wm-secondary" onClick={backToEdit}>
                    继续编辑
                  </button>
                  <button type="button" className="wm-primary" onClick={download}>
                    <Download size={16} strokeWidth={1.9} aria-hidden="true" />
                    保存图片
                  </button>
                </div>
              </section>
            )}
          </>
        )}

        {error && (
          <p className="wm-error" role="alert">
            <X size={13} strokeWidth={2} aria-hidden="true" />
            {error}
          </p>
        )}

        {phase !== 'empty' && (
          <p className="wm-footnote">
            {modelCached ? '模型已缓存到本地，处理不会再下载' : '首次处理会下载约 40 MB 推理资源，之后使用浏览器缓存'}
            <button type="button" className="wm-link" onClick={clearPhoto}>
              换一张图片
            </button>
          </p>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="wm-file-input"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) void loadFile(file)
          event.target.value = ''
        }}
      />
    </div>
  )
}

function describeProgress(run: RunState) {
  const progress = run.progress
  if (!progress) return '正在准备…'
  if (progress.stage === 'model') {
    if (progress.cached) return '正在加载已缓存的模型…'
    const percent = progress.total > 0 ? Math.round((progress.loaded / progress.total) * 100) : 0
    return `正在下载模型 ${percent}%`
  }
  if (progress.stage === 'session') return '正在初始化模型…'
  return '正在修复画面…'
}
