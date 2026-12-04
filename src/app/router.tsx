import { createHashRouter, Navigate } from 'react-router-dom'
import { HomePage } from './HomePage'
import { ToolPage } from './ToolPage'

// Gitee Pages 不支持 SPA 的 history 回退，使用 hash 路由最稳妥，
// 同时也能在任意子路径下直接打开页面。
export const router = createHashRouter([
  { path: '/', element: <HomePage /> },
  { path: '/tool/:toolId', element: <ToolPage /> },
  { path: '*', element: <Navigate to="/" replace /> },
])
