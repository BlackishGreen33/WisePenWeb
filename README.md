# WisePenWeb

WisePen 前端 V2，使用 React、TypeScript 和 Rspack。

## 本地开发

Node.js 和 pnpm 版本分别见 `.nvmrc` 和 `package.json`。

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
```

生产构建先检查类型，再输出到 `build/`。React Compiler 由 Rspack 内置的 SWC loader 启用。

运行 `pnpm analyze` 可生成 Rsdoctor 报告 `.rsdoctor/rsdoctor-report.html`，用于离线查看构建耗时与产物体积。分析构建输出到 `.rsdoctor/build/`。

## 目录结构

```text
src/
├── main.tsx         # 挂载 React
├── app/             # 应用页面与路由
│   ├── page.tsx     # 首页
│   ├── layouts/     # 应用布局
│   └── routes/      # 路由参数与页面装配
├── styles/          # 全局样式入口和主题
├── features/        # 按产品功能放置页面、组件、状态、请求和类型
├── apis/            # 通用请求与鉴权
├── components/ui/   # 通用 UI 组件
├── hooks/           # 通用 React hooks
├── lib/             # 基础设施和第三方库封装
├── types/           # 全局类型声明
├── utils/           # 通用纯函数
└── constants/       # 全局常量
```

`@/` 指向 `src/`。
跨功能调用从对应功能的 `index.ts` 导入。共用目录放与具体功能无关的代码，供 `app/` 和 `features/` 使用。

全局样式和 Tailwind、shadcn/ui 主题统一放在 `src/styles/global.scss`。Rspack 先用 Sass 将入口编译为 CSS，再交给 Tailwind。Tailwind 扫描 `src/` 中的工具类，组件的局部样式可放在 `.module.scss` 文件。

shadcn/ui 使用 Base UI 和 Nova 样式。运行 `pnpm exec shadcn add button` 可将组件源码生成到 `src/components/ui/`。
