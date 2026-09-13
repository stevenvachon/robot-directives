import {
  COMMA,
  COLON,
  KNOWN_DIRECTIVES_WITH_ARGUMENT,
  KNOWN_DIRECTIVES_WITHOUT_ARGUMENT,
  KnownBotName,
  MAX_IMAGE_PREVIEW_VALUES,
  MaxImagePreview,
  RobotDirective,
  MaxSnippet,
} from './constants.ts';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import parseRules, {
  InvalidDirectiveArgumentError,
  MissingDirectiveError,
  MissingDirectiveArgumentError,
  UnexpectedBotError,
  UnexpectedDirectiveArgumentError,
  UnexpectedTokenError,
  UnknownDirectiveError,
} from './parseRules.ts';

const Fixture = {
  ANY_STRING: 'some value',
  DATE: '2001-01-01T00:00:00Z', // ISO 8601
  /** Valid fixtures for all directives that accept an argument. */
  get DIRECTIVES_WITH_ARGUMENTS() {
    return [...KNOWN_DIRECTIVES_WITH_ARGUMENT]
      .map(directive => {
        switch (directive) {
          case RobotDirective.MAX_IMAGE_PREVIEW:
            return [...MAX_IMAGE_PREVIEW_VALUES].map(argument => ({
              argument,
              argumentRaw: argument,
              directive,
            }));
          case RobotDirective.MAX_SNIPPET:
          case RobotDirective.MAX_VIDEO_PREVIEW:
            return [MaxSnippet.UNLIMITED, MaxSnippet.NONE, Number.MAX_SAFE_INTEGER].map(
              argument => ({
                argument,
                argumentRaw: `${argument}`,
                directive,
              })
            );
          case RobotDirective.UNAVAILABLE_AFTER:
            return [
              Fixture.DATE,
              'Mon, 01 Jan 01 00:00:00 GMT', // RFC 822
              'Monday, 01-Jan-01 00:00:00 GMT', // RFC 850
              'January 1, 2001 00:00:00 UTC',
              'Monday, January 1, 2001 00:00:00 UTC',
            ].map(argumentRaw => ({
              argument: Fixture.PARSED_DATE,
              argumentRaw,
              directive,
            }));
          default:
            throw new MissingArgumentFixtures(directive);
        }
      })
      .flat(); // `Array::flatMap` caused type inference issues
  },
  /** {@link Fixture.DIRECTIVES_WITH_ARGUMENTS} but with complex argument variants excluded. */
  get DIRECTIVES_WITH_ARGUMENTS_SIMPLIFIED() {
    return Fixture.DIRECTIVES_WITH_ARGUMENTS.filter(
      ({ argumentRaw, directive }) =>
        !(directive === RobotDirective.UNAVAILABLE_AFTER && argumentRaw !== Fixture.DATE)
    );
  },
  EMPTY_STRING: '',
  get PARSED_DATE() {
    return Date.parse(Fixture.DATE);
  },
  THREE_SPACES: '   ',
  UNKNOWN: 'unknown',
  UNKNOWN_UPPER: 'UNKNOWN',
  /** All whitespace fixtures. */
  get WHITESPACES() {
    return [Fixture.EMPTY_STRING, Fixture.THREE_SPACES, '\t', '\n'] as const;
  },
} as const;

/**
 * Appends a colon to a non-empty string.
 */
const appendColon = (bot: string | undefined) => (bot ? `${bot}:` : '');

/**
 * Creates an expectation for `parseRules`.
 */
const expectParseRules = (...params: Parameters<typeof parseRules>) =>
  expect(parseRules(...params), `Unexpected result for ${JSON.stringify(params[0])}`);

/**
 * Performs the specified action for each bot fixture.
 */
const forEachBotFixture = (
  callback: (fixture: {
    bot: KnownBotName | undefined;
    botAndColonIndexEnd: number;
    botIndexStart: number | undefined;
    botIndexEnd: number | undefined;
  }) => void
) =>
  [undefined, ...Object.values(KnownBotName)].forEach(bot => {
    const botIndexEnd = bot?.length;
    const botIndexStart = bot ? 0 : undefined;
    const botAndColonIndexEnd = botIndexEnd === undefined ? 0 : botIndexEnd + 1; // +1 for colon
    callback({ bot, botAndColonIndexEnd, botIndexStart, botIndexEnd });
  });

/**
 * Prevents newly added directives from silently bypassing argument tests.
 */
export class MissingArgumentFixtures extends Error {
  constructor(directive: RobotDirective) {
    super(`"${directive}" is missing argument fixture(s)`);
  }
}

it('has exports', () => {
  expectTypeOf<import('./parseRules.ts').RobotRule>().toBeObject();
  expectTypeOf<import('./parseRules.ts').RobotRuleError>().toBeObject();
  expectTypeOf<import('./parseRules.ts').ParseRulesOptions>().toBeObject();
  return expect(import('./parseRules.ts')).resolves.toMatchObject({
    default: parseRules,
    InvalidDirectiveArgumentError,
    KnownBotName,
    MaxImagePreview,
    MaxSnippet,
    MaxVideoPreview: expect.any(Object),
    MissingDirectiveArgumentError,
    MissingDirectiveError,
    RobotDirective,
    RobotDirectiveAffirmation: expect.any(Object),
    RobotDirectiveNegation: expect.any(Object),
    UnexpectedBotError,
    UnexpectedDirectiveArgumentError,
    UnexpectedTokenError,
    UnknownDirectiveError,
  });
});

describe('known directives without an argument', () => {
  it('parses', () =>
    forEachBotFixture(({ bot, botAndColonIndexEnd, botIndexStart, botIndexEnd }) => {
      const directives = [...KNOWN_DIRECTIVES_WITHOUT_ARGUMENT];
      const rules = `${appendColon(bot)}${directives.join(COMMA)}`;
      let nextDirectiveIndexStart = botAndColonIndexEnd;
      expectParseRules(rules).toEqual(
        directives.map(directive => {
          const directiveIndexStart = nextDirectiveIndexStart;
          const directiveIndexEnd = directiveIndexStart + directive.length;
          nextDirectiveIndexStart = directiveIndexEnd + 1; // +1 for comma
          expect(rules.slice(directiveIndexStart, directiveIndexEnd)).toBe(directive);
          return {
            bot,
            botIndexEnd,
            botIndexStart,
            botRaw: bot,
            directive,
            directiveIndexEnd,
            directiveIndexStart,
            directiveRaw: directive,
          };
        })
      );
    }));

  it('lowercases', () => {
    const directives = [...KNOWN_DIRECTIVES_WITHOUT_ARGUMENT];
    expectParseRules(directives.join(COMMA).toUpperCase()).toEqual(
      directives.map(directive => ({
        directive,
        directiveIndexEnd: expect.any(Number),
        directiveIndexStart: expect.any(Number),
        directiveRaw: directive.toUpperCase(),
      }))
    );
  });

  it('trims leading and trailing whitespace', () =>
    forEachBotFixture(({ bot, botAndColonIndexEnd, botIndexStart, botIndexEnd }) =>
      Fixture.WHITESPACES.forEach(whitespace => {
        const directives = [...KNOWN_DIRECTIVES_WITHOUT_ARGUMENT];
        const rules = `${appendColon(bot)}${whitespace}${directives.join(`${whitespace}${COMMA}${whitespace}`)}${whitespace}`;
        let nextDirectiveIndexStart = botAndColonIndexEnd + whitespace.length;
        expectParseRules(rules).toEqual(
          directives.map(directive => {
            const directiveIndexStart = nextDirectiveIndexStart;
            const directiveIndexEnd = directiveIndexStart + directive.length;
            nextDirectiveIndexStart = directiveIndexEnd + whitespace.length + 1 + whitespace.length; // +1 for comma
            expect(rules.slice(directiveIndexStart, directiveIndexEnd)).toBe(directive);
            return {
              bot,
              botIndexEnd,
              botIndexStart,
              botRaw: bot,
              directive,
              directiveIndexEnd,
              directiveIndexStart,
              directiveRaw: directive,
            };
          })
        );
      })
    ));
});

