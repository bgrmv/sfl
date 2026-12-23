/**
 * The calendar of the captains tournament (GLOSSARY: «Календарь турнира капитанов», S10.136).
 *
 * The organizer's calendar gives the order of the pairs of the regular stage (owner 2026-12-23:
 * the pairs of the calendar go first). The drafts are not taken from it: they are chosen so that
 * as few captains as possible repeat their draft over the rest of the calendar.
 */

/** A game of the calendar: the captains by name (nickname), the first draft first. */
export interface CalendarNames {
  number: number;
  first: string;
  second: string;
}

/** A game of the calendar with the captains as player ids. */
export interface CalendarEntry {
  number: number;
  first: string;
  second: string;
}

/**
 * The calendars by season (`season` = the year it ends). S26/27: the calendar of Nick, 45 games
 * from 5 December 2026 to 9 October 2027, a game every Saturday (owner 2026-12-23). The names are
 * nicknames of the players: a name that does not match a player is reported by `resolveCalendar`.
 */
export const CAPTAINS_CALENDARS: Readonly<
  Record<number, readonly CalendarNames[]>
> = {
  2027: (
    [
      ['Мамыкин', 'Богдан'],
      ['Саулиус', 'Алик'],
      ['Алик', 'Саулиус'],
      ['Саулиус', 'Богдан'],
      ['Богдан', 'Алик'],
      ['Алик', 'Богдан'],
      ['Богдан', 'Саулиус'],
      ['Мамыкин', 'Спартач'],
      ['Алик', 'Мамыкин'],
      ['Инги', 'Алик'],
      ['Богдан', 'Аватар'],
      ['Алик', 'Ник'],
      ['Инги', 'Алик'],
      ['Каспарс', 'Инги'],
      ['Саулиус', 'Аватар'],
      ['Спартач', 'Алик'],
      ['Мамыкин', 'Каспарс'],
      ['Саулиус', 'Аватар'],
      ['Богдан', 'Ник'],
      ['Мамыкин', 'Саулиус'],
      ['Спартач', 'Богдан'],
      ['Аватар', 'Каспарс'],
      ['Мамыкин', 'Спартач'],
      ['Каспарс', 'Мамыкин'],
      ['Ник', 'Каспарс'],
      ['Инги', 'Богдан'],
      ['Ник', 'Спартач'],
      ['Богдан', 'Инги'],
      ['Каспарс', 'Мамыкин'],
      ['Саулиус', 'Ник'],
      ['Инги', 'Каспарс'],
      ['Спартач', 'Аватар'],
      ['Ник', 'Мамыкин'],
      ['Инги', 'Каспарс'],
      ['Аватар', 'Инги'],
      ['Ник', 'Мамыкин'],
      ['Алик', 'Ник'],
      ['Ник', 'Спартач'],
      ['Спартач', 'Инги'],
      ['Каспарс', 'Аватар'],
      ['Аватар', 'Ник'],
      ['Каспарс', 'Инги'],
      ['Аватар', 'Саулиус'],
      ['Каспарс', 'Спартач'],
      ['Аватар', 'Саулиус'],
    ] as const
  ).map(([first, second], i) => ({ number: i + 1, first, second })),
};

const normal = (name: string) => name.trim().toLocaleLowerCase('ru');

/**
 * The calendar with player ids: a name matches the nickname of a player, case and spaces aside.
 * A game with a name that matches nobody (or two players) is left out, the name is reported.
 */
export function resolveCalendar(
  calendar: readonly CalendarNames[],
  players: readonly { id: string; nickname: string }[],
): { calendar: CalendarEntry[]; unknown: string[] } {
  const byName = new Map<string, string | null>();
  for (const p of players) {
    const key = normal(p.nickname ?? '');
    if (!key) continue;
    byName.set(key, byName.has(key) ? null : p.id);
  }
  const unknown = new Set<string>();
  const resolved: CalendarEntry[] = [];
  for (const g of calendar) {
    const first = byName.get(normal(g.first));
    const second = byName.get(normal(g.second));
    if (!first) unknown.add(g.first);
    if (!second) unknown.add(g.second);
    if (first && second && first !== second)
      resolved.push({ number: g.number, first, second });
  }
  return { calendar: resolved, unknown: [...unknown] };
}

