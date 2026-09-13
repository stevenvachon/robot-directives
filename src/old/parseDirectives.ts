import { RobotDirective } from '../constants.ts';
import * as group from './group.ts';
import type { DirectiveGroup, GroupOptions } from './group.ts';
import type { RobotRule } from '../splitRules.ts';

type Instance = {
  directives: Record<string, DirectiveGroup>;
  options: GroupOptions;
};

export default (bot: string, rules: readonly RobotRule[], instance: Instance) => {
  if (bot == null || rules.length < 1) {
    return false;
  }

  if (instance.directives[bot] == null) {
    instance.directives[bot] = group.blank();
  }

  const target = instance.directives[bot];

  for (const { argument, directive } of rules) {
    if (directive === RobotDirective.UNAVAILABLE_AFTER) {
      if (argument != null) {
        target[RobotDirective.UNAVAILABLE_AFTER] = new Date(argument).getTime();
      }
    } else {
      group.set(
        target,
        directive as Exclude<RobotDirective, RobotDirective.UNAVAILABLE_AFTER>,
        instance.options
      );
    }
  }

  return true;
};
