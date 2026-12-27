import { formerFlagName } from '@sfl/schemas';
import type { FeatureKey } from '@shared/config/feature-flags';
import { FEATURE_PLACES } from './feature-places';
import { featureTitle, pageOf } from './feature-tree';

/** Words that say nothing about which flag is meant. */
const EMPTY = new Set(
  (
    'a an the of on in at for and or to with by is flag flags feature page pages ff ' +
    'и в во на у с со по для из к о об или где это страница странице страницы страницу ' +
    'страниц флаг флаги флага функция функции включить выключить дни день'
  ).split(' '),
);

/** The beginning of a word a person may type, and the word of the hints for it. */
const SAME: readonly (readonly [start: string, hint: string])[] = [
  ['match', 'game'],
  ['коммент', 'comment'],
  ['игрок', 'player'],
  ['профил', 'profile'],
  ['матч', 'game'],
  ['игр', 'game'],
  ['главн', 'home'],
  ['домашн', 'home'],
  ['капитан', 'captain'],
  ['дуэл', 'duel'],
  ['статист', 'statistics'],
  ['лидер', 'leader'],
  ['рейтинг', 'ranking'],
  ['сезон', 'season'],
  ['календар', 'calendar'],
  ['расписан', 'schedule'],
  ['истори', 'history'],
  ['рассказ', 'story'],
  ['фото', 'photo'],
  ['видео', 'video'],
  ['тег', 'tag'],
  ['голосован', 'vote'],
  ['правил', 'rules'],
  ['кодекс', 'codex'],
  ['очк', 'points'],
  ['счет', 'score'],
  ['гол', 'goal'],
  ['график', 'chart'],
  ['диаграмм', 'chart'],
  ['радар', 'radar'],
  ['прогноз', 'forecast'],
  ['состав', 'squad'],
  ['позици', 'position'],
  ['соперник', 'rival'],
  ['болельщик', 'fans'],
  ['сравн', 'compare'],
  ['команд', 'team'],
  ['уведомл', 'notifications'],
  ['рожден', 'birthday'],
  ['поиск', 'search'],
  ['шапк', 'header'],
  ['подвал', 'footer'],
  ['футер', 'footer'],
  ['меню', 'menu'],
  ['тем', 'theme'],
  ['язык', 'language'],
  ['вход', 'sign'],
  ['войти', 'sign'],
  ['регистрац', 'registration'],
  ['приглашен', 'invitation'],
  ['админ', 'admin'],
  ['публичн', 'public'],
  ['сайт', 'public'],
  ['мастер', 'wizard'],
  ['пользовател', 'user'],
  ['прав', 'rights'],
  ['рол', 'roles'],
  ['сервер', 'server'],
  ['релиз', 'release'],
  ['новост', 'news'],
  ['верси', 'release'],
  ['приватн', 'privacy'],
  ['жалоб', 'complaint'],
  ['предложен', 'proposal'],
  ['траур', 'died'],
  ['ленточк', 'ribbon'],
  ['аватар', 'photo'],
  ['таблиц', 'table'],
];

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .replaceAll('ё', 'е')
    .split(/[^a-zа-я0-9]+/)
    .filter(Boolean);

/** What the person means: words that say something, in English, without the plural. */
function meant(query: string): string[] {
  const words = wordsOf(query)
    .filter(word => !EMPTY.has(word))
    .map(word => SAME.find(([start]) => word.startsWith(start))?.[1] ?? word)
    .map(word => (word.length > 3 ? word.replace(/s$/, '') : word));
  return [...new Set(words)];
}

/** Everything a flag may be found by, as words. `needs` is what the code says about it. */
export function featureText(key: FeatureKey, needs: string): string {
  const page = pageOf(key);
  const { where, link, kind } = FEATURE_PLACES[key];
  // The hints name other flags; these must not be found instead of the one that is looked for
  const own = `${where} ${needs}`.replace(/FF_[A-Z0-9_]+/g, '');
  // People call the page of a player his profile
  const alias = page?.path === '/players/:id' ? 'profile' : '';
  return wordsOf(
    `${key} ${formerFlagName(key) ?? ''} ${page?.title} ${alias} ${featureTitle(key)} ${own} ${link} ${kind}`,
  ).join(' ');
}

const CLOSEST = 5;

/**
 * The flags with every word of the query, those called by its words first. No such flag: up to
 * five closest, and `exact` is false; a rare word weighs more, "comments" says more than "player".
 */
export function searchFeatures<
  T extends { readonly text: string; readonly title: string },
>(rows: readonly T[], query: string): { found: T[]; exact: boolean } {
  const words = meant(query);
  if (!words.length) return { found: [...rows], exact: true };
  const hits = words.map(
    word => new Set(rows.filter(r => ` ${r.text}`.includes(` ${word}`))),
  );
  const found = rows.filter(r => hits.every(h => h.has(r)));
  const weight = (row: T) => {
    const title = ` ${wordsOf(row.title).join(' ')}`;
    return hits.reduce((sum, h, i) => {
      if (!h.has(row)) return sum;
      return sum + (title.includes(` ${words[i]}`) ? 2 : 1) / h.size;
    }, 0);
  };
  if (found.length)
    return { found: found.sort((a, b) => weight(b) - weight(a)), exact: true };

  const closest = rows
    .map(row => ({ row, weight: weight(row) }))
    .filter(r => r.weight > 0)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, CLOSEST)
    .map(r => r.row);
  return { found: closest, exact: false };
}
