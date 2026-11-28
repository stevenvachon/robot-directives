import {
  type EvaluateRulesOptions,
  is,
  isNot,
  oneIs,
  oneIsNot,
  type ValidRobotRule,
} from './evaluateRules.ts';
import { MaxImagePreview, RobotDirective, ROBOTS } from './constants.ts';
import parseRules, { type RobotRule, type ParseRulesOptions } from './parseRules.ts';
import userAgentLib from 'useragent';

export {
  KnownBotName,
  MaxSnippet,
  MaxVideoPreview,
  RobotDirectiveAffirmation,
  RobotDirectiveNegation,
} from './constants.ts';

export { MaxImagePreview, RobotDirective };

type ErrorHandler = (error: Error) => void;

interface PrivateRobotDirectivesOptions extends EvaluateRulesOptions, ParseRulesOptions {}

export interface RobotDirectivesOptions
  extends Partial<Omit<EvaluateRulesOptions, 'userBot'>>, Omit<ParseRulesOptions, 'allowedBot'> {
  // TODO: maybe just have userBot; don't depend on useragent package?
  /** The HTTP user-agent to use when evaluating rules. */
  userAgent?: string;
}

const parseOptions = (options?: Readonly<RobotDirectivesOptions>) => {
  if (options?.userAgent === undefined) {
    return options;
  }
  const { userAgent, ...rest } = options;
  const { family } = userAgentLib.parse(userAgent);
  return {
    ...rest,
    userBot: family === 'Other' ? undefined : family.toLowerCase(),
  };
};

/**
 * Parse and evaluate robot directive rules from HTML meta and HTTP headers.
 */
export default class RobotDirectives {
  #errorHandler?: ErrorHandler;
  readonly #options: Readonly<PrivateRobotDirectivesOptions>;
  readonly #rules: ValidRobotRule[] = [];

  constructor({
    currentTime = Date.now,
    maxImagePreview = MaxImagePreview.STANDARD,
    maxSnippet = -1,
    maxVideoPreview = -1,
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
   * @param options Optionally override instance options.
   */
  is(
    directives: RobotDirective | Readonly<RobotDirective[]>,
    options?: Readonly<RobotDirectivesOptions>
  ) {
    return is(directives, this.#rules, this.#options, parseOptions(options));
  }

  /**
   * Determine whether _all_ `directives` do _not_ match the result of evaluating stored rules.
   * @param options Optionally override instance options.
   */
  isNot(
    directives: RobotDirective | Readonly<RobotDirective[]>,
    options?: Readonly<RobotDirectivesOptions>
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
   * @param name The `name` attribute's value. Leading and trailing whitespace is always trimmed.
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
    content = content.trim(); // HTML always trims its attributes
    name = name.trim(); // HTML always trims its attributes
    const allowedBot = name.toLowerCase() === ROBOTS ? undefined : name.toLowerCase();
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
   * @param options Optionally override instance options.
   */
  oneIs(directives: Readonly<RobotDirective[]>, options?: Readonly<RobotDirectivesOptions>) {
    return oneIs(directives, this.#rules, this.#options, parseOptions(options));
  }

  /**
   * Determine whether at least one directive within `directives` does _not_ match the result of evaluating stored rules.
   * @param options Optionally override instance options.
   */
  oneIsNot(directives: Readonly<RobotDirective[]>, options?: Readonly<RobotDirectivesOptions>) {
    return oneIsNot(directives, this.#rules, this.#options, parseOptions(options));
  }

  /**
   * Set the parse error `handler`, replacing any previous.
   */
  onParseError(handler: ErrorHandler) {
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
        // TODO: more refined filtering? maybe a `throw` when it's unusable?
        return !rule.error;
      })
    );
    return this;
  }
}
