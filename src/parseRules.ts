import {
  COLON,
  COMMA,
  KNOWN_DIRECTIVES,
  KNOWN_DIRECTIVES_WITH_ARGUMENT,
  KNOWN_DIRECTIVES_WITHOUT_ARGUMENT,
  MAX_IMAGE_PREVIEW_VALUES,
  RobotDirective,
} from './constants.ts';
import evaluateValue from 'evaluate-value';
import type { SetNonNullable, SetRequired } from 'type-fest';

export {
  KnownBotName,
  MaxImagePreview,
  MaxSnippet,
  MaxVideoPreview,
  RobotDirectiveAffirmation,
  RobotDirectiveNegation,
} from './constants.ts';

export { RobotDirective };

type Delimiter = typeof COLON | typeof COMMA;

export interface ParseRulesOptions {
  /**
   * The only permitted bot name, compared case-insensitively. Mismatches within the rules string will produce parse errors.
   * When empty or `undefined`, any bot prefix is permitted. Whitespace is preserved.
   */
  allowedBot?: string;
  /**
   * The maximum number of characters allowed in the rules string as to prevent excessive parsing resource usage.
   * @default 1024
   */
  maxInputLength?: number;
  /**
   * When `true`, any whitespace trailing a bot prefix or a directive (requiring an argument) within the rules string will be trimmed.
   * Leading whitespace is always trimmed.
   *
   * Example: `"googlebot : …"` and `"unavailable_after : …"` will parse the same as `"googlebot: …"` and `"unavailable_after: …"`.
   * @default false
   */
  trimSpecialTrailingSpace?: boolean | ((token: string) => boolean);
}

type ClassOptionsInput = Omit<ParseRulesOptions, 'maxInputLength'>;
type ClassOptions = SetRequired<ClassOptionsInput, 'trimSpecialTrailingSpace'>;

enum Phase {
  ARGUMENT,
  DIRECTIVE,
}

export type RobotRule = RobotRuleBase &
  ({ [RobotRuleKey.ERROR]: undefined } | { [RobotRuleKey.ERROR]: RobotRuleError });

interface RobotRuleBase {
  /**
   * The resolved argument for a known directive.
   * - A date string is converted to a number; `undefined` if `NaN`.
   * - A numeric string is converted to a number; `undefined` if less than -1, not a safe integer or not in plain notation.
   * - A regular string is trimmed and lowercased; `undefined` if invalid.
   * - An argument for an unknown directive is `undefined`.
   */
  [RobotRuleKey.ARGUMENT]: number | string | undefined;
  /**
   * The exclusive character index in which {@link RobotRule.argumentRaw | `argumentRaw`} ends.
   */
  [RobotRuleKey.ARGUMENT_INDEX_END]: number | undefined;
  /**
   * The inclusive character index in which {@link RobotRule.argumentRaw | `argumentRaw`} starts.
   */
  [RobotRuleKey.ARGUMENT_INDEX_START]: number | undefined;
  /**
   * The original unresolved argument.
   */
  [RobotRuleKey.ARGUMENT_RAW]: string | undefined;
  /**
   * The normalized bot name.
   *
   * Note: It is not checked for validity.
   *
   * Note: it's possible for this to be an unknown directive if it was given an argument (`"unknown_directive: some value"`).
   */
  [RobotRuleKey.BOT]: string | undefined;
  /**
   * The exclusive character index in which {@link RobotRule.botRaw | `botRaw`} ends.
   */
  [RobotRuleKey.BOT_INDEX_END]: number | undefined;
  /**
   * The inclusive character index in which {@link RobotRule.botRaw | `botRaw`} starts.
   */
  [RobotRuleKey.BOT_INDEX_START]: number | undefined;
  /**
   * The original unnormalized bot name.
   *
   * Note: it's possible for this to be an unknown directive if it was given an argument (`"unknown_directive: some value"`).
   */
  [RobotRuleKey.BOT_RAW]: string | undefined;
  /**
   * The resolved known directive.
   */
  [RobotRuleKey.DIRECTIVE]: RobotDirective | undefined;
  /**
   * The exclusive character index in which {@link RobotRule.directiveRaw | `directiveRaw`} ends.
   */
  [RobotRuleKey.DIRECTIVE_INDEX_END]: number | undefined;
  /**
   * The inclusive character index in which {@link RobotRule.directiveRaw | `directiveRaw`} starts.
   */
  [RobotRuleKey.DIRECTIVE_INDEX_START]: number | undefined;
  /**
   * The original unresolved directive.
   *
   * Note: it's possible for an unknown directive with an argument (`"unknown_directive: some value"`) to be stored
   * in {@link RobotRule.bot | `bot`}/{@link RobotRule.botRaw | `botRaw`} instead of here.
   */
  [RobotRuleKey.DIRECTIVE_RAW]: string | undefined;
}

