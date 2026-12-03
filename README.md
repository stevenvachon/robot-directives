# robot-directives [![NPM Version][npm-image]][npm-url] ![Build Status][ghactions-image] [![Coverage Status][codecov-image]][codecov-url]

> Parse robot directive rules from HTML meta and HTTP headers.

- `<meta name="robots" content="noindex,nofollow">`
- `X-Robots-Tag: noindex,nofollow`
- etc

> [!IMPORTANT]
> This library has nothing to do with robots.txt ([RFC 9309](https://rfc-editor.org/info/rfc9309/)) and is not responsible for parsing any HTML.

> [!CAUTION]
> Behaviors for interpreting parsed directives are based on Google and Bing (as of March 1, 2027) only. Others, such as Yandex have their own
> quirks that add further complication. If you need support for these bots, consider submitting a pull request.

> [!CAUTION]
> Date arguments -- such as for `RobotDirective.UNAVAILABLE_AFTER` -- are parsed using [`Date.parse()`](https://mdn.io/Date/parse),
> which may support nonstandard dates and formats not supported by the major crawlers, making this **unsuitable as a validator**.
> If you need date validation, consider submitting a pull request.
>
> In addition to the above, [RFC 822's comments](https://rfc-editor.org/rfc/rfc822.html#section-3.4.3) are not supported here and it's currently
> unknown whether crawlers support them.

## Install

```shell
npm install robot-directives
```

## Usage

```js
import RobotDirectives, { RobotDirective } from 'robot-directives';

const robots = new RobotDirectives(options)
  .header('googlebot: noindex')
  .meta('bingbot', 'unavailable_after: 3000-01-01T00:00:00Z')
  .meta('robots', 'noarchive,nocache,nofollow');

robots.is(RobotDirective.NO_FOLLOW); //-> true
robots.is([RobotDirective.NO_FOLLOW, RobotDirective.FOLLOW]); //-> false
robots.isNot([RobotDirective.ARCHIVE, RobotDirective.FOLLOW]); //-> true

robots.is(RobotDirective.NO_INDEX, {
  currentTime: () => Date.parse('jan 1 3001'),
  userAgent: 'Bingbot/2.0',
}); //-> true
```

### Parser

A lower-level parser for working with rules directly.

```js
import splitRules from 'robot-directives/splitRules';

splitRules('googlebot: nofollow,noindex');
//-> [{ bot: 'googlebot', directive: RobotDirective.NO_FOLLOW, … }, { bot: 'googlebot', directive: RobotDirective.NO_INDEX, … }]
```

## Options

### `currentTime`

Type: `() => number`  
Default value: `() => Date.now()`  
The date to use when checking if `RobotDirective.UNAVAILABLE_AFTER` has expired.

### `restrictive`

Type: `true | () => boolean`  
Default value: `true`  
Directive conflicts will be resolved by selecting the most restrictive value. Example: `'noindex,index'` will resolve to `'noindex'` because it is more restrictive.

### `userAgent`

Type: `string`  
Default value: `''`  
The HTTP user-agent to use when retrieving instructions via `RobotDirectives::is()` and `RobotDirectives::isNot()`.

[npm-image]: https://img.shields.io/npm/v/robot-directives
[npm-url]: https://npmjs.com/robot-directives
[ghactions-image]: https://img.shields.io/github/actions/workflow/status/stevenvachon/robot-directives/test.yml?branch=next
[codecov-image]: https://img.shields.io/codecov/c/github/stevenvachon/robot-directives/next
[codecov-url]: https://app.codecov.io/github/stevenvachon/robot-directives/tree/next