describe('known directives with an argument', () => {
  // `it.each` suffered from truncation, forcing the use of a config file
  [
    {
      name: 'parses',
    },
    {
      name: 'lowercases both',
      upperCased: true,
    },
    {
      name: 'trims leading whitespace from both and trailing whitespace from the argument',
      whitespaces: true,
    },
  ].forEach(({ name, upperCased, whitespaces }) =>
    it(name, () =>
      forEachBotFixture(({ bot, botAndColonIndexEnd, botIndexStart, botIndexEnd }) =>
        Fixture.DIRECTIVES_WITH_ARGUMENTS.forEach(({ argument, argumentRaw, directive }) =>
          (whitespaces ? Fixture.WHITESPACES : [Fixture.EMPTY_STRING]).forEach(whitespace => {
            let directiveRaw: string = directive;
            if (upperCased) {
              argumentRaw = argumentRaw.toUpperCase();
              directiveRaw = directive.toUpperCase();
            }
            const directiveIndexStart = botAndColonIndexEnd + whitespace.length;
            const directiveIndexEnd = directiveIndexStart + directiveRaw.length;
            const argumentIndexStart = directiveIndexEnd + whitespace.length + 1; // +1 for the colon
            const argumentIndexEnd = argumentIndexStart + argumentRaw.length;
            const rules = `${appendColon(bot)}${whitespace}${directiveRaw}:${whitespace}${argumentRaw}${whitespace}`;
            expect(rules.slice(directiveIndexStart, directiveIndexEnd)).toBe(directiveRaw);
            expect(rules.slice(argumentIndexStart, argumentIndexEnd)).toBe(argumentRaw);
            expectParseRules(rules).toEqual([
              {
                argument,
                argumentIndexEnd,
                argumentIndexStart,
                argumentRaw,
                bot,
                botIndexEnd,
                botIndexStart,
                botRaw: bot,
                directive,
                directiveIndexEnd,
                directiveIndexStart,
                directiveRaw,
              },
            ]);
          })
        )
      )
    )
  );

  it('supports infixed', () =>
    forEachBotFixture(({ bot, botAndColonIndexEnd, botIndexStart, botIndexEnd }) =>
      Fixture.DIRECTIVES_WITH_ARGUMENTS.forEach(
        ({ argument, argumentRaw, directive: directive2 }) => {
          const directive1 = RobotDirective.NO_INDEX;
          const directive1IndexStart = botAndColonIndexEnd;
          const directive1IndexEnd = directive1IndexStart + directive1.length;
          const directive2IndexStart = directive1IndexEnd + 1; // +1 for comma
          const directive2IndexEnd = directive2IndexStart + directive2.length;
          const argumentIndexStart = directive2IndexEnd + 1; // +1 for colon
          const argumentIndexEnd = argumentIndexStart + argumentRaw.length;
          const directive3 = RobotDirective.NO_FOLLOW;
          const directive3IndexStart = argumentIndexEnd + 1; // +1 for comma
          const directive3IndexEnd = directive3IndexStart + directive3.length;
          expectParseRules(
            `${appendColon(bot)}${directive1},${directive2}:${argumentRaw},${directive3}`
          ).toEqual([
            {
              bot,
              botIndexEnd,
              botIndexStart,
              botRaw: bot,
              directive: directive1,
              directiveIndexEnd: directive1IndexEnd,
              directiveIndexStart: directive1IndexStart,
              directiveRaw: directive1,
            },
            {
              argument,
              argumentIndexEnd,
              argumentIndexStart,
              argumentRaw,
              bot,
              botIndexEnd,
              botIndexStart,
              botRaw: bot,
              directive: directive2,
              directiveIndexEnd: directive2IndexEnd,
              directiveIndexStart: directive2IndexStart,
              directiveRaw: directive2,
            },
            {
              bot,
              botIndexEnd,
              botIndexStart,
              botRaw: bot,
              directive: directive3,
              directiveIndexEnd: directive3IndexEnd,
              directiveIndexStart: directive3IndexStart,
              directiveRaw: directive3,
            },
          ]);
        }
      )
    ));
});

