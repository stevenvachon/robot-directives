import { isbot as isBot } from 'isbot';
import { ROBOTS } from '../constants.ts';
import userAgentLib from 'useragent';

export default (userAgent?: string | null) => {
  if (userAgent != null) {
    userAgent = userAgentLib.parse(userAgent).family.toLowerCase();

    if (userAgent !== 'other' && isBot(userAgent)) {
      return userAgent;
    }
  }

  return ROBOTS;
};
