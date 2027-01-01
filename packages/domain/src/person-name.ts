/** What the shown name of a person is made of (GLOSSARY: Показ имени, S10.95). */
export interface NamedPerson {
  id: string;
  name?: string | null;
  surname?: string | null;
  nickname?: string | null;
  /** The person asked not to show the surname on the site (S10.168); none: it is open. */
  surnameHidden?: boolean | null;
  /** The person asked not to show the nickname on the site (S10.218); none: it is shown. */
  nicknameHidden?: boolean | null;
  /** The shirt number: tells namesakes apart. */
  number?: number | null;
}

/** `staff`: the admin area, always everything; `site`: without what the person hid. */
export type NameView = 'staff' | 'site';

const clean = (text?: string | null) => text?.trim() ?? '';
const initial = (text: string) => `${[...text][0].toLocaleUpperCase()}.`;
const fold = (text: string) => text.toLocaleLowerCase();

const LATIN: Record<string, string> = Object.fromEntries(
  'а:a б:b в:v г:g д:d е:e ж:zh з:z и:i к:k л:l м:m н:n о:o п:p р:r с:s т:t у:u ф:f х:h ц:c ч:ch ш:sh щ:sh ъ: ы:i ь: э:e ю:iu я:ia'
    .split(' ')
    .map(pair => pair.split(':')),
);
/**
 * One rough spelling of a name for the ways it is written in Latvia: "Захаров", "Zakharov",
 * "Zaharovs"; "Bērziņš" and "Berzins". Too much taken as the same only hides a nickname.
 */
const spelling = (text: string) =>
  text
    .toLowerCase()
    .replace(/[čšž]/g, letter => ({ č: 'ch', š: 'sh', ž: 'zh' })[letter]!)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[а-я]/g, letter => LATIN[letter] ?? letter)
    .replace(/s(?:h?ch|c)/g, 'sh')
    .replace(/kh/g, 'h')
    .replace(/ts/g, 'c')
    .replace(/[yj]/g, 'i')
    .replace(/i(?=[aeou])/g, '')
    .replace(/w/g, 'v')
    .replace(/(\p{L})\1+/gu, '$1');
/** The words of a name, without the Latvian ending of a man's surname. */
const words = (text: string) =>
  (spelling(text).match(/\p{L}+/gu) ?? []).map(word =>
    word.length > 4 ? word.replace(/sh?$/, '') : word,
  );

/**
 * The nickname for the site: none when the person hid it (S10.218); where the surname is hidden,
 * one that says it ("Petrov", "Петров 7") is hidden with it (the owner, 2026-12-25). Empty:
 * nothing to show.
 */
export function publicNickname(
  person: Pick<
    NamedPerson,
    'nickname' | 'nicknameHidden' | 'surname' | 'surnameHidden'
  >,
): string {
  if (person.nicknameHidden) return '';
  const nickname = clean(person.nickname);
  if (!person.surnameHidden) return nickname;
  const surname = words(clean(person.surname)).join(' ');
  return surname && ` ${words(nickname).join(' ')} `.includes(` ${surname} `)
    ? ''
    : nickname;
}

/**
 * One person, namesakes aside: "Ivan Petrov" or "Ivan P.". Without a name or a surname the
 * nickname says more than the part that is left; a person with nothing at all has left the league.
 */
export function displayName(person: NamedPerson, view: NameView): string {
  const name = clean(person.name);
  const surname = clean(person.surname);
  const hidden = view === 'site' && person.surnameHidden;
  if (name && surname) {
    return `${name} ${hidden ? initial(surname) : surname}`;
  }
  const nickname = clean(person.nickname);
  const known =
    (view === 'site' ? publicNickname(person) : nickname) ||
    name ||
    (hidden ? '' : surname);
  if (known) return known;
  const label = person.number ?? person.id.slice(-4);
  return surname || nickname ? `Player ${label}` : `Former player ${label}`;
}

function repeated(texts: readonly string[]): Set<string> {
  const seen = new Set<string>();
  return new Set(
    texts.map(fold).filter(text => seen.has(text) || !seen.add(text)),
  );
}

/**
 * The names of all people of a list by id: namesakes get the shirt number, "Ivan P. #7". Give it
 * everybody who may stand side by side, not only the ones to show.
 */
export function displayNames(
  people: readonly NamedPerson[],
  view: NameView,
): Map<string, string> {
  const rows = people.map(person => ({
    person,
    shown: displayName(person, view),
  }));
  const same = repeated(rows.map(r => r.shown));
  return new Map(
    rows.map(({ person, shown }) => [
      person.id,
      same.has(fold(shown)) && person.number
        ? `${shown} #${person.number}`
        : shown,
    ]),
  );
}

/** `Ivan «Vanya» Petrov` in parts; an empty one is not shown. */
export interface NameHint {
  name: string;
  nickname: string;
  surname: string;
}

/**
 * The parts of the hint at a name. A nickname made of the same words as the name and the surname
 * says nothing new and is left out. A hidden surname on the site is "P.", and a nickname that
 * tells it, or is hidden itself, is left out. A surname that did not come (`surnameLetter` did) stays a letter in both views.
 */
export function nameHint(
  person: Omit<NamedPerson, 'id' | 'number'> & { surnameLetter?: string },
  view: NameView,
): NameHint {
  const name = clean(person.name);
  const surname = clean(person.surname);
  const letter = surname || clean(person.surnameLetter);
  const hidden = view === 'site' && person.surnameHidden;
  const nickname =
    view === 'site' ? publicNickname(person) : clean(person.nickname);
  const known = new Set([...words(name), ...words(surname)]);
  const said = words(nickname);
  const repeats = said.length > 0 && said.every(word => known.has(word));
  return {
    name,
    nickname: repeats ? '' : nickname,
    surname: surname && !hidden ? surname : letter ? initial(letter) : '',
  };
}

/** Does the hint say a word that `shown`, the text on the page, does not (S10.244)? */
export function hintAdds(hint: NameHint, shown: string): boolean {
  const said = new Set(words(clean(shown)));
  return [hint.name, hint.nickname, hint.surname]
    .flatMap(part => words(part))
    .some(word => !said.has(word));
}
