import type { DirectiveGroup, GroupOptions } from './group.ts';
import * as group from './group.ts';
import _is from './is.ts';
import parseBotAgent from './parseBotAgent.ts';
import parseDirectives from './parseDirectives.ts';
import { RobotDirective, ROBOTS } from '../constants.ts';
import splitRules from '../splitRules.ts';

export { RobotDirectiveAffirmation, RobotDirectiveNegation } from '../constants.ts';

export { RobotDirective };
export type RobotDirectivesOptions = Partial<GroupOptions>;

type DirectiveMap = Record<string, DirectiveGroup> & { robots: DirectiveGroup };

const DEFAULT_OPTIONS: GroupOptions = {
  allIsReadonly: true,
  currentTime: () => Date.now(),
  restrictive: true,
  userAgent: '',
};

const is = (
  instance: RobotDirectives,
  directives: RobotDirective | Readonly<RobotDirective[]>,
  customOptions: Readonly<RobotDirectivesOptions> | undefined,
  inverted: boolean,
  any: boolean
) => {
  let { bot, options } = instance;

  if (customOptions) {
    // @todo use evaluate-value
    options = { ...options, ...customOptions };

    if (options.userAgent !== instance.options.userAgent) {
      bot = parseBotAgent(options.userAgent);
    }
  }

  if (instance.needsRefresh) {
    instance.needsRefresh = false;

    refresh(instance.directives_flat, instance.directives, options);
  }

  if (instance.directives_flat[bot] == null) {
    bot = ROBOTS;
  }

  return _is(instance.directives_flat[bot], directives, options, inverted, any);
};

/*
	Possibly update multiple values as a result of a single value change.
*/
const refresh = (target: DirectiveMap, source: DirectiveMap, options: GroupOptions) =>
  Object.keys(source).forEach(key => {
    // `target.robots` is a reference, so it needn't be cloned
    if (key !== ROBOTS) {
      // If agent group not yet defined
      if (target[key] == null) {
        target[key] = group.blank();
      }

      // Set base as [a copy of] global
      Object.assign(target[key], target.robots);

      // Apply overrides
      group.merge(target[key], source[key], options);
    }
  });

/**
 * Parse robot directives from HTML meta and HTTP headers.
 */
class RobotDirectives {
  bot: string;
  directives: DirectiveMap;
  directives_flat: DirectiveMap;
  needsRefresh: boolean;
  options: GroupOptions;

  constructor(options?: Readonly<RobotDirectivesOptions>) {
    this.directives = { robots: group.initial() };
    this.directives_flat = { robots: this.directives.robots };

    this.options = { ...DEFAULT_OPTIONS, ...options };

    this.bot = parseBotAgent(this.options.userAgent);

    this.needsRefresh = false;
  }

  /**
   * Parses, stores and cascades the value of an HTTP `X-Robots-Tag` header.
   * @see https://mdn.io/HTTP/Reference/Headers/X-Robots-Tag
   * @example new RobotDirectives().header('noindex');
   */
  header(value: string) {
    const { bot, rules } = splitRules(value);

    if (parseDirectives(bot ?? ROBOTS, rules, this)) {
      this.needsRefresh = true;
    }

    return this;
  }

  /**
   * Returns `true` if _all_ directives match the parsed rules.
   * @param options Optionally override instance options.
   */
  is(
    directives: RobotDirective | Readonly<RobotDirective[]>,
    options?: Readonly<RobotDirectivesOptions>
  ) {
    return is(this, directives, options, false, false);
  }

  /**
   * Returns `true` if _all_ directives do _not_ match the parsed rules.
   * @param options Optionally override instance options.
   */
  isNot(
    directives: RobotDirective | Readonly<RobotDirective[]>,
    options?: Readonly<RobotDirectivesOptions>
  ) {
    return is(this, directives, options, true, false);
  }

  /**
   * Parses, stores and cascades the data within an HTML `<meta>` element.
   * @param name The `name` attribute's value.
   * @param content The `content` attribute's value.
   * @see https://mdn.io/HTML/Reference/Elements/meta/name/robots
   * @example new RobotDirectives().meta('robots', 'noindex');
   */
  meta(name: string, content: string) {
    const { bot, rules } = splitRules(content);

    if (
      parseDirectives(
        bot ?? name.trim().toLocaleLowerCase(), // Compensate for any data from unfavorable HTML
        rules,
        this
      )
    ) {
      this.needsRefresh = true;
    }

    return this;
  }

  /**
   * Returns `true` if at least one directive matches the parsed rules.
   * @param options Optionally override instance options.
   */
  oneIs(directives: Readonly<RobotDirective[]>, options?: Readonly<RobotDirectivesOptions>) {
    return is(this, directives, options, false, true);
  }

  /**
   * Returns `true` if at least one directive does _not_ match the parsed rules.
   * @param options Optionally override instance options.
   */
  oneIsNot(directives: Readonly<RobotDirective[]>, options?: Readonly<RobotDirectivesOptions>) {
    return is(this, directives, options, true, true);
  }
}

export default RobotDirectives;