export type RobotRuleError =
  | InvalidDirectiveArgumentError
  | MissingDirectiveError
  | MissingDirectiveArgumentError
  | RangeError
  | UnexpectedBotError
  | UnexpectedDirectiveArgumentError
  | UnexpectedTokenError
  | UnknownDirectiveError;

enum RobotRuleKey {
  ARGUMENT = 'argument',
  ARGUMENT_INDEX_END = 'argumentIndexEnd',
  ARGUMENT_INDEX_START = 'argumentIndexStart',
  ARGUMENT_RAW = 'argumentRaw',
  BOT = 'bot',
  BOT_INDEX_END = 'botIndexEnd',
  BOT_INDEX_START = 'botIndexStart',
  BOT_RAW = 'botRaw',
  DIRECTIVE = 'directive',
  DIRECTIVE_INDEX_END = 'directiveIndexEnd',
  DIRECTIVE_INDEX_START = 'directiveIndexStart',
  DIRECTIVE_RAW = 'directiveRaw',
  ERROR = 'error',
}

/** A span of text followed by a possible delimiter. */
interface Segment {
  /** The character following the segment, or `undefined` at the end of input. */
  delimiter: Delimiter | undefined;
  /**
   * The exclusive index where the segment ends within the input, including trailing
   * whitespace and excluding any delimiter.
   */
  indexEnd: number;
  /**
   * The inclusive index where the segment starts within the input, including leading
   * whitespace.
   */
  indexStart: number;
}

/** Matches a numeric directive argument. */
const NUMERIC_ARGUMENT = /^-?\d+$/;

class ErrorWithIndex extends Error {
  #index: number;

  constructor(message: string, index: number) {
    super(message);
    this.#index = index;
  }

  /**
   * The character index in which the error occurred.
   */
  get index() {
    return this.#index;
  }
}

/**
 * An error produced when an argument (for a directive requiring one) was found but not valid.
 */
export class InvalidDirectiveArgumentError extends Error {
  constructor(directive: RobotDirective, argumentRaw: string) {
    super(`"${directive}" directive was provided an invalid argument of "${argumentRaw}"`);
    this.name = 'InvalidDirectiveArgumentError';
  }
}

/**
 * An error produced when a directive was expected but not found.
 */
export class MissingDirectiveError extends ErrorWithIndex {
  constructor(index: number) {
    super(`Missing directive at index ${index}`, index);
    this.name = 'MissingDirectiveError';
  }
}

/**
 * An error produced when an argument (for a directive requiring one) was not found.
 */
export class MissingDirectiveArgumentError extends Error {
  constructor(directive: RobotDirective) {
    super(`"${directive}" directive is missing its required argument`);
    this.name = 'MissingDirectiveArgumentError';
  }
}

/**
 * An error produced when a bot name does not match the allowed one.
 */
export class UnexpectedBotError extends ErrorWithIndex {
  #allowedBot: string;
  #bot: string;

  constructor(bot: string, allowedBot: string, index: number) {
    super(`Unexpected bot name "${bot}" at index ${index}; expected "${allowedBot}"`, index);
    this.name = 'UnexpectedBotError';
    this.#allowedBot = allowedBot;
    this.#bot = bot;
  }

  /**
   * The normalized allowed bot name.
   */
  get allowedBot() {
    return this.#allowedBot;
  }

  /**
   * The unnormalized bot name that caused the error.
   */
  get bot() {
    return this.#bot;
  }
}

/**
 * An error produced when an argument was provided to a known directive that does not accept one.
 */
export class UnexpectedDirectiveArgumentError extends Error {
  constructor(directive: RobotDirective) {
    super(`"${directive}" directive does not accept an argument, but was provided one`);
    this.name = 'UnexpectedDirectiveArgumentError';
  }
}

