import type { CourseGoal } from '@entities/game';

/** The narrowest distance of two levels, px: a name fits between them. */
const LEVEL = 24;
const HEIGHT = { least: 130, most: 260 };
/** The distance of the two final scores, in which they do not touch, px. */
const APART = 28;

export interface LadderGoal {
  /** The place on the drawing, percent. */
  readonly x: number;
  readonly y: number;
  /** A name of the team behind goes under its line: over it runs the line of the team ahead. */
  readonly behind: boolean;
}

export interface Ladder {
  readonly height: number;
  readonly ticks: readonly { score: number; y: number }[];
  readonly goals: readonly LadderGoal[];
  /** The lines of the first and the second draft, in a square of 100 by 100. */
  readonly lines: readonly [string, string];
  /** Where the final scores stand at the right edge, percent. */
  readonly ends: readonly [number, number];
}

/**
 * The course of a game as a line of the score of each team (S10.220): a goal is a step to the
 * right and lifts the line of its team, a header by two.
 */
export function courseLadder(
  course: readonly Pick<CourseGoal, 'a' | 'b' | 'side'>[],
): Ladder {
  const last = course.at(-1) ?? { a: 0, b: 0 };
  const top = Math.max(1, last.a, last.b);
  const height = Math.max(HEIGHT.least, Math.min(HEIGHT.most, top * 52));
  const tall = Math.max(height, top * LEVEL);
  const x = (n: number) => round((n / (course.length + 1)) * 100);
  const y = (score: number) => round(100 - (score / top) * 100);
  const line = (team: 'a' | 'b') =>
    `M0 100${course.map((s, i) => `H${x(i + 1)}V${y(s[team])}`).join('')}H100`;
  const step = Math.ceil(top / 5);
  const ends: [number, number] = [y(last.a), y(last.b)];
  const lack = (APART / tall) * 100 - Math.abs(ends[0] - ends[1]);
  if (lack > 0) {
    const up = last.a >= last.b ? 0 : 1;
    ends[up] = round(ends[up] - lack / 2);
    ends[1 - up] = round(ends[1 - up] + lack / 2);
  }
  return {
    height: tall,
    ticks: Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => ({
      score: i * step,
      y: y(i * step),
    })),
    goals: course.map((s, i) => {
      const [own, other] = s.side === 0 ? [s.a, s.b] : [s.b, s.a];
      return { x: x(i + 1), y: y(own), behind: own < other };
    }),
    lines: [line('a'), line('b')],
    ends,
  };
}

export interface NameSize {
  readonly width: number;
  readonly lines: number;
}

/** Where a name stands from its point, px, as the styles of the drawing say. */
const NAME = { over: 10, under: 5, aside: 10, line: 17 };
const GAP = 8;

/**
 * The narrowest drawing, px, where every name is clear of the lines and of the other names: over
 * its line it stays within a step on both sides, under it before the right edge.
 */
export function roomForNames(
  ladder: Ladder,
  sizes: readonly NameSize[],
): number {
  const boxes = ladder.goals.map((g, i) => {
    const { width, lines } = sizes[i];
    const y = (g.y * ladder.height) / 100;
    const tall = lines * NAME.line;
    return g.behind
      ? {
          x: g.x / 100,
          left: NAME.aside,
          right: NAME.aside + width,
          top: y + NAME.under,
          bottom: y + NAME.under + tall,
        }
      : {
          x: g.x / 100,
          left: -width / 2,
          right: width / 2,
          top: y - NAME.over - tall,
          bottom: y - NAME.over,
        };
  });
  const step = 1 / (boxes.length + 1);
  let need = 0;
  boxes.forEach((box, i) => {
    need = Math.max(
      need,
      ladder.goals[i].behind
        ? box.right / (1 - box.x)
        : (box.right + GAP / 2) / step,
    );
    for (const other of boxes.slice(i + 1))
      if (box.top < other.bottom && other.top < box.bottom)
        need = Math.max(
          need,
          (box.right - other.left + GAP) / (other.x - box.x),
        );
  });
  return Math.round(need);
}

const round = (n: number) => Math.round(n * 100) / 100;
