// 上游 npm 1.3.4 发行包，来源提交 29733e23532ab76df163bd7607703924cb00e3b5。
// 规则实现和 MIT 许可证保存在 vendor 目录。
import { ast, defineRule, nodeKinds, registerDiagnostic } from '@biomejs/runtime/plugin';
import { createRuleContext } from './react-effect-context.js';
import effectPlugin from './vendor/react-you-might-not-need-an-effect.mjs';

const calls = nodeKinds('JS_CALL_EXPRESSION');

export const reactEffects = defineRule({
  query: ast('JS_MODULE', 'JS_SCRIPT', { semantic: true }),
  run(root, { model }) {
    if (root.descendants(calls).length === 0) return;
    const context = createRuleContext(root, model);
    if (!context) return;
    const { calls: expressions, sourceCode } = context;
    const visitors = Object.entries(effectPlugin.rules).map(([name, rule]) =>
      rule.create({
        sourceCode,
        report({ node, messageId, data }) {
          const message = rule.meta.messages[messageId].replace(
            /\{\{(\w+)\}\}/g,
            (_, key) => data[key],
          );
          registerDiagnostic(node.syntax, 'warning', `[${name}] ${message}`);
        },
      }),
    );
    for (const call of expressions) {
      for (const visitor of visitors) visitor.CallExpression(call);
    }
  },
});
