import { RobotDirective, RobotDirectiveAffirmation, RobotDirectiveNegation } from '../constants.ts';

export type DirectiveGroup = {
  [RobotDirective.ALL]?: boolean;
  [RobotDirective.ARCHIVE]?: boolean;
  [RobotDirective.CACHE]?: boolean;
  [RobotDirective.FOLLOW]?: boolean;
  [RobotDirective.IMAGE_INDEX]?: boolean;
  [RobotDirective.INDEX]?: boolean;
  [RobotDirective.NONE]?: boolean;
  [RobotDirective.ODP]?: boolean;
  [RobotDirective.SNIPPET]?: boolean;
  [RobotDirective.TRANSLATE]?: boolean;
  [RobotDirective.UNAVAILABLE_AFTER]?: number;
};

export type GroupOptions = {
  /**
   * Declaring the `"all"` directive will not affect other directives when `true`. This is how most search crawlers behave.
   * @default true
   */
  allIsReadonly: boolean;
  /**
   * The date to use when checking if the `"unavailable_after"` directive has expired.
   * @default () => Date.now()
   */
  currentTime: () => number;
  /**
   * When `true`, directive conflicts will be resolved by selecting the most restrictive value.
   * Example: `"noindex,index"` will resolve to `"noindex"` because it is more restrictive.
   * This is how Googlebot behaves, but others may differ.
   * @default true
   */
  restrictive: boolean;
  /**
   * The HTTP user-agent to use when retrieving instructions via `RobotDirectives::is()` and `RobotDirectives::isNot()`.
   * @default ''
   */
  userAgent: string;
};

// TODO: remove? `{}` should be sufficient
export const blank = (): DirectiveGroup => ({
  [RobotDirective.ALL]: undefined,
  [RobotDirective.ARCHIVE]: undefined,
  [RobotDirective.CACHE]: undefined,
  [RobotDirective.FOLLOW]: undefined,
  [RobotDirective.IMAGE_INDEX]: undefined,
  [RobotDirective.INDEX]: undefined,
  [RobotDirective.NONE]: undefined,
  [RobotDirective.ODP]: undefined,
  [RobotDirective.SNIPPET]: undefined,
  [RobotDirective.TRANSLATE]: undefined,
  [RobotDirective.UNAVAILABLE_AFTER]: undefined,
});

export const initial = () => {
  const result = blank();
  setToAll(result);
  result[RobotDirective.UNAVAILABLE_AFTER] = Infinity;
  return result;
};

const isAll = (target: Readonly<DirectiveGroup>) =>
  target[RobotDirective.ARCHIVE] &&
  target[RobotDirective.CACHE] &&
  target[RobotDirective.FOLLOW] &&
  target[RobotDirective.IMAGE_INDEX] &&
  target[RobotDirective.INDEX] &&
  !target[RobotDirective.NONE] &&
  target[RobotDirective.ODP] &&
  target[RobotDirective.SNIPPET] &&
  target[RobotDirective.TRANSLATE];

const isNone = (target: Readonly<DirectiveGroup>) =>
  target[RobotDirective.FOLLOW] === false && target[RobotDirective.INDEX] === false;

export const merge = (
  target: DirectiveGroup,
  source: Readonly<DirectiveGroup>,
  options: Readonly<GroupOptions>
) =>
  (
    Object.entries(source) as [keyof DirectiveGroup, DirectiveGroup[keyof DirectiveGroup]][]
  ).forEach(([key, value]) => {
    if (value === true) {
      set(target, key as keyof DirectiveGroup, options);
    } else if (value === false) {
      if (key in RobotDirectiveNegation) {
        set(target, RobotDirectiveNegation[key as keyof typeof RobotDirectiveNegation], options);
      }
    } /* else if (value !== undefined && key === RobotDirective.UNAVAILABLE_AFTER) {
      target[key] = value;
    }*/
  });

