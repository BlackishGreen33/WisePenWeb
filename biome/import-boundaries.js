import { ast, defineRule, registerDiagnostic } from '@biomejs/runtime/plugin';
import { identifierName, literalName } from './literals.js';

const SOURCE_ROOT = 'apps/web/src/';
const EXPRESSION_WRAPPERS = new Set([
  'JS_PARENTHESIZED_EXPRESSION',
  'TS_AS_EXPRESSION',
  'TS_TYPE_ASSERTION_EXPRESSION',
  'TS_SATISFIES_EXPRESSION',
  'TS_NON_NULL_ASSERTION_EXPRESSION',
]);

function unwrap(node) {
  while (EXPRESSION_WRAPPERS.has(node?.kind)) node = node.expression;
  while (node?.kind === 'TS_PARENTHESIZED_TYPE') node = node.ty;
  return node;
}

// 静态导入、转导出和 TS 的 import = require 共用 JS_MODULE_SOURCE。
// declare module 也有这个节点，但声明模块不产生导入。
function moduleSource(node, model) {
  if (node.kind === 'JS_MODULE_SOURCE') {
    return node.parent?.kind === 'TS_EXTERNAL_MODULE_DECLARATION' ? undefined : node;
  }
  if (node.kind === 'JS_CALL_EXPRESSION') {
    const callee = unwrap(node.callee);
    if (callee?.kind !== 'JS_IDENTIFIER_EXPRESSION') return;
    if (identifierName(callee.name) !== 'require' || model.binding(callee.name)) return;
  }

  const arg = unwrap(
    node.kind === 'TS_IMPORT_TYPE_ARGUMENTS' ? node.argument : node.arguments?.args?.[0],
  );
  if (arg?.kind === 'JS_STRING_LITERAL_EXPRESSION' || arg?.kind === 'TS_STRING_LITERAL_TYPE') {
    return arg;
  }
  if (arg?.kind === 'JS_TEMPLATE_EXPRESSION' || arg?.kind === 'TS_TEMPLATE_LITERAL_TYPE') {
    if (!arg.tag && arg.elements.every((part) => part.kind.endsWith('_CHUNK_ELEMENT'))) return arg;
  }
}

// Biome 插件无法调用 Node 的 path 模块。先展开相对路径，再判断文件所属目录。
function resolveImport(file, root, specifier) {
  const alias = specifier.startsWith('@/');
  if (!alias && !/^\.{1,2}(?:\/|$)/.test(specifier)) return;
  const parts = (alias ? root : file).split('/').slice(0, -1);
  const path = alias ? specifier.slice(2) : specifier;
  for (const part of path.split('/')) {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  const target = parts.join('/');
  if (target.startsWith(root)) return target.slice(root.length).split('/');
}

function boundaryError(file, specifier) {
  const root = file.slice(0, file.lastIndexOf(SOURCE_ROOT) + SOURCE_ROOT.length);
  const [layer, feature] = file.slice(root.length).split('/');
  if (/^react(?:-dom)?(?:\/|$)/.test(specifier)) {
    if (layer === 'apis' || layer === 'utils' || file.endsWith('Api.ts')) {
      return '工具和 API 层保持为纯 TypeScript，把 React 相关代码移到组件或 Hook。';
    }
    return;
  }

  const resolved = resolveImport(file, root, specifier);
  if (!resolved) return;
  const [target, name, ...subpath] = resolved;
  const app = layer === 'app' || layer === 'main.tsx';
  if (!app && (target === 'app' || target === 'main' || target === 'main.tsx')) {
    return '业务和共用代码不能反向导入应用层，请由应用层组合。';
  }
  if (target !== 'features') return;
  if (!app && layer !== 'features') return '共用代码不能依赖 features，请将业务逻辑放回对应功能。';
  if (!name || name === 'index' || /\.[cm]?[jt]sx?$/.test(name)) {
    return '请从具体功能的公开入口导入。';
  }
  if (layer === 'features' && feature === name) return;
  if (!subpath.length || (subpath.length === 1 && /^index(?:\.ts)?$/.test(subpath[0]))) return;
  return `请从 @/features/${name} 的公开入口导入，不要直接引用功能内部文件。`;
}

export const importBoundaries = defineRule({
  query: ast(
    'JS_MODULE_SOURCE',
    'TS_IMPORT_TYPE_ARGUMENTS',
    'JS_IMPORT_CALL_EXPRESSION',
    'JS_CALL_EXPRESSION',
    { semantic: true },
  ),
  run(node, { filePath, model }) {
    const source = moduleSource(node, model);
    if (!source) return;
    const specifier = literalName(source).replaceAll('\\', '/').split(/[?#]/, 1)[0];
    const message = boundaryError(filePath.replaceAll('\\', '/'), specifier);
    if (message) registerDiagnostic(source, 'error', message);
  },
});
