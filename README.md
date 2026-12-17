# WisePenWeb

WisePen 前端 V2，使用 React、TypeScript 和 Rspack。

## 本地开发

Node.js 和 pnpm 版本分别见根目录的 `.nvmrc` 和 `package.json`。以下命令在仓库根目录运行。

```bash
pnpm install
pnpm start
```

启动后访问 [http://localhost:3000](http://localhost:3000)。

## 验证与构建

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm storybook:build
```

生产构建先检查类型，再输出到 `apps/web/build/`。React Compiler 由 Rspack 内置的 SWC loader 启用。Storybook 静态构建输出到 `apps/web/storybook-static/`，用于检查基础组件展示与文档站点。

运行 `pnpm analyze` 可生成 Rsdoctor 报告 `apps/web/.rsdoctor/rsdoctor-report.html`，用于离线查看构建耗时与产物体积。分析构建输出到 `apps/web/.rsdoctor/build/`。

## 目录结构

根目录维护 pnpm 工作区、锁文件、Biome 和 Git 提交检查。Web 应用及其构建、测试和 shadcn/ui 配置放在 `apps/web/`。

```text
apps/web/src/
├── main.tsx         # 挂载 React
├── app/             # 应用页面与路由
│   ├── page.tsx     # 首页
│   ├── layouts/     # 应用布局
│   └── routes/      # 路由参数与页面装配
├── styles/          # 全局样式入口和主题
├── features/        # 按产品功能放置页面、组件、状态、请求和类型
├── apis/            # 通用请求与响应处理
├── components/      # 跨功能组合组件
│   └── base/        # shadcn/ui 通用基础组件
├── hooks/           # 通用 React hooks
├── lib/             # 基础设施和第三方库封装
├── types/           # 全局类型声明
├── utils/           # 通用纯函数
└── constants/       # 全局常量
```

组件与 Storybook 约定见 [基础组件指南](docs/components.md)，开发环境和检查命令见 [开发指南](docs/development.md)。

`@/` 指向 `apps/web/src/`。多个应用需要复用同一份代码时，再抽成工作区包。

`pnpm lint` 通过 `@/` 和相对路径判断模块归属。检查范围包括普通导入、类型导入、重新导出，以及路径固定的 `import()` 和 `require()`。

- 同一功能内可以直接引用内部文件。`app/`、`main.tsx` 和其他功能通过该功能的 `index.ts` 导入，例如 `@/features/chat`。
- `features/` 不能导入应用层（`app/` 和 `main.tsx`）。共用目录（如 `components/base/`、`hooks/` 和 `lib/`）不能导入应用层或 `features/`。
- `apis/`、`utils/` 和以 `Api.ts` 结尾的文件不能导入 `react`、`react-dom` 及其子路径。

全局样式和 Tailwind、shadcn/ui 主题统一放在 `apps/web/src/styles/global.scss`。Rspack 先用 Sass 将入口编译为 CSS，再交给 Tailwind。Tailwind 扫描 Web 应用的 `src/` 中的工具类，组件的局部样式可放在 `.module.scss` 文件。
