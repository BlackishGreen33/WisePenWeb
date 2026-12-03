const FUNCTION_DECLARATIONS = new Set([
  'JS_FUNCTION_DECLARATION',
  'JS_FUNCTION_EXPORT_DEFAULT_DECLARATION',
]);
const FUNCTION_EXPRESSIONS = new Set(['JS_FUNCTION_EXPRESSION', 'JS_ARROW_FUNCTION_EXPRESSION']);
const FUNCTION_BOUNDARIES = new Set([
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
const CLASS_BOUNDARIES = new Set([
  'JS_CLASS_DECLARATION',
  'JS_CLASS_EXPRESSION',
  'JS_CLASS_EXPORT_DEFAULT_DECLARATION',
]);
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
const IDENTIFIER_BINDINGS = new Set(['JS_IDENTIFIER_BINDING', 'TS_IDENTIFIER_BINDING']);
const REFERENCE_NODES = new Set(['JS_REFERENCE_IDENTIFIER', 'JS_IDENTIFIER_ASSIGNMENT']);
const IMPORT_SPECS = new Set([
  'JS_NAMED_IMPORT_SPECIFIER',
  'JS_SHORTHAND_NAMED_IMPORT_SPECIFIER',
  'JS_DEFAULT_IMPORT_SPECIFIER',
  'JS_NAMESPACE_IMPORT_SPECIFIER',
]);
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

function identifier(node) {
  return node?.text.replace(/\\u(?:\{([a-fA-F\d]+)\}|([a-fA-F\d]{4}))/g, (source, braced, fixed) =>
    codePoint(source, braced ?? fixed),
  );
}

function literalName(node) {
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
  return identifier(node);
}

function indexSyntax(root) {
  const pending = [{ node: root, children: [], depth: 0 }];
  const bindings = new Map();
  const sites = [];
  while (pending.length > 0) {
    const site = pending.pop();
    sites.push(site);
    const { node } = site;
    if (IDENTIFIER_BINDINGS.has(node.kind)) {
      const name = identifier(node);
      if (!bindings.has(name)) bindings.set(name, []);
      bindings.get(name).push(site);
    }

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
  return { bindings, sites };
}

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

function bindingResolver(model, bindings) {
  const definitions = new Map();
  return (ref) => {
    if (!ref) return [];
    if (definitions.has(ref)) return definitions.get(ref);

    const binding = IDENTIFIER_BINDINGS.has(ref.node.kind)
      ? model.asBinding(ref.node)
      : model.binding(ref.node);
    const syntax = binding?.syntax();
    if (!syntax) return [];
    const candidates = bindings.get(identifier(syntax)) ?? [];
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
    const scope =
      definition && candidates.length > 1 ? redeclarationScope(model, definition) : undefined;
    const result = scope
      ? candidates
          .map(definitionFor)
          .filter((candidate) => candidate && redeclarationScope(model, candidate) === scope)
      : definition
        ? [definition]
        : [];
    definitions.set(ref, result);
    return result;
  };
}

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
    return make('Identifier', { name: identifier(node) });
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

function importDefinition(site, declaration) {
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
  const { bindings, sites } = indexSyntax(root);
  for (let index = sites.length - 1; index >= 0; index--) {
    const site = sites[index];
    site.projected = project(site);
    if (!site.projected) return undefined;
  }

  const variables = new Map();
  const references = new Map();
  const resolve = bindingResolver(model, bindings);
  const calls = [];
  for (const site of sites) {
    const kind = site.node.kind;
    const ast = site.projected[0];
    if (kind === 'JS_CALL_EXPRESSION') calls.push(ast);
    const declaration = IDENTIFIER_BINDINGS.has(kind) ? definitionFor(site)?.site : undefined;
    const write =
      declaration?.node.kind === 'JS_VARIABLE_DECLARATOR' && declaration.projected[0].init;
    if (!write && !REFERENCE_NODES.has(kind)) continue;

    const definitions = resolve(site);
    const binding = definitions[0]?.declaration;
    let resolved;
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
