// 将 Biome 的语法节点投影为上游规则使用的 ESTree 结构。投影保留原始节点，用于读取源码和定位诊断。
export const FUNCTION_DECLARATIONS = new Set([
  'JS_FUNCTION_DECLARATION',
  'JS_FUNCTION_EXPORT_DEFAULT_DECLARATION',
]);
const FUNCTION_EXPRESSIONS = new Set(['JS_FUNCTION_EXPRESSION', 'JS_ARROW_FUNCTION_EXPRESSION']);
export const FUNCTION_BOUNDARIES = new Set([
  ...FUNCTION_DECLARATIONS,
  ...FUNCTION_EXPRESSIONS,
  'JS_METHOD_OBJECT_MEMBER',
  'JS_GETTER_OBJECT_MEMBER',
  'JS_SETTER_OBJECT_MEMBER',
  'JS_METHOD_CLASS_MEMBER',
  'JS_GETTER_CLASS_MEMBER',
  'JS_SETTER_CLASS_MEMBER',
  'JS_CONSTRUCTOR_CLASS_MEMBER',
]);
export const CLASS_BOUNDARIES = new Set([
  'JS_CLASS_DECLARATION',
  'JS_CLASS_EXPRESSION',
  'JS_CLASS_EXPORT_DEFAULT_DECLARATION',
]);
// 类型注解里的标识符不参与运行时引用分析。
const TYPE_FIELDS = new Set([
  'ty',
  'returnType',
  'typeAnnotation',
  'returnTypeAnnotation',
  'variableAnnotation',
  'typeParameters',
  'typeArguments',
  'implementsClause',
  'superTypeArguments',
  'superTypeParameters',
]);
export const IDENTIFIER_BINDINGS = new Set(['JS_IDENTIFIER_BINDING', 'TS_IDENTIFIER_BINDING']);
export const REFERENCE_NODES = new Set(['JS_REFERENCE_IDENTIFIER', 'JS_IDENTIFIER_ASSIGNMENT']);

const STRING_ESCAPES = {
  0: '\0',
  b: '\b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
  v: '\v',
  '\n': '',
  '\r': '',
  '\r\n': '',
  '\u2028': '',
  '\u2029': '',
};
const fieldsByKind = new Map();

function codePoint(source, hex) {
  const value = Number.parseInt(hex, 16);
  return value <= 0x10ffff ? String.fromCodePoint(value) : source;
}

export function identifierName(node) {
  return node?.text.replace(/\\u(?:\{([a-fA-F\d]+)\}|([a-fA-F\d]{4}))/g, (source, braced, fixed) =>
    codePoint(source, braced ?? fixed),
  );
}

export function literalName(node) {
  const text = node?.text;
  if (text?.startsWith('"') || text?.startsWith("'")) {
    return text
      .slice(1, -1)
      .replace(
        /\\(?:u\{([a-fA-F\d]+)\}|u([a-fA-F\d]{4})|x([a-fA-F\d]{2})|(\r\n|[\s\S]))/g,
        (source, braced, fixed, hex, escaped) => {
          const code = braced ?? fixed ?? hex;
          return code === undefined
            ? (STRING_ESCAPES[escaped] ?? escaped)
            : codePoint(source, code);
        },
      );
  }
  return identifierName(node);
}

function indexSyntax(root) {
  const pending = [{ node: root, children: [], depth: 0 }];
  const bindingSites = new Map();
  const sites = [];
  while (pending.length > 0) {
    const site = pending.pop();
    sites.push(site);
    const { node } = site;
    if (IDENTIFIER_BINDINGS.has(node.kind)) {
      const name = identifierName(node);
      // 按源码顺序收集同名声明，供作用域解析合并重复声明。
      if (!bindingSites.has(name)) bindingSites.set(name, []);
      bindingSites.get(name).push(site);
    }

    // 保留 Biome 的字段名，供投影区分被调用者、参数和初始化表达式。
    let fields = fieldsByKind.get(node.kind);
    if (!fields) {
      fields = Object.keys(Object.getPrototypeOf(node)).filter(
        (field) => field !== 'kind' && !TYPE_FIELDS.has(field) && !field.endsWith('Token'),
      );
      fieldsByKind.set(node.kind, fields);
    }
    const locate = (node, slot) => ({
      node,
      parent: site,
      slot,
      children: [],
      depth: site.depth + 1,
    });
    site.children =
      fields.length === 0
        ? node.children().map((item) => locate(item))
        : fields.flatMap((field) => {
            const value = node[field];
            const nodes = Array.isArray(value) ? value : [value];
            return nodes
              .filter((item) => typeof item?.children === 'function')
              .map((item) => locate(item, field));
          });

    for (let index = site.children.length - 1; index >= 0; index--) {
      pending.push(site.children[index]);
    }
  }
  return { bindingSites, sites };
}

