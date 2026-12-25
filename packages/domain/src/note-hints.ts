/**
 * What the text of an old game seems to say (S10.40): suggestions for the person who fills the
 * game, never data. Two shapes are read, a note written by hand ("Goals BMW: Falcon 3") and a
 * round review ("1. Falcon (3+1) MVP"); what is not recognised is left out.
 */
export interface NoteHints {
  /** `2015-11-14` */
  date: string | null;
  teams: string[];
  score: [number, number] | null;
  /** Named players: of the squads, else the known names of the text. */
  players: number;
  /** Goals into the goal of the rivals; null when the text does not tell. */
  goals: number | null;
  assists: number | null;
  ownGoals: number;
  mvp: string | null;
  /** Names of the squads and the goals that nobody in the league has. */
  unknown: string[];
}

const TEAMS = [
  ['BMW', /(?<!\p{L})(?:BMW|БМВ)(?!\p{L})/iu],
  ['HONDA', /(?<!\p{L})(?:HONDA|ХОНДА)(?!\p{L})/iu],
] as const;
const MONTHS =
  'январ феврал март апрел ма июн июл август сентябр октябр ноябр декабр'.split(
    ' ',
  );
const MAX_NAME = 40;

const SQUAD = /^(?:BMW|БМВ|HONDA|ХОНДА)\s*:\s*(.+)$/iu;
const GOALS = /^(?:goals|голы)(?!\p{L})[^:]{0,30}:(.+)$/iu;
const ASSISTS = /^(?:passes|assists|передачи|пасы)(?!\p{L})[^:]{0,30}:(.+)$/iu;
const OWN = /^(?:own goals?|автогол(?:ы)?)\s*:(.+)$/iu;
/** "1. Falcon (3+1) MVP" */
const DRAFTED =
  /^(?:\d{1,2}[.)]?\s+)?(\p{L}[^(+]{0,40})\((\d{1,2})\s*\+\s*(\d{1,2})\)(.*)$/u;
/** "2-1 Falcon, Lynx": a goal of the board with the score after it */
const BOARD = /^\d{1,2}\s*[-:–—]\s*\d{1,2}\s+\p{L}/u;

const norm = (name: string) =>
  name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();

/** The parts of a list: "Falcon 3 (one with the head), Lynx" */
function listed(text: string): { name: string; count: number }[] {
  return text
    .replace(/\([^)]*\)/g, '')
    .split(/[,;]/)
    .map(part =>
      part
        .trim()
        .replace(/[.!]+$/, '')
        .trim(),
    )
    .filter(part => part && part.length <= MAX_NAME)
    .map(part => {
      const [, name, count] = /^(.*?)(?:\s+(\d{1,2}))?$/u.exec(part)!;
      return { name: name.trim(), count: count ? Number(count) : 1 };
    })
    .filter(p => /^\p{L}/u.test(p.name));
}

function dateOf(text: string): string | null {
  const iso = (d: number, m: number, y: number) => {
    const at = new Date(Date.UTC(y, m - 1, d));
    return at.getUTCMonth() === m - 1 && at.getUTCDate() === d
      ? at.toISOString().slice(0, 10)
      : null;
  };
  const digits = /(?<!\d)(\d{1,2})\.(\d{1,2})\.(\d{4})(?!\d)/.exec(text);
  if (digits) return iso(+digits[1], +digits[2], +digits[3]);
  const words = /(?<!\d)(\d{1,2})\s+(\p{L}{3,10})\s+(\d{4})(?!\d)/u.exec(text);
  if (!words) return null;
  const word = words[2].toLocaleLowerCase();
  // "ма" of May is the beginning of "март" too: the longest beginning wins
  const month = MONTHS.map((m, i) => ({ m, i }))
    .filter(({ m }) => word.startsWith(m))
    .sort((a, b) => b.m.length - a.m.length)[0];
  return month ? iso(+words[1], month.i + 1, +words[3]) : null;
}

