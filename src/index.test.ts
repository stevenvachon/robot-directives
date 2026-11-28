import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { COMMA, KnownBotName, MaxImagePreview, MaxSnippet, MaxVideoPreview, RobotDirectiveAffirmation, RobotDirectiveNegation, ROBOTS } from './constants.ts';
import type { Entries } from 'type-fest';
import parseRules from './parseRules.ts';
import RobotDirectives, { RobotDirective, type RobotDirectivesOptions } from './index.ts';

vi.mock('./parseRules.ts', { spy: true });

const GenericFixture = {
  EMPTY_STRING: '',
  FUTURE_TIME: '1-Jan-3000 00:00:00 EST',
  PAST_TIME: '1-Jan-2000 00:00:00 EST',
  ROBOTS,
  UNKNOWN_DIRECTIVE: 'unknown123',
} as const;

const OptionFixtureBase = {
  BING_BOT: { userAgent: 'bingbot/2.0' },
  FUTURE_TIME: { currentTime: () => Date.parse(GenericFixture.FUTURE_TIME) },
  GOOGLE_BOT: { userAgent: 'Googlebot/2.1' },
  RESTRICTIVE: { restrictive: true },
  UNRESTRICTIVE: { restrictive: () => false },
} as const satisfies Record<string, RobotDirectivesOptions>;

const OptionFixture = {
  ...OptionFixtureBase, // Ugh, avoids circular type inference
  get RESTRICTIVES() {
    return [OptionFixtureBase.RESTRICTIVE, OptionFixtureBase.UNRESTRICTIVE] as const;
  },
};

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
    /** The directive(s) to be stringified for parsing and evaluating. */
    directives: Readonly<(RobotDirective | string)[]> | RobotDirective | string;
    /** The {@link RobotDirectives} instance method (name) to call for evaluating {@link ExpectPredicateOptions.directives | directives}. */
    eval: E;
    /** The directives argument for {@link ExpectPredicateOptions.eval | eval}. */
    evalDirectives: Parameters<RobotDirectives[E]>[0];
    /** The options passed to {@link ExpectPredicateOptions.eval | eval}. */
    evalOptions?: RobotDirectivesOptions;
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
 * Creates an expectation for a {@link RobotDirectives} evaluating predicate method.
 */