/**
 * An error produced when encountering a syntax error.
 */
export class UnexpectedTokenError extends ErrorWithIndex {
  #token: string;

  constructor(token: string, index: number) {
    super(`Unexpected "${token}" at index ${index}`, index);
    this.name = 'UnexpectedTokenError';
    this.#token = token;
  }

  get token() {
    return this.#token;
  }
}

/**
 * An error produced when an unknown directive was listed.
 * This excludes an unknown directive provided with an argument because such is treated as a bot prefix.
 */
export class UnknownDirectiveError extends Error {
  constructor(directiveRaw: string) {
    super(`"${directiveRaw}" is not a known directive`);
    this.name = 'UnknownDirectiveError';
  }
}

/**
 * Create a new rule with optional properties populated with `undefined`.
 */
const createRule = ({
  argument,
  argumentIndexEnd,
  argumentIndexStart,
  argumentRaw,
  bot,
  botIndexEnd,
  botIndexStart,
  botRaw,
  directive,
  directiveIndexEnd,
  directiveIndexStart,
  directiveRaw,
  error,
}: Partial<RobotRule>): RobotRule => ({
  argument,
  argumentIndexEnd,
  argumentIndexStart,
  argumentRaw,
  bot,
  botIndexEnd,
  botIndexStart,
  botRaw,
  directive,
  directiveIndexEnd,
  directiveIndexStart,
  directiveRaw,
  error,
});

/**
 * Create a new rule by parsing a directive's raw argument, recording an error
 * if necessary.
 */
const createRuleWithArgument = ({
  argumentIndexEnd,
  argumentIndexStart,
  argumentRaw,
  bot,
  botIndexEnd,
  botIndexStart,
  botRaw,
  directive,
  directiveIndexEnd,
  directiveIndexStart,
  directiveRaw,
}: SetNonNullable<
  Pick<
    RobotRule,
    | RobotRuleKey.ARGUMENT_INDEX_END
    | RobotRuleKey.ARGUMENT_INDEX_START
    | RobotRuleKey.ARGUMENT_RAW
    | RobotRuleKey.BOT
    | RobotRuleKey.BOT_INDEX_END
    | RobotRuleKey.BOT_INDEX_START
    | RobotRuleKey.BOT_RAW
    | RobotRuleKey.DIRECTIVE
    | RobotRuleKey.DIRECTIVE_INDEX_END
    | RobotRuleKey.DIRECTIVE_INDEX_START
    | RobotRuleKey.DIRECTIVE_RAW
  >,
  | RobotRuleKey.DIRECTIVE
  | RobotRuleKey.DIRECTIVE_INDEX_END
  | RobotRuleKey.DIRECTIVE_INDEX_START
  | RobotRuleKey.DIRECTIVE_RAW
>) => {
  let argument: RobotRule[RobotRuleKey.ARGUMENT];
  if (argumentRaw) {
    switch (directive) {
      case RobotDirective.MAX_IMAGE_PREVIEW: {
        const lowercase = argumentRaw.toLowerCase();
        argument = MAX_IMAGE_PREVIEW_VALUES.has(lowercase) ? lowercase : undefined;
        break;
      }
      case RobotDirective.MAX_SNIPPET:
      case RobotDirective.MAX_VIDEO_PREVIEW: {
        if (NUMERIC_ARGUMENT.test(argumentRaw)) {
          const num = Number(argumentRaw);
          argument = Number.isSafeInteger(num) && num > -2 ? num : undefined;
        }
        break;
      }
      case RobotDirective.UNAVAILABLE_AFTER: {
        const time = Date.parse(argumentRaw);
        argument = !Number.isNaN(time) ? time : undefined;
        break;
      }
    }
  }
  return createRule({
    argument,
    argumentIndexEnd,
    argumentIndexStart,
    argumentRaw,
    bot,
    botIndexEnd,
    botIndexStart,
    botRaw,
    directive,
    directiveIndexEnd,
    directiveIndexStart,
    directiveRaw,
    error:
      argumentRaw === undefined
        ? new MissingDirectiveArgumentError(directive)
        : argument === undefined
          ? new InvalidDirectiveArgumentError(directive, argumentRaw)
          : undefined,
  });
};

