import { describe, expect, expectTypeOf, it } from 'vitest';
import { KNOWN_DIRECTIVES, KNOWN_DIRECTIVES_WITH_ARGUMENT, RobotDirective } from './constants.ts';
import splitRules, {
  MissingDirectiveError,
  MissingDirectiveArgumentError,
  UnexpectedDirectiveArgumentError,
  UnknownDirectiveError,
} from './splitRules.ts';

const Fixture = {
  ANYTHING: 'some value',
  BING_BOT: 'bingbot',
  DATE: '1-Jan-2001 00:00:00 UTC',
  EMPTY_SPACE: '',
  GOOGLE_BOT: 'googlebot',
  NONE: 'none',
  THREE_SPACES: '   ',
  UNKNOWN: 'unknown',
  UNKNOWN_UPPER: 'UNKNOWN',
} as const;

/**
 * Appends a colon to a non-empty string.
 */
const appendColon = (bot: string | undefined) => (bot ? `${bot}:` : '');

it('has exports', () => {
  expectTypeOf<import('./splitRules.ts').RobotRule>().toBeObject();
  return expect(import('./splitRules.ts')).resolves.toMatchObject({
    default: splitRules,
    MissingDirectiveArgumentError,
    MissingDirectiveError,
    RobotDirective,
    RobotDirectiveAffirmation: expect.any(Object),
    RobotDirectiveNegation: expect.any(Object),
    UnexpectedDirectiveArgumentError,
    UnknownDirectiveError,
  });
});

