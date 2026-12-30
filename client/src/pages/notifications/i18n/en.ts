import { friendlyDay } from '@sfl/domain';
import type { NotificationFolder, NotificationKind } from '@sfl/schemas';

type Folder = NotificationFolder | 'all';

export interface NotificationTexts {
  title: string;
  lead: string;
  foldersLabel: string;
  /** The names of the folders (GLOSSARY: Уведомление). */
  folders: Record<Folder, string>;
  empty: Record<Folder, string>;
  nothingHere: string;
  nothingYet: string;
  kinds: Record<NotificationKind, (game: number) => string>;
  times: (count: number) => string;
  by: (name: string) => string;
  lastBy: (name: string) => string;
  unread: string;
  unreadCount: (count: number) => string;
  showNew: string;
  showMore: string;
  readAll: string;
  failed: string;
  tryAgain: string;
}

/** A friendly game has a day instead of a number (S10.228). */
const named = (game: number) =>
  friendlyDay(game) ? 'The friendly game' : `Game ${game}`;

export const EN: NotificationTexts = {
  title: 'Notifications',
  lead: 'What other people did with the games you fill and check. One line for a game: something new moves it up.',
  foldersLabel: 'Folders',
  folders: {
    all: 'All',
    waiting: 'Waiting for me',
    questions: 'Questions',
    changes: 'Changes',
    published: 'Published',
  },
  empty: {
    all: 'They appear when somebody checks, changes or publishes your games.',
    waiting: 'No game waits for your confirmation.',
    questions: 'Questions to your games and answers to yours appear here.',
    changes:
      'Changes of your games and of the games you voted for appear here.',
    published: 'Your games appear here when they are published or taken back.',
  },
  nothingHere: 'Nothing here',
  nothingYet: 'No notifications yet',
  kinds: {
    confirm: game => `${named(game)} waits for your confirmation`,
    returned: game => `${named(game)} came back to you with changes`,
    question: game => `${named(game)} has a question or a comment for you`,
    reply: game => `${named(game)}: an answer under your item`,
    closed: game => `${named(game)}: your item was closed`,
    changed: game => `${named(game)} changed`,
    'vote-lost': game => `${named(game)} changed, your vote was taken back`,
    published: game => `${named(game)} is published`,
    revoked: game => `${named(game)} is no longer published`,
  },
  times: count => `${count} times`,
  by: name => `by ${name}`,
  lastBy: name => `last by ${name}`,
  unread: 'Unread',
  unreadCount: count => `${count} unread`,
  showNew: 'Show new',
  showMore: 'Show more',
  readAll: 'Mark all as read',
  failed: 'The notifications did not load',
  tryAgain: 'Try again',
};
