import type { SVGProps } from 'react'

interface BrandMarkProps extends Omit<SVGProps<SVGSVGElement>, 'width' | 'height' | 'viewBox'> {
  size?: number
}

/**
 * 站点标识：暖色圆角底 + 四宫格。
 * 与 public/favicon.svg 使用同一套几何参数，保证浏览器标签页图标和页面内图标一致。
 */
export function BrandMark({ size = 36, ...props }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      {...props}
    >
      <rect width="64" height="64" rx="20" fill="#e2573b" />
      <rect x="8" y="8" width="20" height="20" rx="5" fill="#fff" />
      <rect x="36" y="8" width="20" height="20" rx="5" fill="#fff" opacity="0.55" />
      <rect x="8" y="36" width="20" height="20" rx="5" fill="#fff" opacity="0.55" />
      <rect x="36" y="36" width="20" height="20" rx="5" fill="#fff" />
    </svg>
  )
}