/**
 * Create a new rule by parsing a raw directive without an argument, recording
 * an error if necessary.
 */
const createRuleWithoutArgument = ({
  bot,
  botIndexEnd,
  botIndexStart,
  botRaw,
  directiveIndexEnd,
  directiveIndexStart,
  directiveRaw,
}: SetNonNullable<
  Pick<
    RobotRule,
    | RobotRuleKey.BOT
    | RobotRuleKey.BOT_INDEX_END
    | RobotRuleKey.BOT_INDEX_START
    | RobotRuleKey.BOT_RAW
    | RobotRuleKey.DIRECTIVE_INDEX_END
    | RobotRuleKey.DIRECTIVE_INDEX_START
    | RobotRuleKey.DIRECTIVE_RAW
  >,
  RobotRuleKey.DIRECTIVE_INDEX_END | RobotRuleKey.DIRECTIVE_INDEX_START | RobotRuleKey.DIRECTIVE_RAW
>) => {
  const lowercase = directiveRaw.toLowerCase();
  const isKnown = KNOWN_DIRECTIVES_WITHOUT_ARGUMENT.has(lowercase);
  return createRule({
    bot,
    botIndexEnd,
    botIndexStart,
    botRaw,
    directive: isKnown ? lowercase : undefined,
    directiveIndexEnd,
    directiveIndexStart,
    directiveRaw,
    error: isKnown ? undefined : new UnknownDirectiveError(directiveRaw),
  });
};

/**
 * Find the next segment's boundaries and delimiter.
 */
const scanSegment = (input: string, indexStart = 0): Segment => {
  for (let indexEnd = indexStart; indexEnd < input.length; indexEnd++) {
    const char = input[indexEnd];
    if (char === COLON || char === COMMA) {
      return {
        delimiter: char,
        indexEnd,
        indexStart,
      };
    }
  }
  return {
    delimiter: undefined,
    indexEnd: input.length,
    indexStart,
  };
};

class ParseRules {
  readonly input: string;
  readonly options: Readonly<ClassOptions>;
  readonly result: RobotRule[] = [];

  /** The bot prefix currently retained, if any, as {@link segment} advances. */
  currentBot: Pick<
    RobotRule,
    | RobotRuleKey.BOT
    | RobotRuleKey.BOT_INDEX_END
    | RobotRuleKey.BOT_INDEX_START
    | RobotRuleKey.BOT_RAW
  > = {
    bot: undefined,
    botIndexEnd: undefined,
    botIndexStart: undefined,
    botRaw: undefined,
  };

  /** Whether a directive rule was added for {@link currentBot} (defined or not). */
  currentBotHasDirectiveRule = false;

  /** The delimiter preceding {@link segment}, if any. */
  previousSegmentDelimiter: Delimiter | undefined;

  /** The current span of characters within {@link input}. */
  segment: Segment;

  /** Whether {@link segment} has passed through a parsing phase. */
  segmentHandled = false;

  /** The current parsing phase and its associated data. */
  state:
    | {
        /**
         * The inclusive index where the argument starts within {@link input}, excluding
         * leading whitespace; `undefined` until the first non-whitespace character has
         * been located.
         */
        indexStart: number | undefined;
        phase: Phase.ARGUMENT;
        /** The directive whose argument is being parsed. */
        token: SetNonNullable<
          Pick<
            RobotRule,
            | RobotRuleKey.DIRECTIVE
            | RobotRuleKey.DIRECTIVE_INDEX_END
            | RobotRuleKey.DIRECTIVE_INDEX_START
            | RobotRuleKey.DIRECTIVE_RAW
          >
        >;
      }
    | {
        phase: Phase.DIRECTIVE;
      } = {
    phase: Phase.DIRECTIVE,
  };

  constructor(
    input: string,
    { allowedBot, trimSpecialTrailingSpace = false }: Readonly<ClassOptionsInput>
  ) {
    this.input = input;
    this.options = {
      allowedBot: allowedBot?.toLowerCase() || undefined,
      trimSpecialTrailingSpace,
    };
    this.segment = scanSegment(input);
    // Also runs on final empty span so trailing delimiters can expose errors
    while (true) {
      this.segmentHandled = false;
      this.maybeParseArgument();
      this.maybeParseDirective();
      if (this.segment.delimiter === undefined) {
        break;
      }
      this.previousSegmentDelimiter = this.segment.delimiter;
      this.segment = scanSegment(input, this.segment.indexEnd + 1);
    }
  }

