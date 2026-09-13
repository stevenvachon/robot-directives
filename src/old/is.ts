import type { DirectiveGroup, GroupOptions } from './group.ts';
import { RobotDirective, RobotDirectiveAffirmation } from '../constants.ts';

export default (
  target: Readonly<DirectiveGroup>,
  directives: RobotDirective | Readonly<RobotDirective[]>,
  options: Readonly<GroupOptions>,
  inverted: boolean,
  one: boolean
) => {
  const expected = inverted !== true;

  if (Array.isArray(directives)) {
    for (const directive of directives) {
      if (is_single(target, directive, options) !== expected) {
        if (one !== true) {
          return false;
        }
      } else if (one) {
        return true;
      }
    }

    return one !== true;
  } else {
    return (
      is_single(
        target,
        directives as RobotDirective, // TypeScript sucks
        options
      ) === expected
    );
  }
};

const is_single = (
  target: Readonly<DirectiveGroup>,
  directive: RobotDirective,
  options: Readonly<GroupOptions>
) => {
  switch (directive) {
    case RobotDirective.ALL: {
      return target[RobotDirective.ALL] && isAvailable(target, options);
    }

    case RobotDirective.ARCHIVE:
    case RobotDirective.CACHE: {
      return (
        target[RobotDirective.ARCHIVE] &&
        target[RobotDirective.CACHE] &&
        target[RobotDirective.INDEX] !== false &&
        isAvailable(target, options)
      );
    }

    case RobotDirective.FOLLOW:
    case RobotDirective.NONE: {
      return target[directive];
    }

    case RobotDirective.IMAGE_INDEX:
    case RobotDirective.ODP:
    case RobotDirective.SNIPPET:
    case RobotDirective.TRANSLATE: {
      return (
        target[directive] && target[RobotDirective.INDEX] !== false && isAvailable(target, options)
      );
    }

    case RobotDirective.INDEX: {
      return target[RobotDirective.INDEX] && isAvailable(target, options);
    }

    case RobotDirective.NO_ARCHIVE:
    case RobotDirective.NO_CACHE: {
      return (
        target[RobotDirective.ARCHIVE] === false ||
        target[RobotDirective.CACHE] === false ||
        !isAvailable(target, options)
      );
    }

    case RobotDirective.NO_FOLLOW: {
      return target.follow === false;
    }

    case RobotDirective.NO_IMAGE_INDEX:
    case RobotDirective.NO_ODP:
    case RobotDirective.NO_SNIPPET:
    case RobotDirective.NO_TRANSLATE: {
      return (
        target[RobotDirectiveAffirmation[directive]] === false ||
        target[RobotDirective.INDEX] === false ||
        !isAvailable(target, options)
      );
    }

    case RobotDirective.NO_INDEX: {
      return target[RobotDirective.INDEX] === false || !isAvailable(target, options);
    }

    default: {
      return false;
    }
  }
};

const isAvailable = (target: Readonly<DirectiveGroup>, { currentTime }: Readonly<GroupOptions>) =>
  target[RobotDirective.UNAVAILABLE_AFTER]! > currentTime();