// Above suites already include bots
describe('bot name prefixes', () => {
  it('lowercases and trims leading whitespace', () =>
    Fixture.WHITESPACES.forEach(whitespace => {
      const bot = KnownBotName.GOOGLE_BOT;
      const botRaw = 'GoogleBot';
      const botIndexStart = whitespace.length;
      const botIndexEnd = botIndexStart + botRaw.length;
      const directive1 = RobotDirective.NO_INDEX;
      const directive1IndexStart = botIndexEnd + 1; // +1 for colon
      const directive1IndexEnd = directive1IndexStart + directive1.length;
      const directive2 = RobotDirective.NO_FOLLOW;
      const directive2IndexStart = directive1IndexEnd + 1; // +1 for comma
      const directive2IndexEnd = directive2IndexStart + directive2.length;
      const rules = `${whitespace}${botRaw}:${directive1},${directive2}`;
      expect(rules.slice(botIndexStart, botIndexEnd)).toBe(botRaw);
      expect(rules.slice(directive1IndexStart, directive1IndexEnd)).toBe(directive1);
      expect(rules.slice(directive2IndexStart, directive2IndexEnd)).toBe(directive2);
      expectParseRules(rules).toEqual([
        {
          bot,
          botIndexEnd,
          botIndexStart,
          botRaw,
          directive: directive1,
          directiveIndexEnd: directive1IndexEnd,
          directiveIndexStart: directive1IndexStart,
          directiveRaw: directive1,
        },
        {
          bot,
          botIndexEnd,
          botIndexStart,
          botRaw,
          directive: directive2,
          directiveIndexEnd: directive2IndexEnd,
          directiveIndexStart: directive2IndexStart,
          directiveRaw: directive2,
        },
      ]);
    }));

  it('supports infixed', () => {
    const directive1 = RobotDirective.NO_FOLLOW;
    const directive1IndexStart = 0;
    const directive1IndexEnd = directive1.length;
    const bot1 = KnownBotName.GOOGLE_BOT;
    const bot1IndexStart = directive1IndexEnd + 1; // +1 for comma
    const bot1IndexEnd = bot1IndexStart + bot1.length;
    const directive2 = RobotDirective.NO_INDEX;
    const directive2IndexStart = bot1IndexEnd + 1; // +1 for colon
    const directive2IndexEnd = directive2IndexStart + directive2.length;
    const directive3 = RobotDirective.NO_CACHE;
    const directive3IndexStart = directive2IndexEnd + 1; // +1 for comma
    const directive3IndexEnd = directive3IndexStart + directive3.length;
    const bot2 = KnownBotName.BING_BOT;
    const bot2IndexStart = directive3IndexEnd + 1; // +1 for comma
    const bot2IndexEnd = bot2IndexStart + bot2.length;
    const directive4 = RobotDirective.NO_ARCHIVE;
    const directive4IndexStart = bot2IndexEnd + 1; // +1 for colon
    const directive4IndexEnd = directive4IndexStart + directive4.length;
    const rules = `${directive1},${bot1}:${directive2},${directive3},${bot2}:${directive4}`;
    expect(rules.slice(directive1IndexStart, directive1IndexEnd)).toBe(directive1);
    expect(rules.slice(bot1IndexStart, bot1IndexEnd)).toBe(bot1);
    expect(rules.slice(directive2IndexStart, directive2IndexEnd)).toBe(directive2);
    expect(rules.slice(directive3IndexStart, directive3IndexEnd)).toBe(directive3);
    expect(rules.slice(bot2IndexStart, bot2IndexEnd)).toBe(bot2);
    expect(rules.slice(directive4IndexStart, directive4IndexEnd)).toBe(directive4);
    expectParseRules(rules).toEqual([
      {
        directive: directive1,
        directiveIndexEnd: directive1IndexEnd,
        directiveIndexStart: directive1IndexStart,
        directiveRaw: directive1,
      },
      {
        bot: bot1,
        botIndexEnd: bot1IndexEnd,
        botIndexStart: bot1IndexStart,
        botRaw: bot1,
        directive: directive2,
        directiveIndexEnd: directive2IndexEnd,
        directiveIndexStart: directive2IndexStart,
        directiveRaw: directive2,
      },
      {
        bot: bot1,
        botIndexEnd: bot1IndexEnd,
        botIndexStart: bot1IndexStart,
        botRaw: bot1,
        directive: directive3,
        directiveIndexEnd: directive3IndexEnd,
        directiveIndexStart: directive3IndexStart,
        directiveRaw: directive3,
      },
      {
        bot: bot2,
        botIndexEnd: bot2IndexEnd,
        botIndexStart: bot2IndexStart,
        botRaw: bot2,
        directive: directive4,
        directiveIndexEnd: directive4IndexEnd,
        directiveIndexStart: directive4IndexStart,
        directiveRaw: directive4,
      },
    ]);
  });

  describe('allowed bot name', () => {
    it('lowercases', () =>
      Fixture.WHITESPACES.forEach(whitespace => {
        const bot1 = 'GoogleBot';
        const bot2 = KnownBotName.GOOGLE_BOT;
        const bot1IndexStart = whitespace.length;
        const bot1IndexEnd = bot1IndexStart + bot1.length;
        const directive1 = RobotDirective.NO_INDEX;
        const directive1IndexStart = bot1IndexEnd + 1; // +1 for colon
        const directive1IndexEnd = directive1IndexStart + directive1.length;
        const bot2IndexStart = directive1IndexEnd + 1; // +1 for comma
        const bot2IndexEnd = bot2IndexStart + bot2.length;
        const directive2 = RobotDirective.NO_ARCHIVE;
        const directive2IndexStart = bot2IndexEnd + 1; // +1 for colon
        const directive2IndexEnd = directive2IndexStart + directive2.length;
        const rules = `${whitespace}${bot1}:${directive1},${bot2}:${directive2}`;
        expect(rules.slice(bot1IndexStart, bot1IndexEnd)).toBe(bot1);
        expect(rules.slice(bot2IndexStart, bot2IndexEnd)).toBe(bot2);
        expect(rules.slice(directive1IndexStart, directive1IndexEnd)).toBe(directive1);
        expect(rules.slice(directive2IndexStart, directive2IndexEnd)).toBe(directive2);
        expectParseRules(rules, { allowedBot: bot2.toUpperCase() }).toEqual([
          {
            bot: bot2,
            botIndexEnd: bot1IndexEnd,
            botIndexStart: bot1IndexStart,
            botRaw: bot1,
            directive: directive1,
            directiveIndexEnd: directive1IndexEnd,
            directiveIndexStart: directive1IndexStart,
            directiveRaw: directive1,
          },
          {
            bot: bot2,
            botIndexEnd: bot2IndexEnd,
            botIndexStart: bot2IndexStart,
            botRaw: bot2,
            directive: directive2,
            directiveIndexEnd: directive2IndexEnd,
            directiveIndexStart: directive2IndexStart,
            directiveRaw: directive2,
          },
        ]);
      }));

    it('preserves whitespace', () => {
      const bot = KnownBotName.GOOGLE_BOT;
      const directive = RobotDirective.NO_INDEX;
      Fixture.WHITESPACES.filter(Boolean).forEach(whitespace =>
        [
          whitespace,
          `${whitespace}${bot.toUpperCase()}`,
          `${bot.toUpperCase()}${whitespace}`,
        ].forEach(allowedBot =>
          expectParseRules(`${bot}:${directive}`, {
            allowedBot,
            trimSpecialTrailingSpace: true,
          }).toEqual([
            {
              bot,
              botIndexEnd: expect.any(Number),
              botIndexStart: expect.any(Number),
              botRaw: bot,
              error: expect.objectContaining({
                allowedBot: allowedBot.toLowerCase(),
                bot,
                constructor: UnexpectedBotError,
                index: expect.any(Number),
              }),
            },
            {
              bot,
              botIndexEnd: expect.any(Number),
              botIndexStart: expect.any(Number),
              botRaw: bot,
              directive,
              directiveIndexEnd: expect.any(Number),
              directiveIndexStart: expect.any(Number),
              directiveRaw: directive,
            },
          ])
        )
      );
    });

    it('treats an empty string as undefined', () =>
      [undefined, Fixture.EMPTY_STRING].forEach(allowedBot => {
        const bot1 = KnownBotName.GOOGLE_BOT;
        const bot2 = KnownBotName.BING_BOT;
        const directive1 = RobotDirective.NO_INDEX;
        const directive2 = RobotDirective.NO_ARCHIVE;
        expectParseRules(`${bot1}:${directive1},${bot2}:${directive2}`, { allowedBot }).toEqual([
          {
            bot: bot1,
            botIndexEnd: expect.any(Number),
            botIndexStart: expect.any(Number),
            botRaw: bot1,
            directive: directive1,
            directiveIndexEnd: expect.any(Number),
            directiveIndexStart: expect.any(Number),
            directiveRaw: directive1,
          },
          {
            bot: bot2,
            botIndexEnd: expect.any(Number),
            botIndexStart: expect.any(Number),
            botRaw: bot2,
            directive: directive2,
            directiveIndexEnd: expect.any(Number),
            directiveIndexStart: expect.any(Number),
            directiveRaw: directive2,
          },
        ]);
      }));

    it('handles a disallowed bot name via an error', () => {
      const bot = KnownBotName.GOOGLE_BOT;
      const botRaw = 'GoogleBot';
      const botIndexStart = 0;
      const botIndexEnd = bot.length;
      const directive1 = RobotDirective.NO_INDEX;
      const directive1IndexStart = botIndexEnd + 1; // +1 for colon
      const directive1IndexEnd = directive1IndexStart + directive1.length;
      const directive2 = RobotDirective.NO_FOLLOW;
      const directive2IndexStart = directive1IndexEnd + 1; // +1 for comma
      const directive2IndexEnd = directive2IndexStart + directive2.length;
      const rules = `${botRaw}:${directive1},${directive2}`;
      expect(rules.slice(botIndexStart, botIndexEnd)).toBe(botRaw);
      expect(rules.slice(directive1IndexStart, directive1IndexEnd)).toBe(directive1);
      expect(rules.slice(directive2IndexStart, directive2IndexEnd)).toBe(directive2);
      expectParseRules(rules, { allowedBot: KnownBotName.BING_BOT }).toEqual([
        {
          bot,
          botIndexEnd,
          botIndexStart,
          botRaw,
          error: expect.objectContaining({
            allowedBot: KnownBotName.BING_BOT,
            bot: botRaw,
            constructor: UnexpectedBotError,
            index: botIndexStart,
          }),
        },
        {
          bot,
          botIndexEnd,
          botIndexStart,
          botRaw,
          directive: directive1,
          directiveIndexEnd: directive1IndexEnd,
          directiveIndexStart: directive1IndexStart,
          directiveRaw: directive1,
        },
        {
          bot,
          botIndexEnd,
          botIndexStart,
          botRaw,
          directive: directive2,
          directiveIndexEnd: directive2IndexEnd,
          directiveIndexStart: directive2IndexStart,
          directiveRaw: directive2,
        },
      ]);
    });

    it('handles an infixed disallowed bot name via an error', () => {
      const directive1 = RobotDirective.NO_FOLLOW;
      const directive1IndexStart = 0;
      const directive1IndexEnd = directive1.length;
      const bot1 = KnownBotName.GOOGLE_BOT;
      const bot1IndexStart = directive1IndexEnd + 1; // +1 for comma
      const bot1IndexEnd = bot1IndexStart + bot1.length;
      const directive2 = RobotDirective.NO_INDEX;
      const directive2IndexStart = bot1IndexEnd + 1; // +1 for colon
      const directive2IndexEnd = directive2IndexStart + directive2.length;
      const directive3 = RobotDirective.NO_CACHE;
      const directive3IndexStart = directive2IndexEnd + 1; // +1 for comma
      const directive3IndexEnd = directive3IndexStart + directive3.length;
      const bot2 = KnownBotName.BING_BOT;
      const bot2IndexStart = directive3IndexEnd + 1; // +1 for comma
      const bot2IndexEnd = bot2IndexStart + bot2.length;
      const directive4 = RobotDirective.NO_ARCHIVE;
      const directive4IndexStart = bot2IndexEnd + 1; // +1 for colon
      const directive4IndexEnd = directive4IndexStart + directive4.length;
      const rules = `${directive1},${bot1}:${directive2},${directive3},${bot2}:${directive4}`;
      expect(rules.slice(directive1IndexStart, directive1IndexEnd)).toBe(directive1);
      expect(rules.slice(bot1IndexStart, bot1IndexEnd)).toBe(bot1);
      expect(rules.slice(directive2IndexStart, directive2IndexEnd)).toBe(directive2);
      expect(rules.slice(directive3IndexStart, directive3IndexEnd)).toBe(directive3);
      expect(rules.slice(bot2IndexStart, bot2IndexEnd)).toBe(bot2);
      expect(rules.slice(directive4IndexStart, directive4IndexEnd)).toBe(directive4);
      expectParseRules(rules, { allowedBot: bot1 }).toEqual([
        {
          directive: directive1,
          directiveIndexEnd: directive1IndexEnd,
          directiveIndexStart: directive1IndexStart,
          directiveRaw: directive1,
        },
        {
          bot: bot1,
          botIndexEnd: bot1IndexEnd,
          botIndexStart: bot1IndexStart,
          botRaw: bot1,
          directive: directive2,
          directiveIndexEnd: directive2IndexEnd,
          directiveIndexStart: directive2IndexStart,
          directiveRaw: directive2,
        },
        {
          bot: bot1,
          botIndexEnd: bot1IndexEnd,
          botIndexStart: bot1IndexStart,
          botRaw: bot1,
          directive: directive3,
          directiveIndexEnd: directive3IndexEnd,
          directiveIndexStart: directive3IndexStart,
          directiveRaw: directive3,
        },
        {
          bot: bot2,
          botIndexEnd: bot2IndexEnd,
          botIndexStart: bot2IndexStart,
          botRaw: bot2,
          error: expect.objectContaining({
            allowedBot: bot1,
            bot: bot2,
            constructor: UnexpectedBotError,
            index: bot2IndexStart,
          }),
        },
        {
          bot: bot2,
          botIndexEnd: bot2IndexEnd,
          botIndexStart: bot2IndexStart,
          botRaw: bot2,
          directive: directive4,
          directiveIndexEnd: directive4IndexEnd,
          directiveIndexStart: directive4IndexStart,
          directiveRaw: directive4,
        },
      ]);
    });
  });
});

