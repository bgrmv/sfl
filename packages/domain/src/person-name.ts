/** What the shown name of a person is made of (GLOSSARY: Показ имени, S10.95). */
export interface NamedPerson {
  id: string;
  name?: string | null;
  surname?: string | null;
  nickname?: string | null;
  /** The shirt number: tells namesakes apart. */
  number?: number | null;
}

/** `whole`: the surname is shown; `initial`: only its first letter, for a visitor. */
export type NameView = 'whole' | 'initial';

export interface ShownName {
  displayName: string;
  /** For a tight place: "I. Petrov". */
  shortName: string;
}

const clean = (text?: string | null) => text?.trim() ?? '';
const initial = (text: string) => `${[...text][0].toLocaleUpperCase()}.`;
const fold = (text: string) => text.toLocaleLowerCase();

/**
 * One person, namesakes aside: "Ivan Petrov" or "Ivan P.". Without a name or a surname the
 * nickname says more than the part that is left; a person with nothing at all has left the league.
 */
export function displayName(person: NamedPerson, view: NameView): string {
  const name = clean(person.name);
  const surname = clean(person.surname);
  if (name && surname) {
    return `${name} ${view === 'whole' ? surname : initial(surname)}`;
  }
  const known =
    clean(person.nickname) || name || (view === 'whole' ? surname : '');
  if (known) return known;
  const label = person.number ?? person.id.slice(-4);
  return surname ? `Player ${label}` : `Former player ${label}`;
}

function shortOf(person: NamedPerson, view: NameView, shown: string): string {
  const name = clean(person.name);
  const surname = clean(person.surname);
  return view === 'whole' && name && surname
    ? `${initial(name)} ${surname}`
    : shown;
}

function repeated(texts: readonly string[]): Set<string> {
  const seen = new Set<string>();
  return new Set(
    texts.map(fold).filter(text => seen.has(text) || !seen.add(text)),
  );
}

/**
 * The names of all people of a list by id: namesakes get the shirt number, "Ivan Petrov #7", and
 * a short name that two people share gives way to the whole one. Give it everybody who may stand
 * side by side, not only the ones to show.
 */
export function displayNames(
  people: readonly NamedPerson[],
  view: NameView,
): Map<string, ShownName> {
  const rows = people.map(person => {
    const shown = displayName(person, view);
    return { person, shown, short: shortOf(person, view, shown) };
  });
  const sameName = repeated(rows.map(r => r.shown));
  const sameShort = repeated(rows.map(r => r.short));
  return new Map(
    rows.map(({ person, shown, short }) => {
      const name =
        sameName.has(fold(shown)) && person.number
          ? `${shown} #${person.number}`
          : shown;
      return [
        person.id,
        {
          displayName: name,
          shortName: sameShort.has(fold(short)) ? name : short,
        },
      ];
    }),
  );
}
