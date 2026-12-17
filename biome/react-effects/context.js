// 从 Biome 的语义模型还原上游规则读取的声明、引用与作用域。
import { identifierName, literalName } from '../literals.js';
import {
  CLASS_BOUNDARIES,
  createSyntaxTree,
  FUNCTION_BOUNDARIES,
  FUNCTION_DECLARATIONS,
  IDENTIFIER_BINDINGS,
  REFERENCE_NODES,
} from './syntax.js';

const BINDING_SITES = new Set([
  ...FUNCTION_BOUNDARIES,
  'JS_VARIABLE_DECLARATOR',
  'JS_FORMAL_PARAMETER',
  'JS_REST_PARAMETER',
  ...CLASS_BOUNDARIES,
  'JS_CATCH_CLAUSE',
  'JS_IMPORT',
  'TS_IMPORT_EQUALS_DECLARATION',
]);
const IMPORT_SPECS = new Set([
  'JS_NAMED_IMPORT_SPECIFIER',
  'JS_SHORTHAND_NAMED_IMPORT_SPECIFIER',
  'JS_DEFAULT_IMPORT_SPECIFIER',
  'JS_NAMESPACE_IMPORT_SPECIFIER',
]);

function hasSamePath(site, path) {
  for (const node of path) {
    while (site?.node.kind.endsWith('_LIST')) site = site.parent;
    if (!site || node.kind !== site.node.kind || (site.parent && node.text !== site.node.text)) {
      return false;
    }
    site = site.parent;
  }
  return true;
}

function commonAncestorDepth(left, right) {
  while (left !== right) {
    if (left.depth >= right.depth) left = left.parent;
    else right = right.parent;
  }
  return left.depth;
}

function definitionFor(declaration) {
  let site = declaration?.parent;
  while (site && !BINDING_SITES.has(site.node.kind)) site = site.parent;
  return site && { declaration, syntax: declaration.node, site };
}

// ESLint 在同一个变量上保留多处声明。用实际提升到的作用域合并这些声明。
function redeclarationScope(model, definition) {
  const { syntax, site } = definition;
  const kind = site.node.kind;
  const binding = model.asBinding(syntax);
  if (
    binding?.declarationKind() !== 'hoistedValue' &&
    !FUNCTION_DECLARATIONS.has(kind) &&
    kind !== 'JS_FORMAL_PARAMETER' &&
    kind !== 'JS_REST_PARAMETER' &&
    kind !== 'JS_ARROW_FUNCTION_EXPRESSION'
  )
    return undefined;

  const scope = (model.scopeHoistedTo(syntax) ?? binding?.scope())?.syntax();
  for (let owner = site; scope && owner; owner = owner.parent) {
    if (owner.node.kind !== scope.kind || (owner.parent && owner.node.text !== scope.text))
      continue;
    return owner.node.kind === 'JS_FUNCTION_BODY' ? owner.parent : owner;
  }
  return undefined;
}

function resolveDefinitions(model, bindingSites, ref) {
  const binding = IDENTIFIER_BINDINGS.has(ref.node.kind)
    ? model.asBinding(ref.node)
    : model.binding(ref.node);
  const syntax = binding?.syntax();
  if (!syntax) return [];
  const candidates = bindingSites.get(identifierName(syntax)) ?? [];
  const path =
    candidates.length > 1
      ? [syntax, ...syntax.ancestors()].filter((node) => !node.kind.endsWith('_LIST'))
      : [];
  let declaration;
  let closest = -1;
  // ponytail: 当前 Biome 节点没有位置标识，按结构路径和最近共同作用域定位声明。
  // Biome 暴露源区间后可直接按区间匹配。
  for (const candidate of candidates) {
    if (candidate.node.kind !== syntax.kind || !hasSamePath(candidate, path)) continue;
    const depth = commonAncestorDepth(ref, candidate);
    if (depth <= closest) continue;
    closest = depth;
    declaration = candidate;
  }

  const definition = definitionFor(declaration);
  if (!definition) return [];

  const scope = candidates.length > 1 ? redeclarationScope(model, definition) : undefined;
  if (!scope) return [definition];
  return candidates
    .map(definitionFor)
    .filter((candidate) => candidate && redeclarationScope(model, candidate) === scope);
}

