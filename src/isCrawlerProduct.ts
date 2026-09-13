import crawlers from 'crawler-user-agents';

// A case-insensitive letter written as `[cC]` (same letter, both cases)
const CASE_CLASS = /\[([A-Za-z])([A-Za-z])\]/g;

// Bare names
const PRODUCT = /^[A-Za-z][\w.-]*$/;

// `Name\/` User-Agent patterns
const PRODUCT_WITH_SLASH = /^([A-Za-z][\w.-]*)\\\/$/;

// `[cC]laude[bB]ot` style classes
const foldCaseClasses = (pattern: string) =>
  pattern.replace(CASE_CLASS, (match, first: string, second: string) =>
    first.toLowerCase() === second.toLowerCase() && first !== second ? first.toLowerCase() : match
  );

const products = new Set<string>();

for (const { pattern } of crawlers) {
  const folded = foldCaseClasses(pattern);
  const literal = PRODUCT.exec(folded)?.[0] ?? PRODUCT_WITH_SLASH.exec(folded)?.[1];
  if (literal !== undefined) {
    products.add(literal.toLowerCase());
  }
}

/**
 * @example
 * isCrawlerProduct('googlebot'); //-> true
 * isCrawlerProduct('unavailable_after'); //-> false
 * @todo https://github.com/omrilotan/isbot/discussions/317
 */
export default (name: string) => products.has(name.toLowerCase());
