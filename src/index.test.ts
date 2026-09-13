import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { COMMA, KnownBotName, MaxImagePreview, MaxSnippet, MaxVideoPreview, RobotDirectiveAffirmation, RobotDirectiveNegation, ROBOTS } from './constants.ts';
import type { Entries } from 'type-fest';
import parseRules, { MissingDirectiveError, UnknownDirectiveError } from './parseRules.ts';
import RobotDirectives, { InvalidMetaNameError, type ParseErrorHandler, RobotDirective, type RobotDirectivesOptions } from './index.ts';

vi.mock('./parseRules.ts', { spy: true });

const GenericFixture = {
  get BOTS() {
    return [undefined, GenericFixture.EMPTY_STRING, ...Object.values(KnownBotName)];
  },
  EMPTY_STRING: '',
  FUTURE_TIME: '1-Jan-3000 00:00:00 EST',
  PAST_TIME:   '1-Jan-2000 00:00:00 EST', // prettier-ignore
  ROBOTS,
  UNKNOWN_DIRECTIVE: 'unknown123',
} as const;

const OptionFixtureBase = {
  BING_BOT: { userBot: KnownBotName.BING_BOT },
  FUTURE_TIME: { currentTime: () => Date.parse(GenericFixture.FUTURE_TIME) },
  GOOGLE_BOT: { userBot: KnownBotName.GOOGLE_BOT },
  RESTRICTIVE: { restrictive: true },
  UNRESTRICTIVE: { restrictive: () => false },
} as const satisfies Record<string, RobotDirectivesOptions>;

const OptionFixture = {
  ...OptionFixtureBase, // Ugh; avoids circular type inference
  /** All `restrictive` option fixtures. */
  get RESTRICTIVES() {
    return [OptionFixtureBase.RESTRICTIVE, OptionFixtureBase.UNRESTRICTIVE] as const;
  },
  /** All `userBot` option fixtures (including empty and `undefined`). */
  get USER_BOTS() {
    return [undefined, ...GenericFixture.BOTS.map(userBot => ({ userBot }))] as const;
  },
} as const;

const ResultFixture = (() => {
  const { ALL, ARCHIVE, CACHE, FOLLOW, IMAGE_INDEX, INDEX, INDEX_IF_EMBEDDED, NONE, NO_ARCHIVE, NO_CACHE, NO_FOLLOW, NO_IMAGE_INDEX, NO_INDEX, NO_ODP, NO_SNIPPET, NO_TRANSLATE, ODP, SNIPPET, TRANSLATE } = RobotDirective;
  return {
    DEFAULT:           [ALL,          ARCHIVE,    CACHE,    FOLLOW,    IMAGE_INDEX,    INDEX, INDEX_IF_EMBEDDED,    ODP,    SNIPPET,    TRANSLATE], // prettier-ignore
    FULLY_RESTRICTED:  [     NONE, NO_ARCHIVE, NO_CACHE, NO_FOLLOW, NO_IMAGE_INDEX, NO_INDEX,                    NO_ODP, NO_SNIPPET, NO_TRANSLATE], // prettier-ignore
    ONLY_FOLLOW:       [           NO_ARCHIVE, NO_CACHE,    FOLLOW, NO_IMAGE_INDEX, NO_INDEX,                    NO_ODP, NO_SNIPPET, NO_TRANSLATE], // prettier-ignore
    ONLY_FOLLOW_INDEX: [           NO_ARCHIVE, NO_CACHE,    FOLLOW, NO_IMAGE_INDEX,    INDEX,                    NO_ODP, NO_SNIPPET, NO_TRANSLATE], // prettier-ignore
    ONLY_INDEX:        [           NO_ARCHIVE, NO_CACHE, NO_FOLLOW, NO_IMAGE_INDEX,    INDEX,                    NO_ODP, NO_SNIPPET, NO_TRANSLATE], // prettier-ignore
  } as const satisfies Record<string, RobotDirective[]>;
})();

/** The {@link RobotDirectives} instance method (name) to call for evaluating directives. */
enum EvalMethod {
  IS = 'is',
  IS_NOT = 'isNot',
  ONE_IS = 'oneIs',
  ONE_IS_NOT = 'oneIsNot',
}

/** The {@link RobotDirectives} instance method (name) to call for parsing directives. */
enum SourceMethod {
  HEADER = 'header',
  META = 'meta',
  RULES = 'rules',
}

type ExpectPredicateOptions = {
  [E in EvalMethod]: {
    /**
     * An optional bot name for {@link ExpectPredicateOptions.directives | directives}.
     *
     * When {@link ExpectPredicateOptions.source | source} is {@link SourceMethod.META}, the value is passed as the `name` argument.
     *
     * For other {@link SourceMethod}s, the value is prepended to {@link ExpectPredicateOptions.directives | directives}.
     */
    bot?: string;
    /** The directive(s) passed to {@link ExpectPredicateOptions.source | source} (after being stringified, if necessary). */
    directives: Readonly<(RobotDirective | string)[]> | RobotDirective | string;
    /** The {@link RobotDirectives} instance method (name) to call for evaluating {@link ExpectPredicateOptions.directives | directives}. */
    eval: E;
    /** The directive(s) passed to {@link ExpectPredicateOptions.eval | eval}. */
    evalDirectives: Parameters<RobotDirectives[E]>[0];
    /** The options passed to {@link ExpectPredicateOptions.eval | eval}. */
    evalOptions?: RobotDirectivesOptions;
    /** The handler passed to {@link RobotDirectives.onParseError}. */
    onParseError?: ParseErrorHandler;
    /** The options passed to {@link RobotDirectives}. */
    options?: RobotDirectivesOptions;
    /**
     * The expected result of the {@link ExpectPredicateOptions.eval | eval} call.
     * @default true
     */
    result?: boolean;
    /** The {@link RobotDirectives} instance method (name) to call for parsing {@link ExpectPredicateOptions.directives | directives}. */
    source: SourceMethod;
  };
}[EvalMethod];

/**
 * Create a new {@link RobotDirectives} instance from a configuration.
 */
const newInstance = ({ bot, directives, onParseError, options, source }: Pick<ExpectPredicateOptions, 'bot' | 'directives' | 'onParseError' | 'options' | 'source'>) => {
  const instance = new RobotDirectives(options);
  if (onParseError !== undefined) {
    instance.onParseError(onParseError);
  }
  const directiveString = typeof directives === 'string' ? directives : directives.join(COMMA);
  const botPrefixedDirectiveString = `${bot ? `${bot}: ` : GenericFixture.EMPTY_STRING}${directiveString}`;
  switch (source) {
    case SourceMethod.HEADER:
      instance.header(botPrefixedDirectiveString);
      break;
    case SourceMethod.META:
      if (bot !== undefined) {
        instance.meta(bot, directiveString);
      } else {
        instance.meta(directiveString);
      }
      break;
    case SourceMethod.RULES:
      instance.rules(parseRules(botPrefixedDirectiveString, options));
      break;
  }
  return { botPrefixedDirectiveString, instance };
};

/**
 * Creates an expectation for a {@link RobotDirectives} evaluating predicate method.
 */
const expectEval = ({ eval: evalMethod, evalDirectives, evalOptions, result = true, source, ...rest }: ExpectPredicateOptions) => {
  const { botPrefixedDirectiveString, instance } = newInstance({ source, ...rest });
  return expect(
    instance[evalMethod](
      // @ts-expect-error -- the correlation between `eval` and `evalDirectives` is lost
      evalDirectives,
      evalOptions
    ),
    `${source}('${botPrefixedDirectiveString}').${evalMethod}('${Array.isArray(evalDirectives) ? evalDirectives.join(COMMA) : evalDirectives}')`
  ).toBe(result);
};

