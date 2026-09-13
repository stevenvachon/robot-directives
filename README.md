# robot-directives [![NPM Version][npm-image]][npm-url] ![Build Status][ghactions-image] [![Coverage Status][codecov-image]][codecov-url]

> Parse and evaluate robot directive rules from HTML meta and HTTP headers.

- `<meta name="robots" content="noindex,nofollow">`
- `X-Robots-Tag: noindex,nofollow`
- etc

> [!IMPORTANT]
> This library has nothing to do with robots.txt ([RFC 9309](https://rfc-editor.org/info/rfc9309/)) and is not responsible for parsing any HTML.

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

const robots = new RobotDirectives(/* options */)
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

### `allIsReadonly`

Type: `Boolean`  
Default value: `true`  
Declaring the `'all'` directive will not affect other directives when `true`. This is how most search crawlers perform.

### `currentTime`

Type: `Function`  
Default value: `function(){ return Date.now() }`  
The date to use when checking if `unavailable_after` has expired.

### `restrictive`

Type: `Boolean`  
Default value: `true`  
Directive conflicts will be resolved by selecting the most restrictive value. Example: `'noindex,index'` will resolve to `'noindex'` because it is more restrictive. This is how Googlebot behaves, but others may differ.

### `userAgent`

Type: `String`  
Default value: `''`  
The HTTP user-agent to use when retrieving instructions via `is()` and `isNot()`.

[npm-image]: https://img.shields.io/npm/v/robot-directives
[npm-url]: https://npmjs.com/robot-directives
[ghactions-image]: https://img.shields.io/github/actions/workflow/status/stevenvachon/robot-directives/test.yml?branch=next
[codecov-image]: https://img.shields.io/codecov/c/github/stevenvachon/robot-directives/next
[codecov-url]: https://app.codecov.io/github/stevenvachon/robot-directives/tree/next
