import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, SearchX, ShieldCheck, X } from 'lucide-react'
import { ToolCard } from '@/components/ToolCard'
import { tools } from '@/tools/registry'
import { usePinnedTools } from '@/lib/usePinnedTools'

export function HomePage() {
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const { pinned, togglePin, isPinned } = usePinnedTools()

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const editing =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)

      if (event.key === '/' && !editing) {
        event.preventDefault()
        inputRef.current?.focus()
      }
      if (event.key === 'Escape' && document.activeElement === inputRef.current) {
        setQuery('')
        inputRef.current?.blur()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const keyword = query.trim().toLowerCase()

  const visibleTools = useMemo(() => {
    if (!keyword) return tools
    return tools.filter((tool) =>
      [tool.name, tool.description, tool.category, ...tool.keywords]
        .join(' ')
        .toLowerCase()
        .includes(keyword),
    )
  }, [keyword])

  const pinnedTools = visibleTools.filter((tool) => pinned.includes(tool.id))
  const isSearching = keyword.length > 0

  return (
    <div className="min-h-dvh bg-paper">
      <div className="mx-auto w-full max-w-2xl px-5 pb-16 sm:px-6">
        <header className="flex items-center gap-3 pt-8 sm:pt-10">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-white shadow-[0_8px_18px_-10px_rgba(226,87,59,0.9)]">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="3" y="3" width="7.5" height="7.5" rx="2" fill="currentColor" />
              <rect x="13.5" y="3" width="7.5" height="7.5" rx="2" fill="currentColor" opacity="0.55" />
              <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" fill="currentColor" opacity="0.55" />
              <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" fill="currentColor" />
            </svg>
          </span>
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted">Toolbox</span>
          <span className="ml-auto text-[11px] text-muted/80">{tools.length} 个工具</span>
        </header>

        <section className="pt-11 sm:pt-14">
          <h1 className="text-[38px] font-[750] leading-[1.05] tracking-[-0.035em] text-ink sm:text-[52px]">
            轻工具箱
          </h1>
          <p className="mt-4 max-w-md text-[14px] leading-6 text-muted sm:text-[15px]">
            简单、克制的本地小工具。打开即用，数据只留在你的浏览器里。
          </p>

          <div className="relative mt-8 max-w-xl">
            <Search
              size={17}
              strokeWidth={1.9}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              type="search"
              inputMode="search"
              placeholder="搜索工具，比如「拼图」"
              aria-label="搜索工具"
              className="h-12 w-full appearance-none rounded-2xl border border-line bg-surface pl-11 pr-14 text-[14px] text-ink shadow-[0_10px_30px_-24px_rgba(49,32,17,0.6)] outline-none transition placeholder:text-muted/70 focus:border-accent/40 focus:ring-4 focus:ring-accent/10 [&::-webkit-search-cancel-button]:hidden"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  inputRef.current?.focus()
                }}
                aria-label="清除搜索"
                className="absolute right-3 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-muted transition hover:bg-black/[0.05] hover:text-ink"
              >
                <X size={15} strokeWidth={2} />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute right-4 top-1/2 hidden h-6 min-w-6 -translate-y-1/2 place-items-center rounded-md border border-line bg-paper px-1.5 text-[11px] text-muted sm:grid">
                /
              </kbd>
            )}
          </div>
        </section>

        {!isSearching && pinnedTools.length > 0 && (
          <section className="mt-12">
            <SectionHead title="常用" count={pinnedTools.length} />
            <div className="flex flex-wrap gap-2">
              {pinnedTools.map((tool) => {
                const Icon = tool.icon
                return (
                  <Link
                    key={tool.id}
                    to={`/tool/${tool.id}`}
                    className="inline-flex items-center gap-2 rounded-full border border-line bg-surface py-2 pl-2.5 pr-3.5 text-[12.5px] font-medium text-ink no-underline transition hover:border-black/15 hover:bg-white"
                  >
                    <span
                      className="grid h-6 w-6 place-items-center rounded-full"
                      style={{ backgroundColor: tool.accentSoft, color: tool.accent }}
                    >
                      <Icon size={13} strokeWidth={1.8} />
                    </span>
                    {tool.name}
                  </Link>
                )
              })}
            </div>
          </section>
        )}

        <section className="mt-12">
          <SectionHead
            title={isSearching ? '搜索结果' : '全部工具'}
            count={visibleTools.length}
          />
          {visibleTools.length > 0 ? (
            <div className="flex flex-col gap-3">
              {visibleTools.map((tool) => (
                <ToolCard key={tool.id} tool={tool} pinned={isPinned(tool.id)} onTogglePin={togglePin} />
              ))}
            </div>
          ) : (
            <div className="rounded-3xl border border-dashed border-line bg-surface/60 px-6 py-14 text-center">
              <SearchX size={26} strokeWidth={1.5} className="mx-auto text-muted/60" aria-hidden="true" />
              <p className="mt-3 text-[14px] font-medium text-ink">没有找到「{query.trim()}」相关的工具</p>
              <p className="mt-1 text-[12px] text-muted">换个关键词试试，或者直接浏览全部工具。</p>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="mt-5 rounded-full border border-line bg-surface px-4 py-1.5 text-[12px] font-medium text-ink transition hover:border-black/15 hover:bg-paper"
              >
                清除搜索
              </button>
            </div>
          )}
        </section>

        <footer className="mt-16 border-t border-line pt-6">
          <div className="flex flex-col gap-2 text-[11px] text-muted sm:flex-row sm:items-center sm:justify-between">
            <span>轻工具箱 · 打开即用</span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck size={13} strokeWidth={1.8} aria-hidden="true" />
              所有处理均在本地完成，不上传任何数据
            </span>
          </div>
        </footer>
      </div>
    </div>
  )
}

function SectionHead({ title, count }: { title: string; count: number }) {
  return (
    <div className="mb-4 flex items-baseline justify-between">
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">{title}</h2>
      <span className="text-[11px] tabular-nums text-muted/70">{count}</span>
    </div>
  )
}