const tests = (source: SourceMethod) => {
  it.each(Object.entries(RobotDirectiveNegation) as Entries<typeof RobotDirectiveNegation>)('evaluates "%s"', (directive, invertedDirective) =>
    OptionFixture.USER_BOTS.forEach(userBot => {
      const opt = (o?: RobotDirectivesOptions): RobotDirectivesOptions => ({ ...o, ...userBot });
      expectEval({ source, directives: [], eval: EvalMethod.IS, evalDirectives: directive, options: opt() });
      expectEval({ source, directives: directive, eval: EvalMethod.IS,     evalDirectives: directive,          options: opt() }); // prettier-ignore
      expectEval({ source, directives: directive, eval: EvalMethod.IS_NOT, evalDirectives: invertedDirective,  options: opt() }); // prettier-ignore
      expectEval({ source, directives: directive, eval: EvalMethod.IS,     evalDirectives: RobotDirective.ALL, options: opt() }); // prettier-ignore
      expectEval({ source, directives: [RobotDirective.NONE, directive], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.ALL, options: opt(OptionFixture.RESTRICTIVE) });
      expectEval({ source, directives: [RobotDirective.NONE, directive], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.ALL, options: opt(OptionFixture.UNRESTRICTIVE) });
      if (directive !== RobotDirective.INDEX) {
        expectEval({ source, directives: [RobotDirective.NO_INDEX, directive], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.ALL, options: opt(OptionFixture.RESTRICTIVE) });
        expectEval({ source, directives: [RobotDirective.NO_INDEX, directive], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.ALL, options: opt(OptionFixture.UNRESTRICTIVE) });
      }
      expectEval({   source, directives: [invertedDirective, directive], eval: EvalMethod.IS_NOT, evalDirectives: directive,          options: opt(OptionFixture.RESTRICTIVE) }); // prettier-ignore
      expectEval({   source, directives: [invertedDirective, directive], eval: EvalMethod.IS,     evalDirectives: directive,          options: opt(OptionFixture.UNRESTRICTIVE) }); // prettier-ignore
      if (directive === RobotDirective.ARCHIVE || directive === RobotDirective.CACHE || directive === RobotDirective.ODP) {
        expectEval({ source, directives: [invertedDirective, directive], eval: EvalMethod.IS,     evalDirectives: RobotDirective.ALL, options: opt(OptionFixture.RESTRICTIVE) }); // prettier-ignore
      } else {
        expectEval({ source, directives: [invertedDirective, directive], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.ALL, options: opt(OptionFixture.RESTRICTIVE) });
      }
      if (directive === RobotDirective.INDEX) {
        expectEval({ source, directives: [invertedDirective, directive], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.ALL, options: opt(OptionFixture.UNRESTRICTIVE) });
      } else {
        expectEval({ source, directives: [invertedDirective, directive], eval: EvalMethod.IS,     evalDirectives: RobotDirective.ALL, options: opt(OptionFixture.UNRESTRICTIVE) }); // prettier-ignore
        expectEval({   source, directives: [RobotDirective.NO_INDEX, directive], eval: EvalMethod.IS,     evalDirectives: directive,               options: opt(OptionFixture.UNRESTRICTIVE) }); // prettier-ignore
        expectEval({   source, directives: [RobotDirective.NO_INDEX, directive], eval: EvalMethod.IS,     evalDirectives: RobotDirective.NO_INDEX, options: opt(OptionFixture.RESTRICTIVE) }); // prettier-ignore
        if (directive === RobotDirective.FOLLOW) {
          expectEval({ source, directives: [RobotDirective.NO_INDEX, directive], eval: EvalMethod.IS,     evalDirectives: directive,               options: opt(OptionFixture.RESTRICTIVE) }); // prettier-ignore
          expectEval({ source, directives: [RobotDirective.NO_INDEX, directive], eval: EvalMethod.IS,     evalDirectives: RobotDirective.NO_INDEX, options: opt(OptionFixture.UNRESTRICTIVE) }); // prettier-ignore
        } else {
          expectEval({ source, directives: [RobotDirective.NO_INDEX, directive], eval: EvalMethod.IS_NOT, evalDirectives: directive,               options: opt(OptionFixture.RESTRICTIVE) }); // prettier-ignore
          expectEval({ source, directives: [RobotDirective.NO_INDEX, directive], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.NO_INDEX, options: opt(OptionFixture.UNRESTRICTIVE) });
        }
      }
      expectEval({     source, directives: [RobotDirective.NONE, directive], eval: EvalMethod.IS_NOT, evalDirectives: directive,               options: opt(OptionFixture.RESTRICTIVE) }); // prettier-ignore
      expectEval({     source, directives: [RobotDirective.NONE, directive], eval: EvalMethod.IS,     evalDirectives: directive,               options: opt(OptionFixture.UNRESTRICTIVE) }); // prettier-ignore
      if (directive !== RobotDirective.INDEX) {
        expectEval({   source, directives: [RobotDirective.NONE, directive], eval: EvalMethod.IS,     evalDirectives: RobotDirective.NO_INDEX, options: opt(OptionFixture.RESTRICTIVE) }); // prettier-ignore
        if (directive === RobotDirective.FOLLOW) {
          expectEval({ source, directives: [RobotDirective.NONE, directive], eval: EvalMethod.IS,     evalDirectives: RobotDirective.NO_INDEX, options: opt(OptionFixture.UNRESTRICTIVE) }); // prettier-ignore
        } else {
          expectEval({ source, directives: [RobotDirective.NONE, directive], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.NO_INDEX, options: opt(OptionFixture.UNRESTRICTIVE) }); // prettier-ignore
        }
      }
      expectEval({     source, directives: [RobotDirective.NONE, directive], eval: EvalMethod.IS,     evalDirectives: RobotDirective.NONE,     options: opt(OptionFixture.RESTRICTIVE) }); // prettier-ignore
      expectEval({     source, directives: [RobotDirective.NONE, directive], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.NONE,     options: opt(OptionFixture.UNRESTRICTIVE) }); // prettier-ignore
    })
  );

  // This might seem redundant, but the order matters for unrestrictive mode
  it.each(Object.entries(RobotDirectiveAffirmation) as Entries<typeof RobotDirectiveAffirmation>)('evaluates "%s"', (directive, invertedDirective) =>
    OptionFixture.USER_BOTS.forEach(userBot => {
      expectEval({ source, directives: [], eval: EvalMethod.IS_NOT, evalDirectives: directive, options: userBot });
      expectEval({   source, directives: directive, eval: EvalMethod.IS,     evalDirectives: directive,           options: userBot }); // prettier-ignore
      expectEval({   source, directives: directive, eval: EvalMethod.IS_NOT, evalDirectives: invertedDirective,   options: userBot }); // prettier-ignore
      expectEval({   source, directives: directive, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.NONE, options: userBot }); // prettier-ignore
      if (directive !== RobotDirective.NO_ARCHIVE && directive !== RobotDirective.NO_CACHE && directive !== RobotDirective.NO_ODP) {
        expectEval({ source, directives: directive, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.ALL,  options: userBot }); // prettier-ignore
      }
      OptionFixture.RESTRICTIVES.forEach(restrictive => {
        expectEval({ source, directives: [invertedDirective, directive], eval: EvalMethod.IS, evalDirectives: directive, options: { ...restrictive, ...userBot } });
        expectEval({ source, directives: [RobotDirective.NONE, directive], eval: EvalMethod.IS, evalDirectives: ResultFixture.FULLY_RESTRICTED, options: { ...restrictive, ...userBot } });
      });
    })
  );

  it(`evaluates "${RobotDirective.INDEX_IF_EMBEDDED}"`, () =>
    OptionFixture.USER_BOTS.forEach(userBot => {
      expectEval({ source, directives: [], eval: EvalMethod.IS, evalDirectives: RobotDirective.INDEX_IF_EMBEDDED, options: userBot });
      expectEval({ source, directives: RobotDirective.NO_INDEX, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.INDEX_IF_EMBEDDED, options: userBot });
      OptionFixture.RESTRICTIVES.forEach(restrictive => {
        expectEval({ source, directives: [RobotDirective.NO_INDEX, RobotDirective.INDEX_IF_EMBEDDED], eval: EvalMethod.IS, evalDirectives: RobotDirective.INDEX_IF_EMBEDDED, options: { ...restrictive, ...userBot } });
        expectEval({ source, directives: [RobotDirective.INDEX_IF_EMBEDDED, RobotDirective.NO_INDEX], eval: EvalMethod.IS, evalDirectives: RobotDirective.INDEX_IF_EMBEDDED, options: { ...restrictive, ...userBot } });
      });
    }));

  describe(`evaluates "${RobotDirective.MAX_IMAGE_PREVIEW}" (with maxImagePreview option)`, () => {
    it('works', () =>
      OptionFixture.USER_BOTS.forEach(userBot => {
        const opt = (o?: RobotDirectivesOptions): RobotDirectivesOptions => ({ ...o, ...userBot });
        const inputLarge = `${RobotDirective.MAX_IMAGE_PREVIEW}: ${MaxImagePreview.LARGE}`;
        const inputNone = `${RobotDirective.MAX_IMAGE_PREVIEW}: ${MaxImagePreview.NONE}`;
        const inputStandard = `${RobotDirective.MAX_IMAGE_PREVIEW}: ${MaxImagePreview.STANDARD}`;
        const optionLarge = { maxImagePreview: MaxImagePreview.LARGE } as const;
        const optionNone = { maxImagePreview: MaxImagePreview.NONE } as const;
        const optionStandard = { maxImagePreview: MaxImagePreview.STANDARD } as const;
        const optionUndefined = { maxImagePreview: undefined } as const;
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW });
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionUndefined) });
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionUndefined), evalOptions: optionUndefined });
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionUndefined), evalOptions: optionStandard });
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionStandard) });
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionStandard),  evalOptions: optionUndefined }); // prettier-ignore
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionStandard),  evalOptions: optionLarge }); // prettier-ignore
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionLarge) });
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionLarge),     evalOptions: optionUndefined }); // prettier-ignore
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionLarge),     evalOptions: optionStandard }); // prettier-ignore
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionNone) }); // prettier-ignore
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionNone),      evalOptions: optionUndefined }); // prettier-ignore
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionNone),      evalOptions: optionStandard }); // prettier-ignore
        [[], inputStandard].forEach(directives => {
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionUndefined) }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionUndefined), evalOptions: optionUndefined }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionUndefined), evalOptions: optionStandard }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionStandard) }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionStandard),  evalOptions: optionUndefined }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionStandard),  evalOptions: optionLarge }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionLarge) });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionLarge),     evalOptions: optionUndefined }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionLarge),     evalOptions: optionStandard }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionNone) });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionNone),      evalOptions: optionUndefined }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionNone),      evalOptions: optionStandard }); // prettier-ignore
        });
        expectEval({ source, directives: inputLarge, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW });
        expectEval({ source, directives: inputLarge, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionUndefined) });
        expectEval({ source, directives: inputLarge, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionUndefined), evalOptions: optionUndefined });
        expectEval({ source, directives: inputLarge, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionUndefined), evalOptions: optionStandard });
        expectEval({ source, directives: inputLarge, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionStandard) });
        expectEval({ source, directives: inputLarge, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionStandard),  evalOptions: optionUndefined }); // prettier-ignore
        expectEval({ source, directives: inputLarge, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionStandard),  evalOptions: optionLarge }); // prettier-ignore
        expectEval({ source, directives: inputLarge, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionLarge) }); // prettier-ignore
        expectEval({ source, directives: inputLarge, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionLarge),     evalOptions: optionUndefined }); // prettier-ignore
        expectEval({ source, directives: inputLarge, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionLarge),     evalOptions: optionStandard }); // prettier-ignore
        expectEval({ source, directives: inputLarge, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionNone) });
        expectEval({ source, directives: inputLarge, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionNone),      evalOptions: optionUndefined }); // prettier-ignore
        expectEval({ source, directives: inputLarge, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionNone),      evalOptions: optionStandard }); // prettier-ignore
        expectEval({ source, directives: [inputNone, inputStandard], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionNone }) }); // prettier-ignore
        expectEval({ source, directives: [inputNone, inputStandard], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionStandard }) });
        expectEval({ source, directives: [inputNone, inputLarge], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionNone }) }); // prettier-ignore
        expectEval({ source, directives: [inputNone, inputLarge], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionLarge }) });
        expectEval({ source, directives: [inputStandard, inputNone], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionNone }) }); // prettier-ignore
        expectEval({ source, directives: [inputStandard, inputNone], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionNone }) });
        expectEval({ source, directives: [inputStandard, inputLarge], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionStandard }) }); // prettier-ignore
        expectEval({ source, directives: [inputStandard, inputLarge], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionLarge }) });
        expectEval({ source, directives: [inputLarge, inputNone], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionNone }) }); // prettier-ignore
        expectEval({ source, directives: [inputLarge, inputNone], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionNone }) });
        expectEval({ source, directives: [inputLarge, inputStandard], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionStandard }) }); // prettier-ignore
        expectEval({ source, directives: [inputLarge, inputStandard], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionStandard }) });
        expectEval({ source, directives: `${RobotDirective.MAX_IMAGE_PREVIEW}: invalid`, eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: opt(optionStandard) });
      }));

    it.runIf(source === SourceMethod.RULES)('ignores invalid arguments in manually created rules', () =>
      [undefined, 0, GenericFixture.EMPTY_STRING, 'invalid', MaxImagePreview.NONE.toUpperCase(), ` ${MaxImagePreview.NONE}`, `${MaxImagePreview.NONE} `].forEach(argument =>
        expect(
          new RobotDirectives()
            .rules([
              {
                argument,
                argumentIndexEnd: undefined,
                argumentIndexStart: undefined,
                argumentRaw: undefined,
                bot: undefined,
                botIndexEnd: undefined,
                botIndexStart: undefined,
                botRaw: undefined,
                directive: RobotDirective.MAX_IMAGE_PREVIEW,
                directiveIndexEnd: undefined,
                directiveIndexStart: undefined,
                directiveRaw: RobotDirective.MAX_IMAGE_PREVIEW,
                error: undefined, // It should've at least had an error
              },
            ])
            .is(RobotDirective.MAX_IMAGE_PREVIEW),
          `${argument}`
        ).toBe(true)
      )
    );
  });

  // Other cases for this directive are in other tests
  describe(`evaluates "${RobotDirective.MAX_SNIPPET}" (with maxSnippet option)`, () => {
    it('works', () =>
      OptionFixture.USER_BOTS.forEach(userBot => {
        const opt = (o?: RobotDirectivesOptions): RobotDirectivesOptions => ({ ...o, ...userBot });
        const inputHundred = `${RobotDirective.MAX_SNIPPET}: 100`;
        const inputNone = `${RobotDirective.MAX_SNIPPET}: ${MaxSnippet.NONE}`;
        const inputTen = `${RobotDirective.MAX_SNIPPET}: 10`;
        const inputUnlimited = `${RobotDirective.MAX_SNIPPET}: ${MaxSnippet.UNLIMITED}`;
        const optionHundred = { maxSnippet: 100 } as const;
        const optionNone = { maxSnippet: MaxSnippet.NONE } as const;
        const optionTen = { maxSnippet: 10 } as const;
        const optionUndefined = { maxSnippet: undefined } as const;
        const optionUnlimited = { maxSnippet: MaxSnippet.UNLIMITED } as const;
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: userBot });
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionUndefined) });
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionUndefined), evalOptions: optionUndefined });
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionUndefined), evalOptions: optionUnlimited });
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionUnlimited) });
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionUnlimited), evalOptions: optionUndefined });
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionUnlimited), evalOptions: optionNone }); // prettier-ignore
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionTen) });
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionTen),       evalOptions: optionUndefined }); // prettier-ignore
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionTen),       evalOptions: optionUnlimited }); // prettier-ignore
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionNone) }); // prettier-ignore
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionNone),      evalOptions: optionUndefined }); // prettier-ignore
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionNone),      evalOptions: optionUnlimited }); // prettier-ignore
        [
          { directives: inputTen, inverseDirectives: inputHundred, options: optionTen },
          { directives: inputHundred, inverseDirectives: inputTen, options: optionHundred },
        ].forEach(({ directives, inverseDirectives, options: maxSnippet }) => {
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: userBot });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionUndefined) });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionUndefined), evalOptions: optionUndefined });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionUndefined), evalOptions: optionUnlimited });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionUnlimited) });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionUnlimited), evalOptions: optionUndefined });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionUnlimited), evalOptions: optionNone });
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(maxSnippet) }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(maxSnippet),      evalOptions: optionUndefined }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(maxSnippet),      evalOptions: optionUnlimited }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionNone) });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionNone),      evalOptions: optionUndefined }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionNone),      evalOptions: optionUnlimited }); // prettier-ignore
          expectEval({ source, directives: inverseDirectives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(maxSnippet) });
        });
        [[], inputUnlimited].forEach(directives => {
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: userBot }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionUndefined) }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionUndefined), evalOptions: optionUndefined }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionUndefined), evalOptions: optionUnlimited }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionUnlimited) }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionUnlimited), evalOptions: optionUndefined }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionUnlimited), evalOptions: optionNone });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionTen) });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionTen),       evalOptions: optionUndefined }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionTen),       evalOptions: optionUnlimited }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionNone) });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionNone),      evalOptions: optionUndefined }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionNone),      evalOptions: optionUnlimited }); // prettier-ignore
        });
        expectEval({ source, directives: [inputNone, inputTen], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.SNIPPET,                               options: opt(OptionFixture.RESTRICTIVE) }); // prettier-ignore
        expectEval({ source, directives: [inputNone, inputTen], eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET,                           options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionNone }) }); // prettier-ignore
        expectEval({ source, directives: [inputNone, inputTen], eval: EvalMethod.IS,     evalDirectives: [RobotDirective.MAX_SNIPPET, RobotDirective.SNIPPET], options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionTen }) }); // prettier-ignore
        expectEval({ source, directives: [inputNone, inputHundred], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionNone }) }); // prettier-ignore
        expectEval({ source, directives: [inputNone, inputHundred], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionHundred }) });
        expectEval({ source, directives: [inputNone, inputUnlimited], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionNone }) }); // prettier-ignore
        expectEval({ source, directives: [inputNone, inputUnlimited], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionUnlimited }) });
        expectEval({ source, directives: [inputNone, RobotDirective.SNIPPET], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.SNIPPET,                                                   options: opt(OptionFixture.RESTRICTIVE) }); // prettier-ignore
        expectEval({ source, directives: [inputNone, RobotDirective.SNIPPET], eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET,                                               options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionNone }) }); // prettier-ignore
        expectEval({ source, directives: [inputNone, RobotDirective.SNIPPET], eval: EvalMethod.IS,     evalDirectives: [RobotDirective.MAX_SNIPPET, RobotDirective.SNIPPET, RobotDirective.ALL], options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionUnlimited }) }); // prettier-ignore
        expectEval({ source, directives: [inputTen, inputNone], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionNone }) }); // prettier-ignore
        expectEval({ source, directives: [inputTen, inputNone], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionNone }) });
        expectEval({ source, directives: [inputTen, inputHundred], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionTen }) }); // prettier-ignore
        expectEval({ source, directives: [inputTen, inputHundred], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionHundred }) });
        expectEval({ source, directives: [inputTen, inputUnlimited], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionTen }) }); // prettier-ignore
        expectEval({ source, directives: [inputTen, inputUnlimited], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionUnlimited }) });
        expectEval({ source, directives: [inputTen, RobotDirective.SNIPPET], eval: EvalMethod.IS, evalDirectives: [RobotDirective.MAX_SNIPPET, RobotDirective.SNIPPET], options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionTen }) }); // prettier-ignore
        expectEval({ source, directives: [inputTen, RobotDirective.SNIPPET], eval: EvalMethod.IS, evalDirectives: [RobotDirective.MAX_SNIPPET, RobotDirective.SNIPPET], options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionTen }) });
        expectEval({ source, directives: [inputHundred, inputNone], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionNone }) }); // prettier-ignore
        expectEval({ source, directives: [inputHundred, inputNone], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionNone }) });
        expectEval({ source, directives: [inputHundred, inputTen], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionTen }) }); // prettier-ignore
        expectEval({ source, directives: [inputHundred, inputTen], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionTen }) });
        expectEval({ source, directives: [inputHundred, inputUnlimited], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionHundred }) }); // prettier-ignore
        expectEval({ source, directives: [inputHundred, inputUnlimited], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionUnlimited }) });
        expectEval({ source, directives: [inputHundred, RobotDirective.SNIPPET], eval: EvalMethod.IS, evalDirectives: [RobotDirective.MAX_SNIPPET, RobotDirective.SNIPPET], options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionHundred }) }); // prettier-ignore
        expectEval({ source, directives: [inputHundred, RobotDirective.SNIPPET], eval: EvalMethod.IS, evalDirectives: [RobotDirective.MAX_SNIPPET, RobotDirective.SNIPPET], options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionHundred }) });
        expectEval({ source, directives: [inputUnlimited, inputNone], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionNone }) }); // prettier-ignore
        expectEval({ source, directives: [inputUnlimited, inputNone], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionNone }) });
        expectEval({ source, directives: [inputUnlimited, inputTen], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionTen }) }); // prettier-ignore
        expectEval({ source, directives: [inputUnlimited, inputTen], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionTen }) });
        expectEval({ source, directives: [inputUnlimited, inputHundred], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionHundred }) }); // prettier-ignore
        expectEval({ source, directives: [inputUnlimited, inputHundred], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionHundred }) });
        expectEval({ source, directives: [inputUnlimited, RobotDirective.SNIPPET], eval: EvalMethod.IS, evalDirectives: [RobotDirective.MAX_SNIPPET, RobotDirective.SNIPPET], options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionUnlimited }) }); // prettier-ignore
        expectEval({ source, directives: [inputUnlimited, RobotDirective.SNIPPET], eval: EvalMethod.IS, evalDirectives: [RobotDirective.MAX_SNIPPET, RobotDirective.SNIPPET], options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionUnlimited }) });
        expectEval({ source, directives: [RobotDirective.NO_INDEX, inputTen], eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET,                        options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionTen }) }); // prettier-ignore
        expectEval({ source, directives: [RobotDirective.NO_INDEX, inputTen], eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET,                        options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionTen }) }); // prettier-ignore
        expectEval({ source, directives: [RobotDirective.NO_INDEX, inputTen], eval: EvalMethod.IS_NOT, evalDirectives: [RobotDirective.INDEX, RobotDirective.SNIPPET],    options: opt(OptionFixture.RESTRICTIVE) }); // prettier-ignore
        expectEval({ source, directives: [RobotDirective.NO_INDEX, inputTen], eval: EvalMethod.IS_NOT, evalDirectives: [RobotDirective.INDEX, RobotDirective.SNIPPET],    options: opt(OptionFixture.UNRESTRICTIVE) }); // prettier-ignore
        expectEval({ source, directives: [RobotDirective.NONE, inputTen],     eval: EvalMethod.IS_NOT, evalDirectives: [RobotDirective.INDEX, RobotDirective.SNIPPET],    options: opt(OptionFixture.RESTRICTIVE) }); // prettier-ignore
        expectEval({ source, directives: [RobotDirective.NONE, inputTen],     eval: EvalMethod.IS,     evalDirectives: [RobotDirective.MAX_SNIPPET, RobotDirective.NONE], options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionTen }) }); // prettier-ignore
        expectEval({ source, directives: [RobotDirective.NONE, inputTen],     eval: EvalMethod.IS,     evalDirectives: [RobotDirective.MAX_SNIPPET, RobotDirective.NONE], options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionTen }) }); // prettier-ignore
        expectEval({ source, directives: [RobotDirective.NONE, inputTen],     eval: EvalMethod.IS_NOT, evalDirectives: [RobotDirective.INDEX, RobotDirective.SNIPPET],    options: opt(OptionFixture.UNRESTRICTIVE) }); // prettier-ignore
        expectEval({ source, directives: `${RobotDirective.MAX_SNIPPET}: invalid`, eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: opt(optionUnlimited) });
      }));

    it(`handles implicit "${RobotDirective.NO_SNIPPET}" per bot`, () => {
      const directives = `${RobotDirective.MAX_SNIPPET}: ${MaxSnippet.NONE}`;
      GenericFixture.BOTS.forEach(bot => {
        const options = { userBot: bot };
        expectEval({   source, bot, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: { ...options, maxSnippet: MaxSnippet.NONE } }); // prettier-ignore
        expectEval({   source, bot, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.SNIPPET,     options }); // prettier-ignore
        if (bot === KnownBotName.GOOGLE_BOT) {
          expectEval({ source, bot, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.NO_SNIPPET,  options }); // prettier-ignore
        } else {
          expectEval({ source, bot, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.NO_SNIPPET,  options }); // prettier-ignore
        }
      });
      expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: [RobotDirective.SNIPPET, RobotDirective.NO_SNIPPET] });
      expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.NO_SNIPPET,                          options: OptionFixture.BING_BOT,   evalOptions: OptionFixture.GOOGLE_BOT }); // prettier-ignore
      expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.NO_SNIPPET,                          options: OptionFixture.GOOGLE_BOT, evalOptions: OptionFixture.BING_BOT }); // prettier-ignore
    });

    it(`handles explicit "${RobotDirective.NO_SNIPPET}" for Google`, () => {
      const inputTen = `${RobotDirective.MAX_SNIPPET}: 10`;
      [
        RobotDirective.NO_SNIPPET,
        [RobotDirective.NO_SNIPPET, inputTen],
        [inputTen, RobotDirective.NO_SNIPPET], // Keep array multiline
      ].forEach(directives => expectEval({ source, directives, eval: EvalMethod.IS, evalDirectives: [RobotDirective.MAX_SNIPPET, RobotDirective.NO_SNIPPET], options: { ...OptionFixture.GOOGLE_BOT, maxSnippet: MaxSnippet.NONE } }));
      expectEval({ source, directives: [RobotDirective.NO_SNIPPET, inputTen], eval: EvalMethod.IS, evalDirectives: [RobotDirective.MAX_SNIPPET, RobotDirective.SNIPPET],    options: { ...OptionFixture.GOOGLE_BOT, ...OptionFixture.UNRESTRICTIVE, maxSnippet: 10 } }); // prettier-ignore
      expectEval({ source, directives: [inputTen, RobotDirective.NO_SNIPPET], eval: EvalMethod.IS, evalDirectives: [RobotDirective.MAX_SNIPPET, RobotDirective.NO_SNIPPET], options: { ...OptionFixture.GOOGLE_BOT, ...OptionFixture.UNRESTRICTIVE, maxSnippet: MaxSnippet.NONE } });
    });

    it(`handles explicit "${RobotDirective.NO_SNIPPET}" for non-Google`, () =>
      GenericFixture.BOTS.filter(b => b !== KnownBotName.GOOGLE_BOT).forEach(userBot => {
        expectEval({ source, directives: RobotDirective.NO_SNIPPET, eval: EvalMethod.IS, evalDirectives: [RobotDirective.MAX_SNIPPET, RobotDirective.NO_SNIPPET], options: { maxSnippet: MaxSnippet.UNLIMITED, userBot } });
        const inputTen = `${RobotDirective.MAX_SNIPPET}: 10`;
        OptionFixture.RESTRICTIVES.forEach(restrictive =>
          [
            [RobotDirective.NO_SNIPPET, inputTen],
            [inputTen, RobotDirective.NO_SNIPPET],
          ].forEach(directives => expectEval({ source, directives, eval: EvalMethod.IS, evalDirectives: [RobotDirective.MAX_SNIPPET, RobotDirective.NO_SNIPPET], options: { ...restrictive, maxSnippet: 10, userBot } }))
        );
        const directives = `${RobotDirective.NO_SNIPPET}, ${RobotDirective.MAX_SNIPPET}: ${MaxSnippet.NONE}, ${inputTen}`;
        const optionsRestrictive = { ...OptionFixture.RESTRICTIVE, userBot };
        const optionsUnrestrictive = { ...OptionFixture.UNRESTRICTIVE, userBot };
        expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.NO_SNIPPET,  options: optionsRestrictive }); // prettier-ignore
        expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.NO_SNIPPET,  options: optionsUnrestrictive }); // prettier-ignore
        expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.SNIPPET,     options: optionsRestrictive }); // prettier-ignore
        expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.SNIPPET,     options: optionsUnrestrictive }); // prettier-ignore
        expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: { ...optionsRestrictive,   maxSnippet: MaxSnippet.NONE } }); // prettier-ignore
        expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: { ...optionsUnrestrictive, maxSnippet: 10 } }); // prettier-ignore
      }));

    it.runIf(source === SourceMethod.RULES)('ignores invalid arguments in manually created rules', () =>
      [undefined, '0', NaN, Infinity, -Infinity, 0.5, Number.MAX_SAFE_INTEGER + 1, -2].forEach(argument =>
        expect(
          new RobotDirectives()
            .rules([
              {
                argument,
                argumentIndexEnd: undefined,
                argumentIndexStart: undefined,
                argumentRaw: undefined,
                bot: undefined,
                botIndexEnd: undefined,
                botIndexStart: undefined,
                botRaw: undefined,
                directive: RobotDirective.MAX_SNIPPET,
                directiveIndexEnd: undefined,
                directiveIndexStart: undefined,
                directiveRaw: RobotDirective.MAX_SNIPPET,
                error: undefined, // It should've at least had an error
              },
            ])
            .is(RobotDirective.MAX_SNIPPET),
          `${argument}`
        ).toBe(true)
      )
    );
  });

  describe(`evaluates "${RobotDirective.MAX_VIDEO_PREVIEW}" (with maxVideoPreview option)`, () => {
    it('works', () =>
      OptionFixture.USER_BOTS.forEach(userBot => {
        const opt = (o?: RobotDirectivesOptions): RobotDirectivesOptions => ({ ...o, ...userBot });
        const inputHundred = `${RobotDirective.MAX_VIDEO_PREVIEW}: 100`;
        const inputNone = `${RobotDirective.MAX_VIDEO_PREVIEW}: ${MaxVideoPreview.NONE}`;
        const inputTen = `${RobotDirective.MAX_VIDEO_PREVIEW}: 10`;
        const inputUnlimited = `${RobotDirective.MAX_VIDEO_PREVIEW}: ${MaxVideoPreview.UNLIMITED}`;
        const optionHundred = { maxVideoPreview: 100 } as const;
        const optionNone = { maxVideoPreview: MaxVideoPreview.NONE } as const;
        const optionTen = { maxVideoPreview: 10 } as const;
        const optionUndefined = { maxVideoPreview: undefined } as const;
        const optionUnlimited = { maxVideoPreview: MaxVideoPreview.UNLIMITED } as const;
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW });
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionUndefined) });
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionUndefined), evalOptions: optionUndefined });
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionUndefined), evalOptions: optionUnlimited });
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionUnlimited) });
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionUnlimited), evalOptions: optionUndefined });
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionUnlimited), evalOptions: optionNone }); // prettier-ignore
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionTen) });
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionTen),       evalOptions: optionUndefined }); // prettier-ignore
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionTen),       evalOptions: optionUnlimited }); // prettier-ignore
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionNone) }); // prettier-ignore
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionNone),      evalOptions: optionUndefined }); // prettier-ignore
        expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionNone),      evalOptions: optionUnlimited }); // prettier-ignore
        [
          { directives: inputTen, inverseDirectives: inputHundred, options: optionTen },
          { directives: inputHundred, inverseDirectives: inputTen, options: optionHundred },
        ].forEach(({ directives, inverseDirectives, options: maxVideoPreview }) => {
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionUndefined) });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionUndefined), evalOptions: optionUndefined });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionUndefined), evalOptions: optionUnlimited });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionUnlimited) });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionUnlimited), evalOptions: optionUndefined });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionUnlimited), evalOptions: optionNone });
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(maxVideoPreview) }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(maxVideoPreview), evalOptions: optionUndefined }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(maxVideoPreview), evalOptions: optionUnlimited }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionNone) });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionNone),      evalOptions: optionUndefined }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionNone),      evalOptions: optionUnlimited }); // prettier-ignore
          expectEval({ source, directives: inverseDirectives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(maxVideoPreview) });
        });
        [[], inputUnlimited].forEach(directives => {
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionUndefined) }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionUndefined), evalOptions: optionUndefined }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionUndefined), evalOptions: optionUnlimited }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionUnlimited) }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionUnlimited), evalOptions: optionUndefined }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionUnlimited), evalOptions: optionNone });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionTen) });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionTen),       evalOptions: optionUndefined }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionTen),       evalOptions: optionUnlimited }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionNone) });
          expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionNone),      evalOptions: optionUndefined }); // prettier-ignore
          expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionNone),      evalOptions: optionUnlimited }); // prettier-ignore
        });
        expectEval({ source, directives: [inputNone, inputTen], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionNone }) }); // prettier-ignore
        expectEval({ source, directives: [inputNone, inputTen], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionTen }) });
        expectEval({ source, directives: [inputNone, inputHundred], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionNone }) }); // prettier-ignore
        expectEval({ source, directives: [inputNone, inputHundred], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionHundred }) });
        expectEval({ source, directives: [inputNone, inputUnlimited], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionNone }) }); // prettier-ignore
        expectEval({ source, directives: [inputNone, inputUnlimited], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionUnlimited }) });
        expectEval({ source, directives: [inputTen, inputNone], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionNone }) }); // prettier-ignore
        expectEval({ source, directives: [inputTen, inputNone], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionNone }) });
        expectEval({ source, directives: [inputTen, inputHundred], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionTen }) }); // prettier-ignore
        expectEval({ source, directives: [inputTen, inputHundred], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionHundred }) });
        expectEval({ source, directives: [inputTen, inputUnlimited], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionTen }) }); // prettier-ignore
        expectEval({ source, directives: [inputTen, inputUnlimited], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionUnlimited }) });
        expectEval({ source, directives: [inputHundred, inputNone], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionNone }) }); // prettier-ignore
        expectEval({ source, directives: [inputHundred, inputNone], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionNone }) });
        expectEval({ source, directives: [inputHundred, inputTen], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionTen }) }); // prettier-ignore
        expectEval({ source, directives: [inputHundred, inputTen], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionTen }) });
        expectEval({ source, directives: [inputHundred, inputUnlimited], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionHundred }) }); // prettier-ignore
        expectEval({ source, directives: [inputHundred, inputUnlimited], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionUnlimited }) });
        expectEval({ source, directives: [inputUnlimited, inputNone], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionNone }) }); // prettier-ignore
        expectEval({ source, directives: [inputUnlimited, inputNone], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionNone }) });
        expectEval({ source, directives: [inputUnlimited, inputTen], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionTen }) }); // prettier-ignore
        expectEval({ source, directives: [inputUnlimited, inputTen], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionTen }) });
        expectEval({ source, directives: [inputUnlimited, inputHundred], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.RESTRICTIVE,   ...optionHundred }) }); // prettier-ignore
        expectEval({ source, directives: [inputUnlimited, inputHundred], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt({ ...OptionFixture.UNRESTRICTIVE, ...optionHundred }) });
        expectEval({ source, directives: `${RobotDirective.MAX_VIDEO_PREVIEW}: invalid`, eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: opt(optionUnlimited) });
      }));

    it.runIf(source === SourceMethod.RULES)('ignores invalid arguments in manually created rules', () =>
      [undefined, '0', NaN, Infinity, -Infinity, 0.5, Number.MAX_SAFE_INTEGER + 1, -2].forEach(argument =>
        expect(
          new RobotDirectives()
            .rules([
              {
                argument,
                argumentIndexEnd: undefined,
                argumentIndexStart: undefined,
                argumentRaw: undefined,
                bot: undefined,
                botIndexEnd: undefined,
                botIndexStart: undefined,
                botRaw: undefined,
                directive: RobotDirective.MAX_VIDEO_PREVIEW,
                directiveIndexEnd: undefined,
                directiveIndexStart: undefined,
                directiveRaw: RobotDirective.MAX_VIDEO_PREVIEW,
                error: undefined, // It should've at least had an error
              },
            ])
            .is(RobotDirective.MAX_VIDEO_PREVIEW),
          `${argument}`
        ).toBe(true)
      )
    );
  });

  it(`evaluates "${RobotDirective.NO_SITELINKS_SEARCH_BOX}"`, () =>
    OptionFixture.USER_BOTS.forEach(options => {
      expectEval({ source, options, directives: [], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.NO_SITELINKS_SEARCH_BOX });
      expectEval({ source, options, directives: RobotDirective.NO_SITELINKS_SEARCH_BOX, eval: EvalMethod.IS, evalDirectives: RobotDirective.NO_SITELINKS_SEARCH_BOX });
    }));

  // Other cases for this directive are in other tests
  it(`evaluates "${RobotDirective.NONE}"`, () => {
    expectEval({ source, directives: RobotDirective.NONE, eval: EvalMethod.IS, evalDirectives: ResultFixture.FULLY_RESTRICTED });

    const unavailableAfter = `${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.FUTURE_TIME}`;
    const directives = `${RobotDirective.NO_FOLLOW}, ${unavailableAfter}`;
    const futureTime = Date.parse(GenericFixture.FUTURE_TIME);
    expectEval({   source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.NONE, options: { currentTime: () => futureTime - 1 } }); // prettier-ignore
    [futureTime, futureTime + 1].forEach(time => {
      const options = { currentTime: () => time };
      expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.NONE, options }); // prettier-ignore
      expectEval({ source, directives: unavailableAfter, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.NONE, options });
    });
  });

  // Other cases for this directive are in other tests
  it(`evaluates "${RobotDirective.ALL}"`, () =>
    OptionFixture.USER_BOTS.forEach(options => {
      expectEval({ source, directives: RobotDirective.ALL, eval: EvalMethod.IS, evalDirectives: ResultFixture.DEFAULT, options });
      expectEval({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX, RobotDirective.ALL], eval: EvalMethod.IS, evalDirectives: ResultFixture.FULLY_RESTRICTED, options: { ...OptionFixture.RESTRICTIVE, ...options } });
    }));

  describe(`evaluates "${RobotDirective.UNAVAILABLE_AFTER}" (with currentTime option)`, () => {
    it('works', () =>
      OptionFixture.USER_BOTS.forEach(userBot => {
        const opt = (o?: RobotDirectivesOptions): RobotDirectivesOptions => ({ ...o, ...userBot });
        const inputFuture = `${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.FUTURE_TIME}`;
        const inputPast = `${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.PAST_TIME}`;
        const optionBeforeFutureTime = (() => {
          const futureTime = Date.parse(GenericFixture.FUTURE_TIME);
          return { currentTime: () => futureTime - 1 };
        })();
        const optionUndefined = { currentTime: undefined };
        expectEval({ source, directives: [], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.UNAVAILABLE_AFTER, options: userBot });
        expectEval({ source, directives: [], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.UNAVAILABLE_AFTER, options: opt(optionUndefined) });
        expectEval({ source, directives: inputPast, eval: EvalMethod.IS, evalDirectives: [RobotDirective.UNAVAILABLE_AFTER, ...ResultFixture.ONLY_FOLLOW], options: userBot });
        expectEval({ source, directives: inputFuture, eval: EvalMethod.IS,     evalDirectives: ResultFixture.DEFAULT,            options: userBot }); // prettier-ignore
        expectEval({ source, directives: inputFuture, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.UNAVAILABLE_AFTER, options: userBot });
        expectEval({ source, directives: inputFuture, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.UNAVAILABLE_AFTER, options: opt(optionUndefined) });
        expectEval({ source, directives: inputFuture, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.UNAVAILABLE_AFTER, options: opt(optionBeforeFutureTime) });
        expectEval({ source, directives: inputFuture, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.UNAVAILABLE_AFTER, options: opt(optionBeforeFutureTime), evalOptions: optionUndefined });
        expectEval({ source, directives: inputFuture, eval: EvalMethod.IS,     evalDirectives: RobotDirective.UNAVAILABLE_AFTER, options: opt(optionBeforeFutureTime), evalOptions: OptionFixture.FUTURE_TIME }); // prettier-ignore
        expectEval({ source, directives: inputFuture, eval: EvalMethod.IS,     evalDirectives: ResultFixture.ONLY_FOLLOW,        options: opt(optionBeforeFutureTime), evalOptions: OptionFixture.FUTURE_TIME }); // prettier-ignore
        expectEval({ source, directives: `${RobotDirective.UNAVAILABLE_AFTER}: invalid`, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.UNAVAILABLE_AFTER, options: userBot });
      }));

    it.runIf(source === SourceMethod.RULES)('ignores invalid arguments in manually created rules', () =>
      [undefined, GenericFixture.EMPTY_STRING, 'invalid', GenericFixture.PAST_TIME, NaN, Infinity, -Infinity].forEach(argument =>
        expect(
          new RobotDirectives()
            .rules([
              {
                argument,
                argumentIndexEnd: undefined,
                argumentIndexStart: undefined,
                argumentRaw: undefined,
                bot: undefined,
                botIndexEnd: undefined,
                botIndexStart: undefined,
                botRaw: undefined,
                directive: RobotDirective.UNAVAILABLE_AFTER,
                directiveIndexEnd: undefined,
                directiveIndexStart: undefined,
                directiveRaw: RobotDirective.UNAVAILABLE_AFTER,
                error: undefined, // It should've at least had an error
              },
            ])
            .isNot(RobotDirective.UNAVAILABLE_AFTER),
          `${argument}`
        ).toBe(true)
      )
    );
  });

  it('evaluates bot name prefixes (with userBot option)', () => {
    expectEval({ source, bot: KnownBotName.GOOGLE_BOT, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], eval: EvalMethod.IS_NOT, evalDirectives: ResultFixture.FULLY_RESTRICTED });
    expectEval({ source, bot: KnownBotName.GOOGLE_BOT, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], eval: EvalMethod.IS,     evalDirectives: ResultFixture.FULLY_RESTRICTED, options: OptionFixture.GOOGLE_BOT }); // prettier-ignore
    expectEval({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], eval: EvalMethod.IS, evalDirectives: ResultFixture.FULLY_RESTRICTED, options: OptionFixture.GOOGLE_BOT });
    // All `source`s get the same input string
    expectEval({ source, directives: `${KnownBotName.GOOGLE_BOT}: ${RobotDirective.NO_FOLLOW}, ${RobotDirective.NO_INDEX}`, eval: EvalMethod.IS_NOT, evalDirectives: ResultFixture.FULLY_RESTRICTED });
    expectEval({ source, directives: `${KnownBotName.GOOGLE_BOT}: ${RobotDirective.NO_FOLLOW}, ${RobotDirective.NO_INDEX}`, eval: EvalMethod.IS,     evalDirectives: ResultFixture.FULLY_RESTRICTED, options: OptionFixture.GOOGLE_BOT }); // prettier-ignore
    expectEval({ source, directives: `${KnownBotName.GOOGLE_BOT}: ${RobotDirective.MAX_SNIPPET}: ${MaxSnippet.NONE}`, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET }); // prettier-ignore
    expectEval({ source, directives: `${KnownBotName.GOOGLE_BOT}: ${RobotDirective.MAX_SNIPPET}: ${MaxSnippet.NONE}`, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: OptionFixture.GOOGLE_BOT });
    // Multiple bots per instance
    const { instance } = newInstance({
      directives: `${KnownBotName.GOOGLE_BOT}: ${RobotDirective.NO_INDEX}, ${KnownBotName.BING_BOT}: ${RobotDirective.NO_FOLLOW}`,
      source,
    });
    expect(instance.is([RobotDirective.NO_INDEX, RobotDirective.FOLLOW], OptionFixture.GOOGLE_BOT)).toBe(true);
    expect(instance.is([RobotDirective.INDEX, RobotDirective.NO_FOLLOW], OptionFixture.BING_BOT)).toBe(true);
    expect(instance.is([RobotDirective.INDEX, RobotDirective.FOLLOW])).toBe(true);
  });

  it('evaluates multiple directives with an argument', () => {
    const directives = `${RobotDirective.MAX_IMAGE_PREVIEW}: ${MaxImagePreview.NONE}, ${RobotDirective.MAX_SNIPPET}: ${MaxSnippet.NONE}, ${RobotDirective.MAX_VIDEO_PREVIEW}: ${MaxVideoPreview.UNLIMITED}`;
    const evalDirectives = [RobotDirective.MAX_IMAGE_PREVIEW, RobotDirective.MAX_SNIPPET, RobotDirective.MAX_VIDEO_PREVIEW] as const;
    expectEval({ source, directives, evalDirectives, eval: EvalMethod.IS,     options: { maxImagePreview: MaxImagePreview.NONE,  maxSnippet: MaxSnippet.NONE,      maxVideoPreview: MaxVideoPreview.UNLIMITED } }); // prettier-ignore
    expectEval({ source, directives, evalDirectives, eval: EvalMethod.IS_NOT, options: { maxImagePreview: MaxImagePreview.LARGE, maxSnippet: MaxSnippet.UNLIMITED, maxVideoPreview: MaxVideoPreview.NONE } });
  });

  // @ts-expect-error -- unsupported value
  it('evaluates unknown directives', () => expectEval({ source, directives: GenericFixture.UNKNOWN_DIRECTIVE, eval: EvalMethod.IS_NOT, evalDirectives: GenericFixture.UNKNOWN_DIRECTIVE }));
};