describe('directives', () => {
  it('parses', () => {
    [Fixture.EMPTY_SPACE, Fixture.THREE_SPACES].forEach(rule =>
      expect(splitRules(rule)).toEqual([])
    );
    expect(splitRules(`${RobotDirective.NO_INDEX},${RobotDirective.NO_FOLLOW}`)).toEqual([
      {
        directive: RobotDirective.NO_INDEX,
        directiveRaw: RobotDirective.NO_INDEX,
      },
      {
        directive: RobotDirective.NO_FOLLOW,
        directiveRaw: RobotDirective.NO_FOLLOW,
      },
    ]);
  });

  it('lowercases known directives', () => {
    const NoFollow = 'NoFollow';
    const NOINDEX = RobotDirective.NO_INDEX.toUpperCase();
    expect(splitRules(`${NOINDEX},${NoFollow}`)).toEqual([
      {
        directive: RobotDirective.NO_INDEX,
        directiveRaw: NOINDEX,
      },
      {
        directive: RobotDirective.NO_FOLLOW,
        directiveRaw: NoFollow,
      },
    ]);
  });

  it('trims directives', () =>
    expect(
      splitRules(
        ` ${RobotDirective.NO_FOLLOW},  ${RobotDirective.NO_INDEX} ,${RobotDirective.NONE}`
      )
    ).toEqual([
      {
        directive: RobotDirective.NO_FOLLOW,
        directiveRaw: RobotDirective.NO_FOLLOW,
      },
      {
        directive: RobotDirective.NO_INDEX,
        directiveRaw: RobotDirective.NO_INDEX,
      },
      {
        directive: RobotDirective.NONE,
        directiveRaw: RobotDirective.NONE,
      },
    ]));

  it('omits empty directives', () => {
    [
      `${RobotDirective.NO_INDEX},,${RobotDirective.NO_FOLLOW}`,
      `${RobotDirective.NO_INDEX},${Fixture.THREE_SPACES},${RobotDirective.NO_FOLLOW}`,
    ].forEach(directives =>
      expect(splitRules(directives)).toEqual([
        { directive: RobotDirective.NO_INDEX, directiveRaw: RobotDirective.NO_INDEX },
        { directive: RobotDirective.NO_FOLLOW, directiveRaw: RobotDirective.NO_FOLLOW },
      ])
    );
    expect(splitRules(`${RobotDirective.NO_INDEX},`)).toEqual([
      { directive: RobotDirective.NO_INDEX, directiveRaw: RobotDirective.NO_INDEX },
    ]);
    expect(splitRules(',,')).toEqual([]);
    expect(splitRules(`${Fixture.GOOGLE_BOT}:,,`)).toEqual([
      {
        bot: Fixture.GOOGLE_BOT,
        botRaw: Fixture.GOOGLE_BOT,
        error: expect.any(MissingDirectiveError),
      },
    ]);
    expect(
      splitRules(`${Fixture.GOOGLE_BOT}:${RobotDirective.NO_INDEX},,${RobotDirective.NO_FOLLOW}`)
    ).toEqual([
      {
        bot: Fixture.GOOGLE_BOT,
        botRaw: Fixture.GOOGLE_BOT,
        directive: RobotDirective.NO_INDEX,
        directiveRaw: RobotDirective.NO_INDEX,
      },
      {
        bot: Fixture.GOOGLE_BOT,
        botRaw: Fixture.GOOGLE_BOT,
        directive: RobotDirective.NO_FOLLOW,
        directiveRaw: RobotDirective.NO_FOLLOW,
      },
    ]);
  });

  [
    {
      name: 'supports an argument for known directives',
      whitespace: Fixture.EMPTY_SPACE,
    },
    {
      name: 'trims the argument of known directives',
      whitespace: Fixture.THREE_SPACES,
    },
  ].forEach(({ name, whitespace }) =>
    it(name, () =>
      [
        {
          argumentInput: 'LARGE',
          argumentOutput: 'large',
          directive: RobotDirective.MAX_IMAGE_PREVIEW,
        },
        {
          argumentInput: 'NONE',
          argumentOutput: Fixture.NONE,
          directive: RobotDirective.MAX_IMAGE_PREVIEW,
        },
        {
          argumentInput: 'STANDARD',
          argumentOutput: 'standard',
          directive: RobotDirective.MAX_IMAGE_PREVIEW,
        },
        {
          argumentInput: '-1',
          argumentOutput: -1,
          directive: RobotDirective.MAX_SNIPPET,
        },
        {
          argumentInput: '0',
          argumentOutput: 0,
          directive: RobotDirective.MAX_SNIPPET,
        },
        {
          argumentInput: '1',
          argumentOutput: 1,
          directive: RobotDirective.MAX_SNIPPET,
        },
        {
          argumentInput: '10000',
          argumentOutput: 10_000,
          directive: RobotDirective.MAX_VIDEO_PREVIEW,
        },
        {
          argumentInput: Fixture.DATE,
          argumentOutput: expect.toSatisfy(Number.isFinite),
          directive: RobotDirective.UNAVAILABLE_AFTER,
        },
      ].forEach(({ argumentInput, argumentOutput, directive }) => {
        expect(splitRules(`${directive}:${argumentInput}${whitespace}`)).toEqual([
          {
            argument: argumentOutput,
            argumentRaw: argumentInput,
            directive,
            directiveRaw: directive,
          },
        ]);
        expect(
          splitRules(`${Fixture.GOOGLE_BOT}:${directive}:${argumentInput}${whitespace}`)
        ).toEqual([
          {
            argument: argumentOutput,
            argumentRaw: argumentInput,
            bot: Fixture.GOOGLE_BOT,
            botRaw: Fixture.GOOGLE_BOT,
            directive,
            directiveRaw: directive,
          },
        ]);
      })
    )
  );

  it(`is treated as an unknown bot if there's (untrimmed) trailing whitespace`, () => {
    const bot = `${RobotDirective.UNAVAILABLE_AFTER}${Fixture.THREE_SPACES}`;
    expect(splitRules(`${bot}:${Fixture.DATE}`)).toEqual([
      {
        bot,
        botRaw: bot,
        directiveRaw: Fixture.DATE,
        error: expect.any(UnknownDirectiveError),
      },
    ]);
  });

  it('supports infixed directives with an argument', () =>
    [
      {
        argumentInput: Fixture.NONE,
        argumentOutput: Fixture.NONE,
        directive: RobotDirective.MAX_IMAGE_PREVIEW,
      },
      {
        argumentInput: '-1',
        argumentOutput: -1,
        directive: RobotDirective.MAX_SNIPPET,
      },
      {
        argumentInput: '10000',
        argumentOutput: 10_000,
        directive: RobotDirective.MAX_VIDEO_PREVIEW,
      },
      {
        argumentInput: Fixture.DATE,
        argumentOutput: expect.toSatisfy(Number.isFinite),
        directive: RobotDirective.UNAVAILABLE_AFTER,
      },
      {
        argumentInput: 'Mon, 01 Jan 2001 00:00:00 UTC', // Contains a comma
        argumentOutput: expect.toSatisfy(Number.isFinite),
        directive: RobotDirective.UNAVAILABLE_AFTER,
      },
    ].forEach(({ argumentInput, argumentOutput, directive }) =>
      [undefined, Fixture.GOOGLE_BOT].forEach(bot =>
        expect(
          splitRules(
            `${appendColon(bot)}${RobotDirective.NO_INDEX},${directive}:${argumentInput},${RobotDirective.NO_FOLLOW}`
          )
        ).toEqual([
          {
            bot,
            botRaw: bot,
            directive: RobotDirective.NO_INDEX,
            directiveRaw: RobotDirective.NO_INDEX,
          },
          {
            argument: argumentOutput,
            argumentRaw: argumentInput,
            bot,
            botRaw: bot,
            directive,
            directiveRaw: directive,
          },
          {
            bot,
            botRaw: bot,
            directive: RobotDirective.NO_FOLLOW,
            directiveRaw: RobotDirective.NO_FOLLOW,
          },
        ])
      )
    ));

  it('supports unparsable arguments for known directives via an error', () =>
    [
      {
        argumentInput: Fixture.UNKNOWN_UPPER,
        argumentOutput: undefined,
        directive: RobotDirective.MAX_IMAGE_PREVIEW,
      },
      {
        argumentInput: Fixture.UNKNOWN_UPPER,
        argumentOutput: undefined,
        directive: RobotDirective.MAX_SNIPPET,
      },
      {
        argumentInput: 'Infinity',
        argumentOutput: undefined,
        directive: RobotDirective.MAX_SNIPPET,
      },
      {
        argumentInput: Fixture.UNKNOWN_UPPER,
        argumentOutput: undefined,
        directive: RobotDirective.MAX_VIDEO_PREVIEW,
      },
      {
        argumentInput: Fixture.UNKNOWN_UPPER,
        argumentOutput: undefined,
        directive: RobotDirective.UNAVAILABLE_AFTER,
      },
    ].forEach(({ argumentInput, argumentOutput, directive }) =>
      [undefined, Fixture.GOOGLE_BOT].forEach(bot =>
        expect(splitRules(`${appendColon(bot)}${directive}:${argumentInput}`)).toEqual([
          {
            bot,
            botRaw: bot,
            argument: argumentOutput,
            argumentRaw: argumentInput,
            directive,
            directiveRaw: directive,
            error: expect.any(MissingDirectiveArgumentError),
          },
        ])
      )
    ));

  it('supports an unexpected argument for known directives via an error', () =>
    new Set(KNOWN_DIRECTIVES.difference(KNOWN_DIRECTIVES_WITH_ARGUMENT)).forEach(directive =>
      [
        { argumentInput: Fixture.EMPTY_SPACE, argumentOutput: undefined },
        { argumentInput: Fixture.ANYTHING, argumentOutput: Fixture.ANYTHING },
      ].forEach(({ argumentInput, argumentOutput }) =>
        [undefined, Fixture.GOOGLE_BOT].forEach(bot =>
          expect(splitRules(`${appendColon(bot)}${directive}:${argumentInput}`)).toEqual([
            {
              bot,
              botRaw: bot,
              argumentRaw: argumentOutput,
              directive,
              directiveRaw: directive,
              error: expect.any(UnexpectedDirectiveArgumentError),
            },
          ])
        )
      )
    ));

  it('supports a missing argument for known directives via an error', () =>
    KNOWN_DIRECTIVES_WITH_ARGUMENT.forEach(directive =>
      [undefined, Fixture.GOOGLE_BOT].forEach(bot =>
        expect(splitRules(`${appendColon(bot)}${directive}:`)).toEqual([
          {
            bot,
            botRaw: bot,
            directive,
            directiveRaw: directive,
            error: expect.any(MissingDirectiveArgumentError),
          },
        ])
      )
    ));

  it('supports unknown directives via an error', () => {
    [Fixture.UNKNOWN_UPPER, `${Fixture.THREE_SPACES}${Fixture.UNKNOWN_UPPER}`].forEach(directive =>
      expect(splitRules(directive)).toEqual([
        {
          directiveRaw: Fixture.UNKNOWN_UPPER,
          error: expect.any(UnknownDirectiveError),
        },
      ])
    );
    [
      `${Fixture.UNKNOWN_UPPER}:${Fixture.UNKNOWN_UPPER}`,
      `${Fixture.THREE_SPACES}${Fixture.UNKNOWN_UPPER}:${Fixture.THREE_SPACES}${Fixture.UNKNOWN_UPPER}`,
    ].forEach(rule =>
      expect(splitRules(rule)).toEqual([
        {
          bot: Fixture.UNKNOWN,
          botRaw: Fixture.UNKNOWN_UPPER,
          directiveRaw: Fixture.UNKNOWN_UPPER,
          error: expect.any(UnknownDirectiveError),
        },
      ])
    );
    [
      `${Fixture.UNKNOWN_UPPER}:${Fixture.UNKNOWN_UPPER}:${Fixture.UNKNOWN_UPPER}`,
      `${Fixture.THREE_SPACES}${Fixture.UNKNOWN_UPPER}:${Fixture.THREE_SPACES}${Fixture.UNKNOWN_UPPER}:${Fixture.THREE_SPACES}${Fixture.UNKNOWN_UPPER}`,
    ].forEach(rule =>
      expect(splitRules(rule)).toEqual([
        {
          argumentRaw: Fixture.UNKNOWN_UPPER,
          bot: Fixture.UNKNOWN,
          botRaw: Fixture.UNKNOWN_UPPER,
          directiveRaw: Fixture.UNKNOWN_UPPER,
          error: expect.any(UnknownDirectiveError),
        },
      ])
    );
  });
});

