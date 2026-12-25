import { seasonLabel } from '@sfl/domain';
import {
  NOTIFICATION_KIND_FOLDERS,
  type NotificationDTO,
  type NotificationFolder,
  type NotificationKind,
} from '@sfl/schemas';

/** The names of the folders (GLOSSARY: Уведомление). */
export const FOLDER_NAMES: Record<NotificationFolder, string> = {
  waiting: 'Waiting for me',
  questions: 'Questions',
  changes: 'Changes',
  published: 'Published',
};

export const FOLDER_ICONS: Record<NotificationFolder, string> = {
  waiting: 'hourglass',
  questions: 'comment',
  changes: 'pencil',
  published: 'check',
};

const TEXTS: Record<NotificationKind, (game: string) => string> = {
  confirm: game => `${game} waits for your confirmation`,
  returned: game => `${game} came back to you with changes`,
  question: game => `${game} has a question or a comment for you`,
  reply: game => `${game}: an answer under your item`,
  closed: game => `${game}: your item was closed`,
  changed: game => `${game} changed`,
  'vote-lost': game => `${game} changed, your vote was taken back`,
  published: game => `${game} is published`,
  revoked: game => `${game} is no longer published`,
};

/** Where in the wizard the news is: a step, a part of "To check". */
const PLACES: Record<
  Exclude<NotificationKind, 'published'>,
  Record<string, string>
> = {
  confirm: { step: 'review' },
  returned: { step: 'review', check: 'edits' },
  question: { check: 'questions' },
  reply: { check: 'questions' },
  closed: { check: 'questions' },
  changed: { check: 'edits' },
  'vote-lost': { check: 'edits' },
  revoked: { step: 'review' },
};

export interface NotificationLine {
  text: string;
  /** The season, how many times, who did it last. */
  details: string;
  icon: string;
  link: string[];
  query: Record<string, string>;
}

/**
 * A notification in words and the place it opens. A published game opens on the site when its
 * page is on, the rest in the wizard.
 */
export function notificationLine(
  n: NotificationDTO,
  gamePageOn = true,
): NotificationLine {
  const { season, number } = n.game;
  const game = [String(season), String(number)];
  return {
    text: TEXTS[n.kind](`Game ${number}`),
    details: [
      seasonLabel(season),
      ...(n.count > 1
        ? [`${n.count} times`, `last by ${n.by}`]
        : [`by ${n.by}`]),
    ].join(' · '),
    icon: FOLDER_ICONS[NOTIFICATION_KIND_FOLDERS[n.kind]],
    ...(n.kind === 'published'
      ? {
          link: [gamePageOn ? '/games/details' : '/admin/wizard', ...game],
          query: {},
        }
      : { link: ['/admin/wizard', ...game], query: PLACES[n.kind] }),
  };
}
