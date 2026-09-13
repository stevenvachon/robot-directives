import evaluateValue, { type EvaluateValueArgs } from 'evaluate-value';
import {
  KnownBotName,
  MAX_IMAGE_PREVIEW_VALUES,
  MaxImagePreview,
  MaxSnippet,
  MaxVideoPreview,
  RobotDirective,
  RobotDirectiveNegation,
} from './constants.ts';
import type { RobotRule } from './parseRules.ts';

// Defaults are applied in `RobotDirectives`
export interface EvaluateRulesOptions {
  /**
   * The number of milliseconds since Unix epoch to use when evaluating whether the
   * {@link RobotDirective.UNAVAILABLE_AFTER | `RobotDirective.UNAVAILABLE_AFTER`} directive has expired.
   * @default Date.now
   */
  currentTime: () => number;
  /**
   * The value to match when evaluating the
   * {@link RobotDirective.MAX_IMAGE_PREVIEW | `RobotDirective.MAX_IMAGE_PREVIEW`} directive.
   * @default MaxImagePreview.STANDARD
   */
  maxImagePreview: MaxImagePreview;
  /**
   * The number of characters to match when evaluating the
   * {@link RobotDirective.MAX_SNIPPET | `RobotDirective.MAX_SNIPPET`} directive.
   * @default MaxSnippet.UNLIMITED
   */
  maxSnippet: number;
  /**
   * The number of seconds to match when evaluating the
   * {@link RobotDirective.MAX_VIDEO_PREVIEW | `RobotDirective.MAX_VIDEO_PREVIEW`} directive.
   * @default MaxVideoPreview.UNLIMITED
   */
  maxVideoPreview: number;
  /**
   * When `true`, directive conflicts will be resolved by selecting the most restrictive value.
   *
   * Examples:
   * - `'noindex,index'` will be evaluated as {@link RobotDirective.NO_INDEX | `RobotDirective.NO_INDEX`}.
   * - `'max-image-preview: none, max-image-preview: large'` will be evaluated as {@link MaxImagePreview.NONE | `MaxImagePreview.NONE`}.
   * - `'max-snippet: 10, max-snippet: 0'` will be evaluated as `0` ({@link MaxSnippet.NONE | `MaxSnippet.NONE`}).
   * - `'max-snippet: -1, max-snippet: 0'` will be evaluated as `0` ({@link MaxSnippet.NONE | `MaxSnippet.NONE`}; because `-1` is {@link MaxSnippet.UNLIMITED | `MaxSnippet.UNLIMITED`}).
   *
   * @default true
   */
  restrictive:
    | true
    | ((
        /** The rule currently being evaluated. */
        rule: Readonly<ValidRobotRule>,
        /** The normalized bot name for which `rule` is being evaluated. */
        userBot: string | undefined
      ) => boolean);
  /**
   * The bot name to use when evaluating rules, compared case-insensitively.
   * Empty strings are treated as `undefined`. Whitespace is preserved.
   */
  userBot?: string;
}

/**
 * The current directive values for a given bot.
 */
interface RobotRulesState {
  [RobotDirective.ALL]: boolean;
  [RobotDirective.FOLLOW]: boolean;
  [RobotDirective.INDEX]: boolean;
  [RobotDirective.INDEX_IF_EMBEDDED]: boolean;
  [RobotDirective.MAX_IMAGE_PREVIEW]: MaxImagePreview | undefined;
  [RobotDirective.MAX_SNIPPET]: number;
  [RobotDirective.MAX_VIDEO_PREVIEW]: number;
  [RobotDirective.NONE]: boolean;
  [RobotDirective.NO_ARCHIVE]: boolean;
  [RobotDirective.NO_CACHE]: boolean;
  [RobotDirective.NO_IMAGE_INDEX]: boolean;
  [RobotDirective.NO_ODP]: boolean;
  [RobotDirective.NO_SITELINKS_SEARCH_BOX]: boolean;
  [RobotDirective.NO_SNIPPET]: boolean;
  [RobotDirective.NO_TRANSLATE]: boolean;
  [RobotDirective.UNAVAILABLE_AFTER]: number;
}

/**
 * A `RobotRule` without {@link RobotRule.error}.
 */
