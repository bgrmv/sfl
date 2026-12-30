/** Where the whole colour ends and where the last stripe is, in % of the diagonal. */
export const HATCH = {
  photo: { solid: 22, end: 56, stripes: 7 },
  /** Nothing to hide behind it. */
  plain: { solid: 34, end: 92, stripes: 10 },
  /** Two teams meet in a draw. */
  draw: { solid: 18, end: 44, stripes: 6 },
};

const ANGLE = 35;
const NONE = 'transparent';
/** A stop later by a part of a pixel than the one before it: a slanted edge is smooth. */
const soft = (color: string, at: number) =>
  `${color} calc(${at.toFixed(2)}% + 0.6px)`;
const hard = (color: string, at: number) => `${color} ${at.toFixed(2)}%`;

/**
 * The colour of a team as a background (S15.31): whole in its lower corner, up the diagonal it
 * breaks into stripes, each thinner than the one before. `at` is the side of the team.
 */
export function hatch(color: string, at: 0 | 1, look = HATCH.photo): string {
  const step = (look.end - look.solid) / look.stripes;
  const stops = [`${color} ${look.solid}%`];
  let from = look.solid;
  for (let i = 1; i <= look.stripes; i++) {
    const to = from + step;
    const start = to - step * (1 - i / (look.stripes + 1)) * 0.95;
    stops.push(
      soft(NONE, from),
      hard(NONE, start),
      soft(color, start),
      hard(color, to),
    );
    from = to;
  }
  stops.push(soft(NONE, from));
  return `linear-gradient(${at ? -ANGLE : ANGLE}deg, ${stops.join(', ')})`;
}
