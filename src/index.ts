import {
  type EvaluateRulesOptions,
  is,
  isNot,
  oneIs,
  oneIsNot,
  type ValidRobotRule,
} from './evaluateRules.ts';
import {
  COLON,
  COMMA,
  KNOWN_DIRECTIVES,
  MaxImagePreview,
  MaxSnippet,
  MaxVideoPreview,
  RobotDirective,
  ROBOTS,
} from './constants.ts';
import parseRules, {
  type ParseRulesOptions,
  type RobotRule,
  type RobotRuleError,
} from './parseRules.ts';

export {
  InvalidDirectiveArgumentError,
  MissingDirectiveArgumentError,
  MissingDirectiveError,
  UnexpectedBotError,
  UnexpectedDirectiveArgumentError,
  UnexpectedTokenError,
  UnknownDirectiveError,
} from './parseRules.ts';
export { KnownBotName, RobotDirectiveAffirmation, RobotDirectiveNegation } from './constants.ts';

export { MaxImagePreview, MaxSnippet, MaxVideoPreview, RobotDirective };

export type ParseErrorHandler = (error: InvalidMetaNameError | RobotRuleError) => void;

interface PrivateRobotDirectivesOptions extends EvaluateRulesOptions, ParseRulesOptions {}

export interface RobotDirectivesOptions
  extends Partial<EvaluateRulesOptions>, Omit<ParseRulesOptions, 'allowedBot'> {}

export interface RobotDirectivesEvaluationOptions extends Omit<
  RobotDirectivesOptions,
  'maxInputLength' | 'trimSpecialTrailingSpace'
> {}

/**
 * An error produced when {@link RobotDirectives.meta | `RobotDirectives::meta()`}
 * receives an invalid `name` argument.
 */
export class InvalidMetaNameError extends Error {
  constructor(metaName: string) {
    super(`"${metaName}" is not a valid name argument for meta()`);
    this.name = 'InvalidMetaNameError';
  }
}

/**
 * Lowercase a supplied `userBot` and treat an empty string as undefined, preserving other options.
 */
const parseOptions = (options?: Readonly<RobotDirectivesOptions>) => {
  if (options?.userBot === undefined) {
    return options;
  }
  return {
    ...options,
    userBot: options.userBot.toLowerCase() || undefined,
  };
};

/**
 * Parse and evaluate robot directive rules from HTML meta and HTTP headers.
 */
export default class RobotDirectives {
  #errorHandler?: ParseErrorHandler;
  readonly #options: Readonly<PrivateRobotDirectivesOptions>;
  readonly #rules: ValidRobotRule[] = [];

  constructor({
    currentTime = Date.now,
    maxImagePreview = MaxImagePreview.STANDARD,
    maxSnippet = MaxSnippet.UNLIMITED,
    maxVideoPreview = MaxVideoPreview.UNLIMITED,
    restrictive = true,
    ...options
  }: Readonly<RobotDirectivesOptions> = {}) {
    this.#options = {
      ...parseOptions(options),
      currentTime,
      maxImagePreview,
      maxSnippet,
      maxVideoPreview,
      restrictive,
    };
  }

  /**
   * Parse and store rules from an HTTP `X-Robots-Tag` header with existing rules.
   * @see https://mdn.io/HTTP/Reference/Headers/X-Robots-Tag
   * @example new RobotDirectives().header('noindex');
   */
  header(value: string) {
    return this.rules(parseRules(value, this.#options));
  }

  /**
   * Determine whether _all_ `directives` match the result of evaluating stored rules.
   * @param options Optionally override instance evaluation options.
   */
  is(
    directives: RobotDirective | Readonly<RobotDirective[]>,
    options?: Readonly<RobotDirectivesEvaluationOptions>
  ) {
    return is(directives, this.#rules, this.#options, parseOptions(options));
  }

  /**
   * Determine whether _all_ `directives` do _not_ match the result of evaluating stored rules.
   * @param options Optionally override instance evaluation options.
   */
  isNot(
    directives: RobotDirective | Readonly<RobotDirective[]>,
    options?: Readonly<RobotDirectivesEvaluationOptions>
  ) {
    return isNot(directives, this.#rules, this.#options, parseOptions(options));
  }

  /**
   * Parse and store rules from an HTML `<meta name="robots">` element with existing rules.
   * @param content The `content` attribute's value. Leading and trailing whitespace is always trimmed.
   * @see https://mdn.io/HTML/Reference/Elements/meta/name/robots
   * @example new RobotDirectives().meta('noindex');
   */
  meta(content: string): this;
  /**
   * Parse and store rules from an HTML `<meta>` element with existing rules.
   * @param name The `name` attribute's value. Leading and trailing whitespace is always trimmed. An empty string is treated as `'robots'`.
   * @param content The `content` attribute's value. Leading and trailing whitespace is always trimmed.
   * @see https://mdn.io/HTML/Reference/Elements/meta/name/robots
   * @example
   * const instance = new RobotDirectives();
   * instance.meta('robots', 'noindex');
   * instance.meta('googlebot', 'nofollow');
   */
  meta(name: string, content: string): this;
  meta(...args: [content: string] | [name: string, content: string]) {
    let [name, content] = args.length === 1 ? [ROBOTS, args[0]] : args;
    name = name.trim(); // HTML always trims its attribute values
    if (name === '') {
      name = ROBOTS;
    }
    const normalizedName = name.toLowerCase();
    if (KNOWN_DIRECTIVES.has(normalizedName) || name.includes(COMMA) || name.includes(COLON)) {
      this.#errorHandler?.(new InvalidMetaNameError(name));
      return this;
    }
    content = content.trim(); // HTML always trims its attribute values
    const allowedBot = normalizedName === ROBOTS ? undefined : normalizedName;
    const rules = parseRules(`${allowedBot ? `${name}: ` : ''}${content}`, {
      ...this.#options,
      allowedBot,
    });
    return this.rules(
      allowedBot === undefined
        ? rules // Keep all rules when all bot names are allowed
        : rules.filter(
            ({ bot, error }) =>
              bot === undefined || // Keep unprefixed rules
              bot === allowedBot || // Keep rules with allowed prefix
              error // Keep errors for `rules()` to report
          )
    );
  }

  /**
   * Determine whether at least one directive within `directives` matches the result of evaluating the stored rules.
   * @param options Optionally override instance evaluation options.
   */
  oneIs(
    directives: Readonly<RobotDirective[]>,
    options?: Readonly<RobotDirectivesEvaluationOptions>
  ) {
    return oneIs(directives, this.#rules, this.#options, parseOptions(options));
  }

  /**
   * Determine whether at least one directive within `directives` does _not_ match the result of evaluating stored rules.
   * @param options Optionally override instance evaluation options.
   */
  oneIsNot(
    directives: Readonly<RobotDirective[]>,
    options?: Readonly<RobotDirectivesEvaluationOptions>
  ) {
    return oneIsNot(directives, this.#rules, this.#options, parseOptions(options));
  }

  /**
   * Set the `handler` called for each parse error, replacing any previous handler.
   */
  onParseError(handler: ParseErrorHandler) {
    this.#errorHandler = handler;
    return this;
  }

  /**
   * Store already-parsed `rules` with existing rules.
   * @see {@link parseRules | `parseRules()`}
   */
  rules(rules: Readonly<RobotRule[]>) {
    this.#rules.push(
      ...rules.filter(rule => {
        if (rule.error) {
          this.#errorHandler?.(rule.error);
        }
        return !rule.error;
      })
    );
    return this;
  }
}
