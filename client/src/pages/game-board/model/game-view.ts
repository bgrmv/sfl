import { teamLabels, type IGameDTO } from '@entities/game';
import { teamColorVar } from '@entities/team';
import {
  draftPicks,
  goalMoments,
  halfScores,
  leadChanges,
  longestRun,
  scoreTimeline,
  worstScore,
  type GoalStep,
} from '@sfl/domain';
import {
  hasPositionalSystem,
  hasPositions,
  MVP_MEDAL_NAMES,
  type GameDuel,
  type GameForecast,
  type MvpPlace,
} from '@sfl/schemas';
import {
  type RatingSystemName,
  systemOfSeason,
} from '@shared/store/rating-system.store';
import type { GoalFeedRow } from '@shared/ui/kit';
import { weekdayText } from '@shared/lib/dates';

/** The goals he scored for his own team. */
const goalsOf = (s: IGameDTO['statistics'][number]) =>
  s.goalsByFoot + s.goalsByHead + s.goalsByPenalty;

/** The two teams of the page: the first draft, then the second. */
type Sides = readonly [string | undefined, string | undefined];

const KINDS = [
  { kind: 'goal', label: 'Goal', field: 'goalsByFoot' },
  { kind: 'head', label: 'Header', field: 'goalsByHead' },
  { kind: 'penalty', label: 'Penalty', field: 'goalsByPenalty' },
  { kind: 'own', label: 'Own goal', field: 'goalsByOwn' },
] as const;

/**
 * How many goals of each kind each team got (S10.150); a kind nobody scored is left out. From the
 * totals of the players, so a game without the order has them too. An own goal goes to the other
 * team, as in the score.
 */
export function goalKinds(
  statistics: IGameDTO['statistics'],
  [aTeam]: Sides,
): { kind: string; label: string; a: number; b: number }[] {
  return KINDS.map(({ kind, label, field }) => {
    let a = 0;
    let b = 0;
    for (const row of statistics) {
      const first = (row.teamId === aTeam) !== (kind === 'own');
      if (first) a += row[field] ?? 0;
      else b += row[field] ?? 0;
    }
    return { kind, label, a, b };
  }).filter(k => k.a + k.b > 0);
}

export interface SquadPlayer {
  id: string;
  name: string;
  /** The number on the shirt; null when the league has not given one. */
  number: number | null;
  /** The person has died: the ribbon (S8.32). */
  deceased: boolean;
  pos: string | null | undefined;
  posDetail: string | null | undefined;
  /** The position of each half, when the halves are entered (S10.107). */
  halves: string;
  /** "2 goals, 1 assist"; empty when he has neither. */
  did: string;
  captain: boolean;
  /** The number of the pick in the draft: 1, 3, 5… for the first draft, 2, 4, 6… for the second; the captain 0 (S10.139). */
  pick: number;
  /** A transfer player: which half he played for this team (S10.104). */
  transfer: string;
  injured: string;
  medal: string;
  medalPlace: MvpPlace | null;
}

const KIND = {
  goal: 'goal',
  head: 'header',
  penalty: 'penalty',
  own: 'own goal',
} as const;

/** With a space that does not break: "1 goal" stays in one line. */
const count = (n: number, one: string, many = `${one}s`) =>
  `${n}\u00a0${n === 1 ? one : many}`;

/** "2 goals, 1 assist", without what is zero. */
export const contribution = (goals: number, assists: number) =>
  [goals && count(goals, 'goal'), assists && count(assists, 'assist')]
    .filter(Boolean)
    .join(', ');

export interface GameFact {
  /** The team the fact is about. */
  team?: string;
  text: string;
}

/** What stands out in the course of a game, in short words (S10.182); the first is the main one. */
export function gameFacts(
  course: readonly GoalStep[],
  final: readonly [number, number],
  goals: number,
  names: readonly [string, string],
): GameFact[] {
  const facts: GameFact[] = [];
  const last = course.at(-1);
  // An order that does not add up to the score would tell a game that was not played
  if (last && last.a === final[0] && last.b === final[1]) {
    const worst = worstScore(course);
    if (worst) facts.push({ text: `Comeback from ${worst[0]}:${worst[1]}` });
    const changes = leadChanges(course);
    if (changes > 1) facts.push({ text: `The lead changed ${changes} times` });
    const run = longestRun(course);
    if (run && run.goals > 2)
      facts.push({
        team: names[run.side],
        text: `${run.goals} goals in a row`,
      });
  }
  if (final[0] !== final[1] && Math.min(...final) === 0)
    facts.push({ text: 'Clean sheet' });
  if (goals) facts.push({ text: count(goals, 'goal') });
  return facts;
}