function scoreOf(lines: readonly string[]): [number, number] | null {
  const score = (line: string, separator: string) => {
    // Two digits after ":" with a full hour before are a time, "11:30"
    for (const m of line.matchAll(
      new RegExp(
        `(?<![\\d.:/-])(\\d{1,2})\\s*[${separator}]\\s*(\\d{1,2})(?![\\d:/.]\\d|\\d)`,
        'g',
      ),
    )) {
      if (m[2].length === 2 && Number(m[2]) % 5 === 0 && Number(m[2]) >= 15)
        continue;
      return [Number(m[1]), Number(m[2])] as [number, number];
    }
    return null;
  };
  const titled = lines.filter(l => TEAMS.every(([, r]) => r.test(l)));
  for (const line of titled) {
    const found = score(line, ':') ?? score(line, ':–—-');
    if (found) return found;
  }
  for (const line of lines) {
    const found = score(line, ':');
    if (found) return found;
  }
  return null;
}

/** `league`: the names each player is known by (the nickname, the name with the surname). */
export function noteHints(
  text: string,
  league: readonly (readonly string[])[],
): NoteHints {
  const lines = text
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);
  const known = new Map<string, number>();
  league.forEach((names, player) =>
    names.filter(n => n.trim()).forEach(n => known.set(norm(n), player)),
  );

  const squad: string[] = [];
  const scorers: string[] = [];
  let goals: number | null = null;
  let assists: number | null = null;
  let ownGoals = 0;
  let board = 0;
  let mvp: string | null = null;
  const sum = (list: { count: number }[]) =>
    list.reduce((n, p) => n + p.count, 0);

  for (const line of lines) {
    let m: RegExpExecArray | null;
    if ((m = SQUAD.exec(line))) {
      squad.push(...listed(m[1]).map(p => p.name));
    } else if ((m = GOALS.exec(line))) {
      const list = listed(m[1]);
      goals = (goals ?? 0) + sum(list);
      scorers.push(...list.map(p => p.name));
    } else if ((m = ASSISTS.exec(line))) {
      const list = listed(m[1]);
      assists = (assists ?? 0) + sum(list);
      scorers.push(...list.map(p => p.name));
    } else if ((m = OWN.exec(line))) {
      const list = listed(m[1]);
      ownGoals += sum(list);
      scorers.push(...list.map(p => p.name));
    } else if ((m = DRAFTED.exec(line))) {
      const name = m[1].trim();
      squad.push(name);
      goals = (goals ?? 0) + Number(m[2]);
      assists = (assists ?? 0) + Number(m[3]);
      if (/(?<!\p{L})MVP(?!\p{L})/iu.test(m[4])) mvp ??= name;
    } else if (BOARD.test(line)) {
      if (/автогол|own goal/iu.test(line)) ownGoals++;
      else board++;
    }
    const named = /(?<!\p{L})MVP\s*[:—–-]\s*([^.,;!()]{1,40})/iu.exec(line);
    if (named) mvp ??= named[1].trim() || null;
  }

  const unique = new Map<string, string>();
  for (const name of [...squad, ...scorers])
    if (!unique.has(norm(name))) unique.set(norm(name), name);
  const unknown = [...unique]
    .filter(([key]) => !known.has(key))
    .map(([, name]) => name);

  let players = new Set(squad.map(name => known.get(norm(name)) ?? norm(name)))
    .size;
  if (!players && text.trim()) {
    // Without squads: the people of the league named anywhere
    const words = ` ${norm(text.replace(/[^\p{L}\p{N}]+/gu, ' '))} `;
    const found = new Set<number>();
    for (const [name, player] of known) {
      const plain = norm(name.replace(/[^\p{L}\p{N}]+/gu, ' '));
      if (plain && words.includes(` ${plain} `)) found.add(player);
    }
    players = found.size;
  }

  return {
    date: dateOf(text),
    teams: TEAMS.filter(([, r]) => r.test(text)).map(([name]) => name),
    score: scoreOf(lines),
    players,
    goals: goals ?? (board || null),
    assists,
    ownGoals,
    mvp,
    unknown,
  };
}
