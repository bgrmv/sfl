import { friendlyDay, seasonLabel, weeksInSeason } from '@sfl/domain';
import type { TagDTO } from '@sfl/schemas';

/** What the chat is told about the game: only what the public page shows. */
export interface TagFacts {
  season: number;
  number: number;
  /** The names of the teams and the score. */
  teams: readonly [string, string];
  score: readonly [number, number];
  captains: readonly string[];
  rows: readonly {
    name: string;
    goals: number;
    byHead: number;
    own: number;
    assists: number;
    mvp: boolean;
  }[];
  story: string;
  review: string;
}

const SUGGESTED = 8;

/**
 * The text a person takes to a chat to get tags for the game (S14.3). The facts are in it because
 * the review does not say them: a chat cannot know that the game was the last one of its season.
 */
export function tagPrompt(facts: TagFacts, known: readonly TagDTO[]): string {
  const { season, number, teams, score } = facts;
  const weeks = weeksInSeason(season);
  const place =
    number === 1
      ? ' It is the first game of the season.'
      : number === weeks
        ? ' It is the last game of the season.'
        : '';
  const rows = facts.rows
    .filter(r => r.goals || r.own || r.assists || r.mvp)
    .map(r => {
      const parts = [
        r.goals &&
          `goals ${r.goals}${r.byHead ? ` (by head ${r.byHead})` : ''}`,
        r.own && `own goals ${r.own}`,
        r.assists && `assists ${r.assists}`,
        r.mvp && 'MVP',
      ].filter(Boolean);
      return `- ${r.name}: ${parts.join(', ')}`;
    });
  const existing = known
    .filter(tag => tag.counts.games > 0)
    .map(tag => tag.label);

  return [
    `Suggest up to ${SUGGESTED} tags for a game of an amateur football league.`,
    'Answer with one line only: English tags in camelCase, separated by commas, no explanations.',
    'A tag says what is special in this game and could fit other games too. No names of people, no teams, no dates.',
    'Prefer the existing tags; add a new one only when none fits.',
    '',
    `Existing tags: ${existing.join(', ') || 'none yet'}`,
    '',
    `${friendlyDay(number) ? 'Friendly game' : `Game ${number} of ${weeks}`}, season ${seasonLabel(season)}.${place}`,
    `Score: ${teams[0]} ${score[0]} : ${score[1]} ${teams[1]}`,
    ...(facts.captains.length
      ? [`Captains: ${facts.captains.join(', ')}`]
      : []),
    ...(rows.length ? ['Players:', ...rows] : []),
    ...(facts.story.trim() ? ['', 'Story:', facts.story.trim()] : []),
    ...(facts.review.trim() ? ['', 'Review:', facts.review.trim()] : []),
  ].join('\n');
}
