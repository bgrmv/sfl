import {
  captainOf,
  teamLabels,
  withInvitedNames,
  type IGameDTO,
} from '@entities/game';
import { teamColorVar } from '@entities/team';
import {
  draftPicks,
  goalMoments,
  halfScores,
  isAfterHeader,
  leadChanges,
  longestRun,
  scoreTimeline,
  isUpset,
  worstScore,
  type GoalStep,
} from '@sfl/domain';
import {
  goalHelpers,
  hasPositionalSystem,
  hasPositions,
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
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { GAME_PAGE_TEXTS } from '../i18n';

/** The goals he scored for his own team. */
const goalsOf = (s: IGameDTO['statistics'][number]) =>
  s.goalsByFoot + s.goalsByHead + s.goalsByPenalty;

/** The two teams of the page: the first draft, then the second. */
type Sides = readonly [string | undefined, string | undefined];

const KINDS = [
  { kind: 'goal', field: 'goalsByFoot' },
  { kind: 'head', field: 'goalsByHead' },
  { kind: 'penalty', field: 'goalsByPenalty' },
  { kind: 'own', field: 'goalsByOwn' },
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
  const { kinds } = GAME_PAGE_TEXTS();
  return KINDS.map(({ kind, field }) => {
    let a = 0;
    let b = 0;
    for (const row of statistics) {
      const first = (row.teamId === aTeam) !== (kind === 'own');
      if (first) a += row[field] ?? 0;
      else b += row[field] ?? 0;
    }
    return { kind, label: kinds[kind], a, b };
  }).filter(k => k.a + k.b > 0);
}

export interface SquadPlayer {
  id: string;
  name: string;
  /** The number on the shirt; null when the league has not given one. */
  number: number | null;
  /** The player his page is of; null for an invited player (S10.229). */
  page: string | null;
  invited: boolean;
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

/** With a space that does not break after the number: "1 goal" stays in one line. */
const glued = (count: string) => count.replace(' ', '\u00a0');

/** "2 goals, 1 assist", without what is zero. */
export const contribution = (goals: number, assists: number) =>
  [
    goals && glued(LEAGUE_TEXTS().goals(goals)),
    assists && glued(LEAGUE_TEXTS().assists(assists)),
  ]
    .filter(Boolean)
    .join(', ');

export interface GameFact {
  /** The team the fact is about, and its captain. */
  team?: string;
  captainId?: string;
  text: string;
}

/** What stands out in the course of a game, in short words (S10.182); the first is the main one. */
export function gameFacts(
  course: readonly GoalStep[],
  final: readonly [number, number],
  goals: number,
  names: readonly [string, string],
  captains: readonly [string?, string?] = [],
): GameFact[] {
  const { facts: words } = GAME_PAGE_TEXTS();
  const facts: GameFact[] = [];
  const last = course.at(-1);
  // An order that does not add up to the score would tell a game that was not played
  if (last && last.a === final[0] && last.b === final[1]) {
    const worst = worstScore(course);
    if (worst) facts.push({ text: words.comeback(`${worst[0]}:${worst[1]}`) });
    const changes = leadChanges(course);
    if (changes > 1) facts.push({ text: words.leadChanged(changes) });
    const run = longestRun(course);
    if (run && run.goals > 2)
      facts.push({
        team: names[run.side],
        captainId: captains[run.side],
        text: words.inRow(run.goals),
      });
  }
  if (final[0] !== final[1] && Math.min(...final) === 0)
    facts.push({ text: words.cleanSheet });
  if (goals) facts.push({ text: glued(LEAGUE_TEXTS().goals(goals)) });
  return facts;
}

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
  players: ReadonlyMap<string, string>,
  system: RatingSystemName = 'Ancient',
  /** The players who died (S8.32). */
  deceased: ReadonlySet<string> = new Set(),
  /** What the list of players knows besides the name. */
  people: ReadonlyMap<string, PersonOfGame> = new Map(),
) {
  const t = GAME_PAGE_TEXTS();
  const league = LEAGUE_TEXTS();
  const names = withInvitedNames(players, [game]);
  const invited = new Map((game.invited ?? []).map(i => [i.id, i]));
  /** An invited player has a page only when he has joined the league since (S10.229). */
  const personOf = (id: string) => {
    const guest = invited.get(id);
    return {
      page: guest ? guest.playerId : id,
      invited: !!guest,
      deceased: guest ? !!guest.deceased : deceased.has(id),
    };
  };
  const nameOf = (id: string) => names.get(id) ?? league.unknown;
  const numberOf = (id: string) => people.get(id)?.number || null;
  const meta = game.metadata ?? {};
  const positions = hasPositions(game.season) && game.kind !== 'friendly';
  // "Team <captain>" as the league says it, else its colour
  const labels = teamLabels(game, id => names.get(id));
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
    const assists = event.assistIds;
    // Penalties and own goals after a header weigh 2, their kind alone does not say so (S10.222)
    const headed = event.kind !== 'head' && isAfterHeader(event);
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
      kind: headed ? t.afterHeader(t.kind[event.kind]) : t.kind[event.kind],
      attacker: event.attackerId
        ? { id: event.attackerId, name: nameOf(event.attackerId) }
        : null,
      attackerLabel: event.kind === 'own' ? t.lastTouch : t.fouled,
      moments: [
        ...(moments.first === index ? [t.firstGoal] : []),
        ...(moments.winning === index ? [t.winningGoal] : []),
      ],
      assists: event.assistIds.map(id => ({ id, name: nameOf(id) })),
      assistLabel:
        event.kind === 'own' && !event.attack
          ? t.with
          : assists.length > 1
            ? t.assists
            : t.assist,
      assistDouble: isAfterHeader(event) && goalHelpers(event).length > 0,
      delta:
        event.kind === 'own'
          ? positional
            ? `−${step.weight}`
            : '0'
          : `+${step.weight}`,
    };
  });

  const kinds = goalKinds(game.statistics, sides);
  // Penalties and own goals are recorded from S26/27 (GLOSSARY); an older game may still have one
  const recorded = (kind: string) =>
    hasPositionalSystem(game.season) || kinds.some(k => k.kind === kind);
  const legend = [
    { term: t.legend.goal, text: '+1' },
    { term: t.legend.head, text: t.legend.headText },
    ...(recorded('penalty')
      ? [{ term: t.legend.penalty, text: t.legend.penaltyText }]
      : []),
    { term: t.legend.assist, text: t.legend.assistText },
    ...(recorded('own')
      ? [
          {
            term: t.legend.own,
            text: positional ? t.legend.ownText : t.legend.ownTextAncient,
          },
        ]
      : []),
  ];

  // The snapshot goes in the order of the teams, the page in the order of the drafts
  const stored = meta.forecast as GameForecast | undefined;
  const snapshot = stored?.[positional ? 'positional' : 'ancient'];
  const drafted = ([x, y]: readonly [number, number]): [number, number] =>
    game.teams[0]?.id === aTeam ? [x, y] : [y, x];

  const scores = halvesKnown ? halfScores(game as never) : null;
  const halves = scores
    ? ([0, 1] as const).map(i => ({
        title: t.halves[i],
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
        ? t.scoredWinning
        : '',
    ]
      .filter(Boolean)
      .join(', ');
  };
  const injuryOf = (half: number | null | undefined) =>
    half === 1 || half === 2 ? t.injury[half] : '';
  // A leader is not an MVP by himself, it only says why he may be one (owner 2026-12-18)
  const reasonOf = (playerId: string) => {
    const goals = meta.mvpByGoalsIds?.includes(playerId);
    const assists = meta.mvpByAssistsIds?.includes(playerId);
    if (goals && assists) return t.leader.both;
    return goals ? t.leader.goals : assists ? t.leader.assists : '';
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
          ...personOf(s.playerId),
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
              ? t.transfer[0]
              : t.transfer[1]
            : '',
          injured: injuryOf(s.injuredInHalf),
          medal: medalPlace ? league.mvpMedals[medalPlace] : '',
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
      captainId: captainOf(game, s.teamId),
      text: [
        s.goalsByFoot && t.scored.foot(s.goalsByFoot),
        s.goalsByHead && t.scored.head(s.goalsByHead),
        s.goalsByPenalty && t.scored.penalty(s.goalsByPenalty),
        s.goalsByOwn && t.scored.own(s.goalsByOwn),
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
      [captainOf(game, aTeam), captainOf(game, bTeam)],
    ),
    date: weekdayText(game.playedAt),
    published: game.status === 'published',
    look: game.look ?? 'plain',
    timeline,
    // The chart of the score: the same goals as numbers
    steps: course.map(({ a, b }, i) => ({
      a,
      b,
      text: `${timeline[i].author}, ${timeline[i].kind}`,
      people: [{ id: timeline[i].authorId, name: timeline[i].author }],
    })),
    halfTimeAfter: halvesKnown ? halfTimeAfter : null,
    halves,
    goalKinds: kinds,
    legend,
    /** Absent in a game published before the snapshots (S10.148). */
    forecast: snapshot
      ? {
          expected: drafted(snapshot.expected),
          real: drafted(snapshot.real),
          numbers: {
            points: snapshot.points && {
              expected: drafted(snapshot.points.expected),
              real: drafted(snapshot.points.real),
            },
            squads: snapshot.squads && {
              goals: drafted(snapshot.squads.goals),
              conceded: drafted(snapshot.squads.conceded),
              plusMinus: drafted(snapshot.squads.plusMinus),
              balance: drafted(snapshot.squads.balance),
            },
          },
          // By ANCIENT in both systems (GLOSSARY: Неожиданная победа)
          upset: isUpset(stored?.winnerExpected)
            ? stored!.winnerExpected!
            : null,
        }
      : null,
    a: {
      name: teamName(aTeam),
      score: meta.scoreFirstDraft ?? 0,
      captain: nameOf(meta.captainFirstDraft),
      captainId: captainOf(game, aTeam),
      number: numberOf(meta.captainFirstDraft ?? ''),
      color: colorOf(aTeam),
    },
    b: {
      name: teamName(bTeam),
      score: meta.scoreSecondDraft ?? 0,
      captain: nameOf(meta.captainSecondDraft),
      captainId: captainOf(game, bTeam),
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
          ...personOf(id),
          place,
          medal: place ? league.mvpMedals[place] : 'MVP',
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
        captainId: captainOf(game, aTeam),
        draft: t.drafts[0],
        color: colorOf(aTeam),
        players: squadOf(aTeam, 1),
      },
      {
        title: teamName(bTeam),
        captainId: captainOf(game, bTeam),
        draft: t.drafts[1],
        color: colorOf(bTeam),
        players: squadOf(bTeam, 2),
      },
    ],
    story: game.description,
    storyAuthor: game.storyAuthor ?? '',
    storyAuthorPlayerId: game.storyAuthorPlayerId,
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
) {
  const key =
    systemOfSeason(system, duel.season) === 'Positional' && duel.positional
      ? 'positional'
      : 'ancient';
  const { teamPrefix, unknown } = LEAGUE_TEXTS();
  const captain = (place: 0 | 1) => {
    const { playerId, color } = duel.captains[place];
    return {
      id: playerId,
      name: names.get(playerId) ?? unknown,
      team: `${teamPrefix}${names.get(playerId) ?? unknown}`,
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