const samePair = (
  a: { first: string; second: string },
  b: { first: string; second: string },
) =>
  (a.first === b.first && a.second === b.second) ||
  (a.first === b.second && a.second === b.first);

/**
 * What is left of the calendar: every game played takes the earliest calendar game of the same
 * pair, whatever the drafts; a game of a pair the calendar does not have takes nothing.
 */
export function calendarQueue(
  played: readonly { first: string; second: string }[],
  calendar: readonly CalendarEntry[],
): CalendarEntry[] {
  const left = [...calendar];
  for (const g of played) {
    const at = left.findIndex(c => samePair(c, g));
    if (at >= 0) left.splice(at, 1);
  }
  return left;
}

/** 0: never played, 1: first draft last time, 2: second. */
type LastRoles = ReadonlyMap<string, 0 | 1 | 2>;

/**
 * The drafts of a sequence of pairs with the fewest repeated drafts (a captain first or second
 * twice in a row), from the last drafts of the games played. Exact: the state is the last draft
 * of every captain, and it has at most two values per game, so the search stays small. On a tie
 * the first draft goes to who was second last time, then to who had fewer first drafts.
 */
export function fewestRepeats(
  played: readonly { first: string; second: string }[],
  pairs: readonly { first: string; second: string }[],
): { drafts: [string, string][]; repeats: number } {
  const last = new Map<string, 0 | 1 | 2>();
  const firsts = new Map<string, number>();
  for (const g of played) {
    last.set(g.first, 1);
    last.set(g.second, 2);
    firsts.set(g.first, (firsts.get(g.first) ?? 0) + 1);
  }
  const ids = [...new Set(pairs.flatMap(p => [p.first, p.second]))];
  const keyOf = (state: LastRoles) =>
    ids.map(id => state.get(id) ?? 0).join('');
  const memo = new Map<string, number>();
  const cost = (f: string, s: string, state: LastRoles) =>
    Number(state.get(f) === 1) + Number(state.get(s) === 2);
  const after = (f: string, s: string, state: LastRoles) => {
    const next = new Map(state);
    next.set(f, 1);
    next.set(s, 2);
    return next;
  };
  const best = (k: number, state: LastRoles): number => {
    if (k === pairs.length) return 0;
    const key = `${k}|${keyOf(state)}`;
    const known = memo.get(key);
    if (known !== undefined) return known;
    const { first: a, second: b } = pairs[k];
    const value = Math.min(
      cost(a, b, state) + best(k + 1, after(a, b, state)),
      cost(b, a, state) + best(k + 1, after(b, a, state)),
    );
    memo.set(key, value);
    return value;
  };
  // the preferred drafts of a tie: who was second goes first, then fewer first drafts
  const preferred = (
    a: string,
    b: string,
    state: LastRoles,
  ): [string, string] => {
    const la = state.get(a) ?? 0;
    const lb = state.get(b) ?? 0;
    if (la === 2 && lb !== 2) return [a, b];
    if (lb === 2 && la !== 2) return [b, a];
    if (la === 1 && lb !== 1) return [b, a];
    if (lb === 1 && la !== 1) return [a, b];
    return (firsts.get(a) ?? 0) <= (firsts.get(b) ?? 0) ? [a, b] : [b, a];
  };
  const drafts: [string, string][] = [];
  let state: LastRoles = last;
  let repeats = 0;
  for (let k = 0; k < pairs.length; k++) {
    const [f, s] = preferred(pairs[k].first, pairs[k].second, state);
    const keep = cost(f, s, state) + best(k + 1, after(f, s, state));
    const swap = cost(s, f, state) + best(k + 1, after(s, f, state));
    const [x, y] = keep <= swap ? [f, s] : [s, f];
    repeats += cost(x, y, state);
    drafts.push([x, y]);
    firsts.set(x, (firsts.get(x) ?? 0) + 1);
    state = after(x, y, state);
  }
  return { drafts, repeats };
}