afterEach(() => vi.clearAllMocks());

it('has exports', () => {
  expectTypeOf<import('./index.ts').ParseErrorHandler>().toBeObject();
  expectTypeOf<import('./index.ts').RobotDirectivesEvaluationOptions>().toBeObject();
  expectTypeOf<import('./index.ts').RobotDirectivesOptions>().toBeObject();
  return expect(import('./index.ts')).resolves.toMatchObject({
    default: RobotDirectives,
    InvalidDirectiveArgumentError: expect.any(Function),
    MissingDirectiveArgumentError: expect.any(Function),
    MissingDirectiveError: expect.any(Function),
    InvalidMetaNameError,
    KnownBotName,
    MaxImagePreview,
    MaxSnippet,
    MaxVideoPreview,
    RobotDirective,
    RobotDirectiveAffirmation,
    RobotDirectiveNegation,
    UnknownDirectiveError,
    UnexpectedBotError: expect.any(Function),
    UnexpectedDirectiveArgumentError: expect.any(Function),
    UnexpectedTokenError: expect.any(Function),
  });
});

describe('header() / meta() / rules()', () => {
  it('returns a reference to the class', () => {
    expect(new RobotDirectives().header(GenericFixture.EMPTY_STRING)).toBeInstanceOf(RobotDirectives);
    expect(new RobotDirectives().meta(GenericFixture.EMPTY_STRING)).toBeInstanceOf(RobotDirectives);
    expect(new RobotDirectives().meta(GenericFixture.ROBOTS, GenericFixture.EMPTY_STRING)).toBeInstanceOf(RobotDirectives);
    expect(new RobotDirectives().rules([])).toBeInstanceOf(RobotDirectives);
  });

  it('passes options to parseRules', () => {
    const options: RobotDirectivesOptions = { maxInputLength: 2048, trimSpecialTrailingSpace: true };
    new RobotDirectives(options).header(GenericFixture.EMPTY_STRING);
    new RobotDirectives(options).meta(GenericFixture.EMPTY_STRING);
    new RobotDirectives(options).meta(GenericFixture.ROBOTS, GenericFixture.EMPTY_STRING);
    for (let i = 1; i <= 3; i++) {
      expect(parseRules).toHaveBeenNthCalledWith(i, expect.any(String), expect.objectContaining(options));
    }
  });
});