const expectEval = ({ bot, directives, options, eval: evalMethod, evalDirectives, evalOptions, result = true, source }: ExpectPredicateOptions) => {
  const instance = new RobotDirectives(options);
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
  (Object.entries(RobotDirectiveNegation) as Entries<typeof RobotDirectiveNegation>).forEach(([directive, invertedDirective]) =>
    it(`evaluates "${directive}"`, () => {
      OptionFixture.RESTRICTIVES.forEach(options => {
        expectEval({ source, options, directives: [], eval: EvalMethod.IS, evalDirectives: directive });
        expectEval({ source, options, directives: directive, eval: EvalMethod.IS,     evalDirectives: directive }); // prettier-ignore
        expectEval({ source, options, directives: directive, eval: EvalMethod.IS_NOT, evalDirectives: invertedDirective });
        expectEval({ source, options, directives: directive, eval: EvalMethod.IS,     evalDirectives: RobotDirective.ALL }); // prettier-ignore
        expectEval({ source, options, directives: [RobotDirective.NONE, directive], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.ALL });
        if (directive !== RobotDirective.INDEX) {
          expectEval({ source, options, directives: [RobotDirective.NO_INDEX, directive], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.ALL });
        }
      });
      expectEval({   source, directives: [invertedDirective, directive], eval: EvalMethod.IS_NOT, evalDirectives: directive,          options: OptionFixture.RESTRICTIVE }); // prettier-ignore
      expectEval({   source, directives: [invertedDirective, directive], eval: EvalMethod.IS,     evalDirectives: directive,          options: OptionFixture.UNRESTRICTIVE }); // prettier-ignore
      if (directive === RobotDirective.ARCHIVE || directive === RobotDirective.CACHE || directive === RobotDirective.ODP) {
        expectEval({ source, directives: [invertedDirective, directive], eval: EvalMethod.IS,     evalDirectives: RobotDirective.ALL, options: OptionFixture.RESTRICTIVE }); // prettier-ignore
      } else {
        expectEval({ source, directives: [invertedDirective, directive], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.ALL, options: OptionFixture.RESTRICTIVE });
      }
      if (directive === RobotDirective.INDEX) {
        expectEval({ source, directives: [invertedDirective, directive], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.ALL, options: OptionFixture.UNRESTRICTIVE });
      } else {
        expectEval({ source, directives: [invertedDirective, directive], eval: EvalMethod.IS,     evalDirectives: RobotDirective.ALL, options: OptionFixture.UNRESTRICTIVE }); // prettier-ignore
        expectEval({   source, directives: [RobotDirective.NO_INDEX, directive], eval: EvalMethod.IS,     evalDirectives: directive,               options: OptionFixture.UNRESTRICTIVE }); // prettier-ignore
        expectEval({   source, directives: [RobotDirective.NO_INDEX, directive], eval: EvalMethod.IS,     evalDirectives: RobotDirective.NO_INDEX, options: OptionFixture.RESTRICTIVE }); // prettier-ignore
        if (directive === RobotDirective.FOLLOW) {
          expectEval({ source, directives: [RobotDirective.NO_INDEX, directive], eval: EvalMethod.IS,     evalDirectives: directive,               options: OptionFixture.RESTRICTIVE }); // prettier-ignore
          expectEval({ source, directives: [RobotDirective.NO_INDEX, directive], eval: EvalMethod.IS,     evalDirectives: RobotDirective.NO_INDEX, options: OptionFixture.UNRESTRICTIVE }); // prettier-ignore
        } else {
          expectEval({ source, directives: [RobotDirective.NO_INDEX, directive], eval: EvalMethod.IS_NOT, evalDirectives: directive,               options: OptionFixture.RESTRICTIVE }); // prettier-ignore
          expectEval({ source, directives: [RobotDirective.NO_INDEX, directive], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.NO_INDEX, options: OptionFixture.UNRESTRICTIVE });
        }
      }
      expectEval({     source, directives: [RobotDirective.NONE, directive], eval: EvalMethod.IS_NOT, evalDirectives: directive,               options: OptionFixture.RESTRICTIVE }); // prettier-ignore
      expectEval({     source, directives: [RobotDirective.NONE, directive], eval: EvalMethod.IS,     evalDirectives: directive,               options: OptionFixture.UNRESTRICTIVE }); // prettier-ignore
      if (directive !== RobotDirective.INDEX) {
        expectEval({   source, directives: [RobotDirective.NONE, directive], eval: EvalMethod.IS,     evalDirectives: RobotDirective.NO_INDEX, options: OptionFixture.RESTRICTIVE }); // prettier-ignore
        if (directive === RobotDirective.FOLLOW) {
          expectEval({ source, directives: [RobotDirective.NONE, directive], eval: EvalMethod.IS,     evalDirectives: RobotDirective.NO_INDEX, options: OptionFixture.UNRESTRICTIVE }); // prettier-ignore
        } else {
          expectEval({ source, directives: [RobotDirective.NONE, directive], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.NO_INDEX, options: OptionFixture.UNRESTRICTIVE }); // prettier-ignore
        }
      }
      expectEval({     source, directives: [RobotDirective.NONE, directive], eval: EvalMethod.IS,     evalDirectives: RobotDirective.NONE,     options: OptionFixture.RESTRICTIVE }); // prettier-ignore
      expectEval({     source, directives: [RobotDirective.NONE, directive], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.NONE,     options: OptionFixture.UNRESTRICTIVE }); // prettier-ignore
    })
  );

  // This might seem redundant, but the order matters for unrestrictive mode
  (Object.entries(RobotDirectiveAffirmation) as Entries<typeof RobotDirectiveAffirmation>).forEach(([directive, invertedDirective]) =>
    it(`evaluates "${directive}"`, () =>
      OptionFixture.RESTRICTIVES.forEach(options => {
        expectEval({ source, options, directives: [], eval: EvalMethod.IS_NOT, evalDirectives: directive });
        expectEval({   source, options, directives: directive, eval: EvalMethod.IS,     evalDirectives: directive }); // prettier-ignore
        expectEval({   source, options, directives: directive, eval: EvalMethod.IS_NOT, evalDirectives: invertedDirective }); // prettier-ignore
        expectEval({   source, options, directives: directive, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.NONE }); // prettier-ignore
        if (directive !== RobotDirective.NO_ARCHIVE && directive !== RobotDirective.NO_CACHE && directive !== RobotDirective.NO_ODP) {
          expectEval({ source, options, directives: directive, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.ALL }); // prettier-ignore
        }
        expectEval({ source, options, directives: [invertedDirective, directive], eval: EvalMethod.IS, evalDirectives: directive });
        expectEval({ source, options, directives: [RobotDirective.NONE, directive], eval: EvalMethod.IS, evalDirectives: ResultFixture.FULLY_RESTRICTED });
      }))
  );

  // TODO: unrestrictive?
  it(`evaluates "${RobotDirective.INDEX_IF_EMBEDDED}"`, () =>
    OptionFixture.RESTRICTIVES.forEach(options => {
      expectEval({ source, options, directives: [], eval: EvalMethod.IS, evalDirectives: RobotDirective.INDEX_IF_EMBEDDED });
      expectEval({ source, options, directives: RobotDirective.NO_INDEX, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.INDEX_IF_EMBEDDED });
      expectEval({ source, options, directives: [RobotDirective.NO_INDEX, RobotDirective.INDEX_IF_EMBEDDED], eval: EvalMethod.IS, evalDirectives: RobotDirective.INDEX_IF_EMBEDDED });
      expectEval({ source, options, directives: [RobotDirective.INDEX_IF_EMBEDDED, RobotDirective.NO_INDEX], eval: EvalMethod.IS, evalDirectives: RobotDirective.INDEX_IF_EMBEDDED });
    }));

  // TODO: unrestrictive?
  it(`evaluates "${RobotDirective.MAX_IMAGE_PREVIEW}" (with maxImagePreview option)`, () => {
    const inputLarge = `${RobotDirective.MAX_IMAGE_PREVIEW}: ${MaxImagePreview.LARGE}`;
    const inputNone = `${RobotDirective.MAX_IMAGE_PREVIEW}: ${MaxImagePreview.NONE}`;
    const inputStandard = `${RobotDirective.MAX_IMAGE_PREVIEW}: ${MaxImagePreview.STANDARD}`;
    const optionLarge = { maxImagePreview: MaxImagePreview.LARGE } as const;
    const optionNone = { maxImagePreview: MaxImagePreview.NONE } as const;
    const optionStandard = { maxImagePreview: MaxImagePreview.STANDARD } as const;
    const optionUndefined = { maxImagePreview: undefined } as const;
    [[], inputStandard].forEach(directives => {
      expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW }); // prettier-ignore
      expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionUndefined }); // prettier-ignore
      expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionUndefined, evalOptions: optionStandard }); // prettier-ignore
      expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionStandard }); // prettier-ignore
      expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionStandard,  evalOptions: optionUndefined }); // prettier-ignore
      expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionLarge });
      expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionLarge,     evalOptions: optionUndefined }); // prettier-ignore
      expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionLarge,     evalOptions: optionStandard }); // prettier-ignore
      expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionNone });
      expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionNone,      evalOptions: optionUndefined }); // prettier-ignore
      expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionNone,      evalOptions: optionStandard }); // prettier-ignore
    });
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW });
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionUndefined });
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionUndefined, evalOptions: optionStandard });
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionStandard });
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionStandard,  evalOptions: optionUndefined }); // prettier-ignore
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionLarge });
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionLarge,     evalOptions: optionUndefined }); // prettier-ignore
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionLarge,     evalOptions: optionStandard }); // prettier-ignore
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionNone }); // prettier-ignore
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionNone,      evalOptions: optionUndefined }); // prettier-ignore
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionNone,      evalOptions: optionStandard }); // prettier-ignore
    expectEval({ source, directives: inputLarge, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW });
    expectEval({ source, directives: inputLarge, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionUndefined });
    expectEval({ source, directives: inputLarge, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionUndefined, evalOptions: optionStandard });
    expectEval({ source, directives: inputLarge, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionStandard });
    expectEval({ source, directives: inputLarge, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionStandard,  evalOptions: optionUndefined }); // prettier-ignore
    expectEval({ source, directives: inputLarge, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionLarge }); // prettier-ignore
    expectEval({ source, directives: inputLarge, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionLarge,     evalOptions: optionUndefined }); // prettier-ignore
    expectEval({ source, directives: inputLarge, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionLarge,     evalOptions: optionStandard }); // prettier-ignore
    expectEval({ source, directives: inputLarge, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionNone });
    expectEval({ source, directives: inputLarge, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionNone,      evalOptions: optionUndefined }); // prettier-ignore
    expectEval({ source, directives: inputLarge, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: optionNone,      evalOptions: optionStandard }); // prettier-ignore
    expectEval({ source, directives: [inputLarge, inputNone], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: { ...OptionFixture.RESTRICTIVE, ...optionNone } });
    expectEval({ source, directives: [inputStandard, inputLarge], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: { ...OptionFixture.RESTRICTIVE,   ...optionStandard } }); // prettier-ignore
    expectEval({ source, directives: [inputStandard, inputLarge], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: { ...OptionFixture.UNRESTRICTIVE, ...optionLarge } });
    expectEval({ source, directives: [inputLarge, inputStandard], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: { ...OptionFixture.RESTRICTIVE,   ...optionStandard } }); // prettier-ignore
    expectEval({ source, directives: [inputLarge, inputStandard], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW, options: { ...OptionFixture.UNRESTRICTIVE, ...optionStandard } });
    expectEval({ source, directives: `${RobotDirective.MAX_IMAGE_PREVIEW}: invalid`, eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_IMAGE_PREVIEW });
  });

  // Other cases for this directive are in other tests
  describe(`evaluates "${RobotDirective.MAX_SNIPPET}" (with maxSnippet option)`, () => {
    it('works', () => {
      const inputNone = `${RobotDirective.MAX_SNIPPET}: ${MaxSnippet.NONE}`;
      const inputTen = `${RobotDirective.MAX_SNIPPET}: 10`;
      const inputUnlimited = `${RobotDirective.MAX_SNIPPET}: ${MaxSnippet.UNLIMITED}`;
      const optionNone = { maxSnippet: MaxSnippet.NONE } as const;
      const optionTen = { maxSnippet: 10 } as const;
      const optionUndefined = { maxSnippet: undefined } as const;
      const optionUnlimited = { maxSnippet: MaxSnippet.UNLIMITED } as const;
      [[], inputUnlimited].forEach(directives => {
        expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET }); // prettier-ignore
        expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: optionUndefined }); // prettier-ignore
        expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: optionUndefined, evalOptions: optionUnlimited }); // prettier-ignore
        expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: optionUnlimited }); // prettier-ignore
        expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: optionUnlimited, evalOptions: optionUndefined }); // prettier-ignore
        expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: optionTen });
        expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: optionTen,       evalOptions: optionUndefined }); // prettier-ignore
        expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: optionTen,       evalOptions: optionUnlimited }); // prettier-ignore
        expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: optionNone });
        expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: optionNone,      evalOptions: optionUndefined }); // prettier-ignore
        expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: optionNone,      evalOptions: optionUnlimited }); // prettier-ignore
      });
      expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET });
      expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: optionUndefined });
      expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: optionUndefined, evalOptions: optionUnlimited });
      expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: optionUnlimited });
      expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: optionUnlimited, evalOptions: optionUndefined });
      expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: optionTen });
      expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: optionTen,       evalOptions: optionUndefined }); // prettier-ignore
      expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: optionTen,       evalOptions: optionUnlimited }); // prettier-ignore
      expectEval({ source, directives: inputNone, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: optionNone }); // prettier-ignore
      expectEval({ source, directives: inputNone, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: optionNone,      evalOptions: optionUndefined }); // prettier-ignore
      expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: optionNone,      evalOptions: optionUnlimited }); // prettier-ignore
      expectEval({ source, directives: inputTen, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET });
      expectEval({ source, directives: inputTen, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: optionUndefined });
      expectEval({ source, directives: inputTen, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: optionUndefined, evalOptions: optionUnlimited });
      expectEval({ source, directives: inputTen, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: optionUnlimited });
      expectEval({ source, directives: inputTen, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: optionUnlimited, evalOptions: optionUndefined });
      expectEval({ source, directives: inputTen, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: optionTen }); // prettier-ignore
      expectEval({ source, directives: inputTen, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_SNIPPET, options: optionTen,       evalOptions: optionUndefined }); // prettier-ignore
      expectEval({ source, directives: inputTen, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: optionTen,       evalOptions: optionUnlimited }); // prettier-ignore
      expectEval({ source, directives: inputTen, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: optionNone });
      expectEval({ source, directives: inputTen, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: optionNone,      evalOptions: optionUndefined }); // prettier-ignore
      expectEval({ source, directives: inputTen, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_SNIPPET, options: optionNone,      evalOptions: optionUnlimited }); // prettier-ignore
      expectEval({ source, directives: [inputTen, inputNone], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: { ...OptionFixture.RESTRICTIVE, ...optionNone } });
      expectEval({ source, directives: [inputUnlimited, inputTen], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: { ...OptionFixture.RESTRICTIVE,   ...optionTen } }); // prettier-ignore
      expectEval({ source, directives: [inputUnlimited, inputTen], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: { ...OptionFixture.UNRESTRICTIVE, ...optionTen } });
      expectEval({ source, directives: [inputTen, inputUnlimited], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: { ...OptionFixture.RESTRICTIVE,   ...optionTen } }); // prettier-ignore
      expectEval({ source, directives: [inputTen, inputUnlimited], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: { ...OptionFixture.UNRESTRICTIVE, ...optionUnlimited } });
      expectEval({ source, directives: [inputNone, RobotDirective.SNIPPET], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: { ...OptionFixture.RESTRICTIVE, ...optionNone } });
      expectEval({ source, directives: [inputNone, RobotDirective.SNIPPET], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET, options: OptionFixture.UNRESTRICTIVE });
      expectEval({ source, directives: [inputNone, RobotDirective.SNIPPET], eval: EvalMethod.IS, evalDirectives: RobotDirective.ALL, options: OptionFixture.UNRESTRICTIVE });
      expectEval({ source, directives: `${RobotDirective.MAX_SNIPPET}: invalid`, eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_SNIPPET });
    });
  });

  it(`evaluates "${RobotDirective.MAX_VIDEO_PREVIEW}" (with maxVideoPreview option)`, () => {
    const inputNone = `${RobotDirective.MAX_VIDEO_PREVIEW}: ${MaxVideoPreview.NONE}`;
    const inputTen = `${RobotDirective.MAX_VIDEO_PREVIEW}: 10`;
    const inputUnlimited = `${RobotDirective.MAX_VIDEO_PREVIEW}: ${MaxVideoPreview.UNLIMITED}`;
    const optionNone = { maxVideoPreview: MaxVideoPreview.NONE } as const;
    const optionTen = { maxVideoPreview: 10 } as const;
    const optionUndefined = { maxVideoPreview: undefined } as const;
    const optionUnlimited = { maxVideoPreview: MaxVideoPreview.UNLIMITED } as const;
    [[], inputUnlimited].forEach(directives => {
      expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW }); // prettier-ignore
      expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionUndefined }); // prettier-ignore
      expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionUndefined, evalOptions: optionUnlimited }); // prettier-ignore
      expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionUnlimited }); // prettier-ignore
      expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionUnlimited, evalOptions: optionUndefined }); // prettier-ignore
      expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionTen });
      expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionTen,       evalOptions: optionUndefined }); // prettier-ignore
      expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionTen,       evalOptions: optionUnlimited }); // prettier-ignore
      expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionNone });
      expectEval({ source, directives, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionNone,      evalOptions: optionUndefined }); // prettier-ignore
      expectEval({ source, directives, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionNone,      evalOptions: optionUnlimited }); // prettier-ignore
    });
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW });
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionUndefined });
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionUndefined, evalOptions: optionUnlimited });
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionUnlimited });
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionUnlimited, evalOptions: optionUndefined });
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionTen });
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionTen,       evalOptions: optionUndefined }); // prettier-ignore
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionTen,       evalOptions: optionUnlimited }); // prettier-ignore
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionNone }); // prettier-ignore
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionNone,      evalOptions: optionUndefined }); // prettier-ignore
    expectEval({ source, directives: inputNone, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionNone,      evalOptions: optionUnlimited }); // prettier-ignore
    expectEval({ source, directives: inputTen, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW });
    expectEval({ source, directives: inputTen, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionUndefined });
    expectEval({ source, directives: inputTen, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionUndefined, evalOptions: optionUnlimited });
    expectEval({ source, directives: inputTen, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionUnlimited });
    expectEval({ source, directives: inputTen, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionUnlimited, evalOptions: optionUndefined });
    expectEval({ source, directives: inputTen, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionTen }); // prettier-ignore
    expectEval({ source, directives: inputTen, eval: EvalMethod.IS,     evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionTen,       evalOptions: optionUndefined }); // prettier-ignore
    expectEval({ source, directives: inputTen, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionTen,       evalOptions: optionUnlimited }); // prettier-ignore
    expectEval({ source, directives: inputTen, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionNone });
    expectEval({ source, directives: inputTen, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionNone,      evalOptions: optionUndefined }); // prettier-ignore
    expectEval({ source, directives: inputTen, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: optionNone,      evalOptions: optionUnlimited }); // prettier-ignore
    expectEval({ source, directives: [inputTen, inputNone], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: { ...OptionFixture.RESTRICTIVE, ...optionNone } });
    expectEval({ source, directives: [inputUnlimited, inputTen], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: { ...OptionFixture.RESTRICTIVE,   ...optionTen } }); // prettier-ignore
    expectEval({ source, directives: [inputUnlimited, inputTen], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: { ...OptionFixture.UNRESTRICTIVE, ...optionTen } });
    expectEval({ source, directives: [inputTen, inputUnlimited], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: { ...OptionFixture.RESTRICTIVE,   ...optionTen } }); // prettier-ignore
    expectEval({ source, directives: [inputTen, inputUnlimited], eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW, options: { ...OptionFixture.UNRESTRICTIVE, ...optionUnlimited } });
    expectEval({ source, directives: `${RobotDirective.MAX_VIDEO_PREVIEW}: invalid`, eval: EvalMethod.IS, evalDirectives: RobotDirective.MAX_VIDEO_PREVIEW });
  });

  it(`evaluates "${RobotDirective.NO_SITELINKS_SEARCH_BOX}"`, () =>
    OptionFixture.RESTRICTIVES.forEach(options => {
      expectEval({ source, options, directives: [], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.NO_SITELINKS_SEARCH_BOX });
      expectEval({ source, options, directives: RobotDirective.NO_SITELINKS_SEARCH_BOX, eval: EvalMethod.IS, evalDirectives: RobotDirective.NO_SITELINKS_SEARCH_BOX });
    }));

  // Other cases for this directive are in other tests
  it(`evaluates "${RobotDirective.NONE}"`, () => expectEval({ source, directives: RobotDirective.NONE, eval: EvalMethod.IS, evalDirectives: ResultFixture.FULLY_RESTRICTED }));

  // Other cases for this directive are in other tests
  it(`evaluates "${RobotDirective.ALL}"`, () => {
    expectEval({ source, directives: RobotDirective.ALL, eval: EvalMethod.IS, evalDirectives: ResultFixture.DEFAULT, options: OptionFixture.RESTRICTIVE });
    expectEval({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX, RobotDirective.ALL], eval: EvalMethod.IS, evalDirectives: ResultFixture.FULLY_RESTRICTED, options: OptionFixture.RESTRICTIVE });
  });

  it(`evaluates "${RobotDirective.UNAVAILABLE_AFTER}" (with currentTime option)`, () => {
    const inputFuture = `${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.FUTURE_TIME}`;
    const inputPast = `${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.PAST_TIME}`;
    const optionBeforeFutureTime = (() => {
      const futureTime = Date.parse(GenericFixture.FUTURE_TIME);
      return { currentTime: () => futureTime - 1 };
    })();
    const optionUndefined = { currentTime: undefined };
    expectEval({ source, directives: [], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.UNAVAILABLE_AFTER });
    expectEval({ source, directives: [], eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.UNAVAILABLE_AFTER, options: optionUndefined });
    expectEval({ source, directives: inputPast, eval: EvalMethod.IS, evalDirectives: [RobotDirective.UNAVAILABLE_AFTER, ...ResultFixture.ONLY_FOLLOW] });
    expectEval({ source, directives: inputFuture, eval: EvalMethod.IS,     evalDirectives: ResultFixture.DEFAULT }); // prettier-ignore
    expectEval({ source, directives: inputFuture, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.UNAVAILABLE_AFTER });
    expectEval({ source, directives: inputFuture, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.UNAVAILABLE_AFTER, options: optionBeforeFutureTime });
    expectEval({ source, directives: inputFuture, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.UNAVAILABLE_AFTER, options: optionBeforeFutureTime, evalOptions: optionUndefined });
    expectEval({ source, directives: inputFuture, eval: EvalMethod.IS,     evalDirectives: RobotDirective.UNAVAILABLE_AFTER, options: optionBeforeFutureTime, evalOptions: OptionFixture.FUTURE_TIME }); // prettier-ignore
    expectEval({ source, directives: inputFuture, eval: EvalMethod.IS,     evalDirectives: ResultFixture.ONLY_FOLLOW,        options: optionBeforeFutureTime, evalOptions: OptionFixture.FUTURE_TIME }); // prettier-ignore
    expectEval({ source, directives: `${RobotDirective.UNAVAILABLE_AFTER}: invalid`, eval: EvalMethod.IS_NOT, evalDirectives: RobotDirective.UNAVAILABLE_AFTER });
  });

  // TODO: nested bot `.meta('googlebot', 'noindex, bingbot: nofollow')`
  // TODO: two different bots in one rules string with one userAgent
  it('evaluates bot agents (with userAgent option)', () => {
    expectEval({ source, bot: KnownBotName.GOOGLE_BOT, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], eval: EvalMethod.IS, evalDirectives: ResultFixture.FULLY_RESTRICTED, result: false });
    expectEval({ source, bot: KnownBotName.GOOGLE_BOT, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], eval: EvalMethod.IS, evalDirectives: ResultFixture.FULLY_RESTRICTED, options: OptionFixture.GOOGLE_BOT });
    expectEval({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], eval: EvalMethod.IS, evalDirectives: ResultFixture.FULLY_RESTRICTED, options: OptionFixture.GOOGLE_BOT });
    // All `source`s get the same input string
    expectEval({ source, directives: `${KnownBotName.GOOGLE_BOT}: ${[RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX].join(COMMA)}`, eval: EvalMethod.IS_NOT, evalDirectives: ResultFixture.FULLY_RESTRICTED });
    expectEval({ source, directives: `${KnownBotName.GOOGLE_BOT}: ${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.PAST_TIME}`, eval: EvalMethod.IS, evalDirectives: ResultFixture.ONLY_FOLLOW, result: false });
  });

  it('supports edge cases', () => {
    expectCheck({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], check: CheckMethod.IS, checkDirectives: ResultFixture.FULLY_RESTRICTED });
    expectCheck({ source, directives: [RobotDirective.NO_INDEX, RobotDirective.NO_FOLLOW], check: CheckMethod.IS, checkDirectives: ResultFixture.FULLY_RESTRICTED });
    expectCheck({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.FOLLOW, RobotDirective.NO_INDEX], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.FULLY_RESTRICTED });
    expectCheck({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.FOLLOW, RobotDirective.NO_INDEX], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.ONLY_FOLLOW });
    expectCheck({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX, RobotDirective.INDEX], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.FULLY_RESTRICTED });
    expectCheck({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX, RobotDirective.INDEX], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.ONLY_INDEX });
    expectCheck({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.FOLLOW, RobotDirective.NO_INDEX, RobotDirective.INDEX], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.FULLY_RESTRICTED });
    expectCheck({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.FOLLOW, RobotDirective.NO_INDEX, RobotDirective.INDEX], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.ONLY_FOLLOW_INDEX });
    expectCheck({ source, directives: [RobotDirective.NONE, RobotDirective.INDEX], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.FULLY_RESTRICTED });
    expectCheck({ source, directives: [RobotDirective.NONE, RobotDirective.INDEX], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.ONLY_INDEX });
  });

  it('evaluates unknown directives', () =>
    OptionFixture.RESTRICTIVES.forEach(options =>
      // @ts-expect-error -- unsupported value
      expectEval({ source, options, directives: GenericFixture.UNKNOWN_DIRECTIVE, eval: EvalMethod.IS, evalDirectives: GenericFixture.UNKNOWN_DIRECTIVE, result: false })
    ));
};