const INJURY: Record<number, string> = {
  1: 'Injured in the 1st half',
  2: 'Injured at half-time or in the 2nd half',
};

export interface PersonOfGame {
  number?: number | null;
  /** The games he came to as a fan in his career (S10.141). */
  fanGames?: number;
}

/**
 * What the game page shows of a game (S10.102, S10.104): the score with the captains, the goals
 * in order with the score after each, split by the half-time when it is known, the score of each
 * half, the squads in the colours of their teams with goals and assists, MVP medals, transfers
 * and injuries, and the story. Pure: the page only draws it.
 */
export function gameView(
  game: IGameDTO,
  names: ReadonlyMap<string, string>,
  system: RatingSystemName = 'Ancient',
  /** The players who died (S8.32). */
  deceased: ReadonlySet<string> = new Set(),
  /** What the list of players knows besides the name. */
  people: ReadonlyMap<string, PersonOfGame> = new Map(),
  /** How the captains name the teams (`callName`): not the names of the lists. */
  teamNames: ReadonlyMap<string, string> = names,
) {
  const nameOf = (id: string) => names.get(id) ?? 'Unknown';
  const numberOf = (id: string) => people.get(id)?.number || null;
  const meta = game.metadata ?? {};
  const positions = hasPositions(game.season);
  // "Team <captain>" as the league says it, else its colour
  const labels = teamLabels(game, id => teamNames.get(id));
  const teamName = (id: string | undefined) => (id && labels.get(id)) ?? '';
  const colorOf = (id: string | undefined) => {
    const place = game.teams.findIndex(t => t.id === id);
    return teamColorVar(
      (game.teams[place] as { color?: string } | undefined)?.color,
      Math.max(place, 0),
    );
  };
  const teamOfCaptain = (captainId: string | undefined) =>
    captainId
      ? game.statistics.find(s => s.playerId === captainId && s.isCaptain)
          ?.teamId
      : undefined;
  const aTeam = teamOfCaptain(meta.captainFirstDraft) ?? game.teams[0]?.id;
  const bTeam =
    teamOfCaptain(meta.captainSecondDraft) ??
    game.teams.find(t => t.id !== aTeam)?.id;

  const halfTimeAfter = game.halfTimeAfter ?? null;
  const halvesKnown = !!game.events?.length && halfTimeAfter !== null;

  const events = game.events ?? [];
  const sides = [aTeam, bTeam] as const;
  // ANCIENT knows no own goals (GLOSSARY: Автогол)
  const positional = systemOfSeason(system, game.season) === 'Positional';
  // The first and the winning goal come from the order (GLOSSARY, S10.97)
  const moments = goalMoments(events, [aTeam ?? '', bTeam ?? '']);
  const course = scoreTimeline(
    events,
    sides,
    halvesKnown ? halfTimeAfter : null,
  );
  const timeline: GoalFeedRow[] = course.map((step, index) => {
    const event = events[index];
    const assists = event.assistIds.map(nameOf);
    return {
      n: event.n,
      half: step.half,
      side: step.side,
      score: `${step.a} : ${step.b}`,
      team: teamName(event.teamId),
      color: colorOf(event.teamId),
      author: nameOf(event.authorId),
      authorId: event.authorId,
      number: numberOf(event.authorId),
      // The author of an own goal wears the shirt of the other team
      shirt:
        event.kind === 'own'
          ? colorOf(sides[step.side === 0 ? 1 : 0])
          : colorOf(event.teamId),
      kind: KIND[event.kind],
      moments: [
        ...(moments.first === index ? ['First goal'] : []),
        ...(moments.winning === index ? ['Winning goal'] : []),
      ],
      assists,
      assistLabel:
        event.kind === 'own'
          ? 'with'
          : assists.length > 1
            ? 'assists'
            : 'assist',
      assistDouble: event.kind === 'head' && assists.length > 0,
      delta:
        event.kind === 'own' ? (positional ? '−1' : '0') : `+${step.weight}`,
    };
  });

  const kinds = goalKinds(game.statistics, sides);
  // Penalties and own goals are recorded from S26/27 (GLOSSARY); an older game may still have one
  const recorded = (kind: string) =>
    hasPositionalSystem(game.season) || kinds.some(k => k.kind === kind);
  const legend = [
    { term: 'Goal', text: '+1' },
    { term: 'Header ×2', text: 'counts double everywhere' },
    ...(recorded('penalty') ? [{ term: 'Penalty', text: '+1' }] : []),
    { term: 'Assist', text: '+1 for the assister, ×2 before a header' },
    ...(recorded('own')
      ? [
          {
            term: 'Own goal',
            text: `counts for the opponent, ${positional ? '−1' : 'no points'} for the author`,
          },
        ]
      : []),
  ];

  // The snapshot goes in the order of the teams, the page in the order of the drafts
  const snapshot = (meta.forecast as GameForecast | undefined)?.[
    positional ? 'positional' : 'ancient'
  ];
  const drafted = ([x, y]: readonly [number, number]): [number, number] =>
    game.teams[0]?.id === aTeam ? [x, y] : [y, x];

  const scores = halvesKnown ? halfScores(game as never) : null;
  const halves = scores
    ? ([0, 1] as const).map(i => ({
        title: i === 0 ? '1st half' : '2nd half',
        a: scores[i].get(String(aTeam)) ?? 0,
        b: scores[i].get(String(bTeam)) ?? 0,
      }))
    : null;

  const transfers = new Set(
    game.statistics
      .filter(
        (s, i, all) => all.findIndex(o => o.playerId === s.playerId) !== i,
      )
      .map(s => s.playerId),
  );
  const medalOf = (playerId: string) =>
    (game.statistics.find(s => s.playerId === playerId && s.mvpPlace)
      ?.mvpPlace as MvpPlace | undefined) ?? null;
  /** Everything he did in the game: a transfer player has a row in both teams. */
  const didOf = (playerId: string) => {
    const rows = game.statistics.filter(s => s.playerId === playerId);
    const winning =
      moments.winning === null ? undefined : events[moments.winning];
    return [
      contribution(
        rows.reduce((n, s) => n + goalsOf(s), 0),
        rows.reduce((n, s) => n + s.assists, 0),
      ),
      winning?.authorId === playerId && winning.kind !== 'own'
        ? 'scored the winning goal'
        : '',
    ]
      .filter(Boolean)
      .join(', ');
  };
  // A leader is not an MVP by himself, it only says why he may be one (owner 2026-12-18)
  const reasonOf = (playerId: string) => {
    const by = [
      ...(meta.mvpByGoalsIds?.includes(playerId) ? ['by goals'] : []),
      ...(meta.mvpByAssistsIds?.includes(playerId) ? ['by assists'] : []),
    ];
    return by.length ? `Leader ${by.join(' and ')}` : '';
  };
  const squadOf = (teamId: string | undefined, draft: 1 | 2): SquadPlayer[] =>
    // The squad in the order of the draft (GLOSSARY: «Номер выбора», S10.139)
    (teamId ? draftPicks(game.statistics, teamId, draft) : []).map(
      ({ row: s, pick }) => {
        const halvesOf = (s.halves ?? []) as ({ position?: string } | null)[];
        const played = halvesOf.map(h => h?.position ?? null);
        // A half here is a half played for this team, with a position or without
        const here = halvesOf.map(h => h !== null);
        const medalPlace = medalOf(s.playerId);
        return {
          id: s.playerId,
          name: nameOf(s.playerId),
          number: numberOf(s.playerId),
          deceased: deceased.has(s.playerId),
          // Positions exist from S26/27 only (S10.127)
          pos: positions ? s.position : null,
          posDetail: positions ? s.positionDetail : null,
          halves:
            positions &&
            played.length === 2 &&
            played[0] &&
            played[1] &&
            played[0] !== played[1]
              ? `${played[0]} → ${played[1]}`
              : '',
          did: contribution(goalsOf(s), s.assists),
          captain: !!s.isCaptain,
          pick,
          transfer: transfers.has(s.playerId)
            ? here[0]
              ? 'Transfer · 1st half here'
              : 'Transfer · 2nd half here'
            : '',
          injured: s.injuredInHalf ? (INJURY[s.injuredInHalf] ?? '') : '',
          medal: medalPlace ? MVP_MEDAL_NAMES[medalPlace] : '',
          medalPlace,
        };
      },
    );

  const scorers = game.statistics
    .filter(
      s => s.goalsByFoot + s.goalsByHead + s.goalsByPenalty + s.goalsByOwn > 0,
    )
    .map(s => ({
      id: s.playerId,
      name: nameOf(s.playerId),
      team: teamName(s.teamId),
      text: [
        s.goalsByFoot && `${s.goalsByFoot} goal`,
        s.goalsByHead && `${s.goalsByHead} header`,
        s.goalsByPenalty && `${s.goalsByPenalty} penalty`,
        s.goalsByOwn && `${s.goalsByOwn} own goal`,
      ]
        .filter(Boolean)
        .join(' · '),
    }));

  return {
    facts: gameFacts(
      course,
      [meta.scoreFirstDraft ?? 0, meta.scoreSecondDraft ?? 0],
      kinds.reduce((n, k) => n + k.a + k.b, 0),
      [teamName(aTeam), teamName(bTeam)],
    ),
    date: weekdayText(game.playedAt),
    published: game.status === 'published',
    timeline,
    // The chart of the score: the same goals as numbers
    steps: course.map(({ a, b }, i) => ({
      a,
      b,
      text: `${timeline[i].author}, ${timeline[i].kind}`,
    })),
    halfTimeAfter: halvesKnown ? halfTimeAfter : null,
    halves,
    goalKinds: kinds,
    legend,
    /** Absent in a game published before the snapshots (S10.148). */
    forecast: snapshot
      ? { expected: drafted(snapshot.expected), real: drafted(snapshot.real) }
      : null,
    a: {
      name: teamName(aTeam),
      score: meta.scoreFirstDraft ?? 0,
      captain: nameOf(meta.captainFirstDraft),
      number: numberOf(meta.captainFirstDraft ?? ''),
      color: colorOf(aTeam),
    },
    b: {
      name: teamName(bTeam),
      score: meta.scoreSecondDraft ?? 0,
      captain: nameOf(meta.captainSecondDraft),
      number: numberOf(meta.captainSecondDraft ?? ''),
      color: colorOf(bTeam),
    },
    // Gold, silver, bronze first (from S26/27, S10.101), then the MVPs without a medal
    mvp: ((meta.mvpListIds ?? []) as string[])
      .map(id => {
        const place = medalOf(id);
        return {
          id,
          name: nameOf(id),
          deceased: deceased.has(id),
          place,
          medal: place ? MVP_MEDAL_NAMES[place] : '',
          reason: reasonOf(id),
          number: numberOf(id),
          color: colorOf(game.statistics.find(s => s.playerId === id)?.teamId),
          did: didOf(id),
        };
      })
      .sort((a, b) => (a.place ?? 9) - (b.place ?? 9)),
    scorers,
    positions,
    squads: [
      {
        title: teamName(aTeam),
        draft: '1st draft',
        color: colorOf(aTeam),
        players: squadOf(aTeam, 1),
      },
      {
        title: teamName(bTeam),
        draft: '2nd draft',
        color: colorOf(bTeam),
        players: squadOf(bTeam, 2),
      },
    ],
    story: game.description,
    storyAuthor: game.storyAuthor ?? '',
    storyAuthorFan: !!game.storyAuthorFan,
    storyAuthorDeceased: !!game.storyAuthorDeceased,
    // The fans (S10.141): a player by the name the page knows, with a link; anyone else as text
    fans: (game.fans ?? []).map((fan, i) => ({
      // A visitor gets no id of the account (S13.7): two fans may have one name
      key: i,
      name: (fan.playerId && names.get(fan.playerId)) || fan.name,
      playerId: fan.playerId,
      deceased: !!fan.deceased,
      games: (fan.playerId && people.get(fan.playerId)?.fanGames) || 0,
    })),
  };
}

export type GameView = ReturnType<typeof gameView>;

/** The duel of the captains for the page (S10.149): the names, the colours, the chosen system. */
export function duelView(
  duel: GameDuel,
  names: ReadonlyMap<string, string>,
  system: RatingSystemName,
  teamNames: ReadonlyMap<string, string> = names,
) {
  const key =
    systemOfSeason(system, duel.season) === 'Positional' && duel.positional
      ? 'positional'
      : 'ancient';
  const captain = (place: 0 | 1) => {
    const { playerId, color } = duel.captains[place];
    return {
      name: names.get(playerId) ?? 'Unknown',
      team: `Team ${teamNames.get(playerId) ?? 'Unknown'}`,
      color: teamColorVar(color, place),
    };
  };
  return {
    date: weekdayText(duel.playedAt),
    upcoming: duel.upcoming,
    a: captain(0),
    b: captain(1),
    duel: duel[key] ?? duel.ancient,
    expected: duel.expected?.[key] ?? null,
  };
}
