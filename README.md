# 轻工具箱

一个纯前端的本地工具集，基于 React + Vite + Tailwind CSS。

当前工具：

- **双图拼图**：上下 / 左右拼接两张照片，支持日期水印，导出高清 JPEG，全程本地处理。

## 开发

```bash
pnpm install
pnpm dev        # 本地开发
pnpm typecheck  # 类型检查
pnpm build      # 产物输出到 dist/
pnpm preview    # 预览构建产物
```

## 部署到 Gitee Pages

1. 执行 `pnpm build`。
2. 将 `dist/` 目录的内容推到 Gitee Pages 指向的分支（常见做法是 `gh-pages` 分支，或直接在仓库设置中指定 `dist` 目录）。
3. 在仓库的「服务 → Gitee Pages」中点击更新部署。

已针对 Gitee Pages 的两个限制做了处理：

- `vite.config.ts` 中 `base: './'`，适配 `https://<用户名>.gitee.io/<仓库名>/` 这种子路径部署。
- 路由使用 **HashRouter**（地址形如 `/#/tool/collage`），因为静态托管不支持 SPA 的 history 回退，直接用路径组件刷新会 404。
- 所有资源相对引用，`dist/` 也可以直接丢到任意静态服务器或 Nginx 子目录。

> 如果仓库的 Gitee Pages 入口当前不可用，`dist/` 同样可以直接托管到 GitHub Pages、Vercel、Cloudflare Pages 或自己的服务器。

## 目录结构

```
src/
  app/            # 路由与页面（首页 / 工具页）
  components/     # 通用组件（工具卡片）
  lib/            # 通用 hooks（收藏）
  tools/
    registry.ts   # 工具注册表：新增工具的唯一入口
    collage/      # 双图拼图
      CollageTool.tsx
      core.ts     # 纯函数：画布拼接、水印、编码
      collage.css # 工具自身样式（作用域在 .collage-tool 内）
  index.css       # Tailwind 主题变量与全局样式
```

## 新增一个工具

1. 在 `src/tools/` 下新建目录，例如 `json-diff/`，默认导出一个 React 组件。
2. 在 `src/tools/registry.ts` 的 `tools` 数组里加一项：

```ts
{
  id: 'json-diff',
  name: 'JSON 对比',
  description: '逐行对比两段 JSON，高亮差异。',
  category: '开发',
  keywords: ['json', 'diff', '对比'],
  icon: Braces,
  accent: '#3f6ad8',
  accentSoft: '#e6ecfb',
  local: true,
  load: () => import('./json-diff/JsonDiffTool'),
}
```

3. 完成。首页卡片、搜索、路由和懒加载都会自动生效，工具代码会被拆成独立 chunk。

## 设计约定

- 配色沿用纸张感的暖色系（`src/index.css` 的 `@theme`），工具页与首页保持同一套视觉。
- 工具内部样式使用自己的命名空间类（如 `.collage-tool`）包裹，避免污染全局。
- 需要计算密集或处理大文件时，优先放进 Web Worker。
