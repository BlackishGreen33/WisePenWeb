# 参与贡献

感谢你为 WisePenWeb 做贡献。本文件说明如何准备开发环境、提交变更和发起 Pull Request。项目结构与命令细节见[开发指南](docs/development.md)。

## 开发环境

项目使用 Node.js `24.23.0`（见根目录 `.nvmrc`）和 pnpm `12.25.1`（见根目录 `package.json`）。在仓库根目录安装依赖并启动 Web 应用：

```bash
pnpm install
pnpm start
```

本地开发地址为 <http://localhost:3000>。如果使用版本管理工具，请先切换到 `.nvmrc` 指定的 Node.js 版本。

## 提交前检查

在仓库根目录运行与变更相关的检查：

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm storybook:build
```

这些命令分别运行代码与导入边界检查、TypeScript 类型检查、Web 应用测试、生产构建和 Storybook 静态构建。生产构建本身也会先运行类型检查。涉及基础组件或 Storybook 示例时，请运行 `pnpm storybook:build`。若某项检查失败，请在 PR 描述中说明原因和未能完成的验证。

## Pull Request 基本流程

1. 从当前仓库状态创建一个用于本次工作的分支，并围绕一个清晰目标进行修改。
2. 检查变更范围，移除无关文件和生成产物；运行适用的检查。
3. 发起 Pull Request，说明变更目的、主要内容、验证结果，以及评审者需要留意的事项。界面或交互有变化时，附上截图或录屏会更便于评审。
4. 根据评审意见更新变更，并在 PR 中说明后续调整和验证情况。

请遵循仓库现有的提交格式和检查配置。此文档只描述通用协作步骤；具体分支策略、评审要求和发布流程以仓库实际配置及维护者说明为准。