// Biome 的列表、括号和初始化子句只是语法包装，在 ESTree 中展开到父节点。
const TRANSPARENT = new Set([
  'JS_IDENTIFIER_EXPRESSION',
  'JS_PARENTHESIZED_EXPRESSION',
  'JS_PARENTHESIZED_ASSIGNMENT',
  'JS_CALL_ARGUMENTS',
  'JS_INITIALIZER_CLAUSE',
  'JS_ELSE_CLAUSE',
  'JS_PARAMETERS',
  'JS_CONSTRUCTOR_PARAMETERS',
  'JS_CATCH_DECLARATION',
  'JS_VARIABLE_STATEMENT',
  'JS_VARIABLE_DECLARATION_CLAUSE',
]);

const TYPE_NAMES = {
  JS_MODULE: 'Program',
  JS_SCRIPT: 'Program',
  JS_AWAIT_EXPRESSION: 'AwaitExpression',
  JS_ARRAY_EXPRESSION: 'ArrayExpression',
  JS_OBJECT_EXPRESSION: 'ObjectExpression',
  JS_SEQUENCE_EXPRESSION: 'SequenceExpression',
  JS_PROPERTY_OBJECT_MEMBER: 'Property',
  JS_SHORTHAND_PROPERTY_OBJECT_MEMBER: 'Property',
  JS_LITERAL_MEMBER_NAME: 'Identifier',
  TS_AS_EXPRESSION: 'TSAsExpression',
  TS_NON_NULL_ASSERTION_EXPRESSION: 'TSNonNullExpression',
  TS_SATISFIES_EXPRESSION: 'TSSatisfiesExpression',
  TS_TYPE_ASSERTION_EXPRESSION: 'TSTypeAssertion',
  TS_INSTANTIATION_EXPRESSION: 'TSInstantiationExpression',
};

// 上游处理的是解析完成的语法树，缺字段时交给 Biome 报告语法错误。
const REQUIRED_FIELDS = {
  JS_CALL_EXPRESSION: ['callee', 'arguments'],
  JS_NEW_EXPRESSION: ['callee'],
  JS_STATIC_MEMBER_EXPRESSION: ['object', 'member'],
  JS_STATIC_MEMBER_ASSIGNMENT: ['object', 'member'],
  JS_COMPUTED_MEMBER_EXPRESSION: ['object', 'member'],
  JS_COMPUTED_MEMBER_ASSIGNMENT: ['object', 'member'],
  JS_VARIABLE_DECLARATOR: ['id'],
  JS_IF_STATEMENT: ['test'],
  TS_AS_EXPRESSION: ['expression'],
  TS_NON_NULL_ASSERTION_EXPRESSION: ['expression'],
  TS_SATISFIES_EXPRESSION: ['expression'],
  TS_TYPE_ASSERTION_EXPRESSION: ['expression'],
  TS_INSTANTIATION_EXPRESSION: ['expression'],
};

function astNode(site, type, children, fields = {}) {
  const ast = {
    type,
    children: children.filter(Boolean),
    syntax: site.node,
    parent: null,
    ...fields,
  };
  for (const child of ast.children) child.parent = ast;
  return ast;
}