describe('is() / isNot()', () => {
  describe('with header()', () => {
    tests(SourceMethod.HEADER);

    it('can be called multiple times', () => {
      const instance = new RobotDirectives();
      instance.header(RobotDirective.NO_FOLLOW);
      instance.header(`${KnownBotName.GOOGLE_BOT}: ${RobotDirective.NO_INDEX}`);
      instance.header(RobotDirective.FOLLOW);
      expect(instance.is([RobotDirective.NO_FOLLOW, RobotDirective.INDEX])).toBe(true);
    });
  });

  describe('with meta()', () => {
    tests(SourceMethod.META);

    it('can be called multiple times', () => {
      const instance = new RobotDirectives();
      instance.meta(GenericFixture.ROBOTS, RobotDirective.NO_FOLLOW);
      instance.meta(KnownBotName.GOOGLE_BOT, RobotDirective.NO_INDEX);
      instance.meta(GenericFixture.ROBOTS, RobotDirective.FOLLOW);
      expect(instance.is([RobotDirective.NO_FOLLOW, RobotDirective.INDEX])).toBe(true);
    });

    it('can accept a content argument without a name argument', () =>
      [
        new RobotDirectives().meta(RobotDirective.NO_FOLLOW),
        new RobotDirectives().meta(GenericFixture.EMPTY_STRING, RobotDirective.NO_FOLLOW), // Keep array multiline
      ].forEach(instance => {
        expect(instance.is([RobotDirective.NO_FOLLOW, RobotDirective.INDEX])).toBe(true);
        expect(instance.is([RobotDirective.NO_FOLLOW, RobotDirective.INDEX], OptionFixture.GOOGLE_BOT)).toBe(true);
      }));

    it('trims input', () => {
      const pad = (s: string) => ` \t${s} \n`;
      const instance = new RobotDirectives();
      instance.meta(pad(RobotDirective.NO_FOLLOW));
      instance.meta(pad(KnownBotName.GOOGLE_BOT), pad(RobotDirective.NO_INDEX));
      expect(instance.is(RobotDirective.NO_FOLLOW)).toBe(true);
      expect(instance.is(RobotDirective.NO_INDEX, OptionFixture.GOOGLE_BOT)).toBe(true);
    });

    it(`treats an empty or whitespace-only name argument as "${GenericFixture.ROBOTS}"`, () =>
      [GenericFixture.EMPTY_STRING, '\t \n'].forEach(bot => {
        const directives = `${KnownBotName.GOOGLE_BOT}: ${RobotDirective.NO_INDEX}`;
        expectEval({ source: SourceMethod.META, bot, directives, eval: EvalMethod.IS, evalDirectives: RobotDirective.NO_INDEX, options: OptionFixture.GOOGLE_BOT });
        expectEval({ source: SourceMethod.META, bot, directives, eval: EvalMethod.IS, evalDirectives: RobotDirective.INDEX });
      }));

    it(`accepts bot name prefixes within content argument (when name argument is "${GenericFixture.ROBOTS}")`, () => {
      const directives = `${RobotDirective.NO_FOLLOW}, ${KnownBotName.GOOGLE_BOT}: ${RobotDirective.NO_INDEX}`;
      [
        new RobotDirectives().meta(directives),
        new RobotDirectives().meta(GenericFixture.ROBOTS, directives), // Keep array multiline
      ].forEach(instance => {
        expect(instance.is([RobotDirective.NO_FOLLOW, RobotDirective.INDEX])).toBe(true);
        expect(instance.is([RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], OptionFixture.GOOGLE_BOT)).toBe(true);
      });
    });

    it('accepts only bot name prefixes matching the name argument', () => {
      const directives = `${KnownBotName.BING_BOT}: ${RobotDirective.NO_FOLLOW}, ${KnownBotName.GOOGLE_BOT}: ${RobotDirective.NO_INDEX}`;
      expectEval({ source: SourceMethod.META, bot: KnownBotName.GOOGLE_BOT, directives, eval: EvalMethod.IS, evalDirectives: [RobotDirective.FOLLOW, RobotDirective.NO_INDEX], options: OptionFixture.GOOGLE_BOT });
      expectEval({ source: SourceMethod.META, bot: KnownBotName.GOOGLE_BOT, directives, eval: EvalMethod.IS_NOT, evalDirectives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], options: OptionFixture.BING_BOT });
    });

    it('reports an error for a leading bot name prefix matching the name argument', () => {
      const onParseError = vi.fn();
      expectEval({ source: SourceMethod.META, bot: KnownBotName.GOOGLE_BOT, directives: `${KnownBotName.GOOGLE_BOT}: ${RobotDirective.NO_INDEX}`, eval: EvalMethod.IS, evalDirectives: RobotDirective.NO_INDEX, options: OptionFixture.GOOGLE_BOT, onParseError });
      expect(onParseError).toHaveBeenCalledExactlyOnceWith(expect.any(MissingDirectiveError));
    });

    it(`ignores "${GenericFixture.ROBOTS}" bot name prefixes within content argument`, () => {
      const directives = `${RobotDirective.NO_FOLLOW}, ${GenericFixture.ROBOTS}: ${RobotDirective.NO_INDEX}, ${RobotDirective.NO_SNIPPET}`;
      const evalDirectives = [RobotDirective.NO_FOLLOW, RobotDirective.INDEX, RobotDirective.SNIPPET];
      expectEval({ source: SourceMethod.META, eval: EvalMethod.IS, directives, evalDirectives });
      expectEval({ source: SourceMethod.META, eval: EvalMethod.IS, directives, evalDirectives, bot: GenericFixture.ROBOTS });
    });

    it('resumes matching bot name prefixes after a mismatch', () => {
      const instance = new RobotDirectives().meta(KnownBotName.GOOGLE_BOT, `${RobotDirective.NO_FOLLOW}, ${KnownBotName.BING_BOT}: ${RobotDirective.NO_INDEX}, ${RobotDirective.NO_IMAGE_INDEX}, ${KnownBotName.GOOGLE_BOT}: ${RobotDirective.NO_TRANSLATE}`);
      expect(instance.is([RobotDirective.NO_FOLLOW, RobotDirective.INDEX, RobotDirective.IMAGE_INDEX, RobotDirective.NO_TRANSLATE], OptionFixture.GOOGLE_BOT)).toBe(true);
      expect(instance.isNot([RobotDirective.NO_INDEX, RobotDirective.NO_IMAGE_INDEX], OptionFixture.BING_BOT)).toBe(true);
    });

    it('ignores invalid name arguments', () =>
      [
        [` ${RobotDirective.UNAVAILABLE_AFTER.toUpperCase()} `, GenericFixture.PAST_TIME],
        [RobotDirective.NO_INDEX, `${RobotDirective.INDEX}, ${RobotDirective.NO_FOLLOW}`],
        [`${RobotDirective.NO_INDEX},${KnownBotName.GOOGLE_BOT}`, RobotDirective.NO_FOLLOW],
        [`${KnownBotName.GOOGLE_BOT}:${KnownBotName.BING_BOT}`, RobotDirective.NO_INDEX],
      ].forEach(([name, content]) => {
        expectEval({ source: SourceMethod.META, bot: name, directives: content, eval: EvalMethod.IS, evalDirectives: ResultFixture.DEFAULT });
        const onParseError = vi.fn();
        expectEval({ source: SourceMethod.META, bot: name, directives: content, eval: EvalMethod.IS, evalDirectives: ResultFixture.DEFAULT, onParseError });
        expect(onParseError).toHaveBeenCalledExactlyOnceWith(expect.any(InvalidMetaNameError));
      }));
  });

  describe('with rules()', () => {
    tests(SourceMethod.RULES);

    it('can be called multiple times', () => {
      const instance = new RobotDirectives();
      instance.rules(parseRules(RobotDirective.NO_FOLLOW));
      instance.rules(parseRules(`${KnownBotName.GOOGLE_BOT}: ${RobotDirective.NO_INDEX}`));
      instance.rules(parseRules(RobotDirective.FOLLOW));
      expect(instance.is([RobotDirective.NO_FOLLOW, RobotDirective.INDEX])).toBe(true);
    });

    it('removes erroneous rules', () => {
      const instance = new RobotDirectives();
      instance.rules(parseRules(`${RobotDirective.NO_FOLLOW},${RobotDirective.NO_INDEX}: invalid`));
      expect(instance.is(RobotDirective.NO_FOLLOW)).toBe(true);
      expect(instance.isNot(RobotDirective.NO_INDEX)).toBe(true);
    });
  });

  describe('with header() + meta() + rules()', () => {
    it('evaluates empty input to a default', () => {
      const instance = new RobotDirectives();
      instance.header(GenericFixture.EMPTY_STRING);
      instance.meta(GenericFixture.EMPTY_STRING);
      instance.rules(parseRules(GenericFixture.EMPTY_STRING));
      expect(instance.is(ResultFixture.DEFAULT)).toBe(true);
    });

    it('evaluates multiple directives with an argument', () => {
      const instance = new RobotDirectives();
      instance.header(`${RobotDirective.MAX_IMAGE_PREVIEW}: ${MaxImagePreview.LARGE}, ${RobotDirective.MAX_SNIPPET}: 100, ${RobotDirective.MAX_VIDEO_PREVIEW}: ${MaxVideoPreview.UNLIMITED}`);
      instance.meta(`${RobotDirective.MAX_IMAGE_PREVIEW}: ${MaxImagePreview.NONE}, ${RobotDirective.MAX_SNIPPET}: 10, ${RobotDirective.MAX_VIDEO_PREVIEW}: ${MaxVideoPreview.NONE}`);
      instance.rules(parseRules(`${RobotDirective.MAX_IMAGE_PREVIEW}: ${MaxImagePreview.STANDARD}, ${RobotDirective.MAX_SNIPPET}: 50, ${RobotDirective.MAX_VIDEO_PREVIEW}: 10`));
      const evalDirectives = [RobotDirective.MAX_IMAGE_PREVIEW, RobotDirective.MAX_SNIPPET, RobotDirective.MAX_VIDEO_PREVIEW] as const;
      expect(instance.is(evalDirectives, { ...OptionFixture.RESTRICTIVE, maxImagePreview: MaxImagePreview.NONE, maxSnippet: 10, maxVideoPreview: MaxVideoPreview.NONE })).toBe(true);
      expect(instance.is(evalDirectives, { ...OptionFixture.UNRESTRICTIVE, maxImagePreview: MaxImagePreview.STANDARD, maxSnippet: 50, maxVideoPreview: 10 })).toBe(true);
    });

    it('evaluates unknown directives', () => {
      const assert = () =>
        [GenericFixture.UNKNOWN_DIRECTIVE, [GenericFixture.UNKNOWN_DIRECTIVE]].forEach(directives => {
          // @ts-expect-error -- unsupported value
          expect(instance.is(directives)).toBe(false);
          // @ts-expect-error -- unsupported value
          expect(instance.isNot(directives)).toBe(true);
        });
      const instance = new RobotDirectives();
      assert();
      instance.header(GenericFixture.UNKNOWN_DIRECTIVE);
      instance.meta(GenericFixture.UNKNOWN_DIRECTIVE);
      instance.rules(parseRules(GenericFixture.UNKNOWN_DIRECTIVE));
      assert();
    });

    it('accepts redundant directives', () => {
      const instance = new RobotDirectives();
      instance.header(RobotDirective.NO_CACHE);

      instance.header(RobotDirective.NO_FOLLOW);
      instance.meta(RobotDirective.NO_FOLLOW);
      instance.rules(parseRules(RobotDirective.NO_FOLLOW));
      expect(instance.is(RobotDirective.NO_FOLLOW)).toBe(true);
      expect(instance.is(RobotDirective.NO_CACHE)).toBe(true);

      instance.header(RobotDirective.NO_FOLLOW);
      instance.meta(RobotDirective.NO_FOLLOW);
      instance.rules(parseRules(RobotDirective.NO_FOLLOW));
      expect(instance.is(RobotDirective.NO_FOLLOW)).toBe(true);
      expect(instance.is(RobotDirective.NO_CACHE)).toBe(true);
    });

    it('works', () => {
      const instance = new RobotDirectives();
      instance.header(RobotDirective.NO_FOLLOW);
      instance.meta(KnownBotName.GOOGLE_BOT, [RobotDirective.FOLLOW, RobotDirective.NO_INDEX].join(COMMA));
      instance.rules(parseRules(`${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.FUTURE_TIME}`));
      expect(instance.is([RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], OptionFixture.GOOGLE_BOT)).toBe(true);
      expect(instance.is(ResultFixture.FULLY_RESTRICTED, { ...OptionFixture.FUTURE_TIME, ...OptionFixture.GOOGLE_BOT })).toBe(true);
    });
  });
});

