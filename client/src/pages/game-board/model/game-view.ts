import { format } from 'date-fns';
import { teamLabels, type IGameDTO } from '@entities/game';
import { teamColorVar } from '@entities/team';
import { draftPicks, goalMoments, halfScores } from '@sfl/domain';
import { hasPositions, MVP_MEDAL_NAMES, type MvpPlace } from '@sfl/schemas';

export interface GoalLine {
  n: number;
  /** The half of the goal when the half-time is known. */
  half: 1 | 2 | null;
  score: string;
  team: string;
  color: string;
  text: string;
  assisters: string;
  moments: string[];
}

export interface SquadPlayer {
  id: string;
  name: string;
  pos: string | null | undefined;
  posDetail: string | null | undefined;
  /** The position of each half, when the halves are entered (S10.107). */
  halves: string;
  goals: number;
  assists: number;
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

const INJURY: Record<number, string> = {
  1: 'Injured in the 1st half',
  2: 'Injured at half-time or in the 2nd half',
};

/**
 * What the game page shows of a game (S10.102, S10.104): the score with the captains, the goals
 * in order with the score after each, split by the half-time when it is known, the score of each
 * half, the squads in the colours of their teams with goals and assists, MVP medals, transfers
 * and injuries, and the story. Pure: the page only draws it.
 */
export function gameView(game: IGameDTO, names: ReadonlyMap<string, string>) {
  const nameOf = (id: string) => names.get(id) ?? 'Unknown';
  const meta = game.metadata ?? {};
  const positions = hasPositions(game.season);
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

  // The goals in the order they were scored, with the score after each (S10.27):
  // a header weighs 2, an own goal counts for the team of the event
  let scoreA = 0;
  let scoreB = 0;
  // The first and the winning goal come from the order (GLOSSARY, S10.97)
  const moments = goalMoments(game.events ?? [], [aTeam ?? '', bTeam ?? '']);
  const timeline: GoalLine[] = (game.events ?? []).map((event, index) => {
    const weight = event.kind === 'head' ? 2 : 1;
    if (event.teamId === aTeam) scoreA += weight;
    else scoreB += weight;
    const assisters = event.assistIds.map(nameOf).join(', ');
    return {
      n: event.n,
      half: halvesKnown ? (index < halfTimeAfter! ? 1 : 2) : null,
      score: `${scoreA} : ${scoreB}`,
      team: teamName(event.teamId),
      color: colorOf(event.teamId),
      text: `${nameOf(event.authorId)} · ${KIND[event.kind]}`,
      moments: [
        ...(moments.first === index ? ['First goal'] : []),
        ...(moments.winning === index ? ['Winning goal'] : []),
      ],
      assisters: assisters
        ? `${event.kind === 'own' ? 'with' : 'assist'} ${assisters}${event.kind === 'head' ? ' (+2)' : ''}`
        : '',
    };
  });

  const scores = halvesKnown ? halfScores(game as never) : null;
  const halves = scores
    ? ([0, 1] as const).map(i => ({
        title: i === 0 ? '1st half' : '2nd half',
        a: scores[i].get(String(aTeam)) ?? 0,
        b: scores[i].get(String(bTeam)) ?? 0,
        goals: timeline.filter(g => g.half === i + 1),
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
          goals: s.goalsByFoot + s.goalsByHead + s.goalsByPenalty,
          assists: s.assists,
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
    date: format(game.playedAt, 'EEEE, d MMMM yyyy'),
    published: game.status === 'published',
    timeline,
    halves,
    a: {
      name: teamName(aTeam),
      score: meta.scoreFirstDraft ?? 0,
      captain: nameOf(meta.captainFirstDraft),
      color: colorOf(aTeam),
    },
    b: {
      name: teamName(bTeam),
      score: meta.scoreSecondDraft ?? 0,
      captain: nameOf(meta.captainSecondDraft),
      color: colorOf(bTeam),
    },
    // Gold, silver, bronze first (from S26/27, S10.101), then the MVPs without a medal
    mvp: ((meta.mvpListIds ?? []) as string[])
      .map(id => {
        const place = medalOf(id);
        return {
          id,
          name: nameOf(id),
          place,
          medal: place ? MVP_MEDAL_NAMES[place] : '',
        };
      })
      .sort((a, b) => (a.place ?? 9) - (b.place ?? 9)),
    scorers,
    positions,
    squads: [
      {
        title: teamName(aTeam),
        color: colorOf(aTeam),
        players: squadOf(aTeam, 1),
      },
      {
        title: teamName(bTeam),
        color: colorOf(bTeam),
        players: squadOf(bTeam, 2),
      },
    ],
    story: game.description,
    storyAuthor: game.storyAuthor ?? '',
    storyAuthorFan: !!game.storyAuthorFan,
    // The fans (S10.141): a player by the nickname the page knows, with a link; anyone else as text
    fans: (game.fans ?? []).map((fan, i) => ({
      // A visitor gets no id of the account (S13.7): two fans may have one name
      key: i,
      name: (fan.playerId && names.get(fan.playerId)) || fan.name,
      playerId: fan.playerId,
    })),
  };
}

export type GameView = ReturnType<typeof gameView>;
