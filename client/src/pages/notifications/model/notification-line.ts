import { seasonLabel } from '@sfl/domain';
import {
  NOTIFICATION_KIND_FOLDERS,
  type NotificationDTO,
  type NotificationFolder,
  type NotificationKind,
} from '@sfl/schemas';
import { NOTIFICATION_TEXTS } from '../i18n';

export const FOLDER_ICONS: Record<NotificationFolder, string> = {
  waiting: 'hourglass',
  questions: 'comment',
  changes: 'pencil',
  published: 'check',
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
  const t = NOTIFICATION_TEXTS();
  const game = [String(season), String(number)];
  return {
    text: t.kinds[n.kind](number),
    details: [
      seasonLabel(season),
      ...(n.count > 1 ? [t.times(n.count), t.lastBy(n.by)] : [t.by(n.by)]),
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
