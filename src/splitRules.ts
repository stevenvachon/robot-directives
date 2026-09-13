import {
  COLON,
  COMMA,
  KNOWN_DIRECTIVES,
  KNOWN_DIRECTIVES_WITH_ARGUMENT,
  KNOWN_DIRECTIVES_WITHOUT_ARGUMENT,
  MAX_IMAGE_PREVIEW_VALUES,
  RobotDirective,
} from './constants.ts';
import type { SetNonNullable } from 'type-fest';

export { MaxImagePreview, RobotDirectiveAffirmation, RobotDirectiveNegation } from './constants.ts';

export { RobotDirective };

/** Matches a numeric directive argument. */
const NUMERIC_ARGUMENT = /^-?\d+$/;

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

export interface RobotRule {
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
  [RobotRuleKey.ERROR]:
    | InvalidDirectiveArgumentError
    | MissingDirectiveError
    | MissingDirectiveArgumentError
    | UnexpectedDirectiveArgumentError
    | UnexpectedTokenError
    | UnknownDirectiveError
    | undefined;
}

class ErrorWithIndex extends Error {
  #index: number;

  constructor(message: string, index: number) {
    super(message);
    this.#index = index;
  }

  get index() {
    return this.#index;
  }
}

/**
 * An error produced when an argument (for a directive known to accept one) was found but not valid.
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
 * An error produced when an argument (for a directive known to accept one) was expected but not found.
 */
export class MissingDirectiveArgumentError extends Error {
  constructor(directive: RobotDirective) {
    super(`"${directive}" directive is missing its required argument`);
    this.name = 'MissingDirectiveArgumentError';
  }
}

/**
 * An error produced when an argument was provided to a known directive that does not accept one.
 */
