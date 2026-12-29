import { isDeceased, lettersOf, pictureOf } from './player-stats';

type Linked = Parameters<typeof pictureOf>[0] & { id: string };

/** Who is on a photo, by id: the name, the page and the avatar of the player (S15.29). */
export const playerLinks = (players: readonly Linked[]) =>
  new Map(
    players.map(p => [
      p.id,
      {
        label: p.displayName,
        link: ['/players', p.id],
        avatar: pictureOf(p),
        letters: lettersOf(p),
        deceased: isDeceased(p),
      },
    ]),
  );
