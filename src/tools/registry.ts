import type { ComponentType } from 'react'
import { Images, type LucideIcon } from 'lucide-react'

export interface ToolDefinition {
  id: string
  name: string
  description: string
  category: string
  keywords: string[]
  icon: LucideIcon
  /** 主题色，用于图标底色和强调 */
  accent: string
  accentSoft: string
  /** 全部在浏览器本地处理，不上传数据 */
  local?: boolean
  load: () => Promise<{ default: ComponentType }>
}

export const tools: ToolDefinition[] = [
  {
    id: 'collage',
    name: '多图拼图',
    description: '上下或左右拼接 2–9 张照片，日期水印可再追加自定义文字，导出高清长图。',
    category: '图片',
    keywords: ['拼图', '图片', '照片', '拼接', '长图', '多图', '水印', '相册'],
    icon: Images,
    accent: '#e2573b',
    accentSoft: '#fae4dd',
    local: true,
    load: () => import('./collage/CollageTool'),
  },
]

export const getTool = (id?: string) => tools.find((tool) => tool.id === id)

export const categories = Array.from(new Set(tools.map((tool) => tool.category)))
