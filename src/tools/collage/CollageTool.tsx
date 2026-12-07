import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  buildCollageCanvas,
  canvasToBlob,
  formatWatermarkDate,
  JPEG_QUALITY,
  makeFilename,
  MAX_WATERMARK_LENGTH,
  photoRatio,
  PLACEHOLDER_RATIO,
  type CollageLayout,
  type Photo,
} from './core'
import './collage.css'

type Source = 'gallery' | 'camera'

const MIN_PHOTOS = 2
const MAX_PHOTOS = 9

const makeEmptyPhotos = (count: number): (Photo | null)[] => Array.from({ length: count }, () => null)
const makeFlags = (count: number, value: boolean): boolean[] => Array.from({ length: count }, () => value)
const makeTokens = (count: number): number[] => Array.from({ length: count }, () => 0)

interface Result {
  url: string
  blob: Blob
  file: File | null
  filename: string
  width: number
  height: number
}

function loadPhoto(file: File): Promise<Photo> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.decoding = 'async'

    img.onload = async () => {
      try {
        if (typeof img.decode === 'function') {
          await img.decode().catch(() => {})
        }
        if (!img.naturalWidth || !img.naturalHeight) {
          throw new Error('图片尺寸无效')
        }
        resolve({ url, img, width: img.naturalWidth, height: img.naturalHeight })
      } catch (error) {
        URL.revokeObjectURL(url)
        reject(error)
      }
    }

    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('图片解码失败'))
    }

    img.src = url
  })
}

function isIOS() {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
}

function canShareImage(file: File | null) {
  if (!file || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return false
  }
  try {
    return navigator.canShare({ files: [file] })
  } catch {
    return false
  }
}

