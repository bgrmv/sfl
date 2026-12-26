// Who in the league may already be the person being added (S10.46): a hint for the staff,
// never a refusal. Pure text, no word lists.

export interface PersonNames {
  nickname: string;
  name?: string;
  surname?: string;
}
export interface KnownPerson extends PersonNames {
  id: string;
}

/** Why they look alike, the surest first. */
export const SIMILAR_REASONS = [
  'same nickname',
  'same name',
  'similar name',
  'similar nickname',
  'nickname is a last name',
] as const;
export type SimilarReason = (typeof SIMILAR_REASONS)[number];

const LATIN: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'e',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'i',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'c',
  ч: 'ch',
  ш: 'sh',
  щ: 'sh',
  ъ: '',
  ы: 'i',
  ь: '',
  э: 'e',
  ю: 'iu',
  я: 'ia',
  š: 'sh',
  ž: 'zh',
  č: 'ch',
};

/** One spelling of a name for the comparison: «Юрий», «Jurij» and «Yuriy» are the same. */
export function nameKey(text: string): string {
  return [...text.trim().toLowerCase().normalize('NFC')]
    .map(c => LATIN[c] ?? c)
    .join('')
    .normalize('NFD')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .replace(/shch/g, 'sh')
    .replace(/kh/g, 'h')
    .replace(/[yj]/g, 'i')
    .replace(/w/g, 'v')
    .replace(/(.)\1+/gu, '$1');
}

/** Letters to change, add or drop to get from one word to the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    row = next;
  }
  return row[b.length];
}

/** Close enough to ask: a letter or two at the end («Kit», «Kite»), or a slip in a longer word. */
function alike(a: string, b: string): boolean {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.length < 3 || long.length - short.length > 2) return false;
  if (long.startsWith(short)) return true;
  return short.length >= 4 && distance(a, b) <= (short.length >= 8 ? 2 : 1);
}

interface Keys {
  nickname: string;
  name: string;
  surname: string;
}
const keysOf = (p: PersonNames): Keys => ({
  nickname: nameKey(p.nickname),
  name: nameKey(p.name ?? ''),
  surname: nameKey(p.surname ?? ''),
});

function reasonOf(a: Keys, b: Keys): SimilarReason | null {
  if (a.nickname && a.nickname === b.nickname) return 'same nickname';
  if (a.name && a.surname && b.name && b.surname) {
    // The two are often written the other way round
    const pairs = [
      [a.name, b.name, a.surname, b.surname],
      [a.name, b.surname, a.surname, b.name],
    ];
    if (pairs.some(([n, m, s, t]) => n === m && s === t)) return 'same name';
    if (
      pairs.some(
        ([n, m, s, t]) => (n === m || alike(n, m)) && (s === t || alike(s, t)),
      )
    )
      return 'similar name';
  }
  if (alike(a.nickname, b.nickname)) return 'similar nickname';
  if (
    (a.nickname.length > 2 && a.nickname === b.surname) ||
    (b.nickname.length > 2 && b.nickname === a.surname)
  )
    return 'nickname is a last name';
  return null;
}

/** The people who may be the same person as the one being added, the surest first. */
export function similarPeople<T extends KnownPerson>(
  added: PersonNames,
  people: readonly T[],
): (T & { reason: SimilarReason })[] {
  const keys = keysOf(added);
  return people
    .flatMap(p => {
      const reason = reasonOf(keys, keysOf(p));
      return reason ? [{ ...p, reason }] : [];
    })
    .sort(
      (a, b) =>
        SIMILAR_REASONS.indexOf(a.reason) - SIMILAR_REASONS.indexOf(b.reason) ||
        a.nickname.localeCompare(b.nickname),
    );
}
