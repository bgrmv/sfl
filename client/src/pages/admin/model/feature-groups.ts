import type { FeatureKey } from '@shared/config/feature-flags';

/** The parts of the site a flag belongs to, in the order shown; the first word of its name says which. */
const GROUPS: readonly (readonly [title: string, words: readonly string[]])[] =
  [
    ['Pages', ['PAGE']],
    ['Menu and look', ['SHELL', 'DESIGN']],
    ['Home', ['HOME']],
    ['Games', ['GAMES', 'GAME']],
    ['Players and captains', ['PLAYERS', 'PLAYER', 'CAPTAINS', 'STATS']],
    ['Own account', ['PROFILE', 'CONNECT', 'SIGN', 'NOTIFICATIONS']],
    ['Admin', ['ADMIN', 'WIZARD', 'AVATAR']],
  ];
const OTHER = 'League';

export const FEATURE_GROUPS: readonly string[] = [
  ...GROUPS.map(([title]) => title),
  OTHER,
];

export function featureGroup(key: FeatureKey): string {
  const word = key.split('_')[1];
  return GROUPS.find(([, words]) => words.includes(word))?.[0] ?? OTHER;
}