export type ValidRobotRule = Extract<RobotRule, { error: undefined }>;

/**
 * Fallback to the default value for a specific option if there's no custom value.
 * If a custom option is a function that returns `undefined` or `null`, the fallback value will be used.
 */
const defaultFallback = <K extends keyof EvaluateRulesOptions>(
  defaultOptions: Readonly<EvaluateRulesOptions>,
  customOptions: Readonly<Partial<EvaluateRulesOptions>> | undefined,
  name: K,
  ...args: EvaluateValueArgs<EvaluateRulesOptions[K]>
) => evaluateValue(customOptions?.[name], ...args) ?? evaluateValue(defaultOptions[name], ...args);

/**
 * Evaluate a rule and update `state`.
 */
const evaluateRule = (
  state: RobotRulesState,
  { directive, argument }: Readonly<ValidRobotRule>,
  restrictive: boolean,
  userBot: string | undefined
) => {
  switch (directive) {
    case RobotDirective.ALL:
      break;

    case RobotDirective.ARCHIVE:
    case RobotDirective.CACHE:
      if (
        (state[RobotDirective.INDEX] &&
          !state[RobotDirective.NO_ARCHIVE] &&
          !state[RobotDirective.NO_CACHE]) ||
        !restrictive
      ) {
        state[RobotDirective.INDEX] = true;
        state[RobotDirective.NONE] = false;
        state[RobotDirective.NO_ARCHIVE] = false;
        state[RobotDirective.NO_CACHE] = false;
        state[RobotDirective.ALL] = isAll(state);
      }
      break;

    case RobotDirective.FOLLOW:
    case RobotDirective.INDEX:
      if (state[directive] || !restrictive) {
        state[directive] = true;
        state[RobotDirective.NONE] = false;
        state[RobotDirective.ALL] = isAll(state);
      }
      break;

    /*
      These non-standard directives have no defined interaction with `RobotDirective.INDEX`, but this
      library assumes that explicitly allowing them expresses intent for the page itself to appear in
      search results.
    */
    case RobotDirective.IMAGE_INDEX:
    case RobotDirective.ODP:
    case RobotDirective.SNIPPET:
    case RobotDirective.TRANSLATE:
      if (
        (!state[RobotDirectiveNegation[directive]] && state[RobotDirective.INDEX]) ||
        !restrictive
      ) {
        state[RobotDirectiveNegation[directive]] = false;
        state[RobotDirective.INDEX] = true;
        state[RobotDirective.NONE] = false;
        if (
          directive === RobotDirective.SNIPPET &&
          !restrictive &&
          state[RobotDirective.MAX_SNIPPET] === MaxSnippet.NONE
        ) {
          state[RobotDirective.MAX_SNIPPET] = MaxSnippet.UNLIMITED;
        }
        state[RobotDirective.ALL] = isAll(state);
      }
      break;

    case RobotDirective.INDEX_IF_EMBEDDED:
      state[directive] = true;
      break;

    case RobotDirective.MAX_IMAGE_PREVIEW:
      if (
        typeof argument === 'string' &&
        MAX_IMAGE_PREVIEW_VALUES.has(argument) && // Supports datum from a manually created `ValidRobotRule`
        (!restrictive ||
          state[directive] === undefined ||
          argument === MaxImagePreview.NONE ||
          (argument === MaxImagePreview.STANDARD && state[directive] === MaxImagePreview.LARGE))
      ) {
        state[directive] = argument;
        state[RobotDirective.ALL] = isAll(state);
      }
      break;

    case RobotDirective.MAX_SNIPPET:
    case RobotDirective.MAX_VIDEO_PREVIEW:
      // Since `MaxSnippet` and `MaxVideoPreview` have matching values, `MaxSnippet` is used for both
      if (
        typeof argument === 'number' &&
        Number.isSafeInteger(argument) && // Supports datum from a manually created `ValidRobotRule`
        argument >= MaxSnippet.UNLIMITED && // Supports datum from a manually created `ValidRobotRule`
        (!restrictive ||
          (argument !== MaxSnippet.UNLIMITED &&
            (state[directive] === MaxSnippet.UNLIMITED || argument < state[directive])))
      ) {
        state[directive] = argument;
        if (directive === RobotDirective.MAX_SNIPPET && userBot === KnownBotName.GOOGLE_BOT) {
          if (argument === MaxSnippet.NONE) {
            state[RobotDirective.NO_SNIPPET] = true;
          } else if (!restrictive) {
            state[RobotDirective.NO_SNIPPET] = false;
          }
        }
        state[RobotDirective.ALL] = isAll(state);
      }
      break;

    case RobotDirective.NONE:
      state[RobotDirective.ALL] = false;
      state[RobotDirective.FOLLOW] = false;
      state[RobotDirective.INDEX] = false;
      state[RobotDirective.NONE] = true;
      state[RobotDirective.NO_ARCHIVE] = true;
      state[RobotDirective.NO_CACHE] = true;
      state[RobotDirective.NO_IMAGE_INDEX] = true;
      state[RobotDirective.NO_ODP] = true;
      state[RobotDirective.NO_SNIPPET] = true;
      state[RobotDirective.NO_TRANSLATE] = true;
      break;

    case RobotDirective.NO_ARCHIVE:
    case RobotDirective.NO_CACHE:
      state[RobotDirective.NO_ARCHIVE] = true;
      state[RobotDirective.NO_CACHE] = true;
      state[RobotDirective.NONE] = isNone(state);
      break;

    case RobotDirective.NO_FOLLOW:
      state[RobotDirective.ALL] = false;
      state[RobotDirective.FOLLOW] = false;
      state[RobotDirective.NONE] = isNone(state);
      break;

    case RobotDirective.NO_IMAGE_INDEX:
    case RobotDirective.NO_SNIPPET:
    case RobotDirective.NO_TRANSLATE:
      state[directive] = true;
      state[RobotDirective.ALL] = false;
      if (directive === RobotDirective.NO_SNIPPET && userBot === KnownBotName.GOOGLE_BOT) {
        state[RobotDirective.MAX_SNIPPET] = MaxSnippet.NONE;
      }
      break;

    case RobotDirective.NO_INDEX:
      state[RobotDirective.ALL] = false;
      state[RobotDirective.INDEX] = false;
      state[RobotDirective.NO_ARCHIVE] = true;
      state[RobotDirective.NO_CACHE] = true;
      state[RobotDirective.NO_IMAGE_INDEX] = true;
      state[RobotDirective.NO_ODP] = true;
      state[RobotDirective.NO_SNIPPET] = true;
      state[RobotDirective.NO_TRANSLATE] = true;
      state[RobotDirective.NONE] = isNone(state);
      break;

    case RobotDirective.NO_ODP:
    case RobotDirective.NO_SITELINKS_SEARCH_BOX:
      state[directive] = true;
      break;

    case RobotDirective.UNAVAILABLE_AFTER:
      if (
        typeof argument === 'number' &&
        Number.isFinite(argument) && // Supports datum from a manually created `ValidRobotRule`
        (!restrictive || argument < state[directive])
      ) {
        state[directive] = argument;
      }
      break;
  }
};

