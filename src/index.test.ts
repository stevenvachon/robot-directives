import { COMMA, ROBOTS } from './constants.ts';
import { describe, expect, it } from 'vitest';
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
  ALL_IS_WRITABLE: { allIsReadonly: false, restrictive: false },
  FUTURE_TIME: { currentTime: () => Date.parse('jan 1 3001') },
  GOOGLE_BOT: { userAgent: 'Googlebot/2.1' },
  RESTRICTIVE: { restrictive: true },
  UNRESTRICTIVE: { restrictive: false },
} as const satisfies Record<string, RobotDirectivesOptions>;

const ResultFixture = (() => {
  const { ALL, ARCHIVE, CACHE, FOLLOW, IMAGE_INDEX, INDEX, NO_ARCHIVE, NO_CACHE, NO_FOLLOW, NO_IMAGE_INDEX, NO_INDEX, NO_ODP, NO_SNIPPET, NO_TRANSLATE, NONE, ODP, SNIPPET, TRANSLATE } = RobotDirective;
  return {
    ALL:          [ALL,    ARCHIVE,    CACHE,    FOLLOW,    IMAGE_INDEX,    INDEX,    ODP,    SNIPPET,    TRANSLATE      ], // prettier-ignore
    FOLLOW_INDEX: [     NO_ARCHIVE, NO_CACHE,    FOLLOW, NO_IMAGE_INDEX,    INDEX, NO_ODP, NO_SNIPPET, NO_TRANSLATE      ], // prettier-ignore
    INDEX:        [     NO_ARCHIVE, NO_CACHE, NO_FOLLOW, NO_IMAGE_INDEX,    INDEX, NO_ODP, NO_SNIPPET, NO_TRANSLATE      ], // prettier-ignore
    NO_INDEX:     [     NO_ARCHIVE, NO_CACHE,    FOLLOW, NO_IMAGE_INDEX, NO_INDEX, NO_ODP, NO_SNIPPET, NO_TRANSLATE      ], // prettier-ignore
    NONE:         [     NO_ARCHIVE, NO_CACHE, NO_FOLLOW, NO_IMAGE_INDEX, NO_INDEX, NO_ODP, NO_SNIPPET, NO_TRANSLATE, NONE], // prettier-ignore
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
}

type ExpectPredicateOptions = {
  [C in CheckMethod]: {
    /** An optional prefix for {@link ExpectPredicateOptions.directives | directives}. */
    bot?: string;
    /** The {@link RobotDirectives} instance method (name) to call for evaluating {@link ExpectPredicateOptions.directives | directives}. */
    check: C;
    /** The directives argument for {@link ExpectPredicateOptions.check | check}. */
    checkDirectives: Parameters<RobotDirectives[C]>[0];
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
const expectCheck = ({ bot, directives, options, check, checkDirectives, result = true, source }: ExpectPredicateOptions) => {
  const instance = new RobotDirectives(options);
  const directiveString = Array.isArray(directives) ? directives.join(COMMA) : directives;
  if (source === SourceMethod.HEADER) {
    instance.header(`${bot ? `${bot}: ` : GenericFixture.EMPTY_STRING}${directiveString}`);
  } else {
    instance.meta(bot ?? GenericFixture.ROBOTS, directiveString);
  }
  // Silly TypeScript workaround
  switch (check) {
    case CheckMethod.IS:
    case CheckMethod.IS_NOT:
      return expect(instance[check](checkDirectives)).toBe(result); // Yes, identical!
    case CheckMethod.ONE_IS:
    case CheckMethod.ONE_IS_NOT:
      return expect(instance[check](checkDirectives)).toBe(result); // Yes, identical!
  }
};

const tests = (source: SourceMethod) => {
  it(`evaluates empty input to "${RobotDirective.ALL}"`, () => {
    expectCheck({ source, directives: [], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.ALL });
    expectCheck({ source, directives: [], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.ALL });
    // Random directive
    expectCheck({ source, directives: [], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.FOLLOW });
    expectCheck({ source, directives: [], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.FOLLOW });
  });

  (
    [
      { directive: RobotDirective.ARCHIVE, invertedDirective: RobotDirective.NO_ARCHIVE },
      { directive: RobotDirective.CACHE, invertedDirective: RobotDirective.NO_CACHE },
      { directive: RobotDirective.FOLLOW, invertedDirective: RobotDirective.NO_FOLLOW },
      { directive: RobotDirective.IMAGE_INDEX, invertedDirective: RobotDirective.NO_IMAGE_INDEX },
      { directive: RobotDirective.INDEX, invertedDirective: RobotDirective.NO_INDEX },
      { directive: RobotDirective.ODP, invertedDirective: RobotDirective.NO_ODP },
      { directive: RobotDirective.SNIPPET, invertedDirective: RobotDirective.NO_SNIPPET },
      { directive: RobotDirective.TRANSLATE, invertedDirective: RobotDirective.NO_TRANSLATE },
    ] as const
  ).forEach(({ directive, invertedDirective }) =>
    it(`supports "${directive}"`, () => {
      expectCheck({ source, directives: [directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });
      expectCheck({ source, directives: [directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });
      expectCheck({ source, directives: [directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: invertedDirective });
      expectCheck({ source, directives: [directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: invertedDirective });
      expectCheck({ source, directives: [directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.ALL });
      expectCheck({ source, directives: [directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.ALL });

      expectCheck({ source, directives: [invertedDirective, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: directive });
      expectCheck({ source, directives: [invertedDirective, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });
      expectCheck({ source, directives: [invertedDirective, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.ALL });

      if (directive === RobotDirective.INDEX) {
        expectCheck({ source, directives: [invertedDirective, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.ALL });
      } else {
        expectCheck({ source, directives: [invertedDirective, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.ALL });

        // TODO: next line will need to be IS for FOLLOW when new resolver is implemented
        expectCheck({ source, directives: [RobotDirective.NO_INDEX, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: directive });
        expectCheck({ source, directives: [RobotDirective.NO_INDEX, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });
        expectCheck({ source, directives: [RobotDirective.NO_INDEX, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.NO_INDEX });
        // TODO: next line will need to be IS for FOLLOW when new resolver is implemented
        expectCheck({ source, directives: [RobotDirective.NO_INDEX, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.NO_INDEX });
        expectCheck({ source, directives: [RobotDirective.NO_INDEX, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.ALL });
        expectCheck({ source, directives: [RobotDirective.NO_INDEX, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.ALL });
      }

      expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: directive });
      expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });

      if (directive !== RobotDirective.INDEX) {
        expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.NO_INDEX });
        // TODO: next line will need to be IS for FOLLOW when new resolver is implemented
        expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.NO_INDEX });
      }

      expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.ALL });
      expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.ALL });
      expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: RobotDirective.NONE });
      expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.NONE });
    })
  );

  // This might seem redundant, but the order matters for unrestricted mode
  (
    [
      { directive: RobotDirective.NO_ARCHIVE, invertedDirective: RobotDirective.ARCHIVE },
      { directive: RobotDirective.NO_CACHE, invertedDirective: RobotDirective.CACHE },
      { directive: RobotDirective.NO_FOLLOW, invertedDirective: RobotDirective.FOLLOW },
      { directive: RobotDirective.NO_IMAGE_INDEX, invertedDirective: RobotDirective.IMAGE_INDEX },
      { directive: RobotDirective.NO_INDEX, invertedDirective: RobotDirective.INDEX },
      { directive: RobotDirective.NO_ODP, invertedDirective: RobotDirective.ODP }, // TODO: legacy; may need rethinking
      { directive: RobotDirective.NO_SNIPPET, invertedDirective: RobotDirective.SNIPPET },
      { directive: RobotDirective.NO_TRANSLATE, invertedDirective: RobotDirective.TRANSLATE },
    ] as const
  ).forEach(({ directive, invertedDirective }) =>
    it(`supports "${directive}"`, () => {
      expectCheck({ source, directives: [directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });
      expectCheck({ source, directives: [directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });
      expectCheck({ source, directives: [directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: invertedDirective });
      expectCheck({ source, directives: [directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: invertedDirective });
      expectCheck({ source, directives: [directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.ALL });
      expectCheck({ source, directives: [directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.ALL });
      expectCheck({ source, directives: [directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.NONE });
      expectCheck({ source, directives: [directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS_NOT, checkDirectives: RobotDirective.NONE });

      expectCheck({ source, directives: [invertedDirective, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });
      expectCheck({ source, directives: [invertedDirective, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: directive });

      expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.NONE });
      expectCheck({ source, directives: [RobotDirective.NONE, directive], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.NONE });
    })
  );

  // Other cases for this directive are in other tests
  it(`supports "${RobotDirective.NONE}"`, () => expectCheck({ source, directives: [RobotDirective.NONE], check: CheckMethod.IS, checkDirectives: ResultFixture.NONE }));

  // Other cases for this directive are in other tests
  it(`supports "${RobotDirective.ALL}"`, () => {
    expectCheck({ source, directives: [RobotDirective.ALL], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.ALL });
    expectCheck({ source, directives: [RobotDirective.ALL], options: OptionFixture.ALL_IS_WRITABLE, check: CheckMethod.IS, checkDirectives: ResultFixture.ALL });

    expectCheck({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX, RobotDirective.ALL], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.NONE });
    expectCheck({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX, RobotDirective.ALL], options: OptionFixture.ALL_IS_WRITABLE, check: CheckMethod.IS, checkDirectives: ResultFixture.ALL });
  });

  it(`supports "${RobotDirective.UNAVAILABLE_AFTER}"`, () => {
    expectCheck({ source, directives: [`${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.PAST_TIME}`], check: CheckMethod.IS, checkDirectives: ResultFixture.NO_INDEX });
    expectCheck({ source, directives: [`${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.FUTURE_TIME}`], check: CheckMethod.IS, checkDirectives: ResultFixture.NO_INDEX, result: false });
    // TODO: needs support for is() options
    //expectCheck({ source, directives: [`${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.FUTURE_TIME}`], source , resultIs:ResultFixture.NO_INDEX, OptionFixture.FUTURE_TIME});
  });

  it('supports specific bot agents', () => {
    expectCheck({ source, bot: GenericFixture.GOOGLE_BOT, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], check: CheckMethod.IS, checkDirectives: ResultFixture.NONE, result: false });

    expectCheck({ source, bot: GenericFixture.GOOGLE_BOT, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], options: OptionFixture.GOOGLE_BOT, check: CheckMethod.IS, checkDirectives: ResultFixture.NONE });

    expectCheck({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], options: OptionFixture.GOOGLE_BOT, check: CheckMethod.IS, checkDirectives: ResultFixture.NONE });

    // TODO: why did I need to concat this?
    expectCheck({ source, directives: `${GenericFixture.GOOGLE_BOT}: ${[RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX].join(COMMA)}`, check: CheckMethod.IS, checkDirectives: ResultFixture.NONE, result: false });

    expectCheck({ source, directives: `${GenericFixture.GOOGLE_BOT}: ${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.PAST_TIME}`, check: CheckMethod.IS, checkDirectives: ResultFixture.NO_INDEX, result: false });
  });

  it('supports edge cases', () => {
    expectCheck({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], check: CheckMethod.IS, checkDirectives: ResultFixture.NONE });
    expectCheck({ source, directives: [RobotDirective.NO_INDEX, RobotDirective.NO_FOLLOW], check: CheckMethod.IS, checkDirectives: ResultFixture.NONE });

    expectCheck({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.FOLLOW, RobotDirective.NO_INDEX], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.NONE });
    expectCheck({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.FOLLOW, RobotDirective.NO_INDEX], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.NO_INDEX });

    expectCheck({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX, RobotDirective.INDEX], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.NONE });
    expectCheck({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX, RobotDirective.INDEX], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.INDEX });

    expectCheck({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.FOLLOW, RobotDirective.NO_INDEX, RobotDirective.INDEX], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.NONE });
    expectCheck({ source, directives: [RobotDirective.NO_FOLLOW, RobotDirective.FOLLOW, RobotDirective.NO_INDEX, RobotDirective.INDEX], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.FOLLOW_INDEX });

    expectCheck({ source, directives: [RobotDirective.NONE, RobotDirective.INDEX], options: OptionFixture.RESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.NONE });
    expectCheck({ source, directives: [RobotDirective.NONE, RobotDirective.INDEX], options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: ResultFixture.INDEX });
  });

  it('supports whitespace between directives', () => {
    expectCheck({ source, directives: 'nofollow,noindex,none', check: CheckMethod.IS, checkDirectives: ResultFixture.NONE });
    expectCheck({ source, directives: ' nofollow,  noindex ,none ', check: CheckMethod.IS, checkDirectives: ResultFixture.NONE });
  });

  // https://github.com/stevenvachon/robot-directives/pull/1
  it('does not support invalid directives', () => expectCheck({ source, directives: 'nofollow,noindex,\nnone', check: CheckMethod.ONE_IS, checkDirectives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX, RobotDirective.NONE], result: false }));

  it('does not support unknown directives', () => {
    // @ts-expect-error -- unsupported value
    expectCheck({ source, directives: GenericFixture.UNKNOWN_DIRECTIVE, check: CheckMethod.IS, checkDirectives: GenericFixture.UNKNOWN_DIRECTIVE, result: false });
    // @ts-expect-error -- unsupported value
    expectCheck({ source, directives: GenericFixture.UNKNOWN_DIRECTIVE, options: OptionFixture.UNRESTRICTIVE, check: CheckMethod.IS, checkDirectives: GenericFixture.UNKNOWN_DIRECTIVE, result: false });
  });
};

describe('is() / isNot()', () => {
  it(`evaluates empty input to "${RobotDirective.ALL}"`, () => expect(new RobotDirectives().is(RobotDirective.ALL)).toBe(true));

  // @ts-expect-error -- unsupported value
  it('does not support unknown directives', () => expect(new RobotDirectives().is(GenericFixture.UNKNOWN_DIRECTIVE)).toBe(false));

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

  describe('with meta() + header()', () => {
    it(`resolves to "${RobotDirective.ALL}" by default`, () => {
      const instance = new RobotDirectives();
      instance.header(GenericFixture.EMPTY_STRING);
      instance.meta(GenericFixture.ROBOTS, GenericFixture.EMPTY_STRING);
      expect(instance.is(RobotDirective.ALL)).toBe(true);
    });

    it('does not support unknown directives', () => {
      const instance = new RobotDirectives();
      instance.header(GenericFixture.UNKNOWN_DIRECTIVE);
      instance.meta(GenericFixture.ROBOTS, GenericFixture.UNKNOWN_DIRECTIVE);
      // @ts-expect-error -- unsupported value
      expect(instance.is(GenericFixture.UNKNOWN_DIRECTIVE)).toBe(false);
    });

    it('works', () => {
      const instance = new RobotDirectives();
      instance.header(RobotDirective.NO_FOLLOW);
      instance.meta(GenericFixture.GOOGLE_BOT, `${RobotDirective.FOLLOW},${RobotDirective.NO_INDEX}`);
      instance.meta(GenericFixture.ROBOTS, `${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.FUTURE_TIME}`);

      expect(instance.is([RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], OptionFixture.GOOGLE_BOT)).toBe(true);

      expect(instance.is(ResultFixture.NONE, { ...OptionFixture.FUTURE_TIME, ...OptionFixture.GOOGLE_BOT })).toBe(true);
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

describe('behavior', () =>
  it('accepts redundant directives', () => {
    const instance = new RobotDirectives();
    instance.header(RobotDirective.NO_CACHE);

    instance.header(RobotDirective.NO_FOLLOW);
    instance.meta(GenericFixture.ROBOTS, RobotDirective.NO_FOLLOW);
    expect(instance.is(RobotDirective.NO_FOLLOW)).toBe(true);
    expect(instance.is(RobotDirective.NO_CACHE)).toBe(true);

    instance.header(RobotDirective.NO_FOLLOW);
    instance.meta(GenericFixture.ROBOTS, RobotDirective.NO_FOLLOW);
    expect(instance.is(RobotDirective.NO_FOLLOW)).toBe(true);
    expect(instance.is(RobotDirective.NO_CACHE)).toBe(true);
  }));
