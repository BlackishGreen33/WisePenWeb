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
  if (text?.startsWith('"') || text?.startsWith("'") || text?.startsWith('`')) {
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
