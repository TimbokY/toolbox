# 轻工具箱

[![CI](https://github.com/TimbokY/toolbox/actions/workflows/ci.yml/badge.svg)](https://github.com/TimbokY/toolbox/actions/workflows/ci.yml)
[![Deploy](https://github.com/TimbokY/toolbox/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/TimbokY/toolbox/actions/workflows/deploy-pages.yml)

一个纯前端的本地工具集，基于 React + Vite + Tailwind CSS。

当前工具：

- **多图拼图**：上下 / 左右拼接 2–9 张照片（默认 2 张，可调数量），支持日期水印及追加自定义文字，导出高清 JPEG，全程本地处理。

## 开发

环境要求：Node.js **22.12+**（见 `.nvmrc`）、pnpm 12（CI 中固定为 `12`）。

项目级 pnpm 配置放在 `pnpm-workspace.yaml`，其中 `allowBuilds.esbuild` 放行 Vite 依赖 esbuild 的安装脚本；缺少时 pnpm 12 会直接以 `ERR_PNPM_IGNORED_BUILDS` 失败。

```bash
pnpm install
pnpm dev        # 本地开发
pnpm typecheck  # 类型检查
pnpm build      # 类型检查 + 构建，产物输出到 dist/
pnpm preview    # 预览构建产物
```

## 持续集成（CI）

`.github/workflows/ci.yml` 会在 Pull Request 和手动触发时运行，依次执行：

1. `pnpm install --frozen-lockfile`（锁定依赖，pnpm store 走 Actions 缓存）
2. `pnpm typecheck` 类型检查
3. `pnpm build` 生产构建

推送/合并到 `main` 则交给下面的部署工作流，避免重复跑同一套检查。

## 部署到 GitHub Pages

先说明一点：**主站（`TimbokY.github.io`）和这个项目不冲突。**

GitHub Pages 有两种站点，同一个账号可以同时拥有：

| 类型 | 仓库名 | 地址 |
| --- | --- | --- |
| 用户主站（你已有） | `TimbokY.github.io` | `https://timbok.top/` |
| 项目站点（本项目） | `toolbox` | `https://timbok.top/toolbox/` |

项目站点挂在主站的子路径下，不会覆盖主站，也不需要迁移现有内容。

> 你的用户主站绑定了自定义域名 `timbok.top`，GitHub 会把项目站点也映射到该域名下，所以主地址是 `https://timbok.top/toolbox/`。 `https://timboky.github.io/toolbox/` 同样可以访问。

### 当前状态

- Pages 已启用（Source = GitHub Actions）
- `.github/workflows/deploy-pages.yml` 已跑通，推送到 `main` 会自动构建部署
- PR 会先跑 `CI` 工作流（类型检查 + 构建），通过后再合并
- 线上地址：<https://timbok.top/toolbox/>

### 首次配置（已完成，供以后参考）

1. 打开 <https://github.com/TimbokY/toolbox/settings/pages>
2. **Build and deployment → Source** 选择 **GitHub Actions**
3. Actions 页面确认 `Deploy to GitHub Pages` 成功

工作流里的 `actions/configure-pages` 带了 `enablement: true`，在新仓库里通常能自动启用 Pages，省掉第 1、2 步。

### 为什么不用改配置

- `base: './'` 生成的资源路径是相对的，在 `/toolbox/` 子路径下能正确解析；favicon 也用相对路径引用。
- HashRouter 的地址是 `https://timbok.top/toolbox/#/tool/collage`，刷新不会 404。
- 构建环境由 `.nvmrc`（Node 24）和工作流里固定的 pnpm 12 决定，与本地一致；pnpm 的项目级配置在 `pnpm-workspace.yaml`。
- 工作流里的 Actions 均为 Node 24 运行时（`checkout@v7`、`setup-node@v7`、`upload-pages-artifact@v5` 等），不会再出现 Node 20 弃用告警。

### 注意事项

- 免费账号要求仓库是 **Public** 才能开启 Pages，本仓库目前是公开的。
- 不要在这个仓库里配置自定义域名（CNAME），域名只配在用户主站仓库，项目站点会自动继承。
- 如果之后主站换了域名，项目站点会跟着变化，不需要单独调整。

## 目录结构

```
src/
  app/            # 路由与页面（首页 / 工具页）
  components/     # 通用组件（站点标识 / 工具卡片）
  lib/            # 通用 hooks（收藏）
  tools/
    registry.ts   # 工具注册表：新增工具的唯一入口
    collage/      # 多图拼图（2–9 张）
      CollageTool.tsx
      core.ts     # 纯函数：画布拼接、水印、编码
      collage.css # 工具自身样式（作用域在 .collage-tool 内）
  index.css       # Tailwind 主题变量与全局样式
public/
  favicon.svg     # 站点图标，与页面左上角的标识共用同一套图形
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

## 相关项目

- **去水印**（涂抹 + 本地 AI 修复）已拆分为独立项目 `watermark-remover`：原生 HTML/CSS/JS 实现，零构建、零框架依赖，单独托管，不再占用本项目的体积。

## 设计约定

- 配色沿用纸张感的暖色系（`src/index.css` 的 `@theme`），工具页与首页保持同一套视觉。
- 站点标识统一用 `BrandMark` / `BrandLink` 组件，`public/favicon.svg` 与页面图标同形；首页左上角图标可点击回到首页，工具页左上角是返回箭头（同样回到 `/`）。
- 工具内部样式使用自己的命名空间类（如 `.collage-tool`）包裹，避免污染全局。
- 需要计算密集或处理大文件时，优先放进 Web Worker。

## AI 协作

- [`AGENTS.md`](AGENTS.md)：任意 AI 编码工具的入口，列出三条最容易踩的红线。
- [`.cursor/rules/project.mdc`](.cursor/rules/project.mdc)：完整的项目上下文（技术栈、目录职责、硬约束、设计规范、CI/CD、已知坑），Cursor 会自动加载，其它工具直接读该文件即可。

## 第三方资源与许可

- [lucide](https://github.com/lucide-icons/lucide)（ISC）：界面图标。
- React / Vite / Tailwind CSS 等其余依赖见 `package.json`。
