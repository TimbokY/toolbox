export type CollageLayout = 'vertical' | 'horizontal'

export interface Photo {
  url: string
  img: HTMLImageElement
  width: number
  height: number
}

export const MAX_EXPORT_SIDE = 4096
const TARGET_BASE_SIZE = 1600
const MIN_BASE_SIZE = 1000
export const PLACEHOLDER_RATIO = { vertical: 1.6, horizontal: 0.625 }
export const JPEG_QUALITY = 0.92
export const MAX_WATERMARK_LENGTH = 40
const WATERMARK_COLOR = '#d7ff3f'

export const photoRatio = (photo: Photo) => photo.width / photo.height

export function formatWatermarkDate(date: Date) {
  const weekdays = ['日', '一', '二', '三', '四', '五', '六']
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()} 周${weekdays[date.getDay()]}`
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob !== 'function') {
      try {
        const dataUrl = canvas.toDataURL(type, quality)
        fetch(dataUrl)
          .then((response) => response.blob())
          .then(resolve)
          .catch(reject)
      } catch (error) {
        reject(error)
      }
      return
    }

    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('图片编码失败'))
      },
      type,
      quality,
    )
  })
}

export function makeFilename(date = new Date()) {
  const pad = (value: number) => String(value).padStart(2, '0')
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}`
  return `拼图_${stamp}.jpg`
}

function roundedRectPath(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  const r = Math.min(radius, width / 2, height / 2)
  context.beginPath()
  context.moveTo(x + r, y)
  context.arcTo(x + width, y, x + width, y + height, r)
  context.arcTo(x + width, y + height, x, y + height, r)
  context.arcTo(x, y + height, x, y, r)
  context.arcTo(x, y, x + width, y, r)
  context.closePath()
}

