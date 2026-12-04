import { Link } from 'react-router-dom'
import { BrandMark } from './BrandMark'

interface BrandLinkProps {
  size?: number
  /** 可选的文字标识，例如首页的 “Toolbox” */
  label?: string
  className?: string
}

/** 站点标识链接：点击后回到首页（hash 路由根路径）。 */
export function BrandLink({ size = 36, label, className = '' }: BrandLinkProps) {
  return (
    <Link
      to="/"
      aria-label="返回工具箱首页"
      className={`inline-flex shrink-0 items-center gap-3 rounded-xl no-underline transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${className}`}
    >
      <BrandMark size={size} />
      {label ? (
        <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted">{label}</span>
      ) : null}
    </Link>
  )
}
