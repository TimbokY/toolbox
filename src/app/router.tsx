import { createHashRouter, Navigate } from 'react-router-dom'
import { HomePage } from './HomePage'
import { ToolPage } from './ToolPage'

// 静态托管默认不支持 SPA 的 history 回退（Cloudflare Pages 需要 _redirects 才行），
// 使用 hash 路由最稳妥，也能在任意子路径下直接打开页面。
export const router = createHashRouter([
  { path: '/', element: <HomePage /> },
  { path: '/tool/:toolId', element: <ToolPage /> },
  { path: '*', element: <Navigate to="/" replace /> },
])
