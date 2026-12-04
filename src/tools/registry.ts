import type { ComponentType } from 'react'
import { Eraser, Images, type LucideIcon } from 'lucide-react'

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
    description: '上下或左右拼接 2–9 张照片，可加日期水印，导出高清长图。',
    category: '图片',
    keywords: ['拼图', '图片', '照片', '拼接', '长图', '多图', '水印', '相册'],
    icon: Images,
    accent: '#e2573b',
    accentSoft: '#fae4dd',
    local: true,
    load: () => import('./collage/CollageTool'),
  },
  {
    id: 'watermark',
    name: '去水印',
    description: '涂抹图片上的水印，用本地 AI 模型修复画面，不上传任何数据。',
    category: '图片',
    keywords: ['去水印', '水印', '消除', '擦除', '修复', 'inpaint', '修图'],
    icon: Eraser,
    accent: '#2f7d6f',
    accentSoft: '#ddefe9',
    local: true,
    load: () => import('./watermark/WatermarkTool'),
  },
]

export const getTool = (id?: string) => tools.find((tool) => tool.id === id)

export const categories = Array.from(new Set(tools.map((tool) => tool.category)))