function importDefinition(site, declaration) {
  // TypeScript 的 import = 声明带有导入绑定，但没有 ESTree 的 source 字段。
  if (site.node.kind === 'TS_IMPORT_EQUALS_DECLARATION') {
    return { type: 'ImportBinding', node: { type: 'TSImportEqualsDeclaration' }, parent: {} };
  }
  const specifier = declaration.node.ancestors().find((node) => IMPORT_SPECS.has(node.kind));
  const source = site.node.importClause?.source;
  if (!specifier || !source) return undefined;
  let node;
  if (specifier.kind === 'JS_DEFAULT_IMPORT_SPECIFIER') {
    node = { type: 'ImportDefaultSpecifier' };
  } else if (specifier.kind === 'JS_NAMESPACE_IMPORT_SPECIFIER') {
    node = { type: 'ImportNamespaceSpecifier' };
  } else {
    node = {
      type: 'ImportSpecifier',
      imported: { type: 'Identifier', name: literalName(specifier.name ?? declaration.node) },
    };
  }
  return { type: 'ImportBinding', node, parent: { source: { value: literalName(source) } } };
}

function ruleDefinition({ site, declaration }) {
  const kind = site.node.kind;
  const node = site.projected[0];
  if (kind === 'JS_VARIABLE_DECLARATOR') return { type: 'Variable', node };
  if (CLASS_BOUNDARIES.has(kind)) return { type: 'ClassName', node };
  if (kind === 'JS_CATCH_CLAUSE') return { type: 'CatchClause', node };
  if (kind === 'JS_IMPORT' || kind === 'TS_IMPORT_EQUALS_DECLARATION') {
    return importDefinition(site, declaration);
  }
  if (kind === 'JS_FORMAL_PARAMETER' || kind === 'JS_REST_PARAMETER') {
    let owner = site.parent;
    while (owner && !FUNCTION_BOUNDARIES.has(owner.node.kind)) owner = owner.parent;
    const fn = owner?.projected[0];
    return fn && { type: 'Parameter', node: fn.value ?? fn };
  }
  if (kind === 'JS_ARROW_FUNCTION_EXPRESSION') return { type: 'Parameter', node };
  if (FUNCTION_BOUNDARIES.has(kind)) return { type: 'FunctionName', node };
  return undefined;
}

export function createRuleContext(root, model) {
  const tree = createSyntaxTree(root);
  if (!tree) return undefined;
  const { bindingSites, sites } = tree;

  const variables = new Map();
  const references = new Map();
  const calls = [];
  for (const site of sites) {
    const kind = site.node.kind;
    const ast = site.projected[0];
    if (kind === 'JS_CALL_EXPRESSION') calls.push(ast);
    const declaration = IDENTIFIER_BINDINGS.has(kind) ? definitionFor(site)?.site : undefined;
    const write =
      declaration?.node.kind === 'JS_VARIABLE_DECLARATOR' && declaration.projected[0].init;
    if (!write && !REFERENCE_NODES.has(kind)) continue;

    const definitions = resolveDefinitions(model, bindingSites, site);
    const binding = definitions[0]?.declaration;
    let resolved;
    // 同一绑定的读写引用共享一个变量对象，供上游沿别名和调用链追踪。
    if (binding) {
      resolved = variables.get(binding);
      if (!resolved) {
        resolved = { defs: definitions.map(ruleDefinition).filter(Boolean), references: [] };
        variables.set(binding, resolved);
      }
    }
    const reference = { identifier: ast, resolved };
    references.set(ast, { references: [reference] });
    resolved?.references.push(reference);
  }

  // 上游通过 visitorKeys 遍历节点。投影将运行时子节点统一放在 children 中。
  const keys = ['children'];
  return {
    calls,
    sourceCode: {
      visitorKeys: new Proxy({}, { get: () => keys }),
      getScope: (node) => references.get(node),
      getText: (node) => node.syntax.text,
    },
  };
}