function measureWatermark(context: CanvasRenderingContext2D, text: string, fontSize: number) {
  context.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif`
  const metrics = context.measureText(text)
  const padX = Math.round(fontSize * 0.6)
  const padY = Math.round(fontSize * 0.35)
  return {
    metrics,
    padX,
    padY,
    pillWidth: Math.ceil(metrics.width + padX * 2),
    pillHeight: Math.ceil(fontSize + padY * 2),
  }
}

export function normalizeWatermarkText(value: string) {
  return Array.from(value.replace(/\s+/g, ' ').trim()).slice(0, MAX_WATERMARK_LENGTH).join('')
}

interface WatermarkPill {
  display: string
  fontSize: number
  metrics: TextMetrics
  padX: number
  pillWidth: number
  pillHeight: number
}

function layoutWatermark(
  context: CanvasRenderingContext2D,
  text: string,
  maxPillWidth: number,
  initialFontSize: number,
): WatermarkPill {
  let fontSize = initialFontSize
  let display = text
  let measured = measureWatermark(context, display, fontSize)

  // 很窄的拼图也要保证水印完整落在画面内
  while (measured.pillWidth > maxPillWidth && fontSize > 12) {
    fontSize = Math.max(12, fontSize - 2)
    measured = measureWatermark(context, display, fontSize)
  }

  if (measured.pillWidth > maxPillWidth) {
    const chars = Array.from(display)
    let keep = chars.length - 1

    while (keep > 0) {
      const candidate = `${chars.slice(0, keep).join('').trimEnd()}…`
      const candidateMeasured = measureWatermark(context, candidate, fontSize)
      if (candidateMeasured.pillWidth <= maxPillWidth) {
        display = candidate
        measured = candidateMeasured
        break
      }
      keep -= 1
    }

    if (keep <= 0) {
      display = '…'
      measured = measureWatermark(context, display, fontSize)
    }
  }

  return { display, fontSize, ...measured }
}

function paintWatermark(context: CanvasRenderingContext2D, pill: WatermarkPill, x: number, y: number) {
  const { display, fontSize, metrics, padX, pillWidth, pillHeight } = pill

  context.save()
  context.fillStyle = 'rgba(14, 12, 8, 0.52)'
  context.shadowColor = 'rgba(0, 0, 0, 0.3)'
  context.shadowBlur = Math.max(4, fontSize * 0.5)
  context.shadowOffsetY = Math.max(1, Math.round(fontSize * 0.06))
  roundedRectPath(context, x, y, pillWidth, pillHeight, pillHeight / 2)
  context.fill()

  context.shadowColor = 'rgba(215, 255, 63, 0.46)'
  context.shadowBlur = Math.max(2, fontSize * 0.42)
  context.shadowOffsetY = 0
  context.fillStyle = WATERMARK_COLOR
  context.textAlign = 'left'
  context.textBaseline = 'alphabetic'
  const ascent = metrics.actualBoundingBoxAscent || fontSize * 0.8
  const descent = metrics.actualBoundingBoxDescent || fontSize * 0.2
  const baselineY = y + pillHeight / 2 + (ascent - descent) / 2
  context.fillText(display, x + padX, baselineY)
  context.restore()
}

function drawWatermark(context: CanvasRenderingContext2D, width: number, height: number, customText: string) {
  const minSide = Math.min(width, height)
  const margin = Math.max(10, Math.round(minSide * 0.032))
  const maxPillWidth = Math.max(8, width - margin * 2)
  const fontSize = Math.max(16, Math.min(52, Math.round(minSide * 0.032)))
  const customLabel = normalizeWatermarkText(customText)
  const datePill = layoutWatermark(context, formatWatermarkDate(new Date()), maxPillWidth, fontSize)
  const customPill = customLabel
    ? layoutWatermark(context, customLabel, maxPillWidth, fontSize)
    : null

  // 日期始终保留在右下角，自定义水印只作为额外一行叠加在日期上方
  const dateX = Math.max(0, width - margin - datePill.pillWidth)
  const dateY = Math.max(0, height - margin - datePill.pillHeight)
  paintWatermark(context, datePill, dateX, dateY)

  if (customPill) {
    const gap = Math.max(4, Math.round(fontSize * 0.24))
    const customX = Math.max(0, width - margin - customPill.pillWidth)
    const customY = Math.max(0, dateY - gap - customPill.pillHeight)
    paintWatermark(context, customPill, customX, customY)
  }
}

export function buildCollageCanvas(
  photos: Photo[],
  layout: CollageLayout,
  includeWatermark: boolean,
  customWatermark = '',
) {
  if (photos.length < 2) {
    throw new Error('至少需要 2 张照片')
  }

  const ratios = photos.map(photoRatio)
  const canvas = document.createElement('canvas')
  const isVertical = layout === 'vertical'
  let width = 1600
  let height = 1600
  let placements: { x: number; y: number; width: number; height: number }[] = []

  if (isVertical) {
    // 每张图宽度一致，高度按各自比例累加
    const totalHeightPerWidth = ratios.reduce((sum, ratio) => sum + 1 / ratio, 0)
    const sourceWidth = Math.max(...photos.map((photo) => photo.width))
    const baseWidth = Math.min(TARGET_BASE_SIZE, Math.max(MIN_BASE_SIZE, sourceWidth))
    const maxWidth = (MAX_EXPORT_SIDE - 4) / totalHeightPerWidth
    width = Math.max(32, Math.floor(Math.min(baseWidth, maxWidth)))

    let y = 0
    placements = ratios.map((ratio) => {
      const cellHeight = Math.max(1, Math.round(width / ratio))
      const placement = { x: 0, y, width, height: cellHeight }
      y += cellHeight
      return placement
    })
    height = y
  } else {
    // 每张图高度一致，宽度按各自比例累加
    const totalWidthPerHeight = ratios.reduce((sum, ratio) => sum + ratio, 0)
    const sourceHeight = Math.max(...photos.map((photo) => photo.height))
    const baseHeight = Math.min(TARGET_BASE_SIZE, Math.max(MIN_BASE_SIZE, sourceHeight))
    const maxHeight = (MAX_EXPORT_SIDE - 4) / totalWidthPerHeight
    height = Math.max(32, Math.floor(Math.min(baseHeight, maxHeight)))

    let x = 0
    placements = ratios.map((ratio) => {
      const cellWidth = Math.max(1, Math.round(height * ratio))
      const placement = { x, y: 0, width: cellWidth, height }
      x += cellWidth
      return placement
    })
    width = x
  }

  canvas.width = width
  canvas.height = height

  const context = canvas.getContext('2d')
  if (!context) throw new Error('无法创建画布')

  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, width, height)
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'

  photos.forEach((photo, index) => {
    const cell = placements[index]
    context.drawImage(photo.img, cell.x, cell.y, cell.width, cell.height)
  })

  if (includeWatermark) {
    drawWatermark(context, width, height, customWatermark)
  }

  return canvas
}
