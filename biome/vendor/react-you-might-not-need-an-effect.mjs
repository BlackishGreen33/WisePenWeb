//#region src/util/typescript.ts
/**
* TypeScript assertions and non-null checks are erased at compile time, so they
* do not change the runtime expression. `ChainExpression` is ESTree, not TS,
* but it is also a transparent wrapper around its `expression`.
*/
const WRAPPER_TYPES = new Set([
	"TSAsExpression",
	"TSSatisfiesExpression",
	"TSNonNullExpression",
	"TSTypeAssertion",
	"TSInstantiationExpression",
	"ChainExpression"
]);
/**
* Keys that hold type syntax, not runtime code.
* Analysis must skip them so `typeof state` in a type is not a reference.
*/
const TYPE_ONLY_KEYS = new Set([
	"typeAnnotation",
	"typeArguments",
	"typeParameters",
	"returnType",
	"implements",
	"superTypeArguments",
	"superTypeParameters"
]);
/** True when `node` is a transparent TypeScript or chain wrapper. */
const isWrapper = (node) => WRAPPER_TYPES.has(node.type);
/** True when the visitor key holds type syntax, not runtime code. */
const isTypeOnlyKey = (key) => TYPE_ONLY_KEYS.has(key);
/** Reaches the runtime expression inside TypeScript-only wrappers. */
const unwrapExpression = (node) => {
	let current = node;
	while (isWrapper(current)) current = current.expression;
	return current;
};
/**
* Returns the outermost wrapper around `node`.
* The wrapper's `.parent` is the node that actually contains the expression.
*/
const getOutermostWrapper = (node) => {
	let current = node;
	while (current.parent && isWrapper(current.parent)) current = current.parent;
	return current;
};
//#endregion
//#region src/util/ast.ts
/** Type guard for `Array.prototype.filter` that also removes `null`. */
const isDefined = (value) => value != null;
/**
* AST nodes are objects with a `type` property. Used to validate children that
* come from `visitorKeys`, which are typed as `unknown`.
*/
const isNode = (value) => typeof value === "object" && value !== null && "type" in value;
const isFunction = (node) => node.type === "FunctionDeclaration" || node.type === "FunctionExpression" || node.type === "ArrowFunctionExpression";
const isFunctionExpression = (node) => node.type === "FunctionExpression" || node.type === "ArrowFunctionExpression";
/** Hooks start with `use` and then an uppercase letter or a digit. */
const HOOK_NAME = /^use[A-Z0-9]/;
/** True when `name` is a hook name. */
const isHookName = (name) => HOOK_NAME.test(name);
/**
* Hooks whose return value is computed from their arguments.
* Every other hook returns a new value, and its arguments only configure it.
*/
const ARGUMENT_DERIVED_HOOKS = new Set(["useMemo", "useCallback"]);
/** The name of a call's callee, e.g. `useState` in `React.useState(value)`. */
const getCalleeName = (callee) => {
	const node = unwrapExpression(callee);
	if (node.type === "Identifier") return node.name;
	else if (node.type === "MemberExpression" && !node.computed && node.property.type === "Identifier") return node.property.name;
};
/**
* Returns the call at the root of a member chain, e.g. `useQuery(id)` in
* `useQuery(id).data`.
*/
const getRootCall = (node) => {
	let current = unwrapExpression(node);
	while (current.type === "MemberExpression") current = unwrapExpression(current.object);
	return current;
};
/**
* True when `node` is a value of a hook call that returns a value independent
* of its arguments, e.g. `useState(initialValue)` or `useQuery({ queryKey })`.
*/
const isHookRoot = (node) => {
	const root = getRootCall(node);
	if (root.type !== "CallExpression") return false;
	const name = getCalleeName(root.callee);
	return name !== void 0 && isHookName(name) && !ARGUMENT_DERIVED_HOOKS.has(name);
};
/**
* Returns the node that holds a definition's runtime value: the initializer of
* a variable, or the body of a function, class, or catch clause.
* Returns `undefined` for definitions that have no analyzable value.
*/
const getDefinitionValueNode = (def) => {
	switch (def.type) {
		case "Variable": {
			const init = def.node.init;
			if (init && isHookRoot(unwrapExpression(init))) return;
			return init ?? void 0;
		}
		case "FunctionName":
		case "ClassName":
		case "CatchClause": return def.node.body;
		default: return;
	}
};
/**
* Walks upstream from a reference. Visits the reference, then the references
* inside each of its definitions. The walk stops at import bindings and
* function parameters, and visits each reference once.
*
* `visit` returns `false` to stop the walk at that branch.
*/
const ascend = (context, ref, visit, visited = /* @__PURE__ */ new Set()) => {
	var _ref$resolved;
	if (visited.has(ref)) return;
	const cont = visit(ref);
	visited.add(ref);
	if (cont === false) return;
	(((_ref$resolved = ref.resolved) === null || _ref$resolved === void 0 ? void 0 : _ref$resolved.defs) ?? []).map(getDefinitionValueNode).filter(isDefined).flatMap((node) => getDownstreamRefs(context, node)).forEach((ref) => ascend(context, ref, visit, visited));
};
/**
* Walks every descendant of `node` using the visitor keys of the current
* parser. Skips type-only keys, which hold no runtime references, and visits
* each node once.
*/
const descend = (context, node, visit, visited = /* @__PURE__ */ new Set()) => {
	if (visited.has(node)) return;
	visit(node);
	visited.add(node);
	(context.sourceCode.visitorKeys[node.type] ?? []).filter((key) => !isTypeOnlyKey(key)).flatMap((key) => {
		const child = Reflect.get(node, key);
		return Array.isArray(child) ? child : [child];
	}).filter(isNode).forEach((child) => descend(context, child, visit, visited));
};
/** Every reference reachable upstream from `ref`, including `ref` itself. */
const getUpstreamRefs = (context, ref) => {
	const refs = [];
	ascend(context, ref, (upRef) => {
		refs.push(upRef);
	});
	return refs;
};
/** Every descendant node of `topNode` whose `type` matches `type`. */
const getDownstreamNodes = (context, topNode, type) => {
	const nodes = [];
	descend(context, topNode, (node) => {
		if (node.type === type) nodes.push(node);
	});
	return nodes;
};
/** Every identifier descendant of `node`, resolved to a scope reference. */
const getDownstreamRefs = (context, node) => getDownstreamNodes(context, node, "Identifier").map((identifier) => getRef(context, identifier)).filter(isDefined);
/**
* Finds the call expression that invokes the reference, if any.
* Walks up through member accesses (`fn`, `obj.fn`, `obj.a.fn`) and transparent
* TypeScript wrappers. Returns `undefined` when the reference is not the
* eventual callee, e.g. when it is an argument.
*/
const getCallExpr = (ref) => {
	let node = ref.identifier;
	while (node.parent.type === "MemberExpression" || isWrapper(node.parent)) node = node.parent;
	return node.parent.type === "CallExpression" && node.parent.callee === node ? node.parent : void 0;
};
/**
* Collects the references inside the arguments of the calls on the synchronous
* chain from `ref` that lead to a target matched by `isTarget`, plus their own
* upstream references.
*
* `isTarget` keeps unrelated calls out. A wrapper setter may call
* `console.log(otherState)` before `setState(next)`. `otherState` is not an
* argument of the state update, so it must not count as one.
*/
const getArgsUpstreamRefs = (context, ref, isTarget) => getSynchronousCallChain(context, ref).filter((chainRef) => getSynchronousCallChain(context, chainRef).some((ref) => isTarget(context, ref))).flatMap((chainRef) => {
	var _getCallExpr;
	return ((_getCallExpr = getCallExpr(chainRef)) === null || _getCallExpr === void 0 ? void 0 : _getCallExpr.arguments) ?? [];
}).flatMap((arg) => getDownstreamRefs(context, arg)).flatMap((argRef) => getUpstreamRefs(context, argRef));
/** Finds the scope reference that resolves the given identifier. */
const getRef = (context, identifier) => {
	var _context$sourceCode$g;
	return (_context$sourceCode$g = context.sourceCode.getScope(identifier)) === null || _context$sourceCode$g === void 0 ? void 0 : _context$sourceCode$g.references.find((ref) => ref.identifier === identifier);
};
/**
* Runs `check` on the unwrapped initializer of each variable that defines the
* reference. Returns true when any definition matches.
*/
const someVariableInit = (ref, check) => {
	var _ref$resolved2;
	return (((_ref$resolved2 = ref.resolved) === null || _ref$resolved2 === void 0 ? void 0 : _ref$resolved2.defs) ?? []).some((def) => {
		if (def.type !== "Variable" || !def.node.init) return false;
		return check(unwrapExpression(def.node.init), def.node);
	});
};
/**
* True when `node` is invoked right away, e.g. an immediately invoked function
* expression. Its body runs while the caller continues.
*/
const isImmediatelyInvoked = (node) => {
	const callee = getOutermostWrapper(node);
	return callee.parent.type === "CallExpression" && callee.parent.callee === callee;
};
/**
* True when `node` runs to completion before `within` continues. Returns false
* inside async functions, `await` expressions, `void` expressions, and nested
* functions that may run later.
*/
const isSynchronous = (node, within) => {
	if (isFunction(node) && node.async) return false;
	else if (node === within) return true;
	else if (node.type === "AwaitExpression" || node.type === "UnaryExpression" && node.operator === "void") return false;
	else if (isFunction(node)) return isImmediatelyInvoked(node) ? isSynchronous(getOutermostWrapper(node).parent, within) : false;
	else return isSynchronous(node.parent, within);
};
/**
* True when a definition of `ref` holds a call. The value of a call is the
* result, so calling `ref` does not run the arguments of that call.
* E.g. `new ResizeObserver(handler)` stores the handler; it does not call it.
* `useMemo` and `useCallback` are excluded because they return the value
* computed from their arguments, so calling that value does run them.
*/
const isCallResult = (ref) => {
	var _ref$resolved3;
	return (((_ref$resolved3 = ref.resolved) === null || _ref$resolved3 === void 0 ? void 0 : _ref$resolved3.defs) ?? []).some((def) => {
		if (def.type !== "Variable" || def.node.init == null) return false;
		const init = unwrapExpression(def.node.init);
		if (init.type === "NewExpression") return true;
		else if (init.type !== "CallExpression") return false;
		const name = getCalleeName(init.callee);
		return name === void 0 || !ARGUMENT_DERIVED_HOOKS.has(name);
	});
};
/**
* Returns the references on the synchronous call chain that starts at `ref`.
* Includes called references and stable `const` aliases. Returns an empty array
* when `ref` is never called or the chain is asynchronous.
*/
const getSynchronousCallChain = (context, ref) => {
	if (!getCallExpr(ref)) return [];
	const findEnclosingFunction = (node) => {
		if (!node) return;
		else if (isFunction(node)) return node;
		else return findEnclosingFunction(node.parent);
	};
	const isAliasRef = (ref) => {
		const containerParents = [
			"Property",
			"ObjectExpression",
			"ArrayExpression",
			"SequenceExpression",
			"ChainExpression"
		];
		let node = ref.identifier;
		while (true) {
			const parent = node.parent;
			if (parent.type === "VariableDeclarator" && parent.init === node) {
				var _parent$parent;
				return ((_parent$parent = parent.parent) === null || _parent$parent === void 0 ? void 0 : _parent$parent.type) === "VariableDeclaration" && parent.parent.kind === "const";
			}
			if (parent.type === "MemberExpression" && parent.object === node) {
				node = parent;
				continue;
			}
			if (isWrapper(parent)) {
				node = parent;
				continue;
			}
			if (containerParents.includes(parent.type)) {
				node = parent;
				continue;
			}
			return false;
		}
	};
	const isSynchronousAlias = (ref) => {
		const enclosingFn = findEnclosingFunction(ref.identifier);
		return !enclosingFn || isSynchronous(ref.identifier, enclosingFn);
	};
	const callExprRefs = [];
	ascend(context, ref, (upRef) => {
		const callExpr = getCallExpr(upRef);
		const enclosingFn = findEnclosingFunction(callExpr);
		if (callExpr && enclosingFn && isSynchronous(callExpr, enclosingFn)) callExprRefs.push(upRef);
		else if (isAliasRef(upRef) && isSynchronousAlias(upRef)) callExprRefs.push(upRef);
		else return false;
		return isCallResult(upRef) ? false : void 0;
	});
	return callExprRefs;
};
//#endregion
//#region src/util/components.ts
/** Components start with an uppercase letter. */
const COMPONENT_NAME = /^[A-Z]/;
/** True when `node` defines a capitalized component function or variable. */
const isComponent = (node) => {
	var _node$id;
	const init = node.type === "VariableDeclarator" && node.init ? unwrapExpression(node.init) : void 0;
	return (node.type === "FunctionDeclaration" || node.type === "VariableDeclarator" && init !== void 0 && (isFunctionExpression(init) || init.type === "CallExpression")) && ((_node$id = node.id) === null || _node$id === void 0 ? void 0 : _node$id.type) === "Identifier" && COMPONENT_NAME.test(node.id.name);
};
/**
* True when `node` is a component wrapped by an unknown HOC, either inline or
* in a separate export. `memo` and `forwardRef` are pure and do not count.
*/
const isHOC = (context, node) => {
	const knownPureHocs = ["memo", "forwardRef"];
	/** e.g. `const MyComponent = withRouter(() => ...)` */
	const isWrappedInline = (n) => {
		if (n.type !== "VariableDeclarator" || !n.init) return false;
		const init = unwrapExpression(n.init);
		if (init.type !== "CallExpression") return false;
		const callee = unwrapExpression(init.callee);
		return callee.type === "Identifier" && !knownPureHocs.includes(callee.name) && init.arguments.length > 0 && isFunctionExpression(init.arguments[0]);
	};
	/** e.g. `export default withRouter(MyComponent);` */
	const isWrappedSeparately = (n) => {
		var _getRef;
		const id = n.type === "VariableDeclarator" || n.type === "FunctionDeclaration" ? n.id : void 0;
		if ((id === null || id === void 0 ? void 0 : id.type) !== "Identifier") return false;
		return ((_getRef = getRef(context, id)) === null || _getRef === void 0 || (_getRef = _getRef.resolved) === null || _getRef === void 0 ? void 0 : _getRef.references.some((ref) => {
			const wrapper = getOutermostWrapper(ref.identifier);
			const call = wrapper.parent;
			if ((call === null || call === void 0 ? void 0 : call.type) !== "CallExpression" || !call.arguments.some((arg) => arg === wrapper)) return false;
			const callee = unwrapExpression(call.callee);
			return callee.type === "Identifier" && !knownPureHocs.includes(callee.name);
		})) ?? false;
	};
	return isComponent(node) && (isWrappedInline(node) || isWrappedSeparately(node));
};
/** True when `node` defines a hook: a `use` prefix and an uppercase or digit next character. */
const isCustomHook = (node) => {
	var _node$id2;
	const init = node.type === "VariableDeclarator" && node.init ? unwrapExpression(node.init) : void 0;
	if (node.type !== "FunctionDeclaration" && (node.type !== "VariableDeclarator" || init === void 0 || !isFunctionExpression(init))) return false;
	return ((_node$id2 = node.id) === null || _node$id2 === void 0 ? void 0 : _node$id2.type) === "Identifier" && isHookName(node.id.name);
};
/**
* Returns the component or custom hook that contains the `useEffect` node.
*
* Per the `isComponent` etc. internals, this will return undefined for some non-idiomatic component definitions.
* e.g. `function buildComponent(arg1, arg2) { return <div />; }`
* Not sure we can account for that without introducing false positives, and those are rare and arguably bad practice.
*/
const findEnclosingComponentOrHook = (context, node) => {
	if (!node) return;
	else if (isComponent(node) || isHOC(context, node) || isCustomHook(node)) return node;
	else return findEnclosingComponentOrHook(context, node.parent);
};
/**
* Extracts the component/hook name from a node found by
* `findEnclosingComponentOrHook`. Returns `undefined` for anonymous functions
* or when the node cannot be identified.
*/
const getComponentOrHookName = (containingNode) => {
	var _containingNode$id;
	if ((containingNode === null || containingNode === void 0 ? void 0 : containingNode.type) !== "FunctionDeclaration" && (containingNode === null || containingNode === void 0 ? void 0 : containingNode.type) !== "VariableDeclarator") return;
	return ((_containingNode$id = containingNode.id) === null || _containingNode$id === void 0 ? void 0 : _containingNode$id.type) === "Identifier" ? containingNode.id.name : void 0;
};
//#endregion
//#region src/util/hooks.ts
/**
* React-compatible packages that expose the same hook API.
* Kept intentionally small: renamed imports from other packages still fall
* back to name matching.
*/
const REACT_MODULES = new Set([
	"react",
	"preact/hooks",
	"preact/compat",
	"@wordpress/element"
]);
/**
* Third-party hooks with `useEffect` semantics, matched by module + export.
* Layout, update-only, async, debounced, conditional, and interval wrappers are
* excluded because their timing or cleanup differs.
*/
const EFFECT_HOOKS = {
	"react-use": new Set([
		"useMount",
		"useEffectOnce",
		"useDeepCompareEffect",
		"useCustomCompareEffect"
	]),
	ahooks: new Set(["useMount", "useDeepCompareEffect"]),
	"@react-hookz/web": new Set(["useMountEffect", "useDeepCompareEffect"]),
	"@mantine/hooks": new Set(["useShallowEffect"]),
	"primereact/hooks": new Set(["useMountEffect"]),
	"use-deep-compare-effect": new Set(["default"])
};
/**
* Resolves an identifier to the module it was imported from and the export name.
* Returns `default` or `namespace` for default and namespace imports.
*/
const getImportBinding = (context, node) => {
	var _getRef;
	if (node.type !== "Identifier") return void 0;
	const def = (_getRef = getRef(context, node)) === null || _getRef === void 0 || (_getRef = _getRef.resolved) === null || _getRef === void 0 ? void 0 : _getRef.defs.find((def) => def.type === "ImportBinding");
	if (!def) return void 0;
	if (!("source" in def.parent)) return void 0;
	const source = def.parent.source.value;
	if (typeof source !== "string") return void 0;
	if (def.node.type === "ImportSpecifier") return {
		source,
		imported: def.node.imported.type === "Identifier" ? def.node.imported.name : String(def.node.imported.value)
	};
	return {
		source,
		imported: def.node.type === "ImportDefaultSpecifier" ? "default" : "namespace"
	};
};
/**
* Resolves an identifier to the name it was imported from a React-compatible
* package. Returns `default` or `namespace` for default and namespace imports.
* Returns `undefined` when the identifier is not such an import.
*/
const getReactImport = (context, node) => {
	const binding = getImportBinding(context, node);
	if (!binding || !REACT_MODULES.has(binding.source)) return;
	return binding.imported;
};
/**
* Detects third-party effect wrappers by module + export:
* - `import { useMount } from "react-use"`
* - `import * as reactUse from "react-use"` + `reactUse.useMount`
* - `import useDeepCompareEffect from "use-deep-compare-effect"`
*/
const isThirdPartyEffectHook = (context, node) => {
	if (node.type !== "CallExpression") return false;
	const callee = unwrapExpression(node.callee);
	if (callee.type === "Identifier") {
		var _EFFECT_HOOKS$binding;
		const binding = getImportBinding(context, callee);
		if (!binding) return false;
		return ((_EFFECT_HOOKS$binding = EFFECT_HOOKS[binding.source]) === null || _EFFECT_HOOKS$binding === void 0 ? void 0 : _EFFECT_HOOKS$binding.has(binding.imported)) ?? false;
	}
	if (callee.type === "MemberExpression" && !callee.computed) {
		const property = callee.property;
		if (property.type !== "Identifier") return false;
		if (callee.object.type === "Identifier") {
			const binding = getImportBinding(context, callee.object);
			if ((binding === null || binding === void 0 ? void 0 : binding.imported) === "namespace") {
				var _EFFECT_HOOKS$binding2;
				return ((_EFFECT_HOOKS$binding2 = EFFECT_HOOKS[binding.source]) === null || _EFFECT_HOOKS$binding2 === void 0 ? void 0 : _EFFECT_HOOKS$binding2.has(property.name)) ?? false;
			}
		}
	}
	return false;
};
const isReactNamespace = (context, node) => {
	if (node.type !== "Identifier") return false;
	if (node.name === "React") return true;
	const imported = getReactImport(context, node);
	return imported === "default" || imported === "namespace";
};
/**
* Detects React hook calls, including renamed imports:
* - `useState`
* - `import { useState as stateUser } from "react"`
* - `React.useState`
* - `import * as R from "react"` + `R.useState`
* - `import R from "react"` + `R.useState`
*
* Takes the `CallExpression` node.
*/
const isReactHook = (context, node, hookName) => {
	if (node.type !== "CallExpression") return false;
	const callee = unwrapExpression(node.callee);
	if (callee.type === "Identifier") {
		if (callee.name === hookName) return true;
		return getReactImport(context, callee) === hookName;
	}
	if (callee.type === "MemberExpression") return !callee.computed && callee.property.type === "Identifier" && callee.property.name === hookName && isReactNamespace(context, unwrapExpression(callee.object));
	return false;
};
const isUseState = (context, node) => isReactHook(context, node, "useState");
const isUseRef = (context, node) => isReactHook(context, node, "useRef");
const isUseMemo = (context, node) => isReactHook(context, node, "useMemo");
const isUseCallback = (context, node) => isReactHook(context, node, "useCallback");
/**
* True when `node` calls `useContext`.
*
* `useContext` returns a value that is owned by a parent, just like a prop.
* It changes outside the component and re-renders the component on change.
*/
const isUseContext = (context, node) => isReactHook(context, node, "useContext");
/**
* True when `node` calls `useEffect`, including third-party wrappers with
* `useEffect` semantics.
*
* Does not include `useLayoutEffect`.
* When used correctly, it interacts with the DOM = external system = (probably) valid effect.
* When used incorrectly, it's probably too difficult to accurately analyze anyway.
*/
const isUseEffect = (context, node) => isReactHook(context, node, "useEffect") || isThirdPartyEffectHook(context, node);
//#endregion
//#region src/util/props.ts
/**
* True when `ref` is a prop or a `useContext` value.
*
* Returns false for props of HOCs (e.g. `withRouter`) because they usually have side effects.
* `useContext` values count because they are owned by an ancestor and change
* outside the component, just like props.
*/
const isProp = (context, ref) => {
	var _ref$resolved;
	return someVariableInit(ref, (init) => init.type === "CallExpression" && isUseContext(context, init)) || (((_ref$resolved = ref.resolved) === null || _ref$resolved === void 0 ? void 0 : _ref$resolved.defs) ?? []).some((def) => {
		let declaringNode = def.node;
		if (isFunctionExpression(declaringNode)) {
			declaringNode = getOutermostWrapper(declaringNode).parent;
			if (declaringNode.type === "CallExpression") declaringNode = getOutermostWrapper(declaringNode).parent;
		}
		return def.type === "Parameter" && (isComponent(declaringNode) && !isHOC(context, declaringNode) || isCustomHook(declaringNode));
	});
};
/** React names every hook `use` followed by an uppercase letter or a digit. */
const isHookCall = (init) => {
	if (init.type !== "CallExpression") return false;
	const callee = unwrapExpression(init.callee);
	const name = callee.type === "Identifier" ? callee.name : callee.type === "MemberExpression" && !callee.computed && callee.property.type === "Identifier" ? callee.property.name : void 0;
	return name !== void 0 && isHookName(name);
};
/**
* Hook return values are owned outside the component, like props, except for
* values that React keeps stable across renders or that hold component state.
* `useContext` values are excluded because `isProp` already covers them.
*/
const isExternalHookValue = (context, ref) => someVariableInit(ref, (init) => isHookCall(init) && !isUseState(context, init) && !isUseContext(context, init) && !isUseRef(context, init) && !isUseMemo(context, init) && !isUseCallback(context, init));
/**
* Whether the ref holds a value that lives outside the component: a prop, a
* `useContext` value, or an external hook return value. Internal state belongs
* to `no-chain-state-updates` instead.
*/
const isExternalValue = (context, ref) => isProp(context, ref) || isExternalHookValue(context, ref);
/**
* True when `ref` names a global: an unresolved reference, or a variable with
* no definitions. `undefined` and `arguments` are identifiers, but they are not
* data that a parent could read.
*/
const isGlobalRef = (ref) => ref.identifier.name !== "undefined" && ref.identifier.name !== "arguments" && (!ref.resolved || ref.resolved.defs.length === 0);
/**
* True when `ref` reads a value from outside the component: a global such as
* `window`, or a call on a global or imported function such as `fetchData()`.
* Imported values that are not called are excluded, e.g. a shared constant.
*/
const isExternalSource = (ref) => {
	var _ref$resolved2;
	if (isGlobalRef(ref)) return true;
	return (((_ref$resolved2 = ref.resolved) === null || _ref$resolved2 === void 0 ? void 0 : _ref$resolved2.defs) ?? []).some((def) => def.type === "ImportBinding") && getCallExpr(ref) !== void 0;
};
/**
* True when `ref` is a local alias of a global, directly or through a chain
* such as `const w = window; const x = w;`. The value is as unsafe to read
* during render as the global itself.
*/
const isGlobalAlias = (context, ref, seen = /* @__PURE__ */ new Set()) => {
	const variable = ref.resolved;
	if (!variable || variable.defs.length === 0) return false;
	if (seen.has(variable)) return false;
	seen.add(variable);
	return variable.defs.some((def) => {
		if (def.type !== "Variable" || !def.node.init) return false;
		const init = unwrapExpression(def.node.init);
		if (init.type !== "Identifier") return false;
		const initRef = getRef(context, init);
		return initRef !== void 0 && isGlobalValue(context, initRef, seen);
	});
};
const isGlobalValue = (context, ref, seen) => isGlobalRef(ref) || isGlobalAlias(context, ref, seen);
/** True when the synchronous call chain from `ref` reaches a prop. */
const isPropCall = (context, ref) => getSynchronousCallChain(context, ref).some((callChainRef) => isProp(context, callChainRef));
//#endregion
//#region src/util/refs.ts
/** True when `ref` is created by a `useRef` call. */
const isRef = (context, ref) => someVariableInit(ref, (init) => init.type === "CallExpression" && isUseRef(context, init));
/**
* Whether the reference's `current` property is being accessed.
* Heuristic for whether the reference is a React ref object.
* Because we don't always have access to the `useRef` call itself.
* For example when receiving a ref from props.
*/
const isRefCurrent = (ref) => {
	let node = ref.identifier;
	while (true) {
		const wrapper = getOutermostWrapper(node);
		const parent = wrapper.parent;
		if (parent.type !== "MemberExpression" || parent.object !== wrapper) return false;
		if (parent.property.type === "Identifier" && parent.property.name === "current") return true;
		node = parent;
	}
};
/** True when the synchronous call chain from `ref` reaches a ref object. */
const isRefCall = (context, ref) => getSynchronousCallChain(context, ref).some((callChainRef) => isRefCurrent(callChainRef) || isRef(context, callChainRef));
//#endregion
//#region src/util/state.ts
/**
* Reads the local name from a pattern element, including defaults
* like `const [count = 0, setCount] = useState()`.
*/
const getPatternName = (element) => {
	if (!element) return void 0;
	if (element.type === "Identifier") return element.name;
	if (element.type === "AssignmentPattern") return getPatternName(element.left);
};
/**
* Whether the reference is an element of a `useState` tuple.
* Index 0 is the state value, index 1 is the setter.
*/
const isUseStateTupleElement = (context, ref, index) => someVariableInit(ref, (init, declarator) => {
	if (init.type !== "CallExpression" || !isUseState(context, init) || declarator.id.type !== "ArrayPattern" || declarator.id.elements.length > 2) return false;
	return getPatternName(declarator.id.elements[index]) === ref.identifier.name;
});
/** True when `ref` is the state value of a `useState` tuple. */
const isState = (context, ref) => isUseStateTupleElement(context, ref, 0);
/** True when `ref` is the setter of a `useState` tuple. */
const isStateSetter = (context, ref) => isUseStateTupleElement(context, ref, 1);
/** True when the synchronous call chain from `ref` reaches a state setter. */
const isStateSetterCall = (context, ref) => getSynchronousCallChain(context, ref).some((callChainRef) => isStateSetter(context, callChainRef));
/** Returns the state or setter name for the `useState` call behind `ref`. */
const getStateName = (context, ref) => {
	const declarator = getUseStateDeclarator(context, ref);
	if (!declarator || declarator.id.type !== "ArrayPattern") return void 0;
	return getPatternName(declarator.id.elements[0]) ?? getPatternName(declarator.id.elements[1]);
};
/**
* Returns the `useState` declarator behind the state setter call at `ref`.
* Callers pass a ref that is already a state setter call (filtered by
* `isStateSetterCall`), so the call chain contains the written setter.
*/
const getUseStateDeclarator = (context, ref) => {
	var _setterRef$resolved;
	const setterRef = getSynchronousCallChain(context, ref).find((chainRef) => isStateSetter(context, chainRef));
	const setterDecl = setterRef === null || setterRef === void 0 || (_setterRef$resolved = setterRef.resolved) === null || _setterRef$resolved === void 0 ? void 0 : _setterRef$resolved.defs.find((def) => def.type === "Variable");
	return setterDecl === null || setterDecl === void 0 ? void 0 : setterDecl.node;
};
//#endregion
//#region src/util/effect.ts
const getEffectFn = (context, node) => {
	if (node.type !== "CallExpression") return void 0;
	const [effectFnArg] = node.arguments;
	if (!effectFnArg) return void 0;
	const effectFn = unwrapExpression(effectFnArg);
	if (isFunction(effectFn)) return effectFn;
	else if (effectFn.type === "Identifier") {
		var _getRef;
		const def = (_getRef = getRef(context, effectFn)) === null || _getRef === void 0 || (_getRef = _getRef.resolved) === null || _getRef === void 0 ? void 0 : _getRef.defs[0];
		if ((def === null || def === void 0 ? void 0 : def.type) === "FunctionName") return def.node;
		const valueNode = def && getDefinitionValueNode(def);
		const resolved = valueNode && unwrapExpression(valueNode);
		return resolved && isFunction(resolved) ? resolved : void 0;
	}
};
const getEffectDeps = (node) => {
	if (node.type !== "CallExpression") return void 0;
	const deps = node.arguments[1];
	return deps ? unwrapExpression(deps) : void 0;
};
const getEffectCleanup = (effectFn) => {
	if (effectFn.body.type !== "BlockStatement") return void 0;
	return [...effectFn.body.body].reverse().find((stmt) => stmt.type === "ReturnStatement" && stmt.argument !== null);
};
/**
* Returns the effect function and its dependencies for a `useEffect`-style
* call. Returns `undefined` when the node is not an effect or the first
* argument is not a function. A missing dependency array yields no
* dependencies.
*/
const getEffect = (context, node) => {
	if (!isUseEffect(context, node)) return void 0;
	const fn = getEffectFn(context, node);
	if (!fn) return void 0;
	const deps = getEffectDeps(node);
	return {
		fn,
		fnRefs: getDownstreamRefs(context, fn),
		depsRefs: deps ? getDownstreamRefs(context, deps) : [],
		cleanup: getEffectCleanup(fn)
	};
};
/**
* Returns the variable behind a reference when React evaluates it during render.
* Globals, imported bindings, refs, and local aliases of globals are excluded:
* - Globals and imports are not re-created per render.
* - `ref.current` is only updated after render, so it is not render-safe.
* - `const w = window` is as unsafe as `window`.
*/
const getRenderVariable = (context, ref) => {
	const variable = ref.resolved;
	if (!variable || variable.defs.length === 0) return void 0;
	if (variable.defs.some((def) => def.type === "ImportBinding") || isRef(context, ref) || isRefCurrent(ref)) return void 0;
	if (isGlobalAlias(context, ref)) return void 0;
	return variable;
};
/**
* One variable per distinct render value in the dependency array.
* Every dependency is available during render, by definition.
* Includes their upstream references so a derived dependency (e.g.
* `const name = firstName + lastName`) still matches `firstName`.
* An omitted dependency array yields no dependencies, so mount-only effects
* fall out here (`no-initialize-state` covers those).
*/
const getDependencyVariables = (context, effect) => new Set(effect.depsRefs.flatMap((ref) => getUpstreamRefs(context, ref)).map((ref) => getRenderVariable(context, ref)).filter(isDefined));
/** The render values written by the setter. */
const getSetterArgumentVariables = (context, setterRef) => getArgsUpstreamRefs(context, setterRef, isStateSetter).map((ref) => getRenderVariable(context, ref)).filter(isDefined);
/**
* Synchronous state setters in the effect body that the cleanup also
* references. A shared setter means the effect subscribes to an external
* store, and the cleanup removes the subscription.
*
* A shared global (e.g. `window`) is not a subscription signal, so definitions
* are required. Globals have no definitions.
*/
const getSubscribedStateSetters = (context, effect) => {
	if (!effect.cleanup) return [];
	const bodySetters = effect.fnRefs.filter((ref) => isSynchronous(ref.identifier, effect.fn)).filter((ref) => isStateSetterCall(context, ref));
	if (bodySetters.length === 0) return [];
	const cleanupRefs = getDownstreamRefs(context, effect.cleanup.argument);
	const cleanupVars = /* @__PURE__ */ new Set();
	for (const ref of cleanupRefs) for (const upRef of getUpstreamRefs(context, ref)) if (upRef.resolved && upRef.resolved.defs.length > 0) cleanupVars.add(upRef.resolved);
	return bodySetters.filter((ref) => getUpstreamRefs(context, ref).some((upRef) => upRef.resolved && cleanupVars.has(upRef.resolved)));
};
//#endregion
//#region src/util/messages.ts
/**
* Joins names for a message as backtick code spans, with an Oxford comma for
* three or more names.
*/
const formatNames = (names) => {
	const spans = names.map((name) => `\`${name}\``);
	if (spans.length <= 2) return spans.join(" and ");
	return `${spans.slice(0, -1).join(", ")}, and ${spans.at(-1)}`;
};
/**
* Collapses whitespace in a code snippet so a message stays on one line.
* Keeps the snippet intact so the reader can apply it verbatim.
*/
const formatExpression = (text) => text.replace(/\s+/g, " ").trim();
/**
* Names the component or custom hook that owns an effect. Falls back to a
* generic label when the function has no name, for example
* `export default () => { ... }`.
*
* An unnamed custom hook cannot exist: `isCustomHook` requires a hook name.
*/
const formatOwner = (containingNode) => {
	const name = getComponentOrHookName(containingNode);
	return name ? `\`${name}\`` : "this component";
};
//#endregion
//#region src/util/reset.ts
/**
* Returns the prop that triggers a full state reset, if any.
*
* The effect must reset every `useState` value in the component to its initial
* value. Any prop in the effect dependencies is then the trigger.
*/
const findPropUsedToResetAllState = (context, effect, effectNode) => {
	const synchronousSetterRefs = effect.fnRefs.filter((ref) => isSynchronous(ref.identifier, effect.fn)).filter((ref) => isStateSetterCall(context, ref));
	const everySynchronousCallSetsInitialValue = synchronousSetterRefs.every((ref) => isSetStateToInitialValue(context, ref));
	const seenDeclarators = /* @__PURE__ */ new Set();
	const stateSetterRefs = synchronousSetterRefs.filter((ref) => {
		const declarator = getUseStateDeclarator(context, ref);
		if (!declarator || seenDeclarators.has(declarator)) return false;
		seenDeclarators.add(declarator);
		return true;
	});
	return stateSetterRefs.length > 0 && everySynchronousCallSetsInitialValue && stateSetterRefs.length === countUseStates(context, findEnclosingComponentOrHook(context, effectNode)) ? effect.depsRefs.flatMap((ref) => getUpstreamRefs(context, ref)).find((ref) => isProp(context, ref)) : void 0;
};
/**
* True when `node` is an identifier that resolves to a function parameter.
* This means a wrapper function forwards the value it receives.
*/
const isParameterIdentifier = (context, node) => {
	var _ref$resolved;
	if (!node) return false;
	const identifier = unwrapExpression(node);
	if (identifier.type !== "Identifier") return false;
	const ref = getRef(context, identifier);
	return (ref === null || ref === void 0 || (_ref$resolved = ref.resolved) === null || _ref$resolved === void 0 ? void 0 : _ref$resolved.defs.some((def) => def.type === "Parameter")) ?? false;
};
/**
* True when the setter writes the same value that `useState` uses as its
* initial value. Follows wrapper setters and treats a missing argument as
* `undefined`. Compares the source text of the written value and the
* initializer.
*/
const isSetStateToInitialValue = (context, setterRef) => {
	const setterCalls = getSynchronousCallChain(context, setterRef).filter((chainRef) => getCallExpr(chainRef) !== void 0 && isStateSetterCall(context, chainRef)).reverse();
	let index = 0;
	let callExpr = getCallExpr(setterCalls[index] ?? setterRef);
	while (callExpr !== void 0 && index < setterCalls.length - 1 && isParameterIdentifier(context, callExpr.arguments[0])) {
		index++;
		callExpr = getCallExpr(setterCalls[index]);
	}
	if (!callExpr) return false;
	const rawSetStateToValue = callExpr.arguments[0];
	const setStateToValue = rawSetStateToValue ? unwrapExpression(rawSetStateToValue) : void 0;
	const useStateDecl = getUseStateDeclarator(context, setterRef);
	if (!useStateDecl || !useStateDecl.init) return false;
	const useStateInit = unwrapExpression(useStateDecl.init);
	if (useStateInit.type !== "CallExpression") return false;
	const rawStateInitialValue = useStateInit.arguments[0];
	const stateInitialValue = rawStateInitialValue ? unwrapExpression(rawStateInitialValue) : void 0;
	const isUndefined = (node) => node === void 0 || "name" in node && node.name === "undefined";
	if (isUndefined(setStateToValue) && isUndefined(stateInitialValue)) return true;
	if (!setStateToValue || !stateInitialValue) return false;
	return context.sourceCode.getText(setStateToValue) === context.sourceCode.getText(stateInitialValue);
};
/**
* Counts `useState` calls inside the component.
*/
const countUseStates = (context, componentNode) => {
	if (!componentNode) return 0;
	return getDownstreamNodes(context, componentNode, "CallExpression").filter((node) => isUseState(context, node)).length;
};
//#endregion
//#region src/rules/no-adjust-state-on-prop-change.ts
const rule$8 = {
	meta: {
		type: "suggestion",
		docs: {
			description: "Disallow adjusting state in an effect when an external value changes.",
			url: "https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes"
		},
		schema: [],
		messages: { avoidAdjustingStateWhenAValueChanges: "Avoid adjusting state in response to {{values}}. Instead, update `{{state}}` during render, guarded by a comparison with a state variable that stores the previous value; an unguarded setter re-renders forever. Or refactor the state so it needs no adjustment." }
	},
	create: (context) => ({ CallExpression: (node) => {
		const effect = getEffect(context, node);
		if (!effect) return;
		if (effect.depsRefs.flatMap((ref) => getUpstreamRefs(context, ref)).some((ref) => isState(context, ref))) return;
		const containingNode = findEnclosingComponentOrHook(context, node);
		if (!(containingNode !== void 0 && isCustomHook(containingNode)) && findPropUsedToResetAllState(context, effect, node)) return;
		const triggerRefs = [...new Map(effect.depsRefs.flatMap((ref) => getUpstreamRefs(context, ref)).filter((ref) => isExternalValue(context, ref)).map((ref) => [ref.resolved ?? ref, ref])).values()];
		if (triggerRefs.length === 0) return;
		const depVariables = getDependencyVariables(context, effect);
		effect.fnRefs.filter((ref) => isSynchronous(ref.identifier, effect.fn)).filter((ref) => isStateSetterCall(context, ref)).forEach((ref) => {
			const callExpr = getCallExpr(ref);
			if (!callExpr) return;
			if (getSetterArgumentVariables(context, ref).some((variable) => depVariables.has(variable))) return;
			const stateName = getStateName(context, ref);
			if (!stateName) return;
			context.report({
				node: callExpr,
				messageId: "avoidAdjustingStateWhenAValueChanges",
				data: {
					state: stateName,
					values: formatNames(triggerRefs.map((ref) => ref.identifier.name))
				}
			});
		});
	} })
};
//#endregion
//#region src/rules/no-reset-all-state-on-prop-change.ts
const rule$7 = {
	meta: {
		type: "suggestion",
		docs: {
			description: "Disallow resetting all state in an effect when a prop changes.",
			url: "https://react.dev/learn/you-might-not-need-an-effect#resetting-all-state-when-a-prop-changes"
		},
		schema: [],
		messages: { avoidResettingAllStateWhenAPropChanges: "Avoid resetting all state when a prop changes. Instead, delete the effect and add `{{prop}}` as the `key` prop where the parent renders {{name}}." }
	},
	create: (context) => ({ CallExpression: (node) => {
		const effect = getEffect(context, node);
		if (!effect) return;
		const containingNode = findEnclosingComponentOrHook(context, node);
		if (containingNode && isCustomHook(containingNode)) return;
		const propUsedToResetAllState = findPropUsedToResetAllState(context, effect, node);
		if (propUsedToResetAllState) context.report({
			node,
			messageId: "avoidResettingAllStateWhenAPropChanges",
			data: {
				prop: propUsedToResetAllState.identifier.name,
				name: formatOwner(containingNode)
			}
		});
	} })
};
//#endregion
//#region src/rules/no-event-handler.ts
const rule$6 = {
	meta: {
		type: "suggestion",
		docs: {
			description: "Disallow using state and an effect as an event handler.",
			url: "https://react.dev/learn/you-might-not-need-an-effect#sharing-logic-between-event-handlers"
		},
		schema: [],
		messages: {
			avoidEventHandler: "Avoid using state and effects as an event handler. Instead, delete the effect and move this code into the event handler that changes `{{name}}`.",
			avoidPropHandler: "Avoid using props and effects as an event handler. Instead, delete the effect and move this code into the parent's event handler that changes `{{name}}`."
		}
	},
	create: (context) => ({ CallExpression: (node) => {
		const effect = getEffect(context, node);
		if (!effect || effect.cleanup) return;
		getSynchronousFunctions(context, effect).forEach((fn) => {
			getDownstreamNodes(context, fn, "IfStatement").filter((ifNode) => !ifNode.alternate).map((ifNode) => ifNode.test).flatMap((ifTestNode) => getDownstreamRefs(context, ifTestNode)).filter((ifTestRef) => isSynchronous(ifTestRef.identifier, fn)).forEach((ifTestRef) => {
				const upstreamRefs = getUpstreamRefs(context, ifTestRef);
				const name = ifTestRef.identifier.name;
				if (upstreamRefs.some((ref) => isState(context, ref))) context.report({
					node: ifTestRef.identifier,
					messageId: "avoidEventHandler",
					data: { name }
				});
				if (upstreamRefs.some((ref) => isProp(context, ref))) context.report({
					node: ifTestRef.identifier,
					messageId: "avoidPropHandler",
					data: { name }
				});
			});
		});
	} })
};
/** The function held by a definition, if the definition holds one. */
const getFunctionNode = (def) => {
	if (def.type === "FunctionName") return def.node;
	const valueNode = getDefinitionValueNode(def);
	if (!valueNode) return void 0;
	const resolved = unwrapExpression(valueNode);
	return isFunction(resolved) ? resolved : void 0;
};
/**
* Returns every function that runs to completion when the effect runs: the
* effect function itself, plus each helper it calls synchronously, directly or
* through other helpers.
*/
const getSynchronousFunctions = (context, effect) => {
	const functions = new Set([effect.fn]);
	effect.fnRefs.filter((ref) => isSynchronous(ref.identifier, effect.fn)).flatMap((ref) => getSynchronousCallChain(context, ref)).flatMap((ref) => {
		var _ref$resolved;
		return ((_ref$resolved = ref.resolved) === null || _ref$resolved === void 0 ? void 0 : _ref$resolved.defs) ?? [];
	}).map(getFunctionNode).filter(isDefined).forEach((fn) => functions.add(fn));
	return functions;
};
//#endregion
//#region src/index.ts
const plugin = {
	meta: {
		name: "react-you-might-not-need-an-effect",
		version: "1.3.4"
	},
	rules: {
		"no-derived-state": {
			meta: {
				type: "suggestion",
				docs: {
					description: "Disallow storing derived state in an effect.",
					url: "https://react.dev/learn/you-might-not-need-an-effect#updating-state-based-on-props-or-state"
				},
				schema: [],
				messages: { avoidDerivedState: "Avoid storing derived state. Instead, compute `{{state}}` during render and delete the corresponding `useState` call." }
			},
			create: (context) => ({ CallExpression: (node) => {
				const effect = getEffect(context, node);
				if (!effect || effect.cleanup) return;
				const depVariables = getDependencyVariables(context, effect);
				if (depVariables.size === 0) return;
				effect.fnRefs.filter((ref) => isSynchronous(ref.identifier, effect.fn)).filter((ref) => isStateSetterCall(context, ref)).forEach((ref) => {
					const callExpr = getCallExpr(ref);
					if (!callExpr) return;
					if (!getSetterArgumentVariables(context, ref).some((variable) => depVariables.has(variable))) return;
					const stateName = getStateName(context, ref);
					if (!stateName) return;
					context.report({
						node: callExpr,
						messageId: "avoidDerivedState",
						data: { state: stateName }
					});
				});
			} })
		},
		"no-chain-state-updates": {
			meta: {
				type: "suggestion",
				docs: {
					description: "Disallow chaining state changes in an effect.",
					url: "https://react.dev/learn/you-might-not-need-an-effect#chains-of-computations"
				},
				schema: [],
				messages: { avoidChainingStateUpdates: "Avoid chaining state changes. The effect sets `{{state}}` when the state {{sources}} changes. Instead, compute `{{state}}` during render, or set it in the same event handler that changes {{sources}}." }
			},
			create: (context) => ({ CallExpression: (node) => {
				const effect = getEffect(context, node);
				if (!effect || effect.cleanup) return;
				const stateRefs = effect.depsRefs.flatMap((ref) => getUpstreamRefs(context, ref)).filter((ref) => isState(context, ref));
				if (stateRefs.length === 0) return;
				const sources = formatNames([...new Set(stateRefs.map((ref) => ref.identifier.name))]);
				const depVariables = getDependencyVariables(context, effect);
				effect.fnRefs.filter((ref) => isSynchronous(ref.identifier, effect.fn)).filter((ref) => isStateSetterCall(context, ref)).forEach((ref) => {
					const callExpr = getCallExpr(ref);
					if (!callExpr) return;
					if (getSetterArgumentVariables(context, ref).some((variable) => depVariables.has(variable))) return;
					const stateName = getStateName(context, ref);
					if (!stateName) return;
					context.report({
						node: callExpr,
						messageId: "avoidChainingStateUpdates",
						data: {
							state: stateName,
							sources
						}
					});
				});
			} })
		},
		"no-event-handler": rule$6,
		"no-adjust-state-on-prop-change": rule$8,
		"no-reset-all-state-on-prop-change": rule$7,
		"no-pass-live-state-to-parent": {
			meta: {
				type: "suggestion",
				docs: {
					description: "Disallow passing live state to parents in an effect.",
					url: "https://react.dev/learn/you-might-not-need-an-effect#notifying-parent-components-about-state-changes"
				},
				schema: [],
				messages: {
					avoidPassingLiveStateToParentInComponent: "Avoid passing live state to parents in an effect. Instead, delete the effect and the local state, lift {{state}} to the parent, and pass it down to {{name}} as a prop.",
					avoidPassingLiveStateToParentInHook: "Avoid passing live state to parents in an effect. Instead, delete the effect and the local state, and return {{state}} from {{name}}."
				}
			},
			create: (context) => ({ CallExpression: (node) => {
				const effect = getEffect(context, node);
				if (!effect) return;
				effect.fnRefs.filter((ref) => isSynchronous(ref.identifier, effect.fn)).filter((ref) => isPropCall(context, ref)).forEach((ref) => {
					const callExpr = getCallExpr(ref);
					if (!callExpr) return;
					const stateRefs = getArgsUpstreamRefs(context, ref, isProp).filter((r) => isState(context, r));
					if (stateRefs.length === 0) return;
					const containingNode = findEnclosingComponentOrHook(context, node);
					const isInCustomHook = containingNode && isCustomHook(containingNode);
					context.report({
						node: callExpr,
						messageId: isInCustomHook ? "avoidPassingLiveStateToParentInHook" : "avoidPassingLiveStateToParentInComponent",
						data: {
							state: formatNames(stateRefs.map((r) => r.identifier.name)),
							name: formatOwner(containingNode)
						}
					});
				});
			} })
		},
		"no-pass-data-to-parent": {
			meta: {
				type: "suggestion",
				docs: {
					description: "Disallow passing data to parents in an effect.",
					url: "https://react.dev/learn/you-might-not-need-an-effect#passing-data-to-the-parent"
				},
				schema: [],
				messages: {
					avoidPassingDataToParentInComponent: "Avoid passing data to parents in an effect. Instead, delete the effect, load or compute {{data}} in the parent, and pass it down to {{name}} as a prop.",
					avoidPassingDataToParentInHook: "Avoid passing data to parents in an effect. Instead, delete the effect and return {{data}} from {{name}}."
				}
			},
			create: (context) => ({ CallExpression: (node) => {
				const effect = getEffect(context, node);
				if (!effect || effect.cleanup) return;
				effect.fnRefs.filter((ref) => isSynchronous(ref.identifier, effect.fn)).filter((ref) => isPropCall(context, ref)).filter((ref) => !isRefCall(context, ref)).forEach((ref) => {
					const callExpr = getCallExpr(ref);
					if (!callExpr) return;
					const names = [...getArgsUpstreamRefs(context, ref, isProp).filter((argRef) => isExternalHookValue(context, argRef)).map((argRef) => argRef.identifier.name), ...callExpr.arguments.flatMap((arg) => getDownstreamRefs(context, arg)).filter((argRef) => isExternalSource(argRef) || isGlobalAlias(context, argRef) || isProp(context, argRef) && getCallExpr(argRef) !== void 0).map((argRef) => argRef.identifier.name)];
					const dataNames = [...new Set(names)];
					if (dataNames.length === 0) return;
					const containingNode = findEnclosingComponentOrHook(context, node);
					const isInCustomHook = containingNode && isCustomHook(containingNode);
					context.report({
						node: callExpr,
						messageId: isInCustomHook ? "avoidPassingDataToParentInHook" : "avoidPassingDataToParentInComponent",
						data: {
							data: formatNames(dataNames),
							name: formatOwner(containingNode)
						}
					});
				});
			} })
		},
		"no-external-store-subscription": {
			meta: {
				type: "suggestion",
				docs: {
					description: "Disallow subscribing to an external store in an effect.",
					url: "https://react.dev/learn/you-might-not-need-an-effect#subscribing-to-an-external-store"
				},
				schema: [],
				messages: { avoidExternalStoreSubscription: "Avoid using an effect to subscribe to an external store. Instead, use `useSyncExternalStore` to manage `{{state}}`." }
			},
			create: (context) => ({ CallExpression: (node) => {
				const effect = getEffect(context, node);
				if (!effect) return;
				for (const ref of getSubscribedStateSetters(context, effect)) {
					const callExpr = getCallExpr(ref);
					if (!callExpr) continue;
					const stateName = getStateName(context, ref);
					if (!stateName) continue;
					context.report({
						node: callExpr,
						messageId: "avoidExternalStoreSubscription",
						data: { state: stateName }
					});
				}
			} })
		},
		"no-initialize-state": {
			meta: {
				type: "suggestion",
				docs: {
					description: "Disallow initializing state in an effect.",
					url: "https://tkdodo.eu/blog/avoiding-hydration-mismatches-with-use-sync-external-store"
				},
				schema: [],
				messages: { avoidInitializingState: "Avoid initializing state in an effect. Instead, initialize `{{state}}` with `useState({{arguments}})` and remove this setter call. For SSR hydration, prefer `useSyncExternalStore`." }
			},
			create: (context) => ({ CallExpression: (node) => {
				const effect = getEffect(context, node);
				if (!effect) return;
				if (!(effect.depsRefs.filter((ref) => !getUpstreamRefs(context, ref).some((upRef) => isStateSetter(context, upRef))).length === 0)) return;
				const subscribedSetters = new Set(getSubscribedStateSetters(context, effect));
				effect.fnRefs.filter((ref) => isSynchronous(ref.identifier, effect.fn)).filter((ref) => isStateSetterCall(context, ref)).filter((ref) => !subscribedSetters.has(ref)).forEach((ref) => {
					const callExpr = getCallExpr(ref);
					if (!callExpr) return;
					const stateName = getStateName(context, ref);
					if (!stateName) return;
					let argumentText = "undefined";
					if (callExpr.arguments[0]) argumentText = formatExpression(context.sourceCode.getText(callExpr.arguments[0]));
					context.report({
						node: callExpr,
						messageId: "avoidInitializingState",
						data: {
							state: stateName,
							arguments: argumentText
						}
					});
				});
			} })
		}
	}
};
const rules = (severity) => Object.fromEntries(Object.keys(plugin.rules).map((ruleName) => [`${plugin.meta.name}/${ruleName}`, severity]));
const languageOptions = { parserOptions: { ecmaFeatures: { jsx: true } } };
const flat = (severity, name) => ({
	name: `${plugin.meta.name}/${name}`,
	plugins: { [plugin.meta.name]: plugin },
	languageOptions,
	rules: rules(severity)
});
const legacy = (severity) => ({
	plugins: [plugin.meta.name],
	...languageOptions,
	rules: rules(severity)
});
const pluginWithConfigs = Object.assign(plugin, { configs: {
	recommended: flat("warn", "recommended"),
	strict: flat("error", "strict"),
	"legacy-recommended": legacy("warn"),
	"legacy-strict": legacy("error")
} });
//#endregion
export { pluginWithConfigs as default };

//# sourceMappingURL=index.mjs.map