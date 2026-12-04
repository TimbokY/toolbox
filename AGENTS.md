# AI 协作说明

本仓库的完整 AI 上下文（技术栈、目录职责、硬约束、已知坑、CI/CD）在：

- **`.cursor/rules/project.mdc`** —— Cursor 会自动加载；其它 AI 工具请直接读取该文件。

给人类的上手文档是 `README.md`。两者冲突时以代码为准，并顺手更新文档。

## 三条最容易踩的红线

1. 路由必须保持 **HashRouter**，静态资源一律**相对路径**（`base: './'`，部署在 `/toolbox/` 子路径）。
2. 新增工具只改 `src/tools/registry.ts` + 新建 `src/tools/<id>/`，不要手写路由。
3. 纯前端、零上传；工具样式必须用命名空间类隔离，不要把样式泄漏到全局。

## 重资产（模型 / wasm）

- `public/models/` 入库（当前是 28 MB 的 MI-GAN 模型）；`public/ort/` 是生成物、不入库，由 `scripts/sync-ort.mjs` 同步（`postinstall` / `predev` / `prebuild` 已自动执行）。
- 源码里不要 import `/public` 下的文件：用 `new URL(相对路径, document.baseURI)` 拼运行时 URL，动态 `import(/* @vite-ignore */ url)`。
- 本机网络受限（HF / npm 下载慢）时可走本地代理：`export https_proxy=http://127.0.0.1:7897 http_proxy=http://127.0.0.1:7897 all_proxy=socks5://127.0.0.1:7897`。

## 提交前最小验证

```bash
pnpm typecheck && pnpm build
```

涉及界面时用 `pnpm preview` 在 <http://localhost:4173/> 检查真实产物。
