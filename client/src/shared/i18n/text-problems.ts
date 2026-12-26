/**
 * What is wrong with a translation, for the test of every part of the site: a text that is
 * missing, empty or extra, or a parameter of the English text that the translation does not use.
 */
export function textProblems(en: object, other: object, path = ''): string[] {
  const source = en as Record<string, unknown>;
  const target = other as Record<string, unknown>;
  const keys = new Set([...Object.keys(source), ...Object.keys(target)]);
  return [...keys].flatMap(key => {
    const at = path ? `${path}.${key}` : key;
    const [a, b] = [source[key], target[key]];
    if (a === undefined) return [`${at}: not in English`];
    if (typeof a !== typeof b) return [`${at}: missing`];
    if (typeof a === 'string')
      return (b as string).trim() ? [] : [`${at}: empty`];
    if (typeof a === 'function') return unusedParameters(a, b, at);
    return textProblems(a as object, b as object, at);
  });
}

function unusedParameters(en: unknown, other: unknown, at: string): string[] {
  type Say = (...args: unknown[]) => string;
  // Numbers, because a count is formatted and a name is only put into the text
  const values = Array.from({ length: (en as Say).length }, (_, i) => 101 + i);
  // A text that is only its parameter gives the number itself
  const said = String((other as Say)(...values));
  return values
    .filter(value => String((en as Say)(...values)).includes(String(value)))
    .filter(value => !said.includes(String(value)))
    .map(value => `${at}: parameter ${value - 100} is not used`);
}