describe('option callback arguments', () => {
  it('trimSpecialTrailingSpace', () =>
    [false, true].forEach(trim => {
      const botRaw = `${KnownBotName.GOOGLE_BOT.toUpperCase()}${Fixture.THREE_SPACES}`;
      const botRawTrimmed = botRaw.trimEnd();
      const bot = (trim ? botRawTrimmed : botRaw).toLowerCase();
      const trimSpecialTrailingSpace = vi.fn(() => trim);
      expectParseRules(
        ` ${botRaw}: ${RobotDirective.NO_INDEX}, ${RobotDirective.MAX_SNIPPET}: ${MaxSnippet.NONE}`,
        {
          allowedBot: trim ? botRawTrimmed : botRaw, // Verifies that `trimSpecialTrailingSpace` is never called for `allowedBot`
          trimSpecialTrailingSpace,
        }
      ).toEqual([
        {
          bot,
          botIndexEnd: expect.any(Number),
          botIndexStart: expect.any(Number),
          botRaw: trim ? botRawTrimmed : botRaw,
          directive: RobotDirective.NO_INDEX,
          directiveIndexEnd: expect.any(Number),
          directiveIndexStart: expect.any(Number),
          directiveRaw: RobotDirective.NO_INDEX,
        },
        {
          argument: MaxSnippet.NONE,
          argumentIndexEnd: expect.any(Number),
          argumentIndexStart: expect.any(Number),
          argumentRaw: `${MaxSnippet.NONE}`,
          bot,
          botIndexEnd: expect.any(Number),
          botIndexStart: expect.any(Number),
          botRaw: trim ? botRawTrimmed : botRaw,
          directive: RobotDirective.MAX_SNIPPET,
          directiveIndexEnd: expect.any(Number),
          directiveIndexStart: expect.any(Number),
          directiveRaw: RobotDirective.MAX_SNIPPET,
        },
      ]);
      expect(trimSpecialTrailingSpace).toHaveBeenCalledTimes(3);
      expect(trimSpecialTrailingSpace).toHaveBeenNthCalledWith(1, botRaw);
      expect(trimSpecialTrailingSpace).toHaveBeenNthCalledWith(2, RobotDirective.NO_INDEX);
      expect(trimSpecialTrailingSpace).toHaveBeenNthCalledWith(3, RobotDirective.MAX_SNIPPET);
    }));
});