/**
 * Match `directives` against the result of evaluating `rules`.
 * @param inverted When `true`, test whether directives do not match; otherwise, test whether they match.
 * @param one When `true`, require at least one directive to satisfy the test; otherwise, require all directives.
 */
const evaluateRules = (
  directives: RobotDirective | Readonly<RobotDirective[]>,
  rules: Readonly<ValidRobotRule[]>,
  defaultOptions: Readonly<EvaluateRulesOptions>,
  customOptions: Readonly<Partial<EvaluateRulesOptions>> | undefined,
  inverted: boolean,
  one: boolean
) => {
  const state: RobotRulesState = {
    [RobotDirective.ALL]: true,
    [RobotDirective.FOLLOW]: true,
    [RobotDirective.INDEX]: true,
    [RobotDirective.INDEX_IF_EMBEDDED]: false,
    [RobotDirective.MAX_IMAGE_PREVIEW]: undefined, // Initially unset to allow LARGE in restrictive mode
    [RobotDirective.MAX_SNIPPET]: MaxSnippet.UNLIMITED,
    [RobotDirective.MAX_VIDEO_PREVIEW]: MaxVideoPreview.UNLIMITED,
    [RobotDirective.NONE]: false,
    [RobotDirective.NO_ARCHIVE]: false,
    [RobotDirective.NO_CACHE]: false,
    [RobotDirective.NO_IMAGE_INDEX]: false,
    [RobotDirective.NO_ODP]: false,
    [RobotDirective.NO_SITELINKS_SEARCH_BOX]: false,
    [RobotDirective.NO_SNIPPET]: false,
    [RobotDirective.NO_TRANSLATE]: false,
    [RobotDirective.UNAVAILABLE_AFTER]: Infinity,
  };
  const currentTime = defaultFallback(defaultOptions, customOptions, 'currentTime');
  const userBot = defaultFallback(defaultOptions, customOptions, 'userBot');
  evaluateRulesForBot(state, rules, undefined, userBot, defaultOptions, customOptions);
  if (userBot !== undefined) {
    evaluateRulesForBot(state, rules, userBot, userBot, defaultOptions, customOptions);
  }
  state[RobotDirective.MAX_IMAGE_PREVIEW] ??= MaxImagePreview.STANDARD; // Default applied after resolving explicit rules
  const expected = !inverted;
  if (typeof directives === 'string') {
    return (
      matchDirective(state, directives, currentTime, defaultOptions, customOptions) === expected
    );
  }
  for (const directive of directives) {
    if (matchDirective(state, directive, currentTime, defaultOptions, customOptions) !== expected) {
      if (!one) {
        return false;
      }
    } else if (one) {
      return true;
    }
  }
  return !one;
};