function Icon({ children, size = 18 }: { children: React.ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

const GalleryIcon = () => (
  <>
    <rect x="3" y="4" width="18" height="16" rx="3" />
    <circle cx="8.7" cy="9.4" r="1.5" />
    <path d="m4.5 17 4.6-4.4a1.4 1.4 0 0 1 1.9 0l2.1 2 2.2-2.1a1.4 1.4 0 0 1 1.9 0l2.3 2.2" />
  </>
)

const CameraIcon = () => (
  <>
    <path d="M4.2 8.2h2.6l1.5-2.3h7.4l1.5 2.3h2.6a1.6 1.6 0 0 1 1.6 1.6v8.2a1.6 1.6 0 0 1-1.6 1.6H4.2a1.6 1.6 0 0 1-1.6-1.6v-8.2a1.6 1.6 0 0 1 1.6-1.6Z" />
    <circle cx="12" cy="13.3" r="3.4" />
  </>
)

export default function CollageTool() {
  const [layout, setLayout] = useState<CollageLayout>('vertical')
  const [photoCount, setPhotoCount] = useState(MIN_PHOTOS)
  const [photos, setPhotos] = useState<(Photo | null)[]>(() => makeEmptyPhotos(MIN_PHOTOS))
  const [loading, setLoading] = useState<boolean[]>(() => makeFlags(MIN_PHOTOS, false))
  const [includeWatermark, setIncludeWatermark] = useState(true)
  const [customWatermark, setCustomWatermark] = useState('')
  const [exporting, setExporting] = useState(false)
  const [toast, setToast] = useState('')
  const [result, setResult] = useState<Result | null>(null)

  const galleryRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const tileRefs = useRef<(HTMLDivElement | null)[]>([])
  const pendingSlot = useRef(0)
  const loadTokens = useRef<number[]>(makeTokens(MIN_PHOTOS))
  const toastTimer = useRef<number | undefined>(undefined)
  const photosRef = useRef(photos)
  photosRef.current = photos

  const ready = photos.length === photoCount && photos.every((photo) => Boolean(photo))
  const count = photos.reduce((total, photo) => total + (photo ? 1 : 0), 0)
  const watermarkLabel = useMemo(() => formatWatermarkDate(new Date()), [])

  const showToast = useCallback((message: string) => {
    window.clearTimeout(toastTimer.current)
    setToast(message)
    toastTimer.current = window.setTimeout(() => setToast(''), 2300)
  }, [])

  useEffect(() => {
    return () => {
      window.clearTimeout(toastTimer.current)
      photosRef.current.forEach((photo) => {
        if (photo) URL.revokeObjectURL(photo.url)
      })
    }
  }, [])

  // 窄格子自动切换为图标按钮
  useEffect(() => {
    if (typeof ResizeObserver !== 'function') return
    const observer = new ResizeObserver((entries) => {
      entries.forEach((entry) => {
        entry.target.classList.toggle('is-compact', entry.contentRect.width < 172)
      })
    })
    tileRefs.current.forEach((tile) => tile && observer.observe(tile))
    return () => observer.disconnect()
  }, [photoCount])

  // 结果弹窗与滚动锁
  useEffect(() => {
    const dialog = dialogRef.current
    if (result) {
      if (dialog && !dialog.open) {
        if (typeof dialog.showModal === 'function') dialog.showModal()
        else dialog.setAttribute('open', '')
      }
    } else if (dialog?.open) {
      dialog.close()
    }
  }, [result])

  useEffect(() => {
    if (!result) return
    document.body.classList.add('dialog-open')
    return () => {
      document.body.classList.remove('dialog-open')
      URL.revokeObjectURL(result.url)
    }
  }, [result])

  const openPicker = (slot: number, source: Source) => {
    if (exporting) return
    pendingSlot.current = slot
    const input = source === 'camera' ? cameraRef.current : galleryRef.current
    if (!input) return
    try {
      input.value = ''
      input.click()
    } catch {
      showToast('无法打开相册，请重试')
    }
  }

  const ingestFile = async (file: File, slot: number) => {
    const token = ++loadTokens.current[slot]
    setLoading((prev) => prev.map((value, index) => (index === slot ? true : value)))

    try {
      const photo = await loadPhoto(file)
      if (loadTokens.current[slot] !== token) {
        URL.revokeObjectURL(photo.url)
        return
      }

      const previous = photosRef.current[slot]
      if (previous) URL.revokeObjectURL(previous.url)
      const nextPhotos = photosRef.current.map((item, index) => (index === slot ? photo : item))
      setPhotos(nextPhotos)

      if (nextPhotos.every(Boolean)) {
        showToast(`${photoCount} 张照片已就绪，可以导出啦`)
      } else {
        showToast(`已添加第 ${slot + 1} 张照片`)
      }
    } catch (error) {
      console.error(error)
      if (loadTokens.current[slot] === token) {
        showToast('照片读取失败，请换一张试试')
      }
    } finally {
      if (loadTokens.current[slot] === token) {
        setLoading((prev) => prev.map((value, index) => (index === slot ? false : value)))
      }
    }
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file) return

    const looksLikeImage = file.type
      ? file.type.startsWith('image/')
      : /\.(jpe?g|png|webp|heic|heif|gif|bmp|avif)$/i.test(file.name || '')

    if (!looksLikeImage) {
      showToast('请选择图片文件')
      return
    }

    void ingestFile(file, pendingSlot.current)
  }

  const removePhoto = (slot: number) => {
    loadTokens.current[slot] += 1
    setLoading((prev) => prev.map((value, index) => (index === slot ? false : value)))
    const previous = photosRef.current[slot]
    if (previous) URL.revokeObjectURL(previous.url)
    setPhotos((prev) => prev.map((photo, index) => (index === slot ? null : photo)))
    showToast('已移除照片')
  }

  const changePhotoCount = useCallback(
    (next: number) => {
      const target = Math.max(MIN_PHOTOS, Math.min(MAX_PHOTOS, next))
      if (target === photoCount) return

      // 减少数量时释放被裁掉的照片
      if (target < photoCount) {
        for (let index = target; index < photoCount; index += 1) {
          loadTokens.current[index] += 1
          const photo = photosRef.current[index]
          if (photo) URL.revokeObjectURL(photo.url)
        }
      }

      const currentPhotos = photosRef.current
      const nextPhotos = Array.from({ length: target }, (_, index) => currentPhotos[index] ?? null)
      const nextLoading = Array.from({ length: target }, (_, index) => loading[index] ?? false)
      const nextTokens = Array.from({ length: target }, (_, index) => loadTokens.current[index] ?? 0)

      photosRef.current = nextPhotos
      loadTokens.current = nextTokens
      setPhotos(nextPhotos)
      setLoading(nextLoading)
      setPhotoCount(target)

      if (target < photoCount) {
        const removed = photoCount - target
        showToast(`已移除后面 ${removed} 张，照片数量改为 ${target} 张`)
      } else {
        showToast(`照片数量改为 ${target} 张，继续添加照片吧`)
      }
    },
    [loading, photoCount, showToast],
  )

  const reversePhotos = () => {
    if (!ready) return
    setPhotos((prev) => [...prev].reverse())
    showToast(
      photoCount === 2
        ? layout === 'vertical'
          ? '已交换上下顺序'
          : '已交换左右顺序'
        : '已反转照片顺序',
    )
  }

  const exportCollage = async () => {
    if (exporting || !ready) return
    const orderedPhotos = photos.filter((photo): photo is Photo => Boolean(photo))
    if (orderedPhotos.length !== photoCount) return
    setExporting(true)

    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 20)))

    try {
      const canvas = buildCollageCanvas(orderedPhotos, layout, includeWatermark, customWatermark)
      const blob = await canvasToBlob(canvas, 'image/jpeg', JPEG_QUALITY)
      const filename = makeFilename()
      let file: File | null = null

      if (typeof File === 'function') {
        try {
          file = new File([blob], filename, { type: 'image/jpeg' })
        } catch {
          file = null
        }
      }

      setResult({
        url: URL.createObjectURL(blob),
        blob,
        file,
        filename,
        width: canvas.width,
        height: canvas.height,
      })
    } catch (error) {
      console.error(error)
      showToast('导出失败，请重试')
    } finally {
      setExporting(false)
    }
  }

  const downloadResult = () => {
    if (!result) return
    const url = URL.createObjectURL(result.blob)
    const link = document.createElement('a')
    link.href = url
    link.download = result.filename || makeFilename()
    link.rel = 'noopener'
    link.style.display = 'none'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 5000)
  }

  const saveResult = async () => {
    if (!result) return
    const fileShareable = canShareImage(result.file)

    if (isIOS() && fileShareable && result.file) {
      try {
        await navigator.share({ files: [result.file], title: '我的拼图' })
        return
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return
      }
    }

    downloadResult()
    showToast('已开始保存图片')
  }

  const closeResultDialog = () => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (typeof dialog.close === 'function' && dialog.open) dialog.close()
    else setResult(null)
  }

  const isVertical = layout === 'vertical'
  const placeholderRatio = isVertical ? PLACEHOLDER_RATIO.vertical : PLACEHOLDER_RATIO.horizontal
  const ratios: number[] = photos.map((photo) => (photo ? photoRatio(photo) : placeholderRatio))
  const shareable = canShareImage(result?.file ?? null)
  const iosShare = isIOS() && shareable

  let progressTitle = '添加照片开始拼接'
  let progressSub = `共 ${photoCount} 张，从相册选择或直接拍照`
  if (count > 0 && count < photoCount) {
    progressTitle = `再添加 ${photoCount - count} 张照片`
    progressSub = `${photoCount} 张都选好后即可导出`
  } else if (count === photoCount && count > 0) {
    progressTitle = `${photoCount} 张照片已就绪`
    progressSub = '导出高清拼图，保存到相册'
  }

  const renderTile = (slot: number) => {
    const photo = photos[slot]
    const ratio = ratios[slot]
    const tileStyle = isVertical
      ? { aspectRatio: String(ratio) }
      : { flex: `${ratio} 1 0px` }

    return (
      <div
        className={`tile${photo ? '' : ' empty'}${loading[slot] ? ' is-loading' : ''}`}
        style={tileStyle}
        ref={(node) => {
          tileRefs.current[slot] = node
        }}
        onClick={() => {
          if (!photo) openPicker(slot, 'gallery')
        }}
      >
        <div className="empty-state" hidden={Boolean(photo)}>
          <span className="add-icon" aria-hidden="true">
            <Icon>
              <path d="M12 5v14M5 12h14" />
            </Icon>
          </span>
          <p className="empty-title">添加照片</p>
          <p className="empty-sub">第 {slot + 1} 张 · 点击选择</p>
          <div className="source-actions">
            <button
              type="button"
              className="source-btn"
              onClick={(event) => {
                event.stopPropagation()
                openPicker(slot, 'gallery')
              }}
            >
              <Icon size={13}>
                <GalleryIcon />
              </Icon>
              相册
            </button>
            <button
              type="button"
              className="source-btn"
              onClick={(event) => {
                event.stopPropagation()
                openPicker(slot, 'camera')
              }}
            >
              <Icon size={13}>
                <CameraIcon />
              </Icon>
              拍照
            </button>
          </div>
        </div>
        <div className="photo-state" hidden={!photo}>
          {photo && (
            <img className="tile-photo" src={photo.url} alt={`第 ${slot + 1} 张照片预览`} draggable={false} />
          )}
          <div className="photo-shade" aria-hidden="true" />
          <div className="photo-top">
            <span className="photo-index">{slot + 1}</span>
            <button
              type="button"
              className="round-btn"
              aria-label={`移除第 ${slot + 1} 张照片`}
              onClick={(event) => {
                event.stopPropagation()
                removePhoto(slot)
              }}
            >
              <Icon size={15}>
                <path d="M6 6l12 12M18 6 6 18" />
              </Icon>
            </button>
          </div>
          <div className="photo-actions">
            <button
              type="button"
              className="glass-btn"
              aria-label={`从相册更换第 ${slot + 1} 张照片`}
              onClick={(event) => {
                event.stopPropagation()
                openPicker(slot, 'gallery')
              }}
            >
              <Icon size={13}>
                <GalleryIcon />
              </Icon>
              <span className="glass-label">更换</span>
            </button>
            <button
              type="button"
              className="glass-btn"
              aria-label={`重新拍摄第 ${slot + 1} 张照片`}
              onClick={(event) => {
                event.stopPropagation()
                openPicker(slot, 'camera')
              }}
            >
              <Icon size={13}>
                <CameraIcon />
              </Icon>
              <span className="glass-label">重拍</span>
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="collage-tool">
      <div className="app">
        <main>
          <section className="panel" aria-labelledby="layoutLabel">
            <div className="label-row">
              <span id="layoutLabel">拼接方式</span>
              <span className="label-note">完整保留原图</span>
            </div>
            <div className="segmented" role="group" aria-label="选择拼接方式">
              <button
                type="button"
                className={`segment${isVertical ? ' is-active' : ''}`}
                aria-pressed={isVertical}
                onClick={() => setLayout('vertical')}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} aria-hidden="true">
                  <rect x="4" y="3.5" width="16" height="7.5" rx="2" />
                  <rect x="4" y="13" width="16" height="7.5" rx="2" />
                </svg>
                上下拼接
              </button>
              <button
                type="button"
                className={`segment${!isVertical ? ' is-active' : ''}`}
                aria-pressed={!isVertical}
                onClick={() => setLayout('horizontal')}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} aria-hidden="true">
                  <rect x="3.5" y="4" width="7.5" height="16" rx="2" />
                  <rect x="13" y="4" width="7.5" height="16" rx="2" />
                </svg>
                左右拼接
              </button>
            </div>

            <div className="panel-divider" aria-hidden="true" />

            <div className="label-row">
              <span id="countLabel">照片数量</span>
              <span className="label-note">2–9 张，默认 2 张</span>
            </div>
            <div className="count-control" role="group" aria-labelledby="countLabel">
              <button
                type="button"
                className="count-step"
                onClick={() => changePhotoCount(photoCount - 1)}
                disabled={photoCount <= MIN_PHOTOS}
                aria-label="减少一张照片"
              >
                <Icon size={16}>
                  <path d="M5 12h14" />
                </Icon>
              </button>
              <div className="count-value" aria-live="polite">
                <strong>{photoCount}</strong>
                <span>张</span>
              </div>
              <button
                type="button"
                className="count-step"
                onClick={() => changePhotoCount(photoCount + 1)}
                disabled={photoCount >= MAX_PHOTOS}
                aria-label="增加一张照片"
              >
                <Icon size={16}>
                  <path d="M12 5v14M5 12h14" />
                </Icon>
              </button>
            </div>
          </section>

          <section className="preview-section" aria-labelledby="previewLabel">
            <div className="section-head">
              <div className="section-title">
                <span id="previewLabel">照片预览</span>
                <span className={`count-pill${ready ? ' is-ready' : ''}`} aria-live="polite">
                  {count} / {photoCount}
                </span>
              </div>
              <button
                type="button"
                className="swap-btn"
                hidden={!ready}
                onClick={reversePhotos}
                title={photoCount === 2 ? '交换顺序' : '反转所有照片的顺序'}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M7 4v15M7 19l-3.2-3.2M7 19l3.2-3.2" />
                  <path d="M17 20V5M17 5l-3.2 3.2M17 5l3.2 3.2" />
                </svg>
                {photoCount === 2 ? '交换顺序' : '反转顺序'}
              </button>
            </div>

            <div
              className={`stage ${isVertical ? 'vertical' : 'horizontal'}`}
              aria-label={isVertical ? '上下拼接预览' : '左右拼接预览'}
              style={isVertical ? undefined : { aspectRatio: String(ratios.reduce((sum, ratio) => sum + ratio, 0)) }}
            >
              {photos.map((_, slot) => renderTile(slot))}
            </div>

            <p className="stage-tip">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 11v5.5M12 7.6h.01" />
              </svg>
              <span>{isVertical ? '按原比例上下无缝拼接，不裁切' : '按原比例左右无缝拼接，不裁切'}</span>
            </p>

            <div className={`watermark-option${includeWatermark ? '' : ' is-off'}`}>
              <div className="watermark-head">
                <label className="watermark-toggle">
                  <input
                    className="watermark-check"
                    type="checkbox"
                    checked={includeWatermark}
                    onChange={(event) => setIncludeWatermark(event.target.checked)}
                  />
                  <span className="checkbox-visual" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
                      <path d="m5 12.5 4.2 4.2L19 6.7" />
                    </svg>
                  </span>
                  <span className="watermark-copy">
                    <span className="watermark-title">添加日期水印</span>
                    <span className="watermark-sub">可选追加自定义文字，显示在日期上方</span>
                  </span>
                </label>
                <span className="watermark-sample" title={watermarkLabel} aria-hidden="true">
                  {watermarkLabel}
                </span>
              </div>
              <input
                className="watermark-input"
                type="text"
                value={customWatermark}
                maxLength={MAX_WATERMARK_LENGTH}
                placeholder="可选：追加自定义水印，留空仅显示日期"
                disabled={!includeWatermark}
                aria-label="自定义水印文字"
                onChange={(event) => setCustomWatermark(event.target.value)}
              />
            </div>
          </section>
        </main>
      </div>

      <footer className="action-bar">
        <div className="action-inner">
          <div className="progress-copy">
            <p className={`progress-title${ready ? ' is-ready' : ''}`}>{progressTitle}</p>
            <p className="progress-sub">{progressSub}</p>
          </div>
          <button
            type="button"
            className={`export-btn${exporting ? ' is-busy' : ''}`}
            disabled={!ready || exporting}
            onClick={() => void exportCollage()}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 4v11M12 15l-4-4M12 15l4-4" />
              <path d="M4.5 16.5v1.8a2.2 2.2 0 0 0 2.2 2.2h10.6a2.2 2.2 0 0 0 2.2-2.2v-1.8" />
            </svg>
            <span className="btn-label">{exporting ? '正在生成…' : '导出拼图'}</span>
          </button>
        </div>
      </footer>

      <dialog
        className="result-dialog"
        ref={dialogRef}
        aria-labelledby="resultTitle"
        onClose={() => setResult(null)}
        onClick={(event) => {
          if (event.target === dialogRef.current) closeResultDialog()
        }}
      >
        <div className="result-card">
          <div className="grabber" aria-hidden="true" />
          <div className="result-head">
            <div>
              <h2 id="resultTitle">拼图已完成</h2>
              <p className="result-meta">
                {result
                  ? `${result.width} × ${result.height} px · JPEG · ${
                      includeWatermark ? (customWatermark.trim() ? '含日期 + 自定义水印' : '含日期水印') : '无水印'
                    }`
                  : ''}
              </p>
            </div>
            <button type="button" className="round-btn dark" aria-label="关闭结果预览" onClick={closeResultDialog}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          <div className="result-image-wrap">
            {result && <img src={result.url} alt="拼接完成的图片预览" />}
          </div>
          <div className="result-actions">
            <button type="button" className="btn ghost" onClick={closeResultDialog}>
              继续编辑
            </button>
            <button type="button" className="btn primary" onClick={() => void saveResult()}>
              {iosShare ? '保存到相册' : '保存图片'}
            </button>
          </div>
          <p className="result-hint">
            {iosShare ? '将打开系统分享，选择“存储图像”即可保存；也可长按图片保存。' : '长按图片也可以保存到相册'}
          </p>
        </div>
      </dialog>

      <div className={`toast${toast ? ' is-visible' : ''}`} role="status" aria-live="polite">
        {toast}
      </div>

      <input
        className="file-input"
        ref={galleryRef}
        type="file"
        accept="image/*"
        tabIndex={-1}
        aria-hidden="true"
        onChange={handleFileChange}
      />
      <input
        className="file-input"
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        tabIndex={-1}
        aria-hidden="true"
        onChange={handleFileChange}
      />
    </div>
  )
}