  /**
   * Add a rule containing {@link MissingDirectiveError}, then update state accordingly.
   */
  addMissingDirectiveRule(index: number) {
    this.result.push(
      createRule({
        ...this.currentBot,
        error: new MissingDirectiveError(index),
      })
    );
    this.currentBotHasDirectiveRule = true;
  }

  /**
   * Determine whether the segment's delimiter is a comma within a date argument,
   * because a date prefix (such as "January 1") may parse successfully without a year.
   */
  isDateArgumentComma() {
    if (
      this.state.phase !== Phase.ARGUMENT ||
      this.segment.delimiter !== COMMA ||
      this.state.token.directive !== RobotDirective.UNAVAILABLE_AFTER ||
      this.state.indexStart === undefined // No argument has started
    ) {
      return false; // Not a comma within a date argument
    }

    const nextCommaIndex = this.input.indexOf(COMMA, this.segment.indexEnd + 1);
    const argumentIndexEnd = nextCommaIndex === -1 ? this.input.length : nextCommaIndex;
    const nextRule = this.input.slice(this.segment.indexEnd + 1, argumentIndexEnd);

    if (
      !nextRule.trim() || // Empty segment
      nextRule.split(COLON, 2).some(token => KNOWN_DIRECTIVES.has(token.trim().toLowerCase())) // Directive follows, possibly after a bot prefix
    ) {
      return false; // Comma ends the rule
    }

    return !Number.isNaN(
      Date.parse(this.input.slice(this.state.indexStart, argumentIndexEnd).trimEnd())
    );
  }

  /**
   * Parse an argument when in the argument parsing phase, then update state
   * accordingly.
   */
  maybeParseArgument() {
    if (this.segmentHandled || this.state.phase !== Phase.ARGUMENT) {
      return;
    }
    this.segmentHandled = true;

    // If argument start has not been located
    if (this.state.indexStart === undefined) {
      const leadingTrimmed = this.input
        .slice(this.segment.indexStart, this.segment.indexEnd)
        .trimStart();
      if (leadingTrimmed) {
        // Argument starts at segment's first non-whitespace character
        this.state.indexStart = this.segment.indexEnd - leadingTrimmed.length;
      } else if (this.segment.delimiter === COLON) {
        // Argument starts at the colon
        this.state.indexStart = this.segment.indexEnd;
      }
    }

    // If argument scan not yet complete
    if (this.segment.delimiter === COLON || this.isDateArgumentComma()) {
      return;
    }

    const argumentRaw =
      this.state.indexStart === undefined
        ? undefined
        : this.input.slice(this.state.indexStart, this.segment.indexEnd).trimEnd();

    const rule = {
      ...this.currentBot,
      ...this.state.token,
      argumentIndexEnd: argumentRaw ? this.state.indexStart! + argumentRaw.length : undefined,
      argumentIndexStart: this.state.indexStart,
      argumentRaw,
    };

    this.result.push(
      KNOWN_DIRECTIVES_WITH_ARGUMENT.has(this.state.token.directive)
        ? createRuleWithArgument(rule)
        : // Directive does not accept an argument
          createRule({
            ...rule,
            error: new UnexpectedDirectiveArgumentError(this.state.token.directive),
          })
    );

    this.currentBotHasDirectiveRule = true;
    this.state = { phase: Phase.DIRECTIVE }; // Switch to directive phase for next segment
  }