/**
 * Evaluate `rules` matching `bot` and update `state`.
 * @param bot The bot name used to filter `rules` by their `bot` value; `undefined` selects unprefixed rules.
 * @param userBot The normalized bot name used for evaluation.
 */
const evaluateRulesForBot = (
  state: RobotRulesState,
  rules: Readonly<ValidRobotRule[]>,
  bot: string | undefined,
  userBot: string | undefined,
  defaultOptions: Readonly<EvaluateRulesOptions>,
  customOptions: Readonly<Partial<EvaluateRulesOptions>> | undefined
) => {
  for (const rule of rules) {
    if (rule.bot === bot) {
      evaluateRule(
        state,
        rule,
        defaultFallback(defaultOptions, customOptions, 'restrictive', rule, userBot),
        userBot
      );
    }
  }
};

/**
 * Determine whether _all_ `directives` match the result of evaluating `rules`.
 */
export const is = (
  directives: RobotDirective | Readonly<RobotDirective[]>,
  rules: Readonly<ValidRobotRule[]>,
  defaultOptions: Readonly<EvaluateRulesOptions>,
  customOptions?: Readonly<Partial<EvaluateRulesOptions>>
) => evaluateRules(directives, rules, defaultOptions, customOptions, false, false);

/**
 * Determine whether `state` represents `RobotDirective.ALL`.
 */
const isAll = (state: Readonly<RobotRulesState>) =>
  state[RobotDirective.FOLLOW] &&
  state[RobotDirective.INDEX] &&
  state[RobotDirective.MAX_IMAGE_PREVIEW] !== MaxImagePreview.NONE &&
  state[RobotDirective.MAX_SNIPPET] === MaxSnippet.UNLIMITED &&
  state[RobotDirective.MAX_VIDEO_PREVIEW] === MaxVideoPreview.UNLIMITED &&
  !state[RobotDirective.NO_IMAGE_INDEX] &&
  !state[RobotDirective.NO_SNIPPET] &&
  !state[RobotDirective.NO_TRANSLATE];

/**
 * Determine whether `state` represents `RobotDirective.NONE`.
 */
const isNone = (state: Readonly<RobotRulesState>) =>
  !state[RobotDirective.FOLLOW] && !state[RobotDirective.INDEX];

/**
 * Determine whether _all_ `directives` do _not_ match the result of evaluating `rules`.
 */
export const isNot = (
  directives: RobotDirective | Readonly<RobotDirective[]>,
  rules: Readonly<ValidRobotRule[]>,
  defaultOptions: Readonly<EvaluateRulesOptions>,
  customOptions?: Readonly<Partial<EvaluateRulesOptions>>
) => evaluateRules(directives, rules, defaultOptions, customOptions, true, false);