describe('oneIs()', () =>
  it('works', () => {
    expectEval({ source: SourceMethod.HEADER, directives: RobotDirective.NO_FOLLOW, eval: EvalMethod.ONE_IS, evalDirectives: [RobotDirective.FOLLOW, RobotDirective.NO_FOLLOW] });
    expectEval({ source: SourceMethod.HEADER, directives: RobotDirective.NO_FOLLOW, eval: EvalMethod.ONE_IS, evalDirectives: [RobotDirective.NO_FOLLOW, RobotDirective.FOLLOW] });
    expectEval({ source: SourceMethod.HEADER, directives: RobotDirective.NO_CACHE, eval: EvalMethod.ONE_IS, evalDirectives: [RobotDirective.CACHE, RobotDirective.NO_FOLLOW], result: false });
  }));

describe('oneIsNot()', () =>
  it('works', () => {
    expectEval({ source: SourceMethod.HEADER, directives: RobotDirective.NO_FOLLOW, eval: EvalMethod.ONE_IS_NOT, evalDirectives: [RobotDirective.FOLLOW, RobotDirective.NO_FOLLOW] });
    expectEval({ source: SourceMethod.HEADER, directives: RobotDirective.NO_FOLLOW, eval: EvalMethod.ONE_IS_NOT, evalDirectives: [RobotDirective.NO_FOLLOW, RobotDirective.FOLLOW] });
    expectEval({ source: SourceMethod.HEADER, directives: RobotDirective.NO_CACHE, eval: EvalMethod.ONE_IS_NOT, evalDirectives: [RobotDirective.NO_CACHE, RobotDirective.FOLLOW], result: false });
  }));

