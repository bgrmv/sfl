import { friendlyDay } from '@sfl/domain';
import { plural } from '@shared/i18n';
import type { NotificationTexts } from './en';

/** A friendly game has a day instead of a number (S10.228). */
const named = (game: number) =>
  friendlyDay(game) ? 'Дружеский матч' : `Матч ${game}`;

export const RU: NotificationTexts = {
  title: 'Уведомления',
  lead: 'Что другие люди сделали с матчами, которые вы заполняете и проверяете. Один матч — одна строка: новое поднимает её наверх.',
  foldersLabel: 'Папки',
  folders: {
    all: 'Все',
    waiting: 'Ждут меня',
    questions: 'Вопросы',
    changes: 'Изменения',
    published: 'Опубликованные',
  },
  empty: {
    all: 'Они появятся, когда кто-то проверит, изменит или опубликует ваши матчи.',
    waiting: 'Нет матчей, которые ждут вашего подтверждения.',
    questions:
      'Здесь появятся вопросы к вашим матчам и ответы на ваши вопросы.',
    changes:
      'Здесь появятся изменения ваших матчей и матчей, за которые вы голосовали.',
    published:
      'Здесь появятся ваши матчи, когда их опубликуют или снимут с публикации.',
  },
  nothingHere: 'Здесь пусто',
  nothingYet: 'Уведомлений пока нет',
  kinds: {
    confirm: game => `${named(game)} ждёт вашего подтверждения`,
    returned: game => `${named(game)} вернулся к вам с правками`,
    question: game => `${named(game)}: вопрос или комментарий для вас`,
    reply: game => `${named(game)}: ответ на ваш вопрос или комментарий`,
    closed: game => `${named(game)}: ваш вопрос или комментарий закрыт`,
    changed: game => `${named(game)} изменён`,
    'vote-lost': game => `${named(game)} изменён, ваш голос снят`,
    published: game => `${named(game)} опубликован`,
    revoked: game => `${named(game)} снят с публикации`,
  },
  times: count =>
    `${count} ${plural('ru', count, {
      one: 'раз',
      few: 'раза',
      many: 'раз',
      other: 'раза',
    })}`,
  by: name => name,
  lastBy: name => `последний раз: ${name}`,
  unread: 'Не прочитано',
  unreadCount: count =>
    `${count} ${plural('ru', count, {
      one: 'непрочитанное',
      few: 'непрочитанных',
      many: 'непрочитанных',
      other: 'непрочитанных',
    })}`,
  showNew: 'Показать новые',
  showMore: 'Показать ещё',
  readAll: 'Отметить все как прочитанные',
  failed: 'Уведомления не загрузились',
  tryAgain: 'Попробовать ещё раз',
};