/**
 * Determine whether `state` matches `directive` at `currentTime`.
 */
const matchDirective = (
  state: Readonly<RobotRulesState>,
  directive: RobotDirective,
  currentTime: number,
  defaultOptions: Readonly<EvaluateRulesOptions>,
  customOptions: Readonly<Partial<EvaluateRulesOptions>> | undefined
) => {
  const available = state[RobotDirective.UNAVAILABLE_AFTER] > currentTime;
  switch (directive) {
    case RobotDirective.ALL:
      return state[directive] && available;

    case RobotDirective.ARCHIVE:
    case RobotDirective.CACHE:
      return (
        state[RobotDirective.INDEX] &&
        !state[RobotDirective.NO_ARCHIVE] &&
        !state[RobotDirective.NO_CACHE] &&
        available
      );

    case RobotDirective.FOLLOW:
    case RobotDirective.NO_SITELINKS_SEARCH_BOX:
      return state[directive];

    case RobotDirective.IMAGE_INDEX:
    case RobotDirective.ODP:
    case RobotDirective.TRANSLATE:
      return !state[RobotDirectiveNegation[directive]] && state[RobotDirective.INDEX] && available;

    case RobotDirective.SNIPPET:
      return (
        !state[RobotDirective.NO_SNIPPET] &&
        state[RobotDirective.MAX_SNIPPET] !== MaxSnippet.NONE &&
        state[RobotDirective.INDEX] &&
        available
      );

    case RobotDirective.INDEX:
      return state[directive] && available;

    case RobotDirective.INDEX_IF_EMBEDDED:
      return (state[directive] && !state[RobotDirective.INDEX]) || state[RobotDirective.INDEX];

    case RobotDirective.MAX_IMAGE_PREVIEW:
      return state[directive] === defaultFallback(defaultOptions, customOptions, 'maxImagePreview');

    case RobotDirective.MAX_SNIPPET:
      return state[directive] === defaultFallback(defaultOptions, customOptions, 'maxSnippet');

    case RobotDirective.MAX_VIDEO_PREVIEW:
      return state[directive] === defaultFallback(defaultOptions, customOptions, 'maxVideoPreview');

    case RobotDirective.NONE:
      return state[directive] || (!state[RobotDirective.FOLLOW] && !available);

    case RobotDirective.NO_ARCHIVE:
    case RobotDirective.NO_CACHE:
      return state[RobotDirective.NO_ARCHIVE] || state[RobotDirective.NO_CACHE] || !available;

    case RobotDirective.NO_FOLLOW:
      return !state[RobotDirective.FOLLOW];

    case RobotDirective.NO_IMAGE_INDEX:
    case RobotDirective.NO_ODP:
    case RobotDirective.NO_SNIPPET:
    case RobotDirective.NO_TRANSLATE:
      return state[directive] || !state[RobotDirective.INDEX] || !available;

    case RobotDirective.NO_INDEX:
      return !state[RobotDirective.INDEX] || !available;

    case RobotDirective.UNAVAILABLE_AFTER:
      return state[directive] !== Infinity && !available;

    default:
      return false;
  }
};

/**
 * Determine whether at least one directive within `directives` matches the result of evaluating `rules`.
 */
export const oneIs = (
  directives: Readonly<RobotDirective[]>,
  rules: Readonly<ValidRobotRule[]>,
  defaultOptions: Readonly<EvaluateRulesOptions>,
  customOptions?: Readonly<Partial<EvaluateRulesOptions>>
) => evaluateRules(directives, rules, defaultOptions, customOptions, false, true);

/**
 * Determine whether at least one directive within `directives` does _not_ match the result of evaluating `rules`.
 */
export const oneIsNot = (
  directives: Readonly<RobotDirective[]>,
  rules: Readonly<ValidRobotRule[]>,
  defaultOptions: Readonly<EvaluateRulesOptions>,
  customOptions?: Readonly<Partial<EvaluateRulesOptions>>
) => evaluateRules(directives, rules, defaultOptions, customOptions, true, true);