describe('onParseError()', () => {
  it('returns a reference to the class', () => expect(new RobotDirectives().onParseError(() => {})).toBeInstanceOf(RobotDirectives));

  it('works', () => {
    const handler = vi.fn();
    const instance = new RobotDirectives().onParseError(handler);
    instance.header(GenericFixture.UNKNOWN_DIRECTIVE);
    expect(handler).toHaveBeenCalledExactlyOnceWith(expect.any(UnknownDirectiveError));
    handler.mockClear();
    instance.meta(GenericFixture.UNKNOWN_DIRECTIVE);
    expect(handler).toHaveBeenCalledExactlyOnceWith(expect.any(UnknownDirectiveError));
    handler.mockClear();
    instance.rules(parseRules(GenericFixture.UNKNOWN_DIRECTIVE));
    expect(handler).toHaveBeenCalledExactlyOnceWith(expect.any(UnknownDirectiveError));
  });
});

describe('options', () => {
  it('restrictive callback', () => {
    const rules = parseRules(`${RobotDirective.NO_FOLLOW}, ${KnownBotName.GOOGLE_BOT}: ${RobotDirective.FOLLOW}, ${KnownBotName.BING_BOT}: ${RobotDirective.FOLLOW}`);
    const bingRule = rules[2];
    const googleRule = rules[1];
    const unprefixedRule = rules[0];
    [
      { options: undefined,                                rule: undefined,  userBot: undefined }, // prettier-ignore
      { options: { userBot: undefined },                   rule: undefined,  userBot: undefined }, // prettier-ignore
      { options: { userBot: GenericFixture.EMPTY_STRING }, rule: undefined,  userBot: undefined }, // prettier-ignore
      { options: OptionFixture.GOOGLE_BOT,                 rule: googleRule, userBot: KnownBotName.GOOGLE_BOT }, // prettier-ignore
      { options: OptionFixture.BING_BOT,                   rule: bingRule,   userBot: KnownBotName.BING_BOT }, // prettier-ignore
    ].forEach(({ options, rule, userBot }) => {
      const restrictive = vi.fn(() => true);
      const instance = new RobotDirectives({ ...options, restrictive }).rules(rules);
      instance.is(RobotDirective.NO_FOLLOW);
      expect(restrictive).toHaveBeenNthCalledWith(1, unprefixedRule, userBot);
      if (rule !== undefined) {
        expect(restrictive).toHaveBeenNthCalledWith(2, rule, userBot);
      }

      restrictive.mockClear();
      const unrestrictive = vi.fn(() => false);
      instance.is(RobotDirective.FOLLOW, { restrictive: unrestrictive });
      expect(unrestrictive).toHaveBeenNthCalledWith(1, unprefixedRule, userBot);
      if (rule !== undefined) {
        expect(unrestrictive).toHaveBeenNthCalledWith(2, rule, userBot);
      }
      expect(restrictive).not.toHaveBeenCalled();
    });
  });

  it('trimSpecialTrailingSpace callback', () =>
    [false, true].forEach(trim => {
      const botRaw = `${KnownBotName.GOOGLE_BOT.toUpperCase()}   `;
      const directives = `${RobotDirective.NO_INDEX}, ${RobotDirective.MAX_SNIPPET}: ${MaxSnippet.NONE}`;
      const trimSpecialTrailingSpace = vi.fn(() => trim);
      const instance = new RobotDirectives({ trimSpecialTrailingSpace });

      instance.header(` ${botRaw}: ${directives}`);
      expect(trimSpecialTrailingSpace).toHaveBeenCalledTimes(3);
      expect(trimSpecialTrailingSpace).toHaveBeenNthCalledWith(1, botRaw);
      expect(trimSpecialTrailingSpace).toHaveBeenNthCalledWith(2, RobotDirective.NO_INDEX);
      expect(trimSpecialTrailingSpace).toHaveBeenNthCalledWith(3, RobotDirective.MAX_SNIPPET);

      trimSpecialTrailingSpace.mockClear();
      instance.meta(` ${botRaw}`, directives);
      expect(trimSpecialTrailingSpace).toHaveBeenCalledTimes(3);
      expect(trimSpecialTrailingSpace).toHaveBeenNthCalledWith(1, botRaw.trim()); // `meta()` always trims
      expect(trimSpecialTrailingSpace).toHaveBeenNthCalledWith(2, RobotDirective.NO_INDEX);
      expect(trimSpecialTrailingSpace).toHaveBeenNthCalledWith(3, RobotDirective.MAX_SNIPPET);
    }));

  it('userBot normalization', () => {
    const instance = new RobotDirectives({ userBot: 'CUSTOM1' }).header(`custom1: ${RobotDirective.NO_INDEX}, custom2 : ${RobotDirective.NO_FOLLOW}`);
    expect(instance.is([RobotDirective.NO_INDEX, RobotDirective.FOLLOW])).toBe(true);
    expect(instance.is([RobotDirective.INDEX,    RobotDirective.NO_FOLLOW], { userBot: 'CUSTOM2 ' })).toBe(true); // prettier-ignore
    expect(instance.is([RobotDirective.INDEX,    RobotDirective.FOLLOW],    { userBot: ' CUSTOM1' })).toBe(true); // prettier-ignore
  });
});
