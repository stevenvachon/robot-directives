class TypedSet<T extends string> extends Set<T> {
  override has(value: string): value is T {
    return super.has(value as T);
  }
}

type ReadonlyTypedSet<T extends string> = Omit<ReadonlySet<T>, 'has'> & Pick<TypedSet<T>, 'has'>;

export const COLON = ':';
export const COMMA = ',';
export const ROBOTS = 'robots';

/**
 * Lowercased bot names whose directive behavior is supported.
 */
export enum KnownBotName {
  BING_BOT = 'bingbot',
  GOOGLE_BOT = 'googlebot',
}

/**
 * Values for {@link RobotDirective.MAX_IMAGE_PREVIEW | `RobotDirective.MAX_IMAGE_PREVIEW`}.
 * @see https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag#max-image-preview
 * @see https://www.bing.com/webmasters/help/robots-meta-tags-and-attributes-that-bing-supports-5198d240
 */
export enum MaxImagePreview {
  LARGE = 'large',
  NONE = 'none',
  STANDARD = 'standard',
}

/**
 * Meaningful values for {@link RobotDirective.MAX_SNIPPET | `RobotDirective.MAX_SNIPPET`}.
 * @see https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag#max-snippet
 * @see https://www.bing.com/webmasters/help/robots-meta-tags-and-attributes-that-bing-supports-5198d240
 */
export enum MaxSnippet {
  NONE = 0,
  UNLIMITED = -1,
}

/**
 * Meaningful values for {@link RobotDirective.MAX_VIDEO_PREVIEW | `RobotDirective.MAX_VIDEO_PREVIEW`}.
 * @see https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag#max-video-preview
 * @see https://www.bing.com/webmasters/help/robots-meta-tags-and-attributes-that-bing-supports-5198d240
 */
export const MaxVideoPreview = MaxSnippet;

/**
 * Case-sensitive (lowercase) list of values for {@link MaxImagePreview | `MaxImagePreview`}.
 */
export const MAX_IMAGE_PREVIEW_VALUES: ReadonlyTypedSet<MaxImagePreview> =
  new TypedSet<MaxImagePreview>(Object.values(MaxImagePreview));

/**
 * A robots `meta` / `X-Robots-Tag` directive.
 * @see https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag
 * @see https://www.bing.com/webmasters/help/robots-meta-tags-and-attributes-that-bing-supports-5198d240
 * @see https://mdn.io/HTML/Reference/Elements/meta/name/robots
 * @see https://mdn.io/HTTP/Reference/Headers/X-Robots-Tag
 */