  /**
   * Parse a directive or bot prefix when in the directive parsing phase, then
   * update state accordingly.
   */
  maybeParseDirective() {
    if (this.segmentHandled || this.state.phase !== Phase.DIRECTIVE) {
      return;
    }
    this.segmentHandled = true;

    const leadingTrimmed = this.input
      .slice(this.segment.indexStart, this.segment.indexEnd)
      .trimStart();

    const trimmed = leadingTrimmed.trimEnd();

    // If empty segment (excluding whitespace)
    if (!trimmed) {
      // If empty segment is followed by a colon
      if (this.segment.delimiter === COLON) {
        // If empty segment is preceded by a comma
        if (this.previousSegmentDelimiter === COMMA) {
          this.addMissingDirectiveRule(this.segment.indexEnd);
        }
        this.result.push(
          createRule({
            ...this.currentBot,
            error: new UnexpectedTokenError(COLON, this.segment.indexEnd),
          })
        );
      } else {
        this.addMissingDirectiveRule(this.segment.indexEnd);
      }
      return; // Nothing left to parse
    }

    const raw =
      evaluateValue(this.options.trimSpecialTrailingSpace, leadingTrimmed) || // All whitespace is insignificant
      this.segment.delimiter !== COLON || // Trailing whitespace is insignificant when no colon follows
      KNOWN_DIRECTIVES_WITHOUT_ARGUMENT.has(trimmed.toLowerCase()) // All whitespace is insignificant because there's no argument expected
        ? trimmed
        : leadingTrimmed;

    const normalized = raw.toLowerCase();
    const indexStart = this.segment.indexEnd - leadingTrimmed.length;
    const indexEnd = indexStart + raw.length;

    // If unknown name is followed by a colon
    if (this.segment.delimiter === COLON && !KNOWN_DIRECTIVES.has(normalized)) {
      // If current bot is defined but has no directive rule
      if (this.currentBot.bot && !this.currentBotHasDirectiveRule) {
        this.addMissingDirectiveRule(indexStart);
      }
      // Replace current bot
      this.currentBot = {
        bot: normalized,
        botIndexEnd: indexEnd,
        botIndexStart: indexStart,
        botRaw: raw,
      };
      this.currentBotHasDirectiveRule = false;
      if (this.options.allowedBot !== undefined && this.options.allowedBot !== normalized) {
        this.result.push(
          createRule({
            ...this.currentBot,
            error: new UnexpectedBotError(raw, this.options.allowedBot, indexStart),
          })
        );
      }
      return; // Bot has been parsed; onto next segment
    }

    const rule = {
      directiveIndexEnd: indexEnd,
      directiveIndexStart: indexStart,
      directiveRaw: raw,
    };

    // If known directive is followed by a colon
    if (this.segment.delimiter === COLON && KNOWN_DIRECTIVES.has(normalized)) {
      // Switch to argument phase for next segment
      this.state = {
        indexStart: undefined, // Set when argument content is located, likely in next segment
        phase: Phase.ARGUMENT,
        token: { ...rule, directive: normalized },
      };
    } else if (KNOWN_DIRECTIVES_WITH_ARGUMENT.has(normalized)) {
      // No following colon for a directive that requires an argument
      this.result.push(
        createRuleWithArgument({
          ...this.currentBot,
          ...rule,
          argumentIndexEnd: undefined,
          argumentIndexStart: undefined,
          argumentRaw: undefined,
          directive: normalized,
        })
      );
      this.currentBotHasDirectiveRule = true;
    } else {
      // Directive accepts no argument or is unknown
      this.result.push(createRuleWithoutArgument({ ...this.currentBot, ...rule }));
      this.currentBotHasDirectiveRule = true;
    }
  }
}

/**
 * Parse a string of rules containing directives, arguments and/or bot prefixes.
 *
 * Note: an unknown directive with an argument (`"unknown_directive: some value"`) will be stored
 * in {@link RobotRule.bot | `bot`}/{@link RobotRule.botRaw | `botRaw`} instead of {@link RobotRule.directiveRaw | `directiveRaw`}.
 *
 * @example
 * parseRules('nofollow,noindex');
 * //-> [{ directive: RobotDirective.NO_FOLLOW, … }, { directive: RobotDirective.NO_INDEX, … }]
 *
 * parseRules('googlebot: nofollow,noindex');
 * //-> [{ bot: 'googlebot', directive: RobotDirective.NO_FOLLOW, … }, { bot: 'googlebot', directive: RobotDirective.NO_INDEX, … }]
 *
 * parseRules('unknown_directive: some value');
 * //-> [{ bot: 'unknown_directive', directiveRaw: 'some value', … }]
 */
export default (
  rules: string,
  { maxInputLength = 1024, ...classOptions }: Readonly<ParseRulesOptions> = {}
) =>
  rules.length > maxInputLength
    ? [createRule({ error: new RangeError(`Rules exceed maximum ${maxInputLength} characters`) })]
    : !rules.trim()
      ? []
      : new ParseRules(rules, classOptions).result;
