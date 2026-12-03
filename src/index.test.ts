import { COMMA, MaxImagePreview, RobotDirectiveAffirmation, RobotDirectiveNegation, ROBOTS } from './constants.ts';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import type { Entries } from 'type-fest';
import parseRules from './parseRules.ts';
import RobotDirectives, { RobotDirective, type RobotDirectivesOptions } from './index.ts';

const GenericFixture = {
  EMPTY_STRING: '',
  FUTURE_TIME: '1-Jan-3000 00:00:00 EST',
  GOOGLE_BOT: 'googlebot',
  PAST_TIME: '1-Jan-2000 00:00:00 EST',
  ROBOTS,
  UNKNOWN_DIRECTIVE: 'unknown123',
} as const;

const OptionFixture = {
  FUTURE_TIME: { currentTime: () => Date.parse(GenericFixture.FUTURE_TIME) },
  GOOGLE_BOT: { userAgent: 'Googlebot/2.1' },
  RESTRICTIVE: { restrictive: true },
  UNRESTRICTIVE: { restrictive: () => false },
} as const satisfies Record<string, RobotDirectivesOptions>;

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
enum CheckMethod {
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
  [C in CheckMethod]: {
    /** An optional prefix for {@link ExpectPredicateOptions.directives | directives}. */
    bot?: string;
    /** The {@link RobotDirectives} instance method (name) to call for evaluating {@link ExpectPredicateOptions.directives | directives}. */
    check: C;
    /** The directives argument for {@link ExpectPredicateOptions.check | check}. */
    checkDirectives: Parameters<RobotDirectives[C]>[0];
    /** The options passed to {@link ExpectPredicateOptions.check | check}. */
    checkOptions?: RobotDirectivesOptions;
    /** The directive(s) to be stringified for parsing and evaluating. */
    directives: (RobotDirective | string)[] | RobotDirective | string;
    /** The options passed to {@link RobotDirectives}. */
    options?: RobotDirectivesOptions;
    /**
     * The expected result of the {@link ExpectPredicateOptions.check | check} call.
     * @default true
     */
    result?: boolean;
    /** The {@link RobotDirectives} instance method (name) to call for parsing {@link ExpectPredicateOptions.directives | directives}. */
    source: SourceMethod;
  };
}[CheckMethod];

/**
 * Creates an expectation for a {@link RobotDirectives} evaluating predicate method.
 */
const expectCheck = ({ bot, directives, options, check, checkDirectives, checkOptions, result = true, source }: ExpectPredicateOptions) => {
  const instance = new RobotDirectives(options);
  const directiveString = Array.isArray(directives) ? directives.join(COMMA) : directives;
  const botPrefixedDirectiveString = `${bot ? `${bot}: ` : GenericFixture.EMPTY_STRING}${directiveString}`;
  switch (source) {
    case SourceMethod.HEADER:
      instance.header(botPrefixedDirectiveString);
      break;
    case SourceMethod.META:
      instance.meta(bot ?? GenericFixture.ROBOTS, directiveString);
      break;
    case SourceMethod.RULES:
      instance.rules(parseRules(botPrefixedDirectiveString, options));
      break;
  }
  return expect(
    instance[check](
      // @ts-expect-error -- the correlation between `check` and `checkDirectives` is lost
      checkDirectives,
      checkOptions
    ),
    `${source}('${botPrefixedDirectiveString}').${check}('${Array.isArray(checkDirectives) ? checkDirectives.join(COMMA) : checkDirectives}')`
  ).toBe(result);
};

