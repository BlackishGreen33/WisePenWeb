# 开发指南

本文介绍 WisePenWeb 的本地开发方式、常用检查命令和目录职责。所有命令默认从仓库根目录运行。

## 环境与启动

- Node.js：`24.23.0`，版本记录在根目录 `.nvmrc`。
- pnpm：`12.25.1`，版本记录在根目录 `package.json` 的 `packageManager` 字段。

安装依赖并启动开发服务器：

```bash
pnpm install
pnpm start
```

启动后访问 <http://localhost:3000>。根目录脚本会将命令转发给 `apps/web` 工作区包。

## 检查与构建

| 命令 | 用途 |
| --- | --- |
| `pnpm lint` | 使用 Biome 检查代码，并运行公共层导入边界检查；格式化检查关闭。 |
| `pnpm typecheck` | 在 Web 应用包中运行 TypeScript 编译器进行类型检查。 |
| `pnpm test` | 在 Web 应用包中运行 Rstest 测试。 |
| `pnpm build` | 先运行类型检查，再构建 Web 应用生产版本。 |
| `pnpm storybook` | 启动 Storybook，浏览基础与共享组件示例。 |
| `pnpm storybook:build` | 构建 Storybook 静态站点。 |
| `pnpm analyze` | 执行带 Rsdoctor 的构建分析；报告写入 `apps/web/.rsdoctor/rsdoctor-report.html`，分析构建输出写入 `apps/web/.rsdoctor/build/`。 |

`pnpm build` 已包含类型检查；需要单独查看类型问题时再运行 `pnpm typecheck`。代码风格与基础静态检查由 Biome 承担，公共层对业务 feature 的导入限制由仓库脚本补充。

## 目录职责

仓库根目录管理 pnpm workspace、依赖锁文件、Biome 和 Git 提交检查。当前应用位于 `apps/web/`。

| 路径 | 职责 |
| --- | --- |
| `apps/web/src/main.tsx` | React 应用入口与挂载。 |
| `apps/web/src/app/` | 应用页面、布局及路由参数与页面装配。 |
| `apps/web/src/features/` | 按产品功能组织页面、组件、状态、请求和类型。 |
| `apps/web/src/components/base/` | 通用基础组件，维护约定见[基础组件指南](components.md)。 |
| `apps/web/src/apis/` | 通用请求与鉴权。 |
| `apps/web/src/hooks/` | 通用 React hooks。 |
| `apps/web/src/lib/` | 基础设施和第三方库封装。 |
| `apps/web/src/styles/` | 全局样式入口和主题。Tailwind 与 shadcn/ui 主题集中在 `global.scss`。 |
| `apps/web/src/types/` | 全局类型声明。 |
| `apps/web/src/utils/` | 通用纯函数。 |
| `apps/web/src/constants/` | 全局常量。 |

应用内别名 `@/` 指向 `apps/web/src/`。跨功能调用应从对应功能的 `index.ts` 公开入口导入；应用内共用目录供 `app/` 和各功能使用。多个应用确实需要共享代码时，再考虑抽取为 workspace 包。组件分层、导入边界和 Storybook 约定见[基础组件指南](components.md)。

Web 应用使用 React、TypeScript、Rspack 和 Tailwind。组件局部样式可放在 `.module.scss` 文件中；全局样式入口由 Rspack 先通过 Sass 编译，再交给 Tailwind 处理。
