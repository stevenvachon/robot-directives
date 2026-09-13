import { describe, expect, it } from 'vitest';
import RobotDirectives, { RobotDirective, type RobotDirectivesOptions } from './index.ts';
import { ROBOTS } from './constants.ts';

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
  const { ALL, ARCHIVE, CACHE, FOLLOW, IMAGE_INDEX, INDEX, NONE, NO_ARCHIVE, NO_CACHE, NO_FOLLOW, NO_IMAGE_INDEX, NO_INDEX, NO_ODP, NO_SNIPPET, NO_TRANSLATE, ODP, SNIPPET, TRANSLATE } = RobotDirective;
  return {
    ALL:          [ALL,    ARCHIVE,    CACHE,    FOLLOW,    IMAGE_INDEX,    INDEX,          ODP,    SNIPPET,    TRANSLATE], // prettier-ignore
    FOLLOW_INDEX: [     NO_ARCHIVE, NO_CACHE,    FOLLOW, NO_IMAGE_INDEX,    INDEX,       NO_ODP, NO_SNIPPET, NO_TRANSLATE], // prettier-ignore
    INDEX:        [     NO_ARCHIVE, NO_CACHE, NO_FOLLOW, NO_IMAGE_INDEX,    INDEX,       NO_ODP, NO_SNIPPET, NO_TRANSLATE], // prettier-ignore
    NO_INDEX:     [     NO_ARCHIVE, NO_CACHE,    FOLLOW, NO_IMAGE_INDEX, NO_INDEX,       NO_ODP, NO_SNIPPET, NO_TRANSLATE], // prettier-ignore
    NONE:         [     NO_ARCHIVE, NO_CACHE, NO_FOLLOW, NO_IMAGE_INDEX, NO_INDEX, NONE, NO_ODP, NO_SNIPPET, NO_TRANSLATE], // prettier-ignore
  } as const satisfies Record<string, RobotDirective[]>;
})();

enum Method {
  HEADER = 'header',
  META = 'meta',
}

const newInstance = ({
  bot,
  directives,
  method,
  options,
}: {
  /**
   * An optional HTTP user-agent to encapsulate `directives`.
   */
  bot?: string;
  /**
   * The directive(s) to stringify for instance options.
   */
  directives: (RobotDirective | string)[] | RobotDirective | string;
  /**
   * The instance method to call for parsing.
   */
  method: Method;
  options?: RobotDirectivesOptions;
}) => {
  const instance = new RobotDirectives(options);
  const directiveString = Array.isArray(directives) ? directives.join(',') : directives;
  if (method === Method.HEADER) {
    return instance.header(bot ? `${bot}: ${directiveString}` : directiveString);
  } else {
    return instance.meta(bot ?? GenericFixture.ROBOTS, directiveString);
  }
};

