import isCrawlerProduct from './isCrawlerProduct.ts';
import { KNOWN_DIRECTIVES, KNOWN_DIRECTIVES_WITH_ARGUMENT, RobotDirective } from './constants.ts';

export { RobotDirectiveAffirmation, RobotDirectiveNegation } from './constants.ts';

export { RobotDirective };

const MAX_IMAGE_PREVIEW_VALUES = new Set(['large', 'none', 'standard']); // TODO: move to constants?
const PREFIXED_RULES = /^(?:\s*([^:,]+):)?\s*(.+)?$/;

export type RobotRule = {
  /**
   * The resolved argument for a known directive.
   * - A date string is converted to a number; `undefined` if `NaN`.
   * - A numeric string is converted to a number; `undefined` if not finite.
   * - A regular string is trimmed and lowercased.
   * - An argument for an unknown directive is `undefined`.
   */
  argument?: number | string;
  /**
   * The original unresolved argument.
   */
  argumentRaw?: string;
  /**
   * The normalized bot name. It is not checked for validity.
   *
   * Note: it's possible for this to be an unknown directive if it was given an argument (`"unknown_directive: some value"`).
   */
  bot?: string;
  /**
   * The original unnormalized bot name.
   *
   * Note: it's possible for this to be an unknown directive if it was given an argument (`"unknown_directive: some value"`).
   */
  botRaw?: string;
  /**
   * The resolved known directive.
   */
  directive?: RobotDirective;
  /**
   * The original unresolved directive.
   *
   * Note: it's possible for an unknown directive with an argument (`"unknown_directive: some value"`) to end up in `bot`/`botRaw` instead of here.
   */
  directiveRaw?: string;
  error?:
    | MissingDirectiveError
    | MissingDirectiveArgumentError
    | UnexpectedDirectiveArgumentError
    | UnknownDirectiveError;
};

export class MissingDirectiveError extends Error {
  constructor() {
    super('Missing directive');
  }
}

export class MissingDirectiveArgumentError extends Error {
  constructor(directive: RobotDirective) {
    super(`"${directive}" directive is missing its required argument`);
  }
}

export class UnexpectedDirectiveArgumentError extends Error {
  constructor(directive: RobotDirective) {
    super(`"${directive}" directive does not accept an argument, but was given one`);
  }
}

export class UnknownDirectiveError extends Error {
  constructor(directive: string) {
    super(`"${directive}" is not a known directive`);
  }
}

const isKnownDirective = (directive: string): directive is RobotDirective =>
  KNOWN_DIRECTIVES.has(directive.toLowerCase());

const parseArgument = (directive: RobotDirective, argument: string) => {
  if (argument === '') {
    return undefined;
  }

  switch (directive) {
    case RobotDirective.MAX_IMAGE_PREVIEW: {
      const lowercase = argument.toLowerCase();
      return MAX_IMAGE_PREVIEW_VALUES.has(lowercase) ? lowercase : undefined;
    }
    case RobotDirective.MAX_SNIPPET:
    case RobotDirective.MAX_VIDEO_PREVIEW: {
      const num = Number(argument);
      return Number.isFinite(num) ? num : undefined;
    }
    case RobotDirective.UNAVAILABLE_AFTER: {
      const time = new Date(argument).getTime();
      return !Number.isNaN(time) ? time : undefined;
    }
  }
};

/**
 * @example
 * splitByPrefix('nofollow,noindex');
 * //-> [undefined, 'nofollow,noindex']
 *
 * splitByPrefix('googlebot: nofollow,noindex');
 * //-> ['googlebot', 'nofollow,noindex']
 *
 * splitByPrefix('googlebot: unavailable_after: 1-Jan-2000');
 * //-> ['googlebot', 'unavailable_after: 1-Jan-2000']
 *
 * splitByPrefix('unavailable_after: 1-Jan-2000');
 * //-> ['unavailable_after', '1-Jan-2000']
 */
