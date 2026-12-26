// @ts-check
/**
 * A `routerLink` into a page with a feature flag goes through `sflPage` (S10.170): without the page
 * the visitor would land on the home page. Either `*sflPage` on the same element (a button goes
 * away) or the pipe (a name stays as text). The pages: src/shared/config/page-flags.ts.
 */
const ALWAYS_OPEN = /^\/(home|sign-in|admin|admin\/wizard)?$/;

const literalOf = ast => {
  if (ast?.type === 'LiteralPrimitive') return ast.value;
  if (ast?.type === 'LiteralArray') return literalOf(ast.expressions[0]);
  return undefined;
};

module.exports = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      page: 'The page may be off: add *sflPage to the element or the pipe `| sflPage` to the link (S10.170).',
    },
  },
  create(context) {
    const check = (node, address) => {
      if (typeof address === 'string' && ALWAYS_OPEN.test(address)) return;
      const wrapper = node.parent?.parent;
      if (wrapper?.templateAttrs?.some(a => a.name === 'sflPage')) return;
      const services = context.sourceCode.parserServices;
      context.report({
        loc: services.convertNodeSourceSpanToLoc(node.sourceSpan),
        messageId: 'page',
      });
    };
    return {
      'TextAttribute[name="routerLink"]': node => check(node, node.value),
      'BoundAttribute[name="routerLink"]': node => {
        const ast = node.value?.ast;
        if (ast?.type === 'BindingPipe' && ast.name === 'sflPage') return;
        check(node, literalOf(ast));
      },
    };
  },
};