export enum RobotDirective {
  /**
   * Explicitly apply no restrictions for indexing or serving.
   * This is the default state; using it typically has no effect.
   */
  ALL = 'all',
  /**
   * Explicitly allow a cached copy of the page to be shown in search results.
   * This is the default when {@link NO_ARCHIVE | `RobotDirective.NO_ARCHIVE`} is not specified.
   * @deprecated Non-standard directive; never officially supported.
   */
  ARCHIVE = 'archive',
  /**
   * Explicitly allow a cached copy of the page to be shown in search results.
   * This is the default when {@link NO_CACHE | `RobotDirective.NO_CACHE`} is not specified.
   * @deprecated Non-standard directive; never officially supported.
   */
  CACHE = 'cache',
  /**
   * Explicitly follow links on the page.
   * This is the default when {@link NO_FOLLOW | `RobotDirective.NO_FOLLOW`} is not specified.
   */
  FOLLOW = 'follow',
  /**
   * Explicitly allow images on the page to be indexed.
   * This is the default when {@link NO_IMAGE_INDEX | `RobotDirective.NO_IMAGE_INDEX`} is not specified.
   * @deprecated Non-standard directive; never officially supported.
   */
  IMAGE_INDEX = 'imageindex', // cspell:ignore imageindex
  /**
   * Explicitly allow the page to be shown in search results.
   * This is the default when {@link NO_INDEX | `RobotDirective.NO_INDEX`} is not specified.
   */
  INDEX = 'index',
  /**
   * Allow the page to be indexed when it is embedded in another page (iframe or similar)
   * despite {@link NO_INDEX | `RobotDirective.NO_INDEX`} also being specified.
   * Has no effect without {@link NO_INDEX | `RobotDirective.NO_INDEX`}.
   */
  INDEX_IF_EMBEDDED = 'indexifembedded',
  /**
   * Limit the size of an image preview in search results to the specified setting ({@link MaxImagePreview | `MaxImagePreview`}).
   */
  MAX_IMAGE_PREVIEW = 'max-image-preview',
  /**
   * Limit the text snippet in search results to the specified number of characters. Note:
   * - `0` means no text snippet, which _for Google_ is equivalent to {@link NO_SNIPPET | `RobotDirective.NO_SNIPPET`}.
   * - `-1` means unlimited.
   */
  MAX_SNIPPET = 'max-snippet',
  /**
   * Limit a video preview in search results to a specified number of seconds. Note:
   * - `0` means no video preview.
   * - `-1` means unlimited.
   */
  MAX_VIDEO_PREVIEW = 'max-video-preview',
  /**
   * Apply `'noindex, nofollow'` ({@link NO_INDEX | `RobotDirective.NO_INDEX`}, {@link NO_FOLLOW | `RobotDirective.NO_FOLLOW`}).
   */
  NONE = 'none',
  /**
   * Disallow a cached copy of the page to be shown in search results. Note:
   * - **Google**: Ignored because its cache is no longer publicly exposed.
   */
  NO_ARCHIVE = 'noarchive',
  /**
   * Disallow a cached copy of the page to be shown in search results. Note:
   * - **Google**: Ignored. Was never supported.
   */
  NO_CACHE = 'nocache',
  /**
   * Disallow following links on the page.
   */
  NO_FOLLOW = 'nofollow',
  /**
   * Disallow indexing images on the page.
   */
  NO_IMAGE_INDEX = 'noimageindex', // cspell:ignore noimageindex
  /**
   * Disallow the page from being shown in search results.
   */
  NO_INDEX = 'noindex',
  /**
   * Disallow using the Open Directory Project (ODP) title and description in search results.
   * @deprecated Obsolete.
   */
  NO_ODP = 'noodp', // cspell:ignore noodp
  /**
   * Disallow a "sitelinks" search box for the page in _Google_ search results.
   * @deprecated Obsolete.
   */
  NO_SITELINKS_SEARCH_BOX = 'nositelinkssearchbox', // cspell:ignore nositelinkssearchbox
  /**
   * Disallow a text snippet or video preview in search results. Note:
   * - **Google**: Equivalent to `'max-snippet: 0'` (see {@link MAX_SNIPPET | `RobotDirective.MAX_SNIPPET`} and {@link MaxSnippet.NONE | `MaxSnippet.NONE`}).
   * - **Bing**: Suppresses preview thumbnails (regardless of any {@link MaxImagePreview | `MaxImagePreview`} value).
   */
  NO_SNIPPET = 'nosnippet', // cspell:ignore nosnippet
  /**
   * Disallow offering a translation of the page in search results.
   */
  NO_TRANSLATE = 'notranslate', // cspell:ignore notranslate
  /**
   * Explicitly allow using the Open Directory Project (ODP) title and description in search results.
   * This is the default when {@link NO_ODP | `RobotDirective.NO_ODP`} is not specified.
   * @deprecated Non-standard directive; never officially supported.
   */
  ODP = 'odp',
  /**
   * Explicitly allow a text snippet or video preview in search results.
   * This is the default when {@link NO_SNIPPET | `RobotDirective.NO_SNIPPET`} is not specified.
   * @deprecated Non-standard directive; never officially supported.
   */
  SNIPPET = 'snippet',
  /**
   * Explicitly allow offering a translation of the page in search results.
   * This is the default when {@link NO_TRANSLATE | `RobotDirective.NO_TRANSLATE`} is not specified.
   * @deprecated Non-standard directive; never officially supported.
   */
  TRANSLATE = 'translate',
  /**
   * Disallow the page from being shown in search results after a specified date/time.
   */
  UNAVAILABLE_AFTER = 'unavailable_after',
}