const tests = (method: Method) => {
  it(`resolves to "${RobotDirective.ALL}" by default`, () => {
    expect(newInstance({ directives: [], method, options: OptionFixture.RESTRICTIVE }).is(RobotDirective.ALL)).toBe(true);
    expect(newInstance({ directives: [], method, options: OptionFixture.UNRESTRICTIVE }).is(RobotDirective.ALL)).toBe(true);
    // Random directive
    expect(newInstance({ directives: [], method, options: OptionFixture.RESTRICTIVE }).is(RobotDirective.FOLLOW)).toBe(true);
    expect(newInstance({ directives: [], method, options: OptionFixture.UNRESTRICTIVE }).is(RobotDirective.FOLLOW)).toBe(true);
  });

  (
    [
      { directive: RobotDirective.ARCHIVE, invertedDirective: RobotDirective.NO_ARCHIVE },
      { directive: RobotDirective.CACHE, invertedDirective: RobotDirective.NO_CACHE },
    ] as const
  ).forEach(({ directive, invertedDirective }) =>
    it(`supports "${directive}"`, () => {
      const EXCLUDED = [RobotDirective.NO_ARCHIVE, RobotDirective.NO_CACHE] as const;
      const INCLUDED = [RobotDirective.ARCHIVE, RobotDirective.CACHE] as const;

      expect(newInstance({ directives: [directive], method, options: OptionFixture.RESTRICTIVE }).is(INCLUDED)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.UNRESTRICTIVE }).is(INCLUDED)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.RESTRICTIVE }).isNot(EXCLUDED)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.UNRESTRICTIVE }).isNot(EXCLUDED)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.RESTRICTIVE }).is(RobotDirective.ALL)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.UNRESTRICTIVE }).is(RobotDirective.ALL)).toBe(true);

      expect(newInstance({ directives: [invertedDirective, directive], method, options: OptionFixture.RESTRICTIVE }).isNot(INCLUDED)).toBe(true);
      expect(newInstance({ directives: [invertedDirective, directive], method, options: OptionFixture.UNRESTRICTIVE }).is(INCLUDED)).toBe(true);
      expect(newInstance({ directives: [invertedDirective, directive], method, options: OptionFixture.RESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);
      expect(newInstance({ directives: [invertedDirective, directive], method, options: OptionFixture.UNRESTRICTIVE }).is(RobotDirective.ALL)).toBe(true);

      expect(newInstance({ directives: [RobotDirective.NO_INDEX, directive], method, options: OptionFixture.RESTRICTIVE }).isNot(INCLUDED)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NO_INDEX, directive], method, options: OptionFixture.UNRESTRICTIVE }).is(INCLUDED)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NO_INDEX, directive], method, options: OptionFixture.RESTRICTIVE }).is(RobotDirective.NO_INDEX)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NO_INDEX, directive], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.NO_INDEX)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NO_INDEX, directive], method, options: OptionFixture.RESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NO_INDEX, directive], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);

      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.RESTRICTIVE }).isNot(INCLUDED)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.UNRESTRICTIVE }).is(INCLUDED)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.RESTRICTIVE }).is(RobotDirective.NONE)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.NONE)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.RESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);
    })
  );

  (
    [
      { directive: RobotDirective.FOLLOW, invertedDirective: RobotDirective.NO_FOLLOW },
      { directive: RobotDirective.INDEX, invertedDirective: RobotDirective.NO_INDEX },
    ] as const
  ).forEach(({ directive, invertedDirective }) =>
    it(`supports "${directive}"`, () => {
      expect(newInstance({ directives: [directive], method, options: OptionFixture.RESTRICTIVE }).is(directive)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.UNRESTRICTIVE }).is(directive)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.RESTRICTIVE }).isNot(invertedDirective)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.UNRESTRICTIVE }).isNot(invertedDirective)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.RESTRICTIVE }).is(RobotDirective.ALL)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.UNRESTRICTIVE }).is(RobotDirective.ALL)).toBe(true);

      expect(newInstance({ directives: [invertedDirective, directive], method, options: OptionFixture.RESTRICTIVE }).isNot(directive)).toBe(true);
      expect(newInstance({ directives: [invertedDirective, directive], method, options: OptionFixture.UNRESTRICTIVE }).is(directive)).toBe(true);
      expect(newInstance({ directives: [invertedDirective, directive], method, options: OptionFixture.RESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);

      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.RESTRICTIVE }).isNot(directive)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.UNRESTRICTIVE }).is(directive)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.RESTRICTIVE }).is(RobotDirective.NONE)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.NONE)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.RESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);

      if (directive === RobotDirective.FOLLOW) {
        expect(newInstance({ directives: [invertedDirective, directive], method, options: OptionFixture.UNRESTRICTIVE }).is(RobotDirective.ALL)).toBe(true);
      } else {
        expect(newInstance({ directives: [invertedDirective, directive], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);
      }
    })
  );

  (
    [
      { directive: RobotDirective.IMAGE_INDEX, invertedDirective: RobotDirective.NO_IMAGE_INDEX },
      { directive: RobotDirective.ODP, invertedDirective: RobotDirective.NO_ODP },
      { directive: RobotDirective.SNIPPET, invertedDirective: RobotDirective.NO_SNIPPET },
      { directive: RobotDirective.TRANSLATE, invertedDirective: RobotDirective.NO_TRANSLATE },
    ] as const
  ).forEach(({ directive, invertedDirective }) =>
    it(`supports "${directive}"`, () => {
      expect(newInstance({ directives: [directive], method, options: OptionFixture.RESTRICTIVE }).is(directive)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.UNRESTRICTIVE }).is(directive)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.RESTRICTIVE }).isNot(invertedDirective)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.UNRESTRICTIVE }).isNot(invertedDirective)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.RESTRICTIVE }).is(RobotDirective.ALL)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.UNRESTRICTIVE }).is(RobotDirective.ALL)).toBe(true);

      expect(newInstance({ directives: [invertedDirective, directive], method, options: OptionFixture.RESTRICTIVE }).isNot(directive)).toBe(true);
      expect(newInstance({ directives: [invertedDirective, directive], method, options: OptionFixture.UNRESTRICTIVE }).is(directive)).toBe(true);
      expect(newInstance({ directives: [invertedDirective, directive], method, options: OptionFixture.RESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);
      expect(newInstance({ directives: [invertedDirective, directive], method, options: OptionFixture.UNRESTRICTIVE }).is(RobotDirective.ALL)).toBe(true);

      expect(newInstance({ directives: [RobotDirective.NO_INDEX, directive], method, options: OptionFixture.RESTRICTIVE }).isNot(directive)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NO_INDEX, directive], method, options: OptionFixture.UNRESTRICTIVE }).is(directive)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NO_INDEX, directive], method, options: OptionFixture.RESTRICTIVE }).is(RobotDirective.NO_INDEX)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NO_INDEX, directive], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.NO_INDEX)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NO_INDEX, directive], method, options: OptionFixture.RESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NO_INDEX, directive], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);

      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.RESTRICTIVE }).isNot(directive)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.UNRESTRICTIVE }).is(directive)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.RESTRICTIVE }).is(RobotDirective.NO_INDEX)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.NO_INDEX)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.RESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);
    })
  );

  (
    [
      { directive: RobotDirective.NO_ARCHIVE, invertedDirective: RobotDirective.ARCHIVE },
      { directive: RobotDirective.NO_CACHE, invertedDirective: RobotDirective.CACHE },
    ] as const
  ).forEach(({ directive, invertedDirective }) =>
    it(`supports "${directive}"`, () => {
      const EXCLUDED = [RobotDirective.NO_ARCHIVE, RobotDirective.NO_CACHE] as const;
      const INCLUDED = [RobotDirective.ARCHIVE, RobotDirective.CACHE] as const;

      expect(newInstance({ directives: [directive], method, options: OptionFixture.RESTRICTIVE }).is(EXCLUDED)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.UNRESTRICTIVE }).is(EXCLUDED)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.RESTRICTIVE }).isNot(INCLUDED)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.UNRESTRICTIVE }).isNot(INCLUDED)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.RESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.RESTRICTIVE }).isNot(RobotDirective.NONE)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.NONE)).toBe(true);

      expect(newInstance({ directives: [invertedDirective, directive], method, options: OptionFixture.RESTRICTIVE }).is(EXCLUDED)).toBe(true);
      expect(newInstance({ directives: [invertedDirective, directive], method, options: OptionFixture.UNRESTRICTIVE }).is(EXCLUDED)).toBe(true);

      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.RESTRICTIVE }).is(ResultFixture.NONE)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.UNRESTRICTIVE }).is(ResultFixture.NONE)).toBe(true);
    })
  );

  it(`supports "${RobotDirective.NO_FOLLOW}"`, () => {
    expect(newInstance({ directives: [RobotDirective.NO_FOLLOW], method, options: OptionFixture.RESTRICTIVE }).is(RobotDirective.NO_FOLLOW)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NO_FOLLOW], method, options: OptionFixture.UNRESTRICTIVE }).is(RobotDirective.NO_FOLLOW)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NO_FOLLOW], method, options: OptionFixture.RESTRICTIVE }).isNot(RobotDirective.FOLLOW)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NO_FOLLOW], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.FOLLOW)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NO_FOLLOW], method, options: OptionFixture.RESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NO_FOLLOW], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NO_FOLLOW], method, options: OptionFixture.RESTRICTIVE }).isNot(RobotDirective.NONE)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NO_FOLLOW], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.NONE)).toBe(true);

    expect(newInstance({ directives: [RobotDirective.FOLLOW, RobotDirective.NO_FOLLOW], method, options: OptionFixture.RESTRICTIVE }).is(RobotDirective.NO_FOLLOW)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.FOLLOW, RobotDirective.NO_FOLLOW], method, options: OptionFixture.UNRESTRICTIVE }).is(RobotDirective.NO_FOLLOW)).toBe(true);

    expect(newInstance({ directives: [RobotDirective.NONE, RobotDirective.NO_FOLLOW], method, options: OptionFixture.RESTRICTIVE }).is(ResultFixture.NONE)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NONE, RobotDirective.NO_FOLLOW], method, options: OptionFixture.UNRESTRICTIVE }).is(ResultFixture.NONE)).toBe(true);
  });

  it(`supports "${RobotDirective.NO_INDEX}"`, () => {
    expect(newInstance({ directives: [RobotDirective.NO_INDEX], method, options: OptionFixture.RESTRICTIVE }).is(RobotDirective.NO_INDEX)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NO_INDEX], method, options: OptionFixture.UNRESTRICTIVE }).is(RobotDirective.NO_INDEX)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NO_INDEX], method, options: OptionFixture.RESTRICTIVE }).isNot(RobotDirective.INDEX)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NO_INDEX], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.INDEX)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NO_INDEX], method, options: OptionFixture.RESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NO_INDEX], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NO_INDEX], method, options: OptionFixture.RESTRICTIVE }).isNot(RobotDirective.NONE)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NO_INDEX], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.NONE)).toBe(true);

    expect(newInstance({ directives: [RobotDirective.INDEX, RobotDirective.NO_INDEX], method, options: OptionFixture.RESTRICTIVE }).is(RobotDirective.NO_INDEX)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.INDEX, RobotDirective.NO_INDEX], method, options: OptionFixture.UNRESTRICTIVE }).is(RobotDirective.NO_INDEX)).toBe(true);

    expect(newInstance({ directives: [RobotDirective.NONE, RobotDirective.NO_INDEX], method, options: OptionFixture.RESTRICTIVE }).is(ResultFixture.NONE)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NONE, RobotDirective.NO_INDEX], method, options: OptionFixture.UNRESTRICTIVE }).is(ResultFixture.NONE)).toBe(true);
  });

  (
    [
      { directive: RobotDirective.NO_IMAGE_INDEX, invertedDirective: RobotDirective.IMAGE_INDEX },
      { directive: RobotDirective.NO_ODP, invertedDirective: RobotDirective.ODP },
      { directive: RobotDirective.NO_SNIPPET, invertedDirective: RobotDirective.SNIPPET },
      { directive: RobotDirective.NO_TRANSLATE, invertedDirective: RobotDirective.TRANSLATE },
    ] as const
  ).forEach(({ directive, invertedDirective }) =>
    it(`supports "${directive}"`, () => {
      expect(newInstance({ directives: [directive], method, options: OptionFixture.RESTRICTIVE }).is(directive)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.UNRESTRICTIVE }).is(directive)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.RESTRICTIVE }).isNot(invertedDirective)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.UNRESTRICTIVE }).isNot(invertedDirective)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.RESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.ALL)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.RESTRICTIVE }).isNot(RobotDirective.NONE)).toBe(true);
      expect(newInstance({ directives: [directive], method, options: OptionFixture.UNRESTRICTIVE }).isNot(RobotDirective.NONE)).toBe(true);

      expect(newInstance({ directives: [invertedDirective, directive], method, options: OptionFixture.RESTRICTIVE }).is(directive)).toBe(true);
      expect(newInstance({ directives: [invertedDirective, directive], method, options: OptionFixture.UNRESTRICTIVE }).is(directive)).toBe(true);

      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.RESTRICTIVE }).is(ResultFixture.NONE)).toBe(true);
      expect(newInstance({ directives: [RobotDirective.NONE, directive], method, options: OptionFixture.UNRESTRICTIVE }).is(ResultFixture.NONE)).toBe(true);
    })
  );

  // Other cases for this directive are in other tests
  it(`supports "${RobotDirective.NONE}"`, () => expect(newInstance({ directives: [RobotDirective.NONE], method }).is(ResultFixture.NONE)).toBe(true));

  it(`supports "${RobotDirective.ALL}"`, () => {
    expect(newInstance({ directives: [RobotDirective.ALL], method, options: OptionFixture.RESTRICTIVE }).is(ResultFixture.ALL)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.ALL], method, options: OptionFixture.ALL_IS_WRITABLE }).is(ResultFixture.ALL)).toBe(true);

    expect(newInstance({ directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX, RobotDirective.ALL], method, options: OptionFixture.RESTRICTIVE }).is(ResultFixture.NONE)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX, RobotDirective.ALL], method, options: OptionFixture.ALL_IS_WRITABLE }).is(ResultFixture.ALL)).toBe(true);
  });

  it(`supports "${RobotDirective.UNAVAILABLE_AFTER}"`, () => {
    expect(newInstance({ directives: [`${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.PAST_TIME}`], method }).is(ResultFixture.NO_INDEX)).toBe(true);
    expect(newInstance({ directives: [`${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.FUTURE_TIME}`], method }).is(ResultFixture.NO_INDEX)).toBe(false);
    expect(newInstance({ directives: [`${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.FUTURE_TIME}`], method }).is(ResultFixture.NO_INDEX, OptionFixture.FUTURE_TIME)).toBe(true);
  });

  it('supports specific bot agents', () => {
    expect(newInstance({ bot: GenericFixture.GOOGLE_BOT, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], method }).is(ResultFixture.NONE)).toBe(false);

    expect(newInstance({ bot: GenericFixture.GOOGLE_BOT, directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], method, options: OptionFixture.GOOGLE_BOT }).is(ResultFixture.NONE)).toBe(true);

    expect(newInstance({ directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], method, options: OptionFixture.GOOGLE_BOT }).is(ResultFixture.NONE)).toBe(true);

    expect(newInstance({ directives: `${GenericFixture.GOOGLE_BOT}: ${[RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX].join(',')}`, method }).is(ResultFixture.NONE)).toBe(false);

    expect(newInstance({ directives: `${GenericFixture.GOOGLE_BOT}: ${RobotDirective.UNAVAILABLE_AFTER}: ${GenericFixture.PAST_TIME}`, method }).is(ResultFixture.NO_INDEX)).toBe(false);
  });

  it('supports edge cases', () => {
    expect(newInstance({ directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX], method }).is(ResultFixture.NONE)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NO_INDEX, RobotDirective.NO_FOLLOW], method }).is(ResultFixture.NONE)).toBe(true);

    expect(newInstance({ directives: [RobotDirective.NO_FOLLOW, RobotDirective.FOLLOW, RobotDirective.NO_INDEX], method, options: OptionFixture.RESTRICTIVE }).is(ResultFixture.NONE)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NO_FOLLOW, RobotDirective.FOLLOW, RobotDirective.NO_INDEX], method, options: OptionFixture.UNRESTRICTIVE }).is(ResultFixture.NO_INDEX)).toBe(true);

    expect(newInstance({ directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX, RobotDirective.INDEX], method, options: OptionFixture.RESTRICTIVE }).is(ResultFixture.NONE)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX, RobotDirective.INDEX], method, options: OptionFixture.UNRESTRICTIVE }).is(ResultFixture.INDEX)).toBe(true);

    expect(newInstance({ directives: [RobotDirective.NO_FOLLOW, RobotDirective.FOLLOW, RobotDirective.NO_INDEX, RobotDirective.INDEX], method, options: OptionFixture.RESTRICTIVE }).is(ResultFixture.NONE)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NO_FOLLOW, RobotDirective.FOLLOW, RobotDirective.NO_INDEX, RobotDirective.INDEX], method, options: OptionFixture.UNRESTRICTIVE }).is(ResultFixture.FOLLOW_INDEX)).toBe(true);

    expect(newInstance({ directives: [RobotDirective.NONE, RobotDirective.INDEX], method, options: OptionFixture.RESTRICTIVE }).is(ResultFixture.NONE)).toBe(true);
    expect(newInstance({ directives: [RobotDirective.NONE, RobotDirective.INDEX], method, options: OptionFixture.UNRESTRICTIVE }).is(ResultFixture.INDEX)).toBe(true);
  });

  it('supports whitespace between directives', () => {
    expect(newInstance({ method, directives: 'nofollow,noindex,none' }).is(ResultFixture.NONE)).toBe(true);
    expect(newInstance({ method, directives: ' nofollow,  noindex ,none ' }).is(ResultFixture.NONE)).toBe(true);
  });

  // https://github.com/stevenvachon/robot-directives/pull/1
  it('does not support invalid directives', () => expect(newInstance({ method, directives: 'nofollow,noindex,\nnone' }).oneIs([RobotDirective.NO_FOLLOW, RobotDirective.NO_INDEX, RobotDirective.NONE])).toBe(false));

  it('does not support unknown directives', () => {
    // @ts-expect-error -- unsupported value
    expect(newInstance({ directives: GenericFixture.UNKNOWN_DIRECTIVE, method }).is(GenericFixture.UNKNOWN_DIRECTIVE)).toBe(false);
    // @ts-expect-error -- unsupported value
    expect(newInstance({ directives: GenericFixture.UNKNOWN_DIRECTIVE, method, options: OptionFixture.UNRESTRICTIVE }).is(GenericFixture.UNKNOWN_DIRECTIVE)).toBe(false);
  });
};

