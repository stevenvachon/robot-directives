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
 * Values for {@link RobotDirective.MAX_IMAGE_PREVIEW | `RobotDirective.MAX_IMAGE_PREVIEW`}.
 * @see https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag#max-image-preview
 */
export enum MaxImagePreview {
  LARGE = 'large',
  NONE = 'none',
  STANDARD = 'standard',
}

/**
 * Case-sensitive (lowercase) list of values for {@link MaxImagePreview | `MaxImagePreview`}.
 */
export const MAX_IMAGE_PREVIEW_VALUES: ReadonlyTypedSet<MaxImagePreview> =
  new TypedSet<MaxImagePreview>(Object.values(MaxImagePreview));

/**
 * A robots `meta` / `X-Robots-Tag` directive.
 * @see https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag
 * @see https://mdn.io/HTML/Reference/Elements/meta/name/robots
 * @see https://mdn.io/HTTP/Reference/Headers/X-Robots-Tag
 */
export enum RobotDirective {
  /**
   * There are no restrictions for indexing or serving.
   * This is the default state; explicitly listing it typically has no effect.
   */
  ALL = 'all',
  /**
   * Allow a cached copy of the page to be shown in search results.
   * Treated as an alias of {@link CACHE | `RobotDirective.CACHE`} by search engines.
   */
  ARCHIVE = 'archive',
  /**
   * Allow a cached copy of the page to be shown in search results.
   * Treated as an alias of {@link ARCHIVE | `RobotDirective.ARCHIVE`} by search engines.
   */
  CACHE = 'cache',
  /**
   * Follow links on the page.
   * This is the default when {@link NO_FOLLOW | `RobotDirective.NO_FOLLOW`} is not specified.
   */
  FOLLOW = 'follow',
  /**
   * Allow images on the page to be indexed.
   * This is the default when {@link NO_IMAGE_INDEX | `RobotDirective.NO_IMAGE_INDEX`} is not specified.
   */
  IMAGE_INDEX = 'imageindex', // cspell:ignore imageindex
  /**
   * Allow the page to be shown in search results.
   * This is the default when {@link NO_INDEX | `RobotDirective.NO_INDEX`} is not specified.
   */
  INDEX = 'index',
  /**
   * Allow the page to be indexed when it is embedded in another page (iframe or similar),
   * even if {@link NO_INDEX | `RobotDirective.NO_INDEX`} is also specified.
   * Has no effect without {@link NO_INDEX | `RobotDirective.NO_INDEX`}.
   */
  INDEX_IF_EMBEDDED = 'indexifembedded', // cspell:ignore indexifembedded
  /**
   * Limit the size of an image preview in search results to the specified setting ({@link MaxImagePreview | `MaxImagePreview`}).
   */
  MAX_IMAGE_PREVIEW = 'max-image-preview',
  /**
   * Limit the text snippet in search results to the specified number of characters.
   * `0` is equivalent to {@link NO_SNIPPET | `RobotDirective.NO_SNIPPET`};
   * `-1` means unlimited.
   */
  MAX_SNIPPET = 'max-snippet',
  /**
   * Limit a video preview in search results to a specified number of seconds.
   * `0` means no video preview;
   * `-1` means unlimited.
   */
  MAX_VIDEO_PREVIEW = 'max-video-preview',
  /**
   * Do not show a cached copy of the page in search results.
   * Treated as an alias of {@link NO_CACHE | `RobotDirective.NO_CACHE`} by search engines.
   */
  NO_ARCHIVE = 'noarchive',
  /**
   * Do not show a cached copy of the page in search results.
   * Treated as an alias of {@link NO_ARCHIVE | `RobotDirective.NO_ARCHIVE`} by search engines.
   */
  NO_CACHE = 'nocache',
  /**
   * Do not follow links on the page.
   */
  NO_FOLLOW = 'nofollow',
  /**
   * Do not index images on the page.
   */
  NO_IMAGE_INDEX = 'noimageindex', // cspell:ignore noimageindex
  /**
   * Do not show the page in search results.
   */
  NO_INDEX = 'noindex',
  /**
   * Do not use the Open Directory Project description in search results.
   * @deprecated
   */
  NO_ODP = 'noodp', // cspell:ignore noodp
  /**
   * Do not show a "sitelinks" search box for this page in Google search results.
   * @deprecated
   */
  NO_SITELINKS_SEARCH_BOX = 'nositelinkssearchbox', // cspell:ignore nositelinkssearchbox
  /**
   * Do not show a text snippet or video preview in search results.
   */
  NO_SNIPPET = 'nosnippet', // cspell:ignore nosnippet
  /**
   * Do not offer a translation of the page in search results.
   */
  NO_TRANSLATE = 'notranslate', // cspell:ignore notranslate
  /**
   * Equivalent to `noindex, nofollow` ({@link NO_INDEX | `RobotDirective.NO_INDEX`},
   * {@link NO_FOLLOW | `RobotDirective.NO_FOLLOW`}).
   */
  NONE = 'none',
  /**
   * Allow using the Open Directory Project description in search results.
   * @deprecated
   */
  ODP = 'odp',
  /**
   * Allow a text snippet or video preview in search results.
   * This is the default when {@link NO_SNIPPET | `RobotDirective.NO_SNIPPET`} is not specified.
   */
  SNIPPET = 'snippet',
  /**
   * Allow offering a translation of the page in search results.
   * This is the default when {@link NO_TRANSLATE | `RobotDirective.NO_TRANSLATE`} is not specified.
   */
  TRANSLATE = 'translate',
  /**
   * Do not show the page in search results after the specified date/time.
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
