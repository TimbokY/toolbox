import { lazy, Suspense, useEffect, useMemo } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowLeft, Lock } from 'lucide-react'
import { getTool } from '@/tools/registry'

export function ToolPage() {
  const { toolId } = useParams()
  const tool = getTool(toolId)

  const ToolComponent = useMemo(() => (tool ? lazy(tool.load) : null), [tool])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [toolId])

  useEffect(() => {
    if (!tool) return
    const previous = document.title
    document.title = `${tool.name} · 轻工具箱`
    return () => {
      document.title = previous
    }
  }, [tool])

  if (!tool || !ToolComponent) {
    return <Navigate to="/" replace />
  }

  return (
    <div className="min-h-dvh bg-paper">
      <header className="sticky top-0 z-40 border-b border-line/80 bg-paper/85 backdrop-blur-md">
        <div className="mx-auto flex h-[52px] w-full max-w-[576px] items-center gap-2 px-[18px]">
          <Link
            to="/"
            aria-label="返回工具箱"
            title="返回工具箱"
            className="-ml-2 grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink/60 no-underline transition hover:bg-black/[0.05] hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <ArrowLeft size={18} strokeWidth={1.9} />
          </Link>
          <span className="min-w-0 truncate text-[13px] font-semibold tracking-tight text-ink">
            {tool.name}
          </span>
          {tool.local && (
            <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-[10.5px] font-medium text-muted">
              <Lock size={11} strokeWidth={1.9} />
              本地处理
            </span>
          )}
        </div>
      </header>

      <Suspense fallback={<ToolLoading />}>
        <ToolComponent />
      </Suspense>
    </div>
  )
}

function ToolLoading() {
  return (
    <div className="grid min-h-[60dvh] place-items-center">
      <div className="flex flex-col items-center gap-3 text-muted">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-line border-t-accent" />
        <span className="text-[12px]">正在加载工具…</span>
      </div>
    </div>
  )
}