describe('is() / isNot()', () => {
  it(`resolves to "${RobotDirective.ALL}" by default`, () => expect(new RobotDirectives().is(RobotDirective.ALL)).toBe(true));

  // @ts-expect-error -- unsupported value
  it('does not support unknown directives', () => expect(new RobotDirectives().is(GenericFixture.UNKNOWN_DIRECTIVE)).toBe(false));

  describe('with meta()', () => {
    tests(Method.META);

    it('can be called multiple times', () => {
      const instance = new RobotDirectives();
      instance.meta(GenericFixture.ROBOTS, RobotDirective.NO_FOLLOW);
      instance.meta(GenericFixture.GOOGLE_BOT, RobotDirective.NO_INDEX);
      instance.meta(GenericFixture.ROBOTS, RobotDirective.FOLLOW);
      expect(instance.is([RobotDirective.NO_FOLLOW, RobotDirective.INDEX])).toBe(true);
    });
  });

  describe('with header()', () => {
    tests(Method.HEADER);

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

describe('isBot()', () =>
  it('works', () => {
    expect(RobotDirectives.isBot('googlebot')).toBe(true);
    expect(RobotDirectives.isBot('  googleBot ')).toBe(true);
    expect(RobotDirectives.isBot('google bot')).toBe(true);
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
