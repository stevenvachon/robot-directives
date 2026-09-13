# robot-directives [![NPM Version][npm-image]][npm-url] ![Build Status][ghactions-image] [![Coverage Status][codecov-image]][codecov-url]

> Parse and evaluate robot directive rules from HTML meta and HTTP headers.

- `<meta name="robots" content="noindex,nofollow">`
- `X-Robots-Tag: noindex,nofollow`
- etc

> [!IMPORTANT]
> This library has nothing to do with robots.txt ([RFC 9309](https://rfc-editor.org/info/rfc9309/)) and is
> not responsible for parsing any HTML.

> [!CAUTION]
> Behaviors for interpreting parsed directives are **based on Google and Bing** (as of March 1, 2027) _only_.
> Others, such as Yandex have their own quirks that add further complication. If you need support for these
> bots, consider the `restrictive` and `userBot` options, or even submitting a pull request.

> [!CAUTION]
> Date arguments -- such as for `RobotDirective.UNAVAILABLE_AFTER` -- are parsed using
> [`Date.parse()`](https://mdn.io/Date/parse), which may support nonstandard dates and formats not supported
> by the major crawlers, making this **unsuitable as a validator**. If you need date validation, consider
> submitting a pull request.

> [!WARNING]
> Since there is currently no specification for these directives, how crawlers handle certain parsing and
> evaluation edge cases remains uncertain:
>
> - Whether whitespace before `":"` is significant for known tokens (`"googlebot : noindex"`,
>   `"max-snippet : 10"`). See the `trimSpecialTrailingSpace` option.
> - Whether [RFC 822's comments](https://rfc-editor.org/rfc/rfc822.html#section-3.4.3) are supported. This
>   library does not support them.
> - How bot name prefixes within `<meta name="robots" content>` should be handled
>   (`"noindex, googlebot: nofollow"`). This library supports them.
> - How subsequent bot name prefixes within `<meta name="botA" content>` should be handled
>   (`"noindex, botB: nofollow"`). This library ignores them.
> - How `RobotDirective.UNAVAILABLE_AFTER` affects `RobotDirective.INDEX_IF_EMBEDDED`. It is only known how
>   it affects `RobotDirective.INDEX`/`RobotDirective.NO_INDEX`. This library evaluates embedded indexing
>   independently of expiration.
> - How Bing handles `RobotDirective.ALL` when explicitly combined with other directives (`"all, noindex"`).

## Install

```shell
npm install robot-directives
```

## Usage

```js
import RobotDirectives, { KnownBotName, MaxImagePreview, RobotDirective } from 'robot-directives';

const robots = new RobotDirectives(/* options */)
  //.onParseError(console.error)
  .header('max-image-preview: none')
  .meta('robots', 'max-image-preview: none') // Same as above
  .meta('max-image-preview: none') // Same as above
  .header('googlebot: noindex')
  .meta('googlebot', 'noindex') // Same as above
  .meta('bingbot', 'unavailable_after: 3000-01-01T00:00:00Z');

robots.is(RobotDirective.FOLLOW); //-> true
robots.is([RobotDirective.NO_FOLLOW, RobotDirective.FOLLOW]); //-> false
robots.isNot([RobotDirective.NO_ARCHIVE, RobotDirective.NO_CACHE]); //-> true

robots.is(RobotDirective.MAX_IMAGE_PREVIEW, { maxImagePreview: MaxImagePreview.NONE }); //-> true

robots.is(RobotDirective.NO_INDEX, {
  currentTime: () => Date.parse('jan 1 3001'),
  userBot: KnownBotName.BING_BOT,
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

| Option                     | Type                          | Default                     | Description                                                                                                                            |
| -------------------------- | ----------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `currentTime`              | `() => number`                | `Date.now`                  | The number of milliseconds to use when evaluating the `RobotDirective.UNAVAILABLE_AFTER` directive.                                    |
| `maxImagePreview`          | `MaxImagePreview`             | `MaxImagePreview.STANDARD`  | The value to match when evaluating the `RobotDirective.MAX_IMAGE_PREVIEW` directive.                                                   |
| `maxInputLength`           | `number`                      | `1024`                      | The maximum number of characters allowed in the rules string as to prevent excessive parsing resource usage.                           |
| `maxSnippet`               | `number`                      | `MaxSnippet.UNLIMITED`      | The number of characters to match when evaluating the `RobotDirective.MAX_SNIPPET` directive.                                          |
| `maxVideoPreview`          | `number`                      | `MaxVideoPreview.UNLIMITED` | The number of seconds to match when evaluating the `RobotDirective.MAX_VIDEO_PREVIEW` directive.                                       |
| `restrictive`              | `true \| (…) => boolean`      | `true`                      | When `true`, directive conflicts will be resolved by selecting the most restrictive value.                                             |
| `trimSpecialTrailingSpace` | `boolean \| ((…) => boolean)` | `false`                     | When `true`, any whitespace trailing a bot name prefix or a directive (requiring an argument) within the rules string will be trimmed. |
| `userBot`                  | `string`                      | `undefined`                 | The bot name to use when evaluating rules.                                                                                             |

## User Agent to Bot Name

Use [useragent](https://npmjs.com/useragent) with the `userBot` option:

```js
import RobotDirectives, { RobotDirective } from 'robot-directives';
import userAgent from 'useragent';

const { family } = userAgent.parse('Googlebot/2.1');

new RobotDirectives({
  userBot: family === 'Other' ? undefined : family, //-> 'Googlebot'
})
  .header('googlebot: noindex')
  .is(RobotDirective.NO_INDEX); //-> true
```

## `RobotDirective.INDEX_IF_EMBEDDED`

Use your application's knowledge of whether the page is embedded (within an iframe, etc) to select the
indexing permission to check.

```js
import RobotDirectives, { RobotDirective } from 'robot-directives';

const indexingDirective = isPageEmbedded() // Determined by your application
  ? RobotDirective.INDEX_IF_EMBEDDED
  : RobotDirective.INDEX;

new RobotDirectives().is(indexingDirective); //-> true
new RobotDirectives().meta('noindex,indexifembedded').is(indexingDirective); //-> true, if embedded
```

[npm-image]: https://img.shields.io/npm/v/robot-directives
[npm-url]: https://npmjs.com/robot-directives
[ghactions-image]: https://img.shields.io/github/actions/workflow/status/stevenvachon/robot-directives/test.yml?branch=next
[codecov-image]: https://img.shields.io/codecov/c/github/stevenvachon/robot-directives/next
[codecov-url]: https://app.codecov.io/github/stevenvachon/robot-directives/tree/next