// 上游规则只通过这些 ESTree 字段读取语法。其余语法节点保留遍历顺序和父子关系。
function project(site) {
  const { node } = site;
  const kind = node.kind;
  const children = site.children.flatMap((child) => child.projected);
  const field = (slot) =>
    site.children.filter((child) => child.slot === slot).flatMap((child) => child.projected);
  const first = (slot) => field(slot)[0];
  const make = (type, fields) => [astNode(site, type, children, fields)];

  if (
    kind.includes('BOGUS') ||
    REQUIRED_FIELDS[kind]?.some((slot) => !site.children.some((child) => child.slot === slot))
  )
    return undefined;
  if (kind.endsWith('_LIST') || TRANSPARENT.has(kind)) return children;
  if (kind === 'JS_ARRAY_BINDING_PATTERN_HOLE') return [null];

  if (IDENTIFIER_BINDINGS.has(kind) || REFERENCE_NODES.has(kind) || kind === 'JS_NAME') {
    return make('Identifier', { name: identifierName(node) });
  }
  if (FUNCTION_BOUNDARIES.has(kind)) {
    const body = first('body');
    if (!body) return undefined;
    const async = node.childrenWithTokens().some((token) => token.kind === 'ASYNC_KW');
    const id = first('id') ?? null;
    if (FUNCTION_DECLARATIONS.has(kind)) return make('FunctionDeclaration', { id, body, async });
    if (kind === 'JS_ARROW_FUNCTION_EXPRESSION')
      return make('ArrowFunctionExpression', { id, body, async });
    if (kind === 'JS_FUNCTION_EXPRESSION') return make('FunctionExpression', { id, body, async });

    // ESTree 将方法参数与函数体挂在属性的 FunctionExpression 下。
    const parts = [...field('parameters'), body];
    const value = astNode(site, 'FunctionExpression', parts, { id: null, body, async });
    const propertyParts = children.filter((child) => !parts.includes(child));
    const propertyType = kind.endsWith('_OBJECT_MEMBER') ? 'Property' : 'MethodDefinition';
    return [astNode(site, propertyType, [...propertyParts, value], { value })];
  }
  if (CLASS_BOUNDARIES.has(kind)) {
    const members = field('members');
    const body = astNode(site, 'ClassBody', members);
    const parts = children.filter((child) => !members.includes(child));
    const type = kind === 'JS_CLASS_EXPRESSION' ? 'ClassExpression' : 'ClassDeclaration';
    return [astNode(site, type, [...parts, body], { id: first('id') ?? null, body })];
  }

  switch (kind) {
    case 'JS_CALL_EXPRESSION':
    case 'JS_NEW_EXPRESSION':
      return make(kind === 'JS_CALL_EXPRESSION' ? 'CallExpression' : 'NewExpression', {
        callee: first('callee'),
        arguments: field('arguments'),
      });
    case 'JS_STATIC_MEMBER_EXPRESSION':
    case 'JS_STATIC_MEMBER_ASSIGNMENT':
    case 'JS_COMPUTED_MEMBER_EXPRESSION':
    case 'JS_COMPUTED_MEMBER_ASSIGNMENT':
      return make('MemberExpression', {
        object: first('object'),
        property: first('member'),
        computed: kind.startsWith('JS_COMPUTED_'),
      });
    case 'JS_VARIABLE_DECLARATION':
    case 'JS_FOR_VARIABLE_DECLARATION':
      return make('VariableDeclaration', {
        kind: node.token('kindToken')?.kind.toLowerCase().replace('_kw', ''),
      });
    case 'JS_VARIABLE_DECLARATOR':
      return make('VariableDeclarator', { id: first('id'), init: first('initializer') ?? null });
    case 'JS_FORMAL_PARAMETER':
    case 'JS_ARRAY_BINDING_PATTERN_ELEMENT': {
      const left = first(kind === 'JS_FORMAL_PARAMETER' ? 'binding' : 'pattern');
      const right = first(kind === 'JS_FORMAL_PARAMETER' ? 'initializer' : 'init');
      return right ? make('AssignmentPattern', { left, right }) : children;
    }
    case 'JS_ARRAY_BINDING_PATTERN':
      return make('ArrayPattern', { elements: field('elements') });
    case 'JS_FUNCTION_BODY':
    case 'JS_BLOCK_STATEMENT':
      return make('BlockStatement', { body: field('statements') });
    case 'JS_CATCH_CLAUSE':
      return make('CatchClause', { body: first('body') });
    case 'JS_IF_STATEMENT':
      return make('IfStatement', { test: first('test'), alternate: first('elseClause') ?? null });
    case 'JS_RETURN_STATEMENT':
      return make('ReturnStatement', { argument: first('argument') ?? null });
    case 'JS_UNARY_EXPRESSION':
      return make('UnaryExpression', {
        operator: node.token('operatorToken')?.kind === 'VOID_KW' ? 'void' : undefined,
      });
    default:
      return make(TYPE_NAMES[kind] ?? 'Other', {
        expression: first('expression'),
        name: kind === 'JS_LITERAL_MEMBER_NAME' ? literalName(node) : undefined,
      });
  }
}

export function createSyntaxTree(root) {
  const tree = indexSyntax(root);
  // 从子节点向上构建投影，补齐 ESTree 的父子引用。
  for (let index = tree.sites.length - 1; index >= 0; index--) {
    const site = tree.sites[index];
    site.projected = project(site);
    if (!site.projected) return undefined;
  }
  return tree;
}
