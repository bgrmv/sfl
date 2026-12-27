import { EnumPlayerPosition } from '@sfl/schemas';

const {
  Goalkeeper: GK,
  Defender: DEF,
  Midfielder: MID,
  Forward: FWD,
} = EnumPlayerPosition;

export type Tier = 'core' | 'regular' | 'rare';

export interface SeedPlayer {
  nickname: string;
  name: string;
  surname: string;
  position: EnumPlayerPosition;
  tier: Tier;
  /** First and last season (named by the year it ends) the player takes part in. */
  from: number;
  to: number;
  captain?: boolean;
  /** Out of the games after this week of the last season: an injury. */
  injuredAfterWeek?: number;
  /** The surname is a letter on the site (S10.168). */
  surnameHidden?: boolean;
  /** The nickname is not shown on the site (S10.218). */
  nicknameHidden?: boolean;
}

const p = (
  nickname: string,
  name: string,
  surname: string,
  position: EnumPlayerPosition,
  tier: Tier,
  from: number,
  to: number,
  extra: Pick<
    SeedPlayer,
    'captain' | 'injuredAfterWeek' | 'surnameHidden' | 'nicknameHidden'
  > = {},
): SeedPlayer => ({
  nickname,
  name,
  surname,
  position,
  tier,
  from,
  to,
  ...extra,
});

/** Synthetic people: nobody here is real. Latin and Cyrillic on purpose. */
export const SEED_PLAYERS: SeedPlayer[] = [
  // Goalkeepers
  p('Kalnins', 'Jānis', 'Kalniņš', GK, 'core', 2024, 2027, {
    surnameHidden: true,
  }),
  p('Ivanych', 'Сергей', 'Иванов', GK, 'core', 2024, 2027),
  p('Bobby', 'Robert', 'Hale', GK, 'regular', 2024, 2026),
  p('Stena', 'Андрей', 'Стенин', GK, 'regular', 2024, 2027),
  p('Newkeeper', 'Tom', 'Fisher', GK, 'regular', 2026, 2027),
  p('Ozols', 'Mārtiņš', 'Ozols', GK, 'rare', 2024, 2024),
  // Defenders
  p('Bear', 'Дмитрий', 'Медведев', DEF, 'core', 2024, 2027),
  p('Roman', 'Roman', 'Petrov', DEF, 'core', 2024, 2027, { captain: true }),
  p('Tank', 'Viktor', 'Bērziņš', DEF, 'core', 2024, 2027, {
    surnameHidden: true,
  }),
  p('Shield', 'Alexander', 'Grant', DEF, 'regular', 2024, 2027),
  p('Kirill', 'Кирилл', 'Орлов', DEF, 'core', 2024, 2027),
  p('Jonny', 'Jonathan', 'Reed', DEF, 'regular', 2024, 2027),
  p('Zagi', 'Zigmārs', 'Zariņš', DEF, 'regular', 2024, 2026),
  p('Pasha', 'Павел', 'Соколов', DEF, 'rare', 2024, 2027),
  p('Max', 'Maxim', 'Weber', DEF, 'regular', 2025, 2027),
  p('Lukas', 'Lukas', 'Brown', DEF, 'core', 2025, 2027),
  p('Grisha', 'Григорий', 'Лебедев', DEF, 'regular', 2024, 2027),
  p('Edgars', 'Edgars', 'Liepiņš', DEF, 'rare', 2024, 2025),
  p('Nick', 'Nikolai', 'Frost', DEF, 'regular', 2026, 2027),
  // Newcomers of S26/27: positions by halves from their first game
  p('Rookie', 'Ralfs', 'Kārkliņš', DEF, 'regular', 2027, 2027),
  p('Old Joe', 'Joseph', 'Marsh', DEF, 'rare', 2024, 2024),
  // Midfielders
  p('Captain Mike', 'Michael', 'Turner', MID, 'core', 2024, 2027, {
    captain: true,
  }),
  p('Vlad', 'Владислав', 'Крылов', MID, 'core', 2024, 2027, {
    captain: true,
  }),
  p('Andy', 'Andrejs', 'Krūmiņš', MID, 'core', 2024, 2027, {
    captain: true,
    nicknameHidden: true,
  }),
  p('Tolik', 'Анатолий', 'Белов', MID, 'regular', 2024, 2027),
  p('Sam', 'Samuel', 'Clarke', MID, 'core', 2024, 2027),
  p('Ilya', 'Илья', 'Морозов', MID, 'regular', 2024, 2027),
  p('Dzintars', 'Dzintars', 'Rozītis', MID, 'regular', 2024, 2027),
  p('Leo', 'Leonid', 'Gold', MID, 'core', 2025, 2027),
  p('Tim', 'Тимофей', 'Рябов', MID, 'regular', 2024, 2027),
  p('Oleg', 'Олег', 'Лисицын', MID, 'rare', 2024, 2026),
  p('Peter', 'Peter', 'Novak', MID, 'regular', 2024, 2027),
  p('Ruslan', 'Руслан', 'Ахмеров', MID, 'regular', 2024, 2027),
  p('Kris', 'Kristaps', 'Sprogis', MID, 'regular', 2025, 2027),
  p('Danny', 'Daniel', 'Hughes', MID, 'rare', 2024, 2026),
  p('Stas', 'Станислав', 'Дубов', MID, 'regular', 2026, 2027),
  p('Gleb', 'Глеб', 'Новиков', MID, 'regular', 2027, 2027),
  p('Gus', 'Gustavs', 'Vītols', MID, 'rare', 2024, 2024),
  // Forwards
  p('Rocket', 'Aleksandrs', 'Rakets', FWD, 'core', 2024, 2027, {
    captain: true,
  }),
  p('Sniper', 'Игорь', 'Снайперов', FWD, 'core', 2024, 2027),
  p('Machine', 'Евгений', 'Горлов', FWD, 'core', 2024, 2027, {
    captain: true,
  }),
  p('Ben', 'Benjamin', 'Cole', FWD, 'core', 2024, 2027),
  p('Kolya', 'Николай', 'Жуков', FWD, 'regular', 2024, 2027),
  p('Rihards', 'Rihards', 'Ziemelis', FWD, 'regular', 2024, 2027),
  p('Artem', 'Артём', 'Волков', FWD, 'core', 2025, 2027),
  p('Finn', 'Finn', 'Walker', FWD, 'regular', 2024, 2027),
  p('Zhenya', 'Евгений', 'Тихонов', FWD, 'rare', 2024, 2026),
  p('Alex G', 'Alex', 'Green', FWD, 'regular', 2025, 2027),
  p('Tony', 'Antons', 'Meijers', FWD, 'rare', 2024, 2027),
  p('Mad Max', 'Максим', 'Дикий', FWD, 'regular', 2026, 2027, {
    injuredAfterWeek: 6,
  }),
];

export const COMMENT_AUTHORS = [
  'Dima',
  'Андрей',
  'Janis',
  'Tom',
  'Лена',
  'Marta',
  'Coach',
  'fan_4',
];

export const COMMENT_TEXTS = [
  'Great game, see you next Saturday!',
  'Отличный матч, особенно второй тайм.',
  'The second goal by head was a masterpiece.',
  'Жаль, что вратарь не успел.',
  'Who was the MVP? Should have been the keeper.',
  'Rain again, but nobody cared.',
  'Спасибо организаторам за фото!',
  'Lost again... revenge next week.',
  'Хороший драфт, составы были почти равные.',
  'Penalty was soft, but fine.',
];