/**
 * Case-sensitive (lowercase) list of known {@link RobotDirective | `RobotDirective`}s.
 */
export const KNOWN_DIRECTIVES: ReadonlyTypedSet<RobotDirective> = new TypedSet<RobotDirective>(
  Object.values(RobotDirective)
);

/**
 * Case-sensitive (lowercase) list of known {@link RobotDirective | `RobotDirective`}s that accept an argument.
 */
export const KNOWN_DIRECTIVES_WITH_ARGUMENT: ReadonlyTypedSet<RobotDirective> =
  new TypedSet<RobotDirective>([
    RobotDirective.MAX_IMAGE_PREVIEW,
    RobotDirective.MAX_SNIPPET,
    RobotDirective.MAX_VIDEO_PREVIEW,
    RobotDirective.UNAVAILABLE_AFTER,
  ]);

/**
 * Case-sensitive (lowercase) list of known {@link RobotDirective | `RobotDirective`}s that do not accept an argument.
 */
export const KNOWN_DIRECTIVES_WITHOUT_ARGUMENT: ReadonlyTypedSet<RobotDirective> =
  new TypedSet<RobotDirective>(KNOWN_DIRECTIVES.difference(KNOWN_DIRECTIVES_WITH_ARGUMENT));

/**
 * Maps a disallowing "no" prefixed {@link RobotDirective | `RobotDirective`} to its allowing counterpart.
 * @example RobotDirectiveAffirmation[RobotDirective.NO_INDEX] === RobotDirective.INDEX
 */
// Frozen for public export
export const RobotDirectiveAffirmation = Object.freeze({
  [RobotDirective.NO_ARCHIVE]: RobotDirective.ARCHIVE,
  [RobotDirective.NO_CACHE]: RobotDirective.CACHE,
  [RobotDirective.NO_FOLLOW]: RobotDirective.FOLLOW,
  [RobotDirective.NO_IMAGE_INDEX]: RobotDirective.IMAGE_INDEX,
  [RobotDirective.NO_INDEX]: RobotDirective.INDEX,
  [RobotDirective.NO_ODP]: RobotDirective.ODP,
  [RobotDirective.NO_SNIPPET]: RobotDirective.SNIPPET,
  [RobotDirective.NO_TRANSLATE]: RobotDirective.TRANSLATE,
} as const);

/**
 * Maps an allowing {@link RobotDirective | `RobotDirective`} to its disallowing "no" prefixed counterpart.
 * @example RobotDirectiveNegation[RobotDirective.INDEX] === RobotDirective.NO_INDEX
 */
// Frozen for public export
export const RobotDirectiveNegation = Object.freeze({
  [RobotDirective.ARCHIVE]: RobotDirective.NO_ARCHIVE,
  [RobotDirective.CACHE]: RobotDirective.NO_CACHE,
  [RobotDirective.FOLLOW]: RobotDirective.NO_FOLLOW,
  [RobotDirective.IMAGE_INDEX]: RobotDirective.NO_IMAGE_INDEX,
  [RobotDirective.INDEX]: RobotDirective.NO_INDEX,
  [RobotDirective.ODP]: RobotDirective.NO_ODP,
  [RobotDirective.SNIPPET]: RobotDirective.NO_SNIPPET,
  [RobotDirective.TRANSLATE]: RobotDirective.NO_TRANSLATE,
} as const);

// Frozen for public export
[MaxImagePreview, RobotDirective].forEach(o => Object.freeze(o));