describe('edge cases', () => {
  it('optionally trims trailing whitespace from bot names', () =>
    Fixture.WHITESPACES.forEach(whitespace => {
      const bot = KnownBotName.GOOGLE_BOT;
      const botUntrimmed = `${bot}${whitespace}`;
      const botIndexStart = 0;
      const botIndexEnd = botUntrimmed.length;
      const botTrimmedIndexEnd = bot.length;
      const directive = RobotDirective.NO_INDEX;
      const directiveIndexStart = botIndexEnd + 1; // +1 for colon
      const directiveIndexEnd = directiveIndexStart + directive.length;
      const rule = `${botUntrimmed}:${directive}`;
      expect(rule.slice(botIndexStart, botIndexEnd)).toBe(botUntrimmed);
      expect(rule.slice(botIndexStart, botTrimmedIndexEnd)).toBe(bot);
      expect(rule.slice(directiveIndexStart, directiveIndexEnd)).toBe(directive);
      expectParseRules(rule).toEqual([
        {
          bot: botUntrimmed,
          botIndexEnd,
          botIndexStart,
          botRaw: botUntrimmed,
          directive,
          directiveIndexEnd,
          directiveIndexStart,
          directiveRaw: directive,
        },
      ]);
      expectParseRules(rule, { trimSpecialTrailingSpace: true }).toEqual([
        {
          bot,
          botIndexEnd: botTrimmedIndexEnd,
          botIndexStart,
          botRaw: bot,
          directive,
          directiveIndexEnd,
          directiveIndexStart,
          directiveRaw: directive,
        },
      ]);
    }));

  it('optionally trims trailing whitespace from directives that have an argument', () =>
    Fixture.DIRECTIVES_WITH_ARGUMENTS.forEach(({ argument, argumentRaw, directive }) => {
      const whitespace = Fixture.THREE_SPACES;
      const directiveUntrimmed = `${directive}${whitespace}`;
      const directiveIndexStart = whitespace.length;
      const directiveIndexEnd = directiveIndexStart + directive.length;
      const argumentIndexStart = directiveIndexStart + directiveUntrimmed.length + 1; // +1 for colon
      const argumentIndexEnd = argumentIndexStart + argumentRaw.length;
      const rules = `${whitespace}${directiveUntrimmed}:${argumentRaw}${whitespace}`;
      expect(rules.slice(directiveIndexStart, directiveIndexEnd)).toBe(directive);
      expect(rules.slice(argumentIndexStart, argumentIndexEnd)).toBe(argumentRaw);
      expectParseRules(rules, { trimSpecialTrailingSpace: true }).toEqual([
        {
          argument,
          argumentIndexEnd,
          argumentIndexStart,
          argumentRaw,
          directive,
          directiveIndexEnd,
          directiveIndexStart,
          directiveRaw: directive,
        },
      ]);
    }));

  it('handles bot names differing only in (untrimmed) trailing whitespace via an error', () =>
    Fixture.WHITESPACES.forEach(whitespace =>
      Fixture.WHITESPACES.filter(allowedWhitespace => allowedWhitespace !== whitespace).forEach(
        allowedWhitespace => {
          const bot = KnownBotName.GOOGLE_BOT;
          const botUntrimmed = `${bot}${whitespace}`;
          const allowedBot = `${bot}${allowedWhitespace}`;
          const botIndexStart = 0;
          const botIndexEnd = bot.length;
          const botUntrimmedIndexEnd = botUntrimmed.length;
          const directive = RobotDirective.NO_INDEX;
          const directiveIndexStart = botUntrimmedIndexEnd + 1; // +1 for colon
          const directiveIndexEnd = directiveIndexStart + directive.length;
          const rule = `${botUntrimmed}:${directive}`;
          expect(rule.slice(botIndexStart, botUntrimmedIndexEnd)).toBe(botUntrimmed);
          expect(rule.slice(botIndexStart, botIndexEnd)).toBe(bot);
          expect(rule.slice(directiveIndexStart, directiveIndexEnd)).toBe(directive);
          expectParseRules(rule, { allowedBot }).toEqual([
            {
              bot: botUntrimmed,
              botIndexEnd: botUntrimmedIndexEnd,
              botIndexStart,
              botRaw: botUntrimmed,
              error: expect.objectContaining({
                allowedBot,
                bot: botUntrimmed,
                constructor: UnexpectedBotError,
                index: botIndexStart,
              }),
            },
            {
              bot: botUntrimmed,
              botIndexEnd: botUntrimmedIndexEnd,
              botIndexStart,
              botRaw: botUntrimmed,
              directive,
              directiveIndexEnd,
              directiveIndexStart,
              directiveRaw: directive,
            },
          ]);
        }
      )
    ));

  it('handles directives with (untrimmed) trailing whitespace that have an argument via an error', () =>
    Fixture.DIRECTIVES_WITH_ARGUMENTS_SIMPLIFIED.forEach(
      ({ argumentRaw, directive: originalDirective }) => {
        const whitespace = Fixture.THREE_SPACES;
        const directive = `${originalDirective}${whitespace}`;
        const rules = `${whitespace}${directive}:${whitespace}${argumentRaw}${whitespace}`;
        const rule1BotIndexStart = whitespace.length;
        const rule1BotIndexEnd = rule1BotIndexStart + directive.length;
        expect(rules.slice(rule1BotIndexStart, rule1BotIndexEnd)).toBe(directive);
        if (originalDirective === RobotDirective.UNAVAILABLE_AFTER) {
          const rule2BotRaw = '2001-01-01T00';
          const rule2IndexStart = rule1BotIndexEnd + 1 + whitespace.length; // +1 for colon
          const rule2IndexEnd = rule2IndexStart + rule2BotRaw.length;
          const rule3Bot = '00';
          const rule3BotIndexStart = rule2IndexEnd + 1; // +1 for colon
          const rule3BotIndexEnd = rule3BotIndexStart + rule3Bot.length;
          const rule3DirectiveRaw = '00Z';
          const rule3DirectiveIndexStart = rule3BotIndexEnd + 1; // +1 for colon
          const rule3DirectiveIndexEnd = rule3DirectiveIndexStart + rule3DirectiveRaw.length;
          expect(rules.slice(rule2IndexStart, rule2IndexEnd)).toBe(rule2BotRaw);
          expect(rules.slice(rule3BotIndexStart, rule3BotIndexEnd)).toBe(rule3Bot);
          expect(rules.slice(rule3DirectiveIndexStart, rule3DirectiveIndexEnd)).toBe(
            rule3DirectiveRaw
          );
          expectParseRules(rules).toEqual([
            {
              bot: directive,
              botIndexEnd: rule1BotIndexEnd,
              botIndexStart: rule1BotIndexStart,
              botRaw: directive,
              error: expect.objectContaining({
                constructor: MissingDirectiveError,
                index: rule2IndexStart,
              }),
            },
            {
              bot: rule2BotRaw.toLowerCase(),
              botIndexEnd: rule2IndexEnd,
              botIndexStart: rule2IndexStart,
              botRaw: rule2BotRaw,
              error: expect.objectContaining({
                constructor: MissingDirectiveError,
                index: rule3BotIndexStart,
              }),
            },
            {
              bot: rule3Bot,
              botIndexEnd: rule3BotIndexEnd,
              botIndexStart: rule3BotIndexStart,
              botRaw: rule3Bot,
              directiveIndexEnd: rule3DirectiveIndexEnd,
              directiveIndexStart: rule3DirectiveIndexStart,
              directiveRaw: rule3DirectiveRaw,
              error: expect.any(UnknownDirectiveError),
            },
          ]);
        } else {
          const rule1DirectiveIndexStart = rule1BotIndexEnd + 1 + whitespace.length; // +1 for colon
          const rule1DirectiveIndexEnd = rule1DirectiveIndexStart + argumentRaw.length;
          expect(rules.slice(rule1DirectiveIndexStart, rule1DirectiveIndexEnd)).toBe(argumentRaw);
          expectParseRules(rules).toEqual([
            {
              bot: directive,
              botIndexEnd: rule1BotIndexEnd,
              botIndexStart: rule1BotIndexStart,
              botRaw: directive,
              directiveIndexEnd: rule1DirectiveIndexEnd,
              directiveIndexStart: rule1DirectiveIndexStart,
              directiveRaw: argumentRaw,
              ...(KNOWN_DIRECTIVES_WITHOUT_ARGUMENT.has(argumentRaw)
                ? { directive: argumentRaw } // If an argument matches a `RobotDirective`
                : { error: expect.any(UnknownDirectiveError) }), // More common
            },
          ]);
        }
      }
    ));

  it('handles unparsable arguments for known directives via an error', () => {
    const argumentFixtures = Fixture.DIRECTIVES_WITH_ARGUMENTS;
    forEachBotFixture(({ bot, botIndexStart, botIndexEnd }) =>
      [...KNOWN_DIRECTIVES_WITH_ARGUMENT]
        .map(directive => {
          switch (directive) {
            case RobotDirective.MAX_IMAGE_PREVIEW:
            case RobotDirective.MAX_SNIPPET:
            case RobotDirective.MAX_VIDEO_PREVIEW:
              return [
                'Infinity', // Not finite
                '9007199254740993', // Not safe
                '-2', // Not within range
                '1.5', // Not an integer
                '1.5px', // Not unit-less
                '1e3', // Not plain decimal notation
                Fixture.UNKNOWN, // Not a number
              ].map(argumentRaw => ({
                argumentRaw,
                directive,
              }));
            case RobotDirective.UNAVAILABLE_AFTER:
              return {
                argumentRaw: Fixture.UNKNOWN_UPPER,
                directive,
              };
            default:
              throw new MissingArgumentFixtures(directive);
          }
        })
        .flat() // `Array::flatMap` caused type inference issues
        .concat(
          // @ts-expect-error -- Avoiding these inference issues any other way makes the code too hard to read
          Fixture.DIRECTIVES_WITH_ARGUMENTS_SIMPLIFIED.map(({ argumentRaw, directive }) => ({
            argumentRaw: `:${argumentRaw}`, // Ultimately produces a double colon
            directive,
          }))
        )
        .forEach(({ argumentRaw: invalidArgumentRaw, directive }) => {
          const { argument, argumentRaw } = argumentFixtures.find(f => f.directive === directive)!;
          const erroneousRule = {
            argumentIndexEnd: expect.any(Number),
            argumentIndexStart: expect.any(Number),
            argumentRaw: invalidArgumentRaw,
            bot,
            botIndexEnd,
            botIndexStart,
            botRaw: bot,
            directive,
            directiveIndexEnd: expect.any(Number),
            directiveIndexStart: expect.any(Number),
            directiveRaw: directive,
            error: expect.any(InvalidDirectiveArgumentError),
          };
          expectParseRules(`${appendColon(bot)}${directive}:${invalidArgumentRaw}`).toEqual([
            erroneousRule,
          ]);
          expectParseRules(
            `${appendColon(bot)}${directive}:${invalidArgumentRaw},${directive}:${argumentRaw}`
          ).toEqual([
            erroneousRule,
            {
              argument,
              argumentIndexEnd: expect.any(Number),
              argumentIndexStart: expect.any(Number),
              argumentRaw,
              bot,
              botIndexEnd,
              botIndexStart,
              botRaw: bot,
              directive,
              directiveIndexEnd: expect.any(Number),
              directiveIndexStart: expect.any(Number),
              directiveRaw: directive,
            },
          ]);
        })
    );
  });

  it('handles an unexpected argument for known directives via an error', () =>
    Fixture.WHITESPACES.forEach(whitespace =>
      forEachBotFixture(({ bot, botAndColonIndexEnd, botIndexEnd, botIndexStart }) =>
        KNOWN_DIRECTIVES_WITHOUT_ARGUMENT.forEach(directive =>
          [
            ...Fixture.WHITESPACES.map(whitespace2 => ({
              argumentInput: whitespace2,
              argumentOutput: undefined,
            })),
            { argumentInput: Fixture.ANY_STRING, argumentOutput: Fixture.ANY_STRING },
            {
              argumentInput: `${Fixture.ANY_STRING}:${Fixture.ANY_STRING}`,
              argumentOutput: `${Fixture.ANY_STRING}:${Fixture.ANY_STRING}`,
            },
          ].forEach(({ argumentInput, argumentOutput }) => {
            const directiveIndexStart = botAndColonIndexEnd;
            const directiveIndexEnd = directiveIndexStart + directive.length;
            const argumentRawIndexStart =
              directiveIndexEnd + whitespace.length + 1 + whitespace.length; // +1 for colon
            const argumentRawIndexEnd = argumentRawIndexStart + argumentInput.length;
            const argumentIndexEnd = argumentOutput !== undefined ? argumentRawIndexEnd : undefined;
            const argumentIndexStart =
              argumentOutput !== undefined ? argumentRawIndexStart : undefined;
            const erroneousRule = {
              argumentIndexEnd,
              argumentIndexStart,
              argumentRaw: argumentOutput,
              bot,
              botIndexEnd,
              botIndexStart,
              botRaw: bot,
              directive,
              directiveIndexEnd,
              directiveIndexStart,
              directiveRaw: directive,
              error: expect.any(UnexpectedDirectiveArgumentError),
            };
            expectParseRules(
              `${appendColon(bot)}${directive}${whitespace}:${whitespace}${argumentInput}`
            ).toEqual([erroneousRule]);
            const directive2 = RobotDirective.NO_INDEX;
            expectParseRules(
              `${appendColon(bot)}${directive}${whitespace}:${whitespace}${argumentInput}${whitespace},${directive2}`
            ).toEqual([
              erroneousRule,
              {
                bot,
                botIndexEnd,
                botIndexStart,
                botRaw: bot,
                directive: directive2,
                get directiveIndexEnd() {
                  return this.directiveIndexStart + directive2.length;
                },
                directiveIndexStart: argumentRawIndexEnd + 1 + whitespace.length, // +1 for comma
                directiveRaw: directive2,
              },
            ]);
          })
        )
      )
    ));

  it('handles a missing argument for known directives via an error', () =>
    Fixture.WHITESPACES.forEach(whitespace =>
      forEachBotFixture(({ bot, botIndexEnd, botIndexStart }) =>
        KNOWN_DIRECTIVES_WITH_ARGUMENT.forEach(directive => {
          [
            `${appendColon(bot)}${directive}`,
            `${appendColon(bot)}${directive}:${whitespace}`,
          ].forEach(rule =>
            expectParseRules(rule).toEqual([
              {
                bot,
                botIndexEnd,
                botIndexStart,
                botRaw: bot,
                directive,
                directiveIndexEnd: expect.any(Number),
                directiveIndexStart: expect.any(Number),
                directiveRaw: directive,
                error: expect.any(MissingDirectiveArgumentError),
              },
            ])
          );
          [
            `${appendColon(bot)}${directive},${RobotDirective.NO_INDEX}`,
            `${appendColon(bot)}${directive}:${whitespace},${RobotDirective.NO_INDEX}`,
          ].forEach(rules =>
            expectParseRules(rules).toEqual([
              {
                bot,
                botIndexEnd,
                botIndexStart,
                botRaw: bot,
                directive,
                directiveIndexEnd: expect.any(Number),
                directiveIndexStart: expect.any(Number),
                directiveRaw: directive,
                error: expect.any(MissingDirectiveArgumentError),
              },
              {
                bot,
                botIndexEnd,
                botIndexStart,
                botRaw: bot,
                directive: RobotDirective.NO_INDEX,
                directiveIndexEnd: expect.any(Number),
                directiveIndexStart: expect.any(Number),
                directiveRaw: RobotDirective.NO_INDEX,
              },
            ])
          );
          if (directive === RobotDirective.UNAVAILABLE_AFTER) {
            const date = '2001-01-01';
            expectParseRules(`${appendColon(bot)}${directive}:,${whitespace}${date}`).toEqual([
              {
                bot,
                botIndexEnd,
                botIndexStart,
                botRaw: bot,
                directive,
                directiveIndexEnd: expect.any(Number),
                directiveIndexStart: expect.any(Number),
                directiveRaw: directive,
                error: expect.any(MissingDirectiveArgumentError),
              },
              {
                bot,
                botIndexEnd,
                botIndexStart,
                botRaw: bot,
                directiveIndexEnd: expect.any(Number),
                directiveIndexStart: expect.any(Number),
                directiveRaw: date,
                error: expect.any(UnknownDirectiveError),
              },
            ]);
          }
        })
      )
    ));

  // This is technically redundant with "handles unknown directives via an error", but it provides some explicit clarity
  it('handles multiple bot name prefixes for a single directive via an error', () =>
    Fixture.WHITESPACES.forEach(whitespace => {
      const bot1 = KnownBotName.GOOGLE_BOT;
      const bot1IndexStart = whitespace.length;
      const bot1IndexEnd = bot1IndexStart + bot1.length;
      const bot2 = KnownBotName.BING_BOT;
      const bot2IndexStart = bot1IndexEnd + whitespace.length + 1; // +1 for colon
      const bot2IndexEnd = bot2IndexStart + bot2.length;
      const directive = RobotDirective.NO_INDEX;
      const directiveIndexStart = bot2IndexEnd + whitespace.length + 1; // +1 for colon
      const directiveIndexEnd = directiveIndexStart + directive.length;
      expectParseRules(
        `${whitespace}${bot1}:${whitespace}${bot2}:${whitespace}${directive}`
      ).toEqual([
        {
          bot: bot1,
          botIndexEnd: bot1IndexEnd,
          botIndexStart: bot1IndexStart,
          botRaw: bot1,
          error: expect.objectContaining({
            constructor: MissingDirectiveError,
            index: bot2IndexStart,
          }),
        },
        {
          bot: bot2,
          botIndexEnd: bot2IndexEnd,
          botIndexStart: bot2IndexStart,
          botRaw: bot2,
          directive,
          directiveIndexEnd,
          directiveIndexStart,
          directiveRaw: directive,
        },
      ]);
    }));

  it('handles missing directives via an error', () =>
    Fixture.WHITESPACES.forEach(whitespace =>
      forEachBotFixture(({ bot, botAndColonIndexEnd, botIndexEnd, botIndexStart }) =>
        [
          ...Fixture.DIRECTIVES_WITH_ARGUMENTS.map(
            ({ argument, argumentRaw, directive: directive1 }) => {
              const directive1IndexStart = botAndColonIndexEnd;
              const directive1IndexEnd = directive1IndexStart + directive1.length;
              const argumentIndexStart = directive1IndexEnd + 1; // +1 for colon
              const argumentIndexEnd = argumentIndexStart + argumentRaw.length;
              const rule2IndexStart = argumentIndexEnd + 1; // +1 for comma
              const rule2IndexEnd = rule2IndexStart + whitespace.length;
              const directive2 = RobotDirective.NO_INDEX;
              const directive2IndexStart = rule2IndexEnd + 1; // +1 for comma
              const directive2IndexEnd = directive2IndexStart + directive2.length;
              return {
                input: `${appendColon(bot)}${directive1}:${argumentRaw},${whitespace},${directive2}`,
                output: [
                  {
                    argument,
                    argumentIndexEnd,
                    argumentIndexStart,
                    argumentRaw,
                    bot,
                    botIndexEnd,
                    botIndexStart,
                    botRaw: bot,
                    directive: directive1,
                    directiveIndexEnd: directive1IndexEnd,
                    directiveIndexStart: directive1IndexStart,
                    directiveRaw: directive1,
                  },
                  {
                    bot,
                    botIndexEnd,
                    botIndexStart,
                    botRaw: bot,
                    error: expect.objectContaining({
                      constructor: MissingDirectiveError,
                      index: rule2IndexEnd,
                    }),
                  },
                  {
                    bot,
                    botIndexEnd,
                    botIndexStart,
                    botRaw: bot,
                    directive: directive2,
                    directiveIndexEnd: directive2IndexEnd,
                    directiveIndexStart: directive2IndexStart,
                    directiveRaw: directive2,
                  },
                ],
              };
            }
          ),
          ...Fixture.DIRECTIVES_WITH_ARGUMENTS.map(({ argument, argumentRaw, directive }) => {
            const directiveIndexStart = botAndColonIndexEnd;
            const directiveIndexEnd = directiveIndexStart + directive.length;
            const argumentIndexStart = directiveIndexEnd + 1; // +1 for colon
            const argumentIndexEnd = argumentIndexStart + argumentRaw.length;
            return {
              input: `${appendColon(bot)}${directive}:${argumentRaw},${whitespace}`,
              output: [
                {
                  argument,
                  argumentIndexEnd,
                  argumentIndexStart,
                  argumentRaw,
                  bot,
                  botIndexEnd,
                  botIndexStart,
                  botRaw: bot,
                  directive,
                  directiveIndexEnd,
                  directiveIndexStart,
                  directiveRaw: directive,
                },
                {
                  bot,
                  botIndexEnd,
                  botIndexStart,
                  botRaw: bot,
                  error: expect.objectContaining({
                    constructor: MissingDirectiveError,
                    index: argumentIndexEnd + 1 + whitespace.length, // +1 for comma
                  }),
                },
              ],
            };
          }),
          (() => {
            const directive1 = RobotDirective.NO_INDEX;
            const directive1IndexStart = botAndColonIndexEnd;
            const directive1IndexEnd = directive1IndexStart + directive1.length;
            const rule2IndexStart = directive1IndexEnd + 1; // +1 for comma
            const rule2IndexEnd = rule2IndexStart + whitespace.length;
            const directive2 = RobotDirective.NO_FOLLOW;
            const directive2IndexStart = rule2IndexEnd + 1; // +1 for comma
            const directive2IndexEnd = directive2IndexStart + directive2.length;
            return {
              input: `${appendColon(bot)}${directive1},${whitespace},${directive2}`,
              output: [
                {
                  bot,
                  botIndexEnd,
                  botIndexStart,
                  botRaw: bot,
                  directive: directive1,
                  directiveIndexEnd: directive1IndexEnd,
                  directiveIndexStart: directive1IndexStart,
                  directiveRaw: directive1,
                },
                {
                  bot,
                  botIndexEnd,
                  botIndexStart,
                  botRaw: bot,
                  error: expect.objectContaining({
                    constructor: MissingDirectiveError,
                    index: rule2IndexEnd,
                  }),
                },
                {
                  bot,
                  botIndexEnd,
                  botIndexStart,
                  botRaw: bot,
                  directive: directive2,
                  directiveIndexEnd: directive2IndexEnd,
                  directiveIndexStart: directive2IndexStart,
                  directiveRaw: directive2,
                },
              ],
            };
          })(),
          (() => {
            const directive = RobotDirective.NO_INDEX;
            const directiveIndexEnd = botAndColonIndexEnd + directive.length;
            return {
              input: `${appendColon(bot)}${directive},${whitespace}`,
              output: [
                {
                  bot,
                  botIndexEnd,
                  botIndexStart,
                  botRaw: bot,
                  directive,
                  directiveIndexEnd,
                  directiveIndexStart: botAndColonIndexEnd,
                  directiveRaw: directive,
                },
                {
                  bot,
                  botIndexEnd,
                  botIndexStart,
                  botRaw: bot,
                  error: expect.objectContaining({
                    constructor: MissingDirectiveError,
                    index: directiveIndexEnd + 1 + whitespace.length, // +1 for comma
                  }),
                },
              ],
            };
          })(),
          (() => {
            const rule1Index = botAndColonIndexEnd;
            const rule2Index = rule1Index + 1 + whitespace.length; // +1 for comma
            const rule3Index = rule2Index + 1 + whitespace.length; // +1 for comma
            return {
              input: `${appendColon(bot)},${whitespace},${whitespace}`,
              output: [
                {
                  bot,
                  botIndexEnd,
                  botIndexStart,
                  botRaw: bot,
                  error: expect.objectContaining({
                    constructor: MissingDirectiveError,
                    index: rule1Index,
                  }),
                },
                {
                  bot,
                  botIndexEnd,
                  botIndexStart,
                  botRaw: bot,
                  error: expect.objectContaining({
                    constructor: MissingDirectiveError,
                    index: rule2Index,
                  }),
                },
                {
                  bot,
                  botIndexEnd,
                  botIndexStart,
                  botRaw: bot,
                  error: expect.objectContaining({
                    constructor: MissingDirectiveError,
                    index: rule3Index,
                  }),
                },
              ],
            };
          })(),
          {
            input: `${KnownBotName.GOOGLE_BOT}:`,
            output: [
              {
                bot: KnownBotName.GOOGLE_BOT,
                botIndexEnd: KnownBotName.GOOGLE_BOT.length,
                botIndexStart: 0,
                botRaw: KnownBotName.GOOGLE_BOT,
                error: expect.objectContaining({
                  constructor: MissingDirectiveError,
                  index: KnownBotName.GOOGLE_BOT.length + 1,
                }),
              },
            ],
          },
          (() => {
            const bot1 = KnownBotName.GOOGLE_BOT;
            const bot1IndexStart = 0;
            const bot1IndexEnd = bot1.length;
            const directive = RobotDirective.NO_INDEX;
            const directiveIndexStart = bot1IndexEnd + 1; // +1 for colon
            const directiveIndexEnd = directiveIndexStart + directive.length;
            const bot2 = KnownBotName.BING_BOT;
            const bot2IndexStart = directiveIndexEnd + 1 + whitespace.length; // +1 for comma
            const bot2IndexEnd = bot2IndexStart + bot2.length;
            return {
              input: `${bot1}:${directive},${whitespace}${bot2}:${whitespace}`,
              output: [
                {
                  bot: bot1,
                  botIndexEnd: bot1IndexEnd,
                  botIndexStart: bot1IndexStart,
                  botRaw: bot1,
                  directive,
                  directiveIndexEnd: directiveIndexEnd,
                  directiveIndexStart: directiveIndexStart,
                  directiveRaw: directive,
                },
                {
                  bot: bot2,
                  botIndexEnd: bot2IndexEnd,
                  botIndexStart: bot2IndexStart,
                  botRaw: bot2,
                  error: expect.objectContaining({
                    constructor: MissingDirectiveError,
                    index: bot2IndexEnd + 1 + whitespace.length, // +1 for colon
                  }),
                },
              ],
            };
          })(),
        ].forEach(({ input, output }) => expectParseRules(input).toEqual(output))
      )
    ));

  it('handles unknown directives via an error', () => {
    const directive = Fixture.UNKNOWN;
    const directiveRaw = Fixture.UNKNOWN_UPPER;
    Fixture.WHITESPACES.forEach(whitespace => {
      const segment1IndexStart = whitespace.length;
      const segment1IndexEnd = segment1IndexStart + directiveRaw.length;
      const segment2IndexStart = segment1IndexEnd + 1 + whitespace.length; // +1 for colon
      const segment2IndexEnd = segment2IndexStart + directiveRaw.length;
      const segment3IndexStart = segment2IndexEnd + 1 + whitespace.length; // +1 for colon
      const segment3IndexEnd = segment3IndexStart + directiveRaw.length;
      const segment4IndexStart = segment3IndexEnd + 1 + whitespace.length; // +1 for colon
      const segment4IndexEnd = segment4IndexStart + directiveRaw.length;
      [
        {
          input: `${whitespace}${directiveRaw}`,
          output: [
            {
              directiveIndexEnd: segment1IndexEnd,
              directiveIndexStart: segment1IndexStart,
              directiveRaw: directiveRaw,
              error: expect.any(UnknownDirectiveError),
            },
          ],
        },
        {
          input: `${whitespace}${directiveRaw}:${whitespace}`,
          output: [
            {
              bot: directive,
              botIndexEnd: segment1IndexEnd,
              botIndexStart: segment1IndexStart,
              botRaw: directiveRaw,
              error: expect.objectContaining({
                constructor: MissingDirectiveError,
                index: segment2IndexStart,
              }),
            },
          ],
        },
        {
          input: `${whitespace}${directiveRaw}:${whitespace}${directiveRaw}`,
          output: [
            {
              bot: directive,
              botIndexEnd: segment1IndexEnd,
              botIndexStart: segment1IndexStart,
              botRaw: directiveRaw,
              directiveIndexEnd: segment2IndexEnd,
              directiveIndexStart: segment2IndexStart,
              directiveRaw: directiveRaw,
              error: expect.any(UnknownDirectiveError),
            },
          ],
        },
        {
          input: `${whitespace}${directiveRaw}:${whitespace}${directiveRaw}:${whitespace}`,
          output: [
            {
              bot: directive,
              botIndexEnd: segment1IndexEnd,
              botIndexStart: segment1IndexStart,
              botRaw: directiveRaw,
              error: expect.objectContaining({
                constructor: MissingDirectiveError,
                index: segment2IndexStart,
              }),
            },
            {
              bot: directive,
              botIndexEnd: segment2IndexEnd,
              botIndexStart: segment2IndexStart,
              botRaw: directiveRaw,
              error: expect.objectContaining({
                constructor: MissingDirectiveError,
                index: segment3IndexStart,
              }),
            },
          ],
        },
        {
          input: `${whitespace}${directiveRaw}:${whitespace}${directiveRaw}:${whitespace}${directiveRaw}`,
          output: [
            {
              bot: directive,
              botIndexEnd: segment1IndexEnd,
              botIndexStart: segment1IndexStart,
              botRaw: directiveRaw,
              error: expect.objectContaining({
                constructor: MissingDirectiveError,
                index: segment2IndexStart,
              }),
            },
            {
              bot: directive,
              botIndexEnd: segment2IndexEnd,
              botIndexStart: segment2IndexStart,
              botRaw: directiveRaw,
              directiveIndexEnd: segment3IndexEnd,
              directiveIndexStart: segment3IndexStart,
              directiveRaw: directiveRaw,
              error: expect.any(UnknownDirectiveError),
            },
          ],
        },
        {
          input: `${whitespace}${directiveRaw}:${whitespace}${directiveRaw}:${whitespace}${directiveRaw}:`,
          output: [
            {
              bot: directive,
              botIndexEnd: segment1IndexEnd,
              botIndexStart: segment1IndexStart,
              botRaw: directiveRaw,
              error: expect.objectContaining({
                constructor: MissingDirectiveError,
                index: segment2IndexStart,
              }),
            },
            {
              bot: directive,
              botIndexEnd: segment2IndexEnd,
              botIndexStart: segment2IndexStart,
              botRaw: directiveRaw,
              error: expect.objectContaining({
                constructor: MissingDirectiveError,
                index: segment3IndexStart,
              }),
            },
            {
              bot: directive,
              botIndexEnd: segment3IndexEnd,
              botIndexStart: segment3IndexStart,
              botRaw: directiveRaw,
              error: expect.objectContaining({
                constructor: MissingDirectiveError,
                index: segment3IndexEnd + 1, // +1 for colon
              }),
            },
          ],
        },
        {
          input: `${whitespace}${directiveRaw}:${whitespace}${directiveRaw}:${whitespace}${directiveRaw}:${whitespace}${directiveRaw}`,
          output: [
            {
              bot: directive,
              botIndexEnd: segment1IndexEnd,
              botIndexStart: segment1IndexStart,
              botRaw: directiveRaw,
              error: expect.objectContaining({
                constructor: MissingDirectiveError,
                index: segment2IndexStart,
              }),
            },
            {
              bot: directive,
              botIndexEnd: segment2IndexEnd,
              botIndexStart: segment2IndexStart,
              botRaw: directiveRaw,
              error: expect.objectContaining({
                constructor: MissingDirectiveError,
                index: segment3IndexStart,
              }),
            },
            {
              bot: directive,
              botIndexEnd: segment3IndexEnd,
              botIndexStart: segment3IndexStart,
              botRaw: directiveRaw,
              directiveIndexEnd: segment4IndexEnd,
              directiveIndexStart: segment4IndexStart,
              directiveRaw: directiveRaw,
              error: expect.any(UnknownDirectiveError),
            },
          ],
        },
      ].forEach(({ input, output }) => expectParseRules(input).toEqual(output));
    });
  });

  it('handles unexpected colons via an error', () =>
    Fixture.WHITESPACES.forEach(whitespace => {
      (() => {
        const colonIndex = whitespace.length;
        const segment2End = colonIndex + 1 + whitespace.length; // +1 for colon
        expectParseRules(`${whitespace}:${whitespace}`).toEqual([
          {
            error: expect.objectContaining({
              constructor: UnexpectedTokenError,
              index: colonIndex,
              token: COLON,
            }),
          },
          {
            error: expect.objectContaining({
              constructor: MissingDirectiveError,
              index: segment2End,
            }),
          },
        ]);
      })();
      (() => {
        const bot = KnownBotName.GOOGLE_BOT;
        const botIndexEnd = bot.length;
        const botIndexStart = 0;
        const erroneousColonIndex = botIndexEnd + 1 + whitespace.length; // +1 for colon
        const directive = RobotDirective.NO_INDEX;
        const directiveIndexStart = erroneousColonIndex + 1; // +1 for colon
        const directiveIndexEnd = directiveIndexStart + directive.length;
        expectParseRules(`${bot}:${whitespace}:${directive}`).toEqual([
          {
            bot,
            botIndexEnd,
            botIndexStart,
            botRaw: bot,
            error: expect.objectContaining({
              constructor: UnexpectedTokenError,
              index: erroneousColonIndex,
              token: COLON,
            }),
          },
          {
            bot,
            botIndexEnd,
            botIndexStart,
            botRaw: bot,
            directive,
            directiveIndexEnd,
            directiveIndexStart,
            directiveRaw: directive,
          },
        ]);
      })();
      (() => {
        const directive1 = RobotDirective.NO_INDEX;
        const directive1IndexEnd = directive1.length;
        const directive1IndexStart = 0;
        const directive2IndexStart = directive1IndexEnd + 1; // +1 for comma
        const colonIndex = directive2IndexStart + whitespace.length;
        const directive3IndexEnd = colonIndex + 1 + whitespace.length; // +1 for colon
        expectParseRules(`${directive1},${whitespace}:${whitespace}`).toEqual([
          {
            directive: directive1,
            directiveIndexEnd: directive1IndexEnd,
            directiveIndexStart: directive1IndexStart,
            directiveRaw: directive1,
          },
          {
            error: expect.objectContaining({
              constructor: MissingDirectiveError,
              index: colonIndex,
            }),
          },

          {
            error: expect.objectContaining({
              constructor: UnexpectedTokenError,
              index: colonIndex,
              token: COLON,
            }),
          },
          {
            error: expect.objectContaining({
              constructor: MissingDirectiveError,
              index: directive3IndexEnd,
            }),
          },
        ]);
      })();
      (() => {
        const directive1 = RobotDirective.NO_FOLLOW;
        const directive1IndexStart = 0;
        const directive1IndexEnd = directive1IndexStart + directive1.length;
        const directive2IndexStart = directive1IndexEnd + 1; // +1 for comma
        const colonIndex = directive2IndexStart + whitespace.length;
        const directive3 = RobotDirective.NO_INDEX;
        const directive3IndexStart = colonIndex + 1; // +1 for colon
        const directive3IndexEnd = directive3IndexStart + directive3.length;
        expectParseRules(`${directive1},${whitespace}:${directive3}`).toEqual([
          {
            directive: directive1,
            directiveIndexEnd: directive1IndexEnd,
            directiveIndexStart: directive1IndexStart,
            directiveRaw: directive1,
          },
          {
            error: expect.objectContaining({
              constructor: MissingDirectiveError,
              index: colonIndex,
            }),
          },
          {
            error: expect.objectContaining({
              constructor: UnexpectedTokenError,
              index: colonIndex,
              token: COLON,
            }),
          },
          {
            directive: directive3,
            directiveIndexEnd: directive3IndexEnd,
            directiveIndexStart: directive3IndexStart,
            directiveRaw: directive3,
          },
        ]);
      })();
      (() => {
        const bot1 = KnownBotName.GOOGLE_BOT;
        const bot1IndexEnd = bot1.length;
        const bot1IndexStart = 0;
        const rule1Index = bot1IndexEnd + 1 + whitespace.length; // +1 for colon
        const rule2Index = rule1Index + 1 + whitespace.length; // +1 for comma
        const erroneousColonIndex = rule2Index;
        const bot2 = KnownBotName.BING_BOT;
        const bot2IndexStart = erroneousColonIndex + 1; // +1 for colon
        const bot2IndexEnd = bot2IndexStart + bot2.length;
        const directive = RobotDirective.NO_INDEX;
        const directiveIndexStart = bot2IndexEnd + 1; // +1 for colon
        const directiveIndexEnd = directiveIndexStart + directive.length;
        expectParseRules(`${bot1}:${whitespace},${whitespace}:${bot2}:${directive}`).toEqual([
          {
            bot: bot1,
            botIndexEnd: bot1IndexEnd,
            botIndexStart: bot1IndexStart,
            botRaw: bot1,
            error: expect.objectContaining({
              constructor: MissingDirectiveError,
              index: rule1Index,
            }),
          },
          {
            bot: bot1,
            botIndexEnd: bot1IndexEnd,
            botIndexStart: bot1IndexStart,
            botRaw: bot1,
            error: expect.objectContaining({
              constructor: MissingDirectiveError,
              index: rule2Index,
            }),
          },
          {
            bot: bot1,
            botIndexEnd: bot1IndexEnd,
            botIndexStart: bot1IndexStart,
            botRaw: bot1,
            error: expect.objectContaining({
              constructor: UnexpectedTokenError,
              index: erroneousColonIndex,
              token: COLON,
            }),
          },
          {
            bot: bot2,
            botIndexEnd: bot2IndexEnd,
            botIndexStart: bot2IndexStart,
            botRaw: bot2,
            directive,
            directiveIndexEnd,
            directiveIndexStart,
            directiveRaw: directive,
          },
        ]);
      })();
    }));

  it('handles resource-intensive input via an error', () => {
    const rule = `${RobotDirective.UNAVAILABLE_AFTER}: Jan 1 2001 GMT`;
    expectParseRules(`${rule}${',GMT'.repeat(8_000)}`).toEqual([{ error: expect.any(RangeError) }]);
    expectParseRules(rule, { maxInputLength: rule.length - 1 }).toEqual([
      { error: expect.any(RangeError) },
    ]);
  });

  it('handles empty input', () =>
    Fixture.WHITESPACES.forEach(whitespace => expectParseRules(whitespace).toEqual([])));

  it(`incorrectly supports some invalid dates for ${RobotDirective.UNAVAILABLE_AFTER}`, () =>
    [
      {
        argument: Date.parse('2026-03-02'),
        argumentRaw: '2026-02-30',
      },
      {
        argument: new Date(2000, 0, 1).getTime(), // Local timezone
        argumentRaw: '0', // Will parse with local timezone
      },
    ].forEach(({ argument, argumentRaw }) =>
      expectParseRules(`${RobotDirective.UNAVAILABLE_AFTER}:${argumentRaw}`).toEqual([
        {
          argument,
          argumentIndexEnd: expect.any(Number),
          argumentIndexStart: expect.any(Number),
          argumentRaw,
          directive: RobotDirective.UNAVAILABLE_AFTER,
          directiveIndexEnd: expect.any(Number),
          directiveIndexStart: expect.any(Number),
          directiveRaw: RobotDirective.UNAVAILABLE_AFTER,
        },
      ])
    ));

  it(`preserves directives and bot prefixes after an invalid date for ${RobotDirective.UNAVAILABLE_AFTER}`, () =>
    forEachBotFixture(({ bot, botAndColonIndexEnd, botIndexEnd, botIndexStart }) => {
      const directive1 = RobotDirective.UNAVAILABLE_AFTER;
      const directive1IndexStart = 0;
      const directive1IndexEnd = directive1.length;
      const argument1 = 'invalid';
      const argument1IndexStart = directive1IndexEnd + 1; // +1 for colon
      const argument1IndexEnd = argument1IndexStart + argument1.length;
      const afterArgument1 = argument1IndexEnd + 1; // +1 for comma
      botAndColonIndexEnd += afterArgument1;
      if (botIndexEnd !== undefined && botIndexStart !== undefined) {
        botIndexEnd += afterArgument1;
        botIndexStart += afterArgument1;
      }
      const directive2 = RobotDirective.MAX_SNIPPET;
      const directive2Raw = directive2.toUpperCase();
      const directive2IndexStart = botAndColonIndexEnd;
      const directive2IndexEnd = directive2IndexStart + directive2.length;
      const argument2 = 10;
      const argument2Raw = `${argument2}`;
      const argument2IndexStart = directive2IndexEnd + 1; // +1 for colon
      const argument2IndexEnd = argument2IndexStart + argument2Raw.length;
      const directive3 = RobotDirective.NO_FOLLOW;
      const directive3IndexStart = argument2IndexEnd + 1; // +1 for comma
      const directive3IndexEnd = directive3IndexStart + directive3.length;
      expectParseRules(
        `${directive1}:${argument1},${appendColon(bot)}${directive2Raw}:${argument2},${directive3}`
      ).toEqual([
        {
          argumentIndexEnd: argument1IndexEnd,
          argumentIndexStart: argument1IndexStart,
          argumentRaw: argument1,
          directive: directive1,
          directiveIndexEnd: directive1IndexEnd,
          directiveIndexStart: directive1IndexStart,
          directiveRaw: directive1,
          error: expect.any(InvalidDirectiveArgumentError),
        },
        {
          argument: argument2,
          argumentIndexEnd: argument2IndexEnd,
          argumentIndexStart: argument2IndexStart,
          argumentRaw: argument2Raw,
          bot,
          botIndexEnd,
          botIndexStart,
          botRaw: bot,
          directive: directive2,
          directiveIndexEnd: directive2IndexEnd,
          directiveIndexStart: directive2IndexStart,
          directiveRaw: directive2Raw,
        },
        {
          bot,
          botIndexEnd,
          botIndexStart,
          botRaw: bot,
          directive: directive3,
          directiveIndexEnd: directive3IndexEnd,
          directiveIndexStart: directive3IndexStart,
          directiveRaw: directive3,
        },
      ]);
    }));
});
