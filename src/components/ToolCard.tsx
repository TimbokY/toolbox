import { Link } from 'react-router-dom'
import { ArrowUpRight, Lock, Star } from 'lucide-react'
import type { ToolDefinition } from '@/tools/registry'

interface ToolCardProps {
  tool: ToolDefinition
  pinned: boolean
  onTogglePin: (id: string) => void
}

export function ToolCard({ tool, pinned, onTogglePin }: ToolCardProps) {
  const Icon = tool.icon

  return (
    <article className="group relative">
      <Link
        to={`/tool/${tool.id}`}
        className="flex items-center gap-4 rounded-3xl border border-line bg-surface p-4 pr-12 no-underline transition duration-300 hover:-translate-y-0.5 hover:border-black/10 hover:shadow-[0_22px_44px_-30px_rgba(49,32,17,0.45)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:p-5 sm:pr-14"
      >
        <span
          className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl transition-transform duration-300 group-hover:scale-[1.04]"
          style={{ backgroundColor: tool.accentSoft, color: tool.accent }}
        >
          <Icon size={22} strokeWidth={1.7} />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-[15px] font-semibold tracking-tight text-ink transition-colors group-hover:text-accent-deep">
              {tool.name}
            </h3>
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-medium"
              style={{ backgroundColor: tool.accentSoft, color: tool.accent }}
            >
              {tool.category}
            </span>
          </div>

          <p className="mt-1 text-[13px] leading-5 text-muted">{tool.description}</p>

          <div className="mt-2 flex items-center gap-2 text-[11px] text-muted/85">
            {tool.local && (
              <span className="inline-flex items-center gap-1">
                <Lock size={11} strokeWidth={1.9} aria-hidden="true" />
                本地处理
              </span>
            )}
            <span className="hidden text-muted/40 sm:inline">·</span>
            <span className="hidden truncate sm:inline">{tool.keywords.slice(0, 3).join(' / ')}</span>
            <span className="ml-auto inline-flex shrink-0 items-center gap-1 font-medium text-accent opacity-90 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:opacity-100">
              打开
              <ArrowUpRight size={13} strokeWidth={2.1} aria-hidden="true" />
            </span>
          </div>
        </div>
      </Link>

      <button
        type="button"
        aria-label={pinned ? `从常用中移除${tool.name}` : `把${tool.name}添加到常用`}
        aria-pressed={pinned}
        onClick={() => onTogglePin(tool.id)}
        className={`absolute right-2.5 top-3 grid h-8 w-8 place-items-center rounded-full transition sm:right-3 ${
          pinned
            ? 'text-accent hover:bg-accent/10'
            : 'text-muted/60 opacity-100 hover:bg-black/[0.05] hover:text-ink sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100'
        }`}
      >
        <Star size={16} strokeWidth={1.9} fill={pinned ? 'currentColor' : 'none'} aria-hidden="true" />
      </button>
    </article>
  )
}
