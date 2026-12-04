# AI 协作说明

本仓库的完整 AI 上下文（技术栈、目录职责、硬约束、已知坑、CI/CD）在：

- **`.cursor/rules/project.mdc`** —— Cursor 会自动加载；其它 AI 工具请直接读取该文件。

给人类的上手文档是 `README.md`。两者冲突时以代码为准，并顺手更新文档。

## 三条最容易踩的红线

1. 路由必须保持 **HashRouter**，静态资源一律**相对路径**（`base: './'`，部署在 `/toolbox/` 子路径）。
2. 新增工具只改 `src/tools/registry.ts` + 新建 `src/tools/<id>/`，不要手写路由。
3. 纯前端、零上传；工具样式必须用命名空间类隔离，不要把样式泄漏到全局。

## 提交前最小验证

```bash
pnpm typecheck && pnpm build
```

涉及界面时用 `pnpm preview` 在 <http://localhost:4173/> 检查真实产物。
