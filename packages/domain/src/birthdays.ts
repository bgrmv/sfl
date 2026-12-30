import type { BirthdayVisibility } from '@sfl/schemas';

const DAY_MS = 86_400_000;

/** The site tells the birthdays of the current month and of so many whole months after it (S10.235). */
export const BIRTHDAY_MONTHS_AHEAD = 3;

const startOfUtcDay = (date: Date) =>
  Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());

/** The birthday in a year; of 29 February in a year without it: the day before March. */
function birthdayIn(year: number, birthDate: Date): number {
  const month = birthDate.getUTCMonth();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Date.UTC(year, month, Math.min(birthDate.getUTCDate(), lastDay));
}

/** The nearest birthday from today on (GLOSSARY: «День рождения»); days are UTC days, as everywhere in the league. */
export function birthdayAhead(
  birthDate: Date,
  today: Date,
): { on: Date; inDays: number; turns: number } {
  const from = startOfUtcDay(today);
  const thisYear = today.getUTCFullYear();
  const year =
    birthdayIn(thisYear, birthDate) >= from ? thisYear : thisYear + 1;
  const on = birthdayIn(year, birthDate);
  return {
    on: new Date(on),
    inDays: Math.round((on - from) / DAY_MS),
    turns: year - birthDate.getUTCFullYear(),
  };
}

export interface BirthdayPerson {
  id: string;
  birthDate?: Date | null;
  /** Who is told; none: a date from before S10.234, not shown. */
  birthdayVisibility?: BirthdayVisibility | null;
}

/** What the visitors get: the day, never the year of birth; `turns` only of who shows the age. */
export interface ShownBirthday {
  id: string;
  /** The day of the coming birthday, `2026-12-28`. */
  on: string;
  inDays: number;
  turns?: number;
}

/** The birthdays of who does not hide them, from today to the end of the third month after this one, the nearest first. */
export function birthdaysAhead(
  people: readonly BirthdayPerson[],
  today: Date,
): ShownBirthday[] {
  const until = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth() + BIRTHDAY_MONTHS_AHEAD + 1,
    0,
  );
  return people
    .flatMap(({ id, birthDate, birthdayVisibility }): ShownBirthday[] => {
      const shown =
        birthdayVisibility === 'day' || birthdayVisibility === 'age';
      if (!birthDate || !shown) return [];
      const { on, inDays, turns } = birthdayAhead(birthDate, today);
      if (on.getTime() > until) return [];
      return [
        {
          id,
          on: on.toISOString().slice(0, 10),
          inDays,
          ...(birthdayVisibility === 'age' ? { turns } : {}),
        },
      ];
    })
    .sort((a, b) => a.inDays - b.inDays);
}