const tests = (source: SourceMethod) => {
  (Object.entries(RobotDirectiveNegation) as Entries<typeof RobotDirectiveNegation>).forEach(([directive, invertedDirective]) =>
    it(`evaluates "${directive}"`, () => {
      expectCheck({ source, directives: [], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });
      expectCheck({ source, directives: [], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });
      expectCheck({ source, directives: directive, options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });
      expectCheck({ source, directives: directive, options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });
      expectCheck({ source, directives: directive, options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: invertedDirective });
      expectCheck({ source, directives: directive, options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: invertedDirective });
      expectCheck({ source, directives: directive, options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.ALL });
      expectCheck({ source, directives: directive, options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.ALL });
      expectCheck({ source, directives: [invertedDirective, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: directive });
      expectCheck({ source, directives: [invertedDirective, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });
      if (directive === RobotDirective.ARCHIVE || directive === RobotDirective.CACHE || directive === RobotDirective.ODP) {
        expectCheck({ source, directives: [invertedDirective, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.ALL });
      } else {
        expectCheck({ source, directives: [invertedDirective, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.ALL });
      }
      if (directive === RobotDirective.INDEX) {
        expectCheck({ source, directives: [invertedDirective, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.ALL });
      } else {
        expectCheck({ source, directives: [invertedDirective, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.ALL });
        expectCheck({ source, directives: [RobotDirective.NO_INDEX, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });
        expectCheck({ source, directives: [RobotDirective.NO_INDEX, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.NO_INDEX });
        expectCheck({ source, directives: [RobotDirective.NO_INDEX, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.ALL });
        expectCheck({ source, directives: [RobotDirective.NO_INDEX, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.ALL });
        if (directive === RobotDirective.FOLLOW) {
          expectCheck({ source, directives: [RobotDirective.NO_INDEX, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });
          expectCheck({ source, directives: [RobotDirective.NO_INDEX, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.NO_INDEX });
        } else {
          expectCheck({ source, directives: [RobotDirective.NO_INDEX, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: directive });
          expectCheck({ source, directives: [RobotDirective.NO_INDEX, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.NO_INDEX });
        }
      }
      expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: directive });
      expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });
      if (directive !== RobotDirective.INDEX) {
        expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.NO_INDEX });
        if (directive === RobotDirective.FOLLOW) {
          expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.NO_INDEX });
        } else {
          expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.NO_INDEX });
        }
      }
      expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.ALL });
      expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.ALL });
      expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.NONE });
      expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.NONE });
    })
  );

  // This might seem redundant, but the order matters for unrestrictive mode
  (Object.entries(RobotDirectiveAffirmation) as Entries<typeof RobotDirectiveAffirmation>).forEach(([directive, invertedDirective]) =>
    it(`evaluates "${directive}"`, () => {
      expectCheck({ source, directives: [], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: directive });
      expectCheck({ source, directives: [], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: directive });
      expectCheck({ source, directives: directive, options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });
      expectCheck({ source, directives: directive, options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });
      expectCheck({ source, directives: directive, options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: invertedDirective });
      expectCheck({ source, directives: directive, options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: invertedDirective });
      expectCheck({ source, directives: directive, options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.NONE });
      expectCheck({ source, directives: directive, options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.NONE });
      if (directive !== RobotDirective.NO_ARCHIVE && directive !== RobotDirective.NO_CACHE && directive !== RobotDirective.NO_ODP) {
        expectCheck({ source, directives: directive, options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.ALL });
        expectCheck({ source, directives: directive, options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.ALL });
      }
      expectCheck({ source, directives: [invertedDirective, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });
      expectCheck({ source, directives: [invertedDirective, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });
      expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.FULLY_RESTRICTED });
      expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.FULLY_RESTRICTED });
    })
  );

  it(`evaluates "${RobotDirective.INDEX_IF_EMBEDDED}"`, () =>
    [OptionFixture.RESTRICTIVE, OptionFixture.UNRESTRICTIVE].forEach(options => {
      expectCheck({ source, options, directives: [], check: CheckMethod.IS, checkDirectives: RobotDirective.INDEX_IF_EMBEDDED });
      expectCheck({ source, options, directives: RobotDirective.NO_INDEX, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.INDEX_IF_EMBEDDED });
      expectCheck({ source, options, directives: [RobotDirective.NO_INDEX, RobotDirective.INDEX_IF_EMBEDDED], check: CheckMethod.IS, checkDirectives: RobotDirective.INDEX_IF_EMBEDDED });
      expectCheck({ source, options, directives: [RobotDirective.INDEX_IF_EMBEDDED, RobotDirective.NO_INDEX], check: CheckMethod.IS, checkDirectives: RobotDirective.INDEX_IF_EMBEDDED });
    }));

  // TODO
  it(`evaluates "${RobotDirective.MAX_IMAGE_PREVIEW}"`, () => {});

  // TODO
  it(`evaluates "${RobotDirective.MAX_SNIPPET}"`, () => {});

  // TODO
  it(`evaluates "${RobotDirective.MAX_VIDEO_PREVIEW}"`, () => {});

  it(`evaluates "${RobotDirective.NO_SITELINKS_SEARCH_BOX}"`, () => {
    expectCheck({ source, directives: [], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.NO_SITELINKS_SEARCH_BOX });
    expectCheck({ source, directives: [], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.NO_SITELINKS_SEARCH_BOX });
    expectCheck({ source, directives: RobotDirective.NO_SITELINKS_SEARCH_BOX, options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.NO_SITELINKS_SEARCH_BOX });
    expectCheck({ source, directives: RobotDirective.NO_SITELINKS_SEARCH_BOX, options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.NO_SITELINKS_SEARCH_BOX });
  });

  // Other cases for this directive are in other tests
  it(`evaluates "${RobotDirective.NONE}"`, () => expectCheck({ source, directives: RobotDirective.NONE, check: CheckMethod.IS, checkDirectives: ResultFixture.FULLY_RESTRICTED }));

  // Other cases for this directive are in other tests
  it(`evaluates "${RobotDirective.ALL}"`, () => {
    expectCheck({ source, directives: RobotDirective.ALL, options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.DEFAULT });
    expectCheck({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX, RobotDirective.ALL], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.FULLY_RESTRICTED });
  });

  it(`evaluates "${RobotDirective.UNAVAILABLE_AFTER}" (with currentTime)`, () => {
    expectCheck({ source, directives: `${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.PAST_TIME}`, check: CheckMethod.IS, checkDirectives: ResultFixture.ONLY_FOLLOW });
    expectCheck({ source, directives: `${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.FUTURE_TIME}`, check: CheckMethod.IS, checkDirectives: ResultFixture.DEFAULT });
    expectCheck({ source, directives: `${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.FUTURE_TIME}`, check: CheckMethod.IS, checkDirectives: ResultFixture.ONLY_FOLLOW, options: OptionFixture.FUTURE_TIME });
  });

  it('evaluates bot agents', () => {
    expectCheck({ source, bot: GenericFixture.GOOGLE_BOT, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], check: CheckMethod.IS, checkDirectives: ResultFixture.FULLY_RESTRICTED, result: false });
    expectCheck({ source, bot: GenericFixture.GOOGLE_BOT, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], check: CheckMethod.IS, checkDirectives: ResultFixture.FULLY_RESTRICTED, options: OptionFixture.GOOGLE_BOT });
    expectCheck({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], options: OptionFixture.GOOGLE_BOT, check: CheckMethod.IS, checkDirectives: ResultFixture.FULLY_RESTRICTED });
    // All `source`s get the same input string
    expectCheck({ source, directives: `${GenericFixture.GOOGLE_BOT}: ${[RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX].join(COMMA)}`, check: CheckMethod.IS, checkDirectives: ResultFixture.FULLY_RESTRICTED, result: false });
    expectCheck({ source, directives: `${GenericFixture.GOOGLE_BOT}: ${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.PAST_TIME}`, check: CheckMethod.IS, checkDirectives: ResultFixture.ONLY_FOLLOW, result: false });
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

  it('evaluates unknown directives', () => {
    // @ts-expect-error -- unsupported value
    expectCheck({ source, directives: GenericFixture.UNKNOWN_DIRECTIVE, check: CheckMethod.IS, checkDirectives: GenericFixture.UNKNOWN_DIRECTIVE, result: false });
    // @ts-expect-error -- unsupported value
    expectCheck({ source, directives: GenericFixture.UNKNOWN_DIRECTIVE, check: CheckMethod.IS, checkDirectives: GenericFixture.UNKNOWN_DIRECTIVE, result: false, options: OptionFixture.UNRESTRICTIVE });
  });
};