// TODO: rename to `setBooleanState` or `enable` ?
export const set = (
  target: DirectiveGroup,
  directive: Exclude<RobotDirective, 'UNAVAILABLE_AFTER'>,
  { allIsReadonly, restrictive }: Readonly<GroupOptions>
) => {
  // https://developers.google.com/webmasters/control-crawl-index/docs/robots_meta_tag#valid-indexing--serving-directives
  // http://www.webgnomes.org/blog/robots-meta-tag-definitive-guide/
  switch (directive) {
    case RobotDirective.ALL: {
      if (!allIsReadonly && !restrictive) {
        setToAll(target);
      }
      break;
    }

    // TODO: no longer aliases for each other
    case RobotDirective.ARCHIVE:
    case RobotDirective.CACHE: {
      if (
        (target[RobotDirective.ARCHIVE] !== false &&
          target[RobotDirective.CACHE] !== false &&
          target[RobotDirective.INDEX] !== false) ||
        !restrictive
      ) {
        target[RobotDirective.ARCHIVE] = true;
        target[RobotDirective.CACHE] = true;
        target[RobotDirective.INDEX] = true;
        target[RobotDirective.NONE] = false;
        target[RobotDirective.ALL] = isAll(target);
      }
      break;
    }

    case RobotDirective.FOLLOW:
    case RobotDirective.INDEX: {
      if (target[directive] !== false || !restrictive) {
        target[directive] = true;
        target[RobotDirective.NONE] = false;
        target[RobotDirective.ALL] = isAll(target);
      }
      break;
    }

    case RobotDirective.IMAGE_INDEX:
    case RobotDirective.ODP:
    case RobotDirective.SNIPPET:
    case RobotDirective.TRANSLATE: {
      if ((target[directive] !== false && target[RobotDirective.INDEX] !== false) || !restrictive) {
        target[directive] = true;
        target[RobotDirective.INDEX] = true;
        target[RobotDirective.NONE] = false;
        target[RobotDirective.ALL] = isAll(target);
      }
      break;
    }

    // TODO: no longer aliases for each other
    case RobotDirective.NO_ARCHIVE:
    case RobotDirective.NO_CACHE: {
      target[RobotDirective.ALL] = false;
      target[RobotDirective.ARCHIVE] = false;
      target[RobotDirective.CACHE] = false;
      target[RobotDirective.NONE] = isNone(target);
      break;
    }

    case RobotDirective.NO_IMAGE_INDEX:
    case RobotDirective.NO_ODP:
    case RobotDirective.NO_SNIPPET:
    case RobotDirective.NO_TRANSLATE: {
      target[RobotDirectiveAffirmation[directive]] = false;
      target[RobotDirective.ALL] = false;
      break;
    }

    case RobotDirective.NO_FOLLOW: {
      target[RobotDirective.ALL] = false;
      target[RobotDirective.FOLLOW] = false;
      target[RobotDirective.NONE] = isNone(target);
      break;
    }

    case RobotDirective.NO_INDEX: {
      target[RobotDirective.ALL] = false;
      target[RobotDirective.ARCHIVE] = false;
      target[RobotDirective.CACHE] = false;
      target[RobotDirective.IMAGE_INDEX] = false;
      target[RobotDirective.INDEX] = false;
      target[RobotDirective.ODP] = false;
      target[RobotDirective.SNIPPET] = false;
      target[RobotDirective.TRANSLATE] = false;
      target[RobotDirective.NONE] = isNone(target);
      break;
    }

    case RobotDirective.NONE: {
      target[RobotDirective.ALL] = false;
      target[RobotDirective.ARCHIVE] = false;
      target[RobotDirective.CACHE] = false;
      target[RobotDirective.FOLLOW] = false;
      target[RobotDirective.IMAGE_INDEX] = false;
      target[RobotDirective.INDEX] = false;
      target[RobotDirective.NONE] = true;
      target[RobotDirective.ODP] = false;
      target[RobotDirective.SNIPPET] = false;
      target[RobotDirective.TRANSLATE] = false;
      break;
    }
  }
};

const setToAll = (target: DirectiveGroup) => {
  target[RobotDirective.ALL] = true;
  target[RobotDirective.ARCHIVE] = true;
  target[RobotDirective.CACHE] = true;
  target[RobotDirective.FOLLOW] = true;
  target[RobotDirective.IMAGE_INDEX] = true;
  target[RobotDirective.INDEX] = true;
  target[RobotDirective.NONE] = false;
  target[RobotDirective.ODP] = true;
  target[RobotDirective.SNIPPET] = true;
  target[RobotDirective.TRANSLATE] = true;
};
