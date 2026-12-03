# robot-directives [![NPM Version][npm-image]][npm-url] ![Build Status][ghactions-image] [![Coverage Status][codecov-image]][codecov-url]

> Parse and evaluate robot directive rules from HTML meta and HTTP headers.

- `<meta name="robots" content="noindex,nofollow">`
- `X-Robots-Tag: noindex,nofollow`
- etc

> [!IMPORTANT]
> This library has nothing to do with robots.txt ([RFC 9309](https://rfc-editor.org/info/rfc9309/)) and is not responsible for parsing any HTML.

> [!CAUTION]
> Behaviors for interpreting parsed directives are based on Google and Bing (as of March 1, 2027) only. Others, such as Yandex have their own
> quirks that add further complication. If you need support for these bots, consider the `restrictive` and `userAgent` options, or even
> submitting a pull request.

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
import RobotDirectives, { MaxImagePreview, RobotDirective } from 'robot-directives';

const robots = new RobotDirectives(/* options */)
  .header('max-image-preview: none')
  .header('googlebot: noindex')
  .meta('bingbot', 'unavailable_after: 3000-01-01T00:00:00Z')
  .meta('robots', 'noarchive,nocache,nofollow');

robots.is(RobotDirective.NO_FOLLOW); //-> true
robots.is([RobotDirective.NO_FOLLOW, RobotDirective.FOLLOW]); //-> false
robots.isNot([RobotDirective.ARCHIVE, RobotDirective.FOLLOW]); //-> true

robots.is(RobotDirective.MAX_IMAGE_PREVIEW, { maxImagePreview: MaxImagePreview.NONE }); //-> true

robots.is(RobotDirective.NO_INDEX, {
  currentTime: () => Date.parse('jan 1 3001'),
  userAgent: 'Bingbot/2.0',
}); //-> true
```

### Parser

A lower-level parser for working with rules directly.

```js
import parseRules from 'robot-directives/parseRules';

parseRules('googlebot: nofollow,noindex');
//-> [{ bot: 'googlebot', directive: RobotDirective.NO_FOLLOW, … }, { bot: 'googlebot', directive: RobotDirective.NO_INDEX, … }]
```

## Options

| Option                     | Type                    | Default     | Description                                                                                               |
| -------------------------- | ----------------------- | ----------- | --------------------------------------------------------------------------------------------------------- |
| `currentTime`              | `() => number`          | `Date.now`  | The date to use when checking if the `RobotDirective.UNAVAILABLE_AFTER` directive has expired.            |
| `maxInputLength`           | `number`                | `1024`      | The maximum number of characters allowed as to prevent excessive parsing resource usage.                  |
| `restrictive`              | `true \| () => boolean` | `true`      | When `true`, directive conflicts will be resolved by selecting the most restrictive value.                |
| `trimSpecialTrailingSpace` | `boolean`               | `false`     | When `true`, any whitespace trailing a bot prefix or a directive (requiring an argument) will be trimmed. |
| `userAgent`                | `string`                | `undefined` | The HTTP user-agent to use when evaluating rules.                                                         |

[npm-image]: https://img.shields.io/npm/v/robot-directives
[npm-url]: https://npmjs.com/robot-directives
[ghactions-image]: https://img.shields.io/github/actions/workflow/status/stevenvachon/robot-directives/test.yml?branch=next
[codecov-image]: https://img.shields.io/codecov/c/github/stevenvachon/robot-directives/next
[codecov-url]: https://app.codecov.io/github/stevenvachon/robot-directives/tree/next