describe('bot prefixes', () => {
  it('is parsed and lowercased', () => {
    const botRaw = 'GoogleBot';
    expect(splitRules(`${botRaw}:${RobotDirective.NO_INDEX},${RobotDirective.NO_FOLLOW}`)).toEqual([
      {
        bot: Fixture.GOOGLE_BOT,
        botRaw,
        directive: RobotDirective.NO_INDEX,
        directiveRaw: RobotDirective.NO_INDEX,
      },
      {
        bot: Fixture.GOOGLE_BOT,
        botRaw,
        directive: RobotDirective.NO_FOLLOW,
        directiveRaw: RobotDirective.NO_FOLLOW,
      },
    ]);
  });

  it('has its leading whitespace trimmed', () =>
    expect(
      splitRules(`${Fixture.THREE_SPACES}${Fixture.GOOGLE_BOT}:${RobotDirective.NO_INDEX}`)
    ).toEqual([
      {
        bot: Fixture.GOOGLE_BOT,
        botRaw: Fixture.GOOGLE_BOT,
        directive: RobotDirective.NO_INDEX,
        directiveRaw: RobotDirective.NO_INDEX,
      },
    ]));

  it('optionally has its trailing whitespace trimmed', () => {
    const botRaw = `${Fixture.GOOGLE_BOT}${Fixture.THREE_SPACES}`;
    const rule = `${botRaw}:${RobotDirective.NO_INDEX}`;
    expect(splitRules(rule)).toEqual([
      {
        bot: botRaw,
        botRaw,
        directive: RobotDirective.NO_INDEX,
        directiveRaw: RobotDirective.NO_INDEX,
      },
    ]);
    expect(splitRules(rule, true)).toEqual([
      {
        bot: Fixture.GOOGLE_BOT,
        botRaw: Fixture.GOOGLE_BOT,
        directive: RobotDirective.NO_INDEX,
        directiveRaw: RobotDirective.NO_INDEX,
      },
    ]);
  });

  it('supports infixed bots', () =>
    expect(
      splitRules(
        `${RobotDirective.NO_FOLLOW},${Fixture.GOOGLE_BOT}:${RobotDirective.NO_INDEX},${RobotDirective.NO_CACHE},${Fixture.BING_BOT}:${RobotDirective.NO_ARCHIVE}`
      )
    ).toEqual([
      {
        directive: RobotDirective.NO_FOLLOW,
        directiveRaw: RobotDirective.NO_FOLLOW,
      },
      {
        bot: Fixture.GOOGLE_BOT,
        botRaw: Fixture.GOOGLE_BOT,
        directive: RobotDirective.NO_INDEX,
        directiveRaw: RobotDirective.NO_INDEX,
      },
      {
        bot: Fixture.GOOGLE_BOT,
        botRaw: Fixture.GOOGLE_BOT,
        directive: RobotDirective.NO_CACHE,
        directiveRaw: RobotDirective.NO_CACHE,
      },
      {
        bot: Fixture.BING_BOT,
        botRaw: Fixture.BING_BOT,
        directive: RobotDirective.NO_ARCHIVE,
        directiveRaw: RobotDirective.NO_ARCHIVE,
      },
    ]));

  it('supports an unknown bot', () =>
    [Fixture.EMPTY_SPACE, Fixture.THREE_SPACES].forEach(whitespace =>
      expect(
        splitRules(`${whitespace}${Fixture.UNKNOWN_UPPER}:${RobotDirective.NO_INDEX}`)
      ).toEqual([
        {
          bot: Fixture.UNKNOWN,
          botRaw: Fixture.UNKNOWN_UPPER,
          directive: RobotDirective.NO_INDEX,
          directiveRaw: RobotDirective.NO_INDEX,
        },
      ])
    ));

  it(`is erroneous if there's no directive`, () =>
    expect(splitRules(`${Fixture.GOOGLE_BOT}:`)).toEqual([
      {
        bot: Fixture.GOOGLE_BOT,
        botRaw: Fixture.GOOGLE_BOT,
        error: expect.any(MissingDirectiveError),
      },
    ]));
});