afterEach(() => vi.clearAllMocks());

it('has exports', () => {
  expectTypeOf<import('./index.ts').RobotDirectivesOptions>().toBeObject();
  return expect(import('./index.ts')).resolves.toMatchObject({
    default: RobotDirectives,
    KnownBotName,
    MaxImagePreview,
    MaxSnippet,
    MaxVideoPreview,
    RobotDirective,
    RobotDirectiveAffirmation,
    RobotDirectiveNegation,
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

    it('can accept content without a name', () =>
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

    it(`accepts bot prefixes within content (when name is "${GenericFixture.ROBOTS}")`, () => {
      const directives = `${RobotDirective.NO_FOLLOW}, ${KnownBotName.GOOGLE_BOT}: ${RobotDirective.NO_INDEX}`;
      [
        new RobotDirectives().meta(directives),
        new RobotDirectives().meta(GenericFixture.ROBOTS, directives), // Keep array multiline
      ].forEach(instance => {
        expect(instance.is([RobotDirective.NO_FOLLOW, RobotDirective.INDEX])).toBe(true);
        expect(instance.is([RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], OptionFixture.GOOGLE_BOT)).toBe(true);
      });
    });

    it('accepts only bot name prefixes matching the name', () => {
      const directives = `${KnownBotName.BING_BOT}: ${RobotDirective.NO_FOLLOW}, ${KnownBotName.GOOGLE_BOT}: ${RobotDirective.NO_INDEX}`;
      expectEval({ source: SourceMethod.META, bot: KnownBotName.GOOGLE_BOT, directives, eval: EvalMethod.IS, evalDirectives: [RobotDirective.FOLLOW, RobotDirective.NO_INDEX], options: OptionFixture.GOOGLE_BOT });
      expectEval({ source: SourceMethod.META, bot: KnownBotName.GOOGLE_BOT, directives, eval: EvalMethod.IS_NOT, evalDirectives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], options: OptionFixture.BING_BOT });
    });

    it(`ignores "${GenericFixture.ROBOTS}" bot name prefixes within content`, () => {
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

    // TODO: evaluates multiple directives with an argument ?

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
    expect(handler).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
    handler.mockClear();
    instance.meta(GenericFixture.UNKNOWN_DIRECTIVE);
    expect(handler).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
  });
});
