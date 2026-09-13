// cspell:ignore applebot claudebot gptbot
import { expect, it } from 'vitest';
import isCrawlerProduct from './isCrawlerProduct.ts';
import { RobotDirective } from './constants.ts';

it('recognizes isolated crawler product tokens', () =>
  ['Applebot', 'bingbot', 'claudebot', 'ClaudeBot', 'googlebot', 'GoogleBot', 'GPTBot'].forEach(s =>
    expect(isCrawlerProduct(s)).toBe(true)
  ));

it('rejects browser and directive names', () =>
  [
    'Chrome',
    'claude',
    'robots',
    RobotDirective.ALL,
    RobotDirective.NO_INDEX,
    RobotDirective.UNAVAILABLE_AFTER,
  ].forEach(s => expect(isCrawlerProduct(s)).toBe(false)));
