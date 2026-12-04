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
- 线上地址：<https://timbok.top/toolbox/>

### 首次配置（已完成，供以后参考）

1. 打开 <https://github.com/TimbokY/toolbox/settings/pages>
2. **Build and deployment → Source** 选择 **GitHub Actions**
3. Actions 页面确认 `Deploy to GitHub Pages` 成功

工作流里的 `actions/configure-pages` 带了 `enablement: true`，在新仓库里通常能自动启用 Pages，省掉第 1、2 步。

### 为什么不用改配置

- `base: './'` 生成的资源路径是相对的，在 `/toolbox/` 子路径下能正确解析。
- HashRouter 的地址是 `https://timbok.top/toolbox/#/tool/collage`，刷新不会 404。
- 工作流使用 Node 22 + pnpm 10，和本地构建保持一致。

### 注意事项

- 免费账号要求仓库是 **Public** 才能开启 Pages，本仓库目前是公开的。
- 不要在这个仓库里配置自定义域名（CNAME），域名只配在用户主站仓库，项目站点会自动继承。
- 如果之后主站换了域名，项目站点会跟着变化，不需要单独调整。

## 部署到 Cloudflare Pages

仓库地址：<https://github.com/TimbokY/toolbox>

### 方式 A：Git 集成（推荐）

Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git，选择 `TimbokY/toolbox` 和 `main` 分支，构建配置如下：

| 配置项 | 值 |
| --- | --- |
| Framework preset | `Vite`（或 `None`） |
| Build command | `pnpm build` |
| Build output directory | `dist` |
| 环境变量 | `NODE_VERSION=22` |

关于 `NODE_VERSION`：

- Vite 8 要求 Node **20.19+ / 22.12+**，而 Cloudflare 构建镜像的默认 Node 版本可能偏低，不设置会在构建阶段直接报错。
- 在 Pages 项目的 **Settings → Environment variables** 里添加 `NODE_VERSION=22`（Production 和 Preview 都加）。
- 仓库根目录同时提供了 `.nvmrc`（内容为 `22`），Cloudflare 会读取它作为兜底；两者同时存在更稳。
- 仓库里有 `pnpm-lock.yaml`，构建镜像会自动识别并使用 pnpm，不需要额外配置。

配置完成后，每次 push 到 `main` 都会自动构建部署。

### 方式 B：命令行直传

不依赖 GitHub，本地构建后直接上传 `dist/`：

```bash
npx wrangler login   # 首次需要在浏览器里授权
pnpm deploy:cf
```

`deploy:cf` 的实际命令是：

```bash
pnpm build && wrangler pages deploy dist --project-name=toolbox --branch=main
```

首次执行会自动创建 `toolbox` 项目，之后重复执行即可更新线上版本。

### 路径与路由

- Cloudflare Pages 部署在根路径（`https://toolbox.pages.dev/`），现有的 `base: './'` 和 HashRouter 都无需修改。
- 资源全部按相对路径引用（`base: './'`），`dist/` 也可以直接丢到其他静态服务器或 Nginx 子目录。
- 如果以后想换成 `BrowserRouter` 的干净 URL，需要额外在 `public/_redirects` 写入 `/*  /index.html  200`，否则直接访问子路由会 404。

### 注意事项

- `*.pages.dev` 在中国大陆的访问经常不稳定，甚至被 DNS 污染，具体取决于地区和运营商。需要国内稳定访问时，建议绑定自定义域名或自建服务器。
- 静态资源请求和带宽在免费版不额外计费，只有构建次数有额度限制（每月 500 次）。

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