export class UnexpectedDirectiveArgumentError extends Error {
  constructor(directive: RobotDirective) {
    super(`"${directive}" directive does not accept an argument, but was given one`);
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
 * Create a new rule by parsing a directive's raw argument.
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
 * Create a new rule by parsing a raw directive that does not accept an argument.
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

class SplitRules {
  readonly input: string;
  readonly result: RobotRule[] = [];
  readonly trimSpecialTrailingSpace: boolean;

  /** The current normalized bot prefix. */
  bot: RobotRule[RobotRuleKey.BOT];

  /** The exclusive index where {@link botRaw} ends within {@link input}. */
  botIndexEnd: RobotRule[RobotRuleKey.BOT_INDEX_END];

  /** The inclusive index where {@link botRaw} starts within {@link input}. */
  botIndexStart: RobotRule[RobotRuleKey.BOT_INDEX_START];

  /** The current unnormalized bot prefix. */
  botRaw: RobotRule[RobotRuleKey.BOT_RAW];

  /** The current character within {@link input}. */
  char = '';

  /** The inclusive index of {@link char} within {@link input}. */
  charIndex = 0;

  /** The current resolved (normalized) known directive. */
  directive: RobotRule[RobotRuleKey.DIRECTIVE];

  /** The exclusive index where {@link directiveRaw} ends within {@link input}. */
  directiveIndexEnd: RobotRule[RobotRuleKey.DIRECTIVE_INDEX_END];

  /** The inclusive index where {@link directiveRaw} starts within {@link input}. */
  directiveIndexStart: RobotRule[RobotRuleKey.DIRECTIVE_INDEX_START];

  /** The current unnormalized directive. */
  directiveRaw: RobotRule[RobotRuleKey.DIRECTIVE_RAW];

  /** Whether a directive rule was added within the current {@link bot} scope (defined or not). */
  hasAddedDirectiveRulePerBot = false;

  /** Whether a directive rule was added while processing the current {@link char}. */
  hasAddedDirectiveRulePerChar = false;

  /** Whether {@link charIndex} is for the last character. */
  isLastChar = false;

  /** The current segment of characters within {@link input}, excluding leading whitespace. */
  segment: string | undefined;

  /** The inclusive index where {@link segment} starts within {@link input}. */
  segmentIndexStart: number | undefined;

  /**
   * Add a rule containing {@link MissingDirectiveError} then update state accordingly.
   */
  addMissingDirectiveRule(index = this.segmentIndexStart ?? this.charIndex) {
    this.result.push(
      createRule({
        bot: this.bot,
        botIndexEnd: this.botIndexEnd,
        botIndexStart: this.botIndexStart,
        botRaw: this.botRaw,
        error: new MissingDirectiveError(index),
      })
    );
    this.resetSegmentState();
    this.setAddedDirectiveState();
  }

  /**
   * Add a rule containing {@link UnexpectedTokenError} then update state accordingly.
   */
  addUnexpectedTokenRule() {
    this.result.push(
      createRule({
        bot: this.bot,
        botIndexEnd: this.botIndexEnd,
        botIndexStart: this.botIndexStart,
        botRaw: this.botRaw,
        error: new UnexpectedTokenError(this.char, this.charIndex),
      })
    );
    this.resetSegmentState();
  }

  /**
   * Determine whether {@link char} is a comma within a date argument (for {@link RobotDirective.UNAVAILABLE_AFTER}) because
   * a date prefix may parse successfully without a year, so inspect text after the comma to determine whether the date continues.
   */
  isDateArgumentComma() {
    if (
      this.char !== COMMA ||
      this.directive !== RobotDirective.UNAVAILABLE_AFTER ||
      this.segmentIndexStart === undefined // No argument started; comma terminates a bare directive or immediately follows its colon
    ) {
      return false;
    }
    const nextCommaIndex = this.input.indexOf(COMMA, this.charIndex + 1); // +1 for after comma
    const argumentIndexEnd = nextCommaIndex === -1 ? this.input.length : nextCommaIndex;
    if (!this.input.slice(this.charIndex + 1, argumentIndexEnd).trim()) {
      return false; // Empty segments remain rule boundaries even if Date.parse accepts their commas
    }
    return !Number.isNaN(
      Date.parse(
        // Include the current comma and following segment, up to the next comma or end of input
        this.input.slice(this.segmentIndexStart, argumentIndexEnd).trim()
      )
    );
  }

  /**
   * Add a directive rule at a rule boundary, then update state accordingly.
   */
  maybeAddDirectiveRule() {
    // If no rule boundary has been reached
    if (!this.isLastChar && (this.char !== COMMA || this.isDateArgumentComma())) {
      return;
    }
    const trimmedSegment = this.segment?.trimEnd();
    if (this.directive) {
      if (KNOWN_DIRECTIVES_WITH_ARGUMENT.has(this.directive)) {
        const argumentRaw = trimmedSegment || undefined;
        const argumentIndexStart = argumentRaw ? this.segmentIndexStart : undefined;
        const argumentIndexEnd = argumentRaw
          ? argumentIndexStart! + trimmedSegment!.length
          : undefined;
        this.result.push(
          createRuleWithArgument({
            argumentIndexEnd,
            argumentIndexStart,
            argumentRaw,
            bot: this.bot,
            botIndexEnd: this.botIndexEnd,
            botIndexStart: this.botIndexStart,
            botRaw: this.botRaw,
            directive: this.directive,
            directiveIndexEnd: this.directiveIndexEnd!,
            directiveIndexStart: this.directiveIndexStart!,
            directiveRaw: this.directiveRaw!,
          })
        );
        this.resetDirectiveState();
        this.resetSegmentState();
        this.setAddedDirectiveState();
      }
    } else if (trimmedSegment) {
      const directiveIndexStart = this.segmentIndexStart!;
      const directiveIndexEnd = directiveIndexStart + trimmedSegment.length;
      this.result.push(
        createRuleWithoutArgument({
          bot: this.bot,
          botIndexEnd: this.botIndexEnd,
          botIndexStart: this.botIndexStart,
          botRaw: this.botRaw,
          directiveIndexEnd,
          directiveIndexStart,
          directiveRaw: trimmedSegment,
        })
      );
      this.resetSegmentState();
      this.setAddedDirectiveState();
    }
  }

  /**
   * Add rules containing {@link MissingDirectiveError} at rule boundaries, then update state accordingly.
   */
  maybeAddMissingDirectiveRule() {
    // If the current directive position remains open
    if (!this.isLastChar && this.char !== COMMA) {
      return;
    }
    // If a comma or end of input exposes an empty directive
    if (!this.directive && !this.hasAddedDirectiveRulePerChar) {
      this.addMissingDirectiveRule(
        this.isLastChar && this.char !== COMMA
          ? this.charIndex + 1 // +1 to be after the trailing colon or whitespace
          : undefined
      );
    }
    // If a final comma creates an empty trailing directive
    if (this.isLastChar && this.char === COMMA) {
      this.addMissingDirectiveRule(this.charIndex + 1); // +1 to be after the trailing comma
    }
  }

  /**
   * Add a rule containing {@link UnexpectedDirectiveArgumentError} when a no-argument directive is parsed with an argument, then update state accordingly.
   */
  maybeAddUnexpectedDirectiveArgumentRule() {
    // If an unexpected argument cannot be confirmed
    if (
      (!this.isLastChar && this.char !== COMMA) || // Argument might be incomplete
      !this.directive || // No directive is pending
      !KNOWN_DIRECTIVES_WITHOUT_ARGUMENT.has(this.directive) // Directive accepts arguments
    ) {
      return;
    }
    const argumentRaw = this.segment?.trimEnd() || undefined;
    const argumentIndexStart = argumentRaw ? this.segmentIndexStart : undefined;
    const argumentIndexEnd = argumentRaw ? argumentIndexStart! + argumentRaw.length : undefined;
    this.result.push(
      createRule({
        argumentIndexEnd,
        argumentIndexStart,
        argumentRaw,
        bot: this.bot,
        botIndexEnd: this.botIndexEnd,
        botIndexStart: this.botIndexStart,
        botRaw: this.botRaw,
        directive: this.directive,
        directiveIndexEnd: this.directiveIndexEnd,
        directiveIndexStart: this.directiveIndexStart,
        directiveRaw: this.directiveRaw,
        error: new UnexpectedDirectiveArgumentError(this.directive),
      })
    );
    this.resetDirectiveState();
    this.resetSegmentState();
    this.setAddedDirectiveState();
  }

  /**
   * Set state to a bot or directive if {@link segment} is determined to be such.
   */
  maybeSetBotOrDirectiveState() {
    if (this.directive) {
      return; // State is already set to directive
    }
    if (!this.isLastChar && this.char !== COLON && this.char !== COMMA) {
      return; // Current character cannot terminate a bot or directive segment
    }
    const trimmed = this.segment?.trimEnd();
    if (!trimmed) {
      if (this.char !== COLON) {
        return; // Empty segment is handled as a missing directive later
      }
      const previousNonWhitespaceCharIsComma =
        this.input.slice(0, this.charIndex).trimEnd().at(-1) === COMMA;
      if (previousNonWhitespaceCharIsComma) {
        this.addMissingDirectiveRule(); // Comma started an empty directive that the colon terminates
      }
      this.addUnexpectedTokenRule(); // Colon has nothing to terminate
      if (this.isLastChar && previousNonWhitespaceCharIsComma) {
        this.addMissingDirectiveRule(this.charIndex + 1); // Colon started an empty trailing directive
      }
      return; // Empty segment has no bot or directive state to set
    }
    /* v8 ignore next -- it's only for TypeScript */
    if (!this.segment || this.segmentIndexStart === undefined) {
      return;
    }
    const raw =
      this.trimSpecialTrailingSpace ||
      this.char !== COLON ||
      KNOWN_DIRECTIVES_WITHOUT_ARGUMENT.has(trimmed.toLowerCase())
        ? trimmed
        : this.segment;
    const normalized = raw.toLowerCase();
    if (this.char !== COLON && !KNOWN_DIRECTIVES_WITH_ARGUMENT.has(normalized)) {
      return; // Rule boundary did not expose a bare directive that requires an argument
    }
    const indexStart = this.segmentIndexStart;
    const indexEnd = indexStart + raw.length;
    if (KNOWN_DIRECTIVES.has(normalized)) {
      this.directive = normalized;
      this.directiveIndexEnd = indexEnd;
      this.directiveIndexStart = indexStart;
      this.directiveRaw = raw;
    } else {
      // If a new bot exposes an unfinished previous bot scope
      if (this.bot && !this.hasAddedDirectiveRulePerBot) {
        this.addMissingDirectiveRule();
      }
      this.bot = normalized;
      this.botIndexEnd = indexEnd;
      this.botIndexStart = indexStart;
      this.botRaw = raw;
      this.resetAddedDirectiveState();
    }
    this.resetSegmentState();
  }

  /**
   * Set state variables related to {@link segment} while it remains incomplete.
   */
  maybeSetSegmentState() {
    if (
      (this.char === COMMA && !this.isDateArgumentComma()) || // Already complete because commas terminate directives
      (this.char === COLON && !this.directive) || // Already complete because colons not within an argument terminate directives
      (this.segmentIndexStart === undefined && !this.char.trim()) // Leading whitespace does not start a segment
    ) {
      return;
    }
    this.segment = `${this.segment ?? ''}${this.char}`;
    this.segmentIndexStart ??= this.charIndex;
  }

  /**
   * Reset state variables related to {@link bot} and {@link char} so that parsing is ready for the next.
   */
  resetAddedDirectiveState() {
    this.hasAddedDirectiveRulePerBot = this.hasAddedDirectiveRulePerChar = false;
  }

  /**
   * Reset state variables related to {@link directive} so that parsing is ready for the next.
   */
  resetDirectiveState() {
    this.directive =
      this.directiveIndexEnd =
      this.directiveIndexStart =
      this.directiveRaw =
        undefined;
  }

  /**
   * Reset state variables related to {@link segment} so that parsing is ready for the next.
   */
  resetSegmentState() {
    this.segment = this.segmentIndexStart = undefined;
  }

  /**
   * Set state variables related to {@link bot} and {@link char} to indicate that a directive rule has been added.
   */
  setAddedDirectiveState() {
    this.hasAddedDirectiveRulePerBot = this.hasAddedDirectiveRulePerChar = true;
  }

  constructor(input: string, trimSpecialTrailingSpace: boolean) {
    this.input = input;
    this.trimSpecialTrailingSpace = trimSpecialTrailingSpace;
    while (this.charIndex < this.input.length) {
      this.char = this.input[this.charIndex];
      this.hasAddedDirectiveRulePerChar = false;
      this.isLastChar = this.charIndex === this.input.length - 1;
      this.maybeSetSegmentState();
      this.maybeSetBotOrDirectiveState();
      this.maybeAddDirectiveRule();
      this.maybeAddUnexpectedDirectiveArgumentRule();
      this.maybeAddMissingDirectiveRule();
      this.charIndex++;
    }
  }
}

/**
 * Split rules containing directives, arguments and/or bot prefixes.
 *
 * Note: an unknown directive with an argument (`"unknown_directive: some value"`) will be stored
 * in {@link RobotRule.bot | `bot`}/{@link RobotRule.botRaw | `botRaw`} instead of {@link RobotRule.directiveRaw | `directiveRaw`}.
 *
 * @param trimSpecialTrailingSpace When `true`, any whitespace trailing a bot prefix or a directive (accepting an argument) will be trimmed.
 * Example: `"googlebot : …"` and `"unavailable_after : …"` will parse the same as `"googlebot: …"` and `"unavailable_after: …"`. Leading whitespace is always trimmed.
 *
 * @example
 * splitRules('nofollow,noindex');
 * //-> [{ directive: RobotDirective.NO_FOLLOW, … }, { directive: RobotDirective.NO_INDEX, … }]
 *
 * splitRules('googlebot: nofollow,noindex');
 * //-> [{ bot: 'googlebot', directive: RobotDirective.NO_FOLLOW, … }, { bot: 'googlebot', directive: RobotDirective.NO_INDEX, … }]
 *
 * splitRules('unknown_directive: some value');
 * //-> [{ bot: 'unknown_directive', directiveRaw: 'some value', … }]
 */
export default (rules: string, trimSpecialTrailingSpace = false) =>
  !rules.trim() ? [] : new SplitRules(rules, trimSpecialTrailingSpace).result;