it('has exports', () => {
  expectTypeOf<import('./index.ts').RobotDirectivesOptions>().toBeObject();
  return expect(import('./index.ts')).resolves.toMatchObject({
    default: RobotDirectives,
    RobotDirective,
    RobotDirectiveAffirmation,
    RobotDirectiveNegation,
    ROBOTS,
  });
});

describe('header() / meta() / rules()', () =>
  it('returns a reference to the class', () => {
    expect(new RobotDirectives().header(GenericFixture.EMPTY_STRING)).toBeInstanceOf(RobotDirectives);
    expect(new RobotDirectives().meta(GenericFixture.ROBOTS, GenericFixture.EMPTY_STRING)).toBeInstanceOf(RobotDirectives);
    expect(new RobotDirectives().rules([])).toBeInstanceOf(RobotDirectives);
  }));

// TODO: custom options
describe('is() / isNot()', () => {
  it('evaluates unknown directives', () =>
    [GenericFixture.UNKNOWN_DIRECTIVE, [GenericFixture.UNKNOWN_DIRECTIVE]].forEach(directives => {
      // @ts-expect-error -- unsupported value
      expect(new RobotDirectives().is(directives)).toBe(false);
      // @ts-expect-error -- unsupported value
      expect(new RobotDirectives().isNot(directives)).toBe(true);
    }));

  describe('with header()', () => {
    tests(SourceMethod.HEADER);

    it('can be called multiple times', () => {
      const instance = new RobotDirectives();
      instance.header(RobotDirective.NO_FOLLOW);
      instance.header(`${GenericFixture.GOOGLE_BOT}: ${RobotDirective.NO_INDEX}`);
      instance.header(RobotDirective.FOLLOW);
      expect(instance.is([RobotDirective.NO_FOLLOW, RobotDirective.INDEX])).toBe(true);
    });
  });

  describe('with meta()', () => {
    tests(SourceMethod.META);

    it('can be called multiple times', () => {
      const instance = new RobotDirectives();
      instance.meta(GenericFixture.ROBOTS, RobotDirective.NO_FOLLOW);
      instance.meta(GenericFixture.GOOGLE_BOT, RobotDirective.NO_INDEX);
      instance.meta(GenericFixture.ROBOTS, RobotDirective.FOLLOW);
      expect(instance.is([RobotDirective.NO_FOLLOW, RobotDirective.INDEX])).toBe(true);
    });
  });

  describe('with rules()', () => {
    tests(SourceMethod.RULES);

    it('can be called multiple times', () => {
      const instance = new RobotDirectives();
      instance.rules(parseRules(RobotDirective.NO_FOLLOW));
      instance.rules(parseRules(`${GenericFixture.GOOGLE_BOT}: ${RobotDirective.NO_INDEX}`));
      instance.rules(parseRules(RobotDirective.FOLLOW));
      expect(instance.is([RobotDirective.NO_FOLLOW, RobotDirective.INDEX])).toBe(true);
    });
  });

  describe('with header() + meta() + rules()', () => {
    it('evaluates empty input to a default', () => {
      const instance = new RobotDirectives();
      instance.header(GenericFixture.EMPTY_STRING);
      instance.meta(GenericFixture.ROBOTS, GenericFixture.EMPTY_STRING);
      instance.rules(parseRules(GenericFixture.EMPTY_STRING));
      expect(instance.is(ResultFixture.DEFAULT)).toBe(true);
    });

    it('evaluates unknown directives', () => {
      const instance = new RobotDirectives();
      instance.header(GenericFixture.UNKNOWN_DIRECTIVE);
      instance.meta(GenericFixture.ROBOTS, GenericFixture.UNKNOWN_DIRECTIVE);
      instance.rules(parseRules(GenericFixture.UNKNOWN_DIRECTIVE));
      // @ts-expect-error -- unsupported value
      expect(instance.is(GenericFixture.UNKNOWN_DIRECTIVE)).toBe(false);
    });

    it('accepts redundant directives', () => {
      const instance = new RobotDirectives();
      instance.header(RobotDirective.NO_CACHE);

      instance.header(RobotDirective.NO_FOLLOW);
      instance.meta(GenericFixture.ROBOTS, RobotDirective.NO_FOLLOW);
      instance.rules(parseRules(RobotDirective.NO_FOLLOW));
      expect(instance.is(RobotDirective.NO_FOLLOW)).toBe(true);
      expect(instance.is(RobotDirective.NO_CACHE)).toBe(true);

      instance.header(RobotDirective.NO_FOLLOW);
      instance.meta(GenericFixture.ROBOTS, RobotDirective.NO_FOLLOW);
      instance.rules(parseRules(RobotDirective.NO_FOLLOW));
      expect(instance.is(RobotDirective.NO_FOLLOW)).toBe(true);
      expect(instance.is(RobotDirective.NO_CACHE)).toBe(true);
    });

    it('works', () => {
      const instance = new RobotDirectives();
      instance.header(RobotDirective.NO_FOLLOW);
      instance.meta(GenericFixture.GOOGLE_BOT, [RobotDirective.FOLLOW, RobotDirective.NO_INDEX].join(COMMA));
      instance.rules(parseRules(`${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.FUTURE_TIME}`));
      expect(instance.is([RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], OptionFixture.GOOGLE_BOT)).toBe(true);
      expect(instance.is(ResultFixture.FULLY_RESTRICTED, { ...OptionFixture.FUTURE_TIME, ...OptionFixture.GOOGLE_BOT })).toBe(true);
    });
  });
});