const splitByPrefix = (input: string) =>
  PREFIXED_RULES.exec(input)!.slice(1) as [
    /**
     * If it has a value, it is either a bot name or a directive that accepts an argument.
     */
    prefix: string | undefined,
    /**
     * If it has a value, it is either a directive argument or a list of directives.
     */
    rest: string | undefined,
  ];

/**
 * Split rules, possibly containing directives, an argument and/or bot prefix.
 * @example
 * splitRules('nofollow,noindex');
 * //-> { bot: undefined, rules: [{ directive: RobotDirective.NO_FOLLOW }, { directive: RobotDirective.NO_INDEX }] }
 *
 * splitRules('googlebot: nofollow,noindex');
 * //-> { bot: 'googlebot', rules: [{ directive: RobotDirective.NO_FOLLOW }, { directive: RobotDirective.NO_INDEX }] }
 *
 * splitRules('googlebot: unavailable_after: 1-Jan-2000 00:00:00 UTC');
 * //-> { bot: 'googlebot', rules: [{ argument: 1_000_000_000_000, directive: RobotDirective.UNAVAILABLE_AFTER }] }
 */
export default (
  rules: string
): {
  /**
   * The resolved (and normalized) bot name.
   */
  bot: string | undefined;
  /**
   * The original unresolved bot name.
   */
  botRaw: string | undefined;
  /**
   * Whether there was an error in parsing.
   */
  erroneous: boolean;
  rules: RobotRule[];
} => {
  let [prefix, rest] = splitByPrefix(rules);
  const bot = prefix !== undefined && isCrawlerProduct(prefix) ? prefix.toLowerCase() : undefined;
  const botRaw = bot ? prefix : undefined;
  [prefix, rest] = splitByPrefix(bot !== undefined ? (rest ?? '') : rules);

  if (prefix !== undefined) {
    const lowercasePrefix = prefix.toLowerCase(); // Leading whitespace already trimmed; trailing must remain
    const trimmedArgument = rest?.trim();

    if (!isKnownDirective(lowercasePrefix)) {
      return {
        bot,
        botRaw,
        erroneous: true,
        rules: [
          {
            argument: undefined,
            argumentRaw: trimmedArgument,
            directive: undefined,
            directiveRaw: prefix,
            error: new UnknownDirectiveError(prefix),
          },
        ],
      };
    }

    if (KNOWN_DIRECTIVES_WITH_ARGUMENT.has(lowercasePrefix)) {
      const argument = parseArgument(lowercasePrefix, trimmedArgument ?? '');
      const erroneous = argument === undefined;
      return {
        bot,
        botRaw,
        erroneous,
        rules: [
          {
            argument,
            argumentRaw: trimmedArgument,
            directive: lowercasePrefix,
            directiveRaw: prefix,
            error: erroneous ? new MissingDirectiveArgumentError(lowercasePrefix) : undefined,
          },
        ],
      };
    }

    return {
      bot,
      botRaw,
      erroneous: true,
      rules: [
        {
          argument: undefined,
          argumentRaw: trimmedArgument,
          directive: lowercasePrefix,
          directiveRaw: prefix,
          error: new UnexpectedDirectiveArgumentError(lowercasePrefix),
        },
      ],
    };
  }

  let errors = 0;

  const directives =
    rest
      ?.split(',')
      .map(d => d.trim())
      .filter(d => d !== '')
      .map(d => {
        const isKnown = isKnownDirective(d);
        if (!isKnown) {
          errors++;
        }
        return {
          argument: undefined,
          argumentRaw: undefined,
          directive: isKnown ? d.toLowerCase() : undefined,
          directiveRaw: d,
          error: isKnown ? undefined : new UnknownDirectiveError(d),
        };
      }) ?? [];

  return {
    bot,
    botRaw,
    erroneous: errors > 0 || directives.length === 0,
    rules: directives,
  };
};