describe('oneIs()', () =>
  it('works', () => {
    expect(new RobotDirectives().header(RobotDirective.NO_FOLLOW).oneIs([RobotDirective.FOLLOW, RobotDirective.NO_FOLLOW])).toBe(true);
    expect(new RobotDirectives().header(RobotDirective.NO_FOLLOW).oneIs([RobotDirective.NO_FOLLOW, RobotDirective.FOLLOW])).toBe(true);
    expect(new RobotDirectives().header(RobotDirective.NO_CACHE).oneIs([RobotDirective.CACHE, RobotDirective.NO_FOLLOW])).toBe(false);
  }));

describe('oneIsNot()', () =>
  it('works', () => {
    expect(new RobotDirectives().header(RobotDirective.NO_FOLLOW).oneIsNot([RobotDirective.FOLLOW, RobotDirective.NO_FOLLOW])).toBe(true);
    expect(new RobotDirectives().header(RobotDirective.NO_FOLLOW).oneIsNot([RobotDirective.NO_FOLLOW, RobotDirective.FOLLOW])).toBe(true);
    expect(new RobotDirectives().header(RobotDirective.NO_CACHE).oneIsNot([RobotDirective.NO_CACHE, RobotDirective.FOLLOW])).toBe(false);
  }));

describe('onParseError()', () => {
  it('returns a reference to the class', () => expect(new RobotDirectives().onParseError(() => {})).toBeInstanceOf(RobotDirectives));

  it('works', () => {
    const handler = vi.fn();
    const instance = new RobotDirectives().onParseError(handler);
    instance.header(GenericFixture.UNKNOWN_DIRECTIVE);
    expect(handler).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
    handler.mockClear();
    instance.meta(GenericFixture.ROBOTS, GenericFixture.UNKNOWN_DIRECTIVE);
    expect(handler).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
  });
});
