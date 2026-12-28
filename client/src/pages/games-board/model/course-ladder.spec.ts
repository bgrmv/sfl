import { courseLadder, roomForNames } from './course-ladder';

describe('courseLadder: the score of each team as a line (S10.220)', () => {
  const goal = (side: 0 | 1, a: number, b: number) => ({ side, a, b });

  it('a goal lifts the line of its team only, a header by two', () => {
    const l = courseLadder([
      goal(0, 1, 0),
      goal(0, 2, 0),
      goal(0, 4, 0),
      goal(1, 4, 2),
    ]);
    expect(l.lines[0]).toBe('M0 100H20V75H40V50H60V0H80V0H100');
    expect(l.lines[1]).toBe('M0 100H20V100H40V100H60V100H80V50H100');
    expect(l.goals.map(g => g.y)).toEqual([75, 50, 0, 50]);
    expect(l.ticks.map(t => t.score)).toEqual([0, 1, 2, 3, 4]);
  });

  it('the name of a team behind goes under its line, of a leader and in a draw over it', () => {
    const l = courseLadder([
      goal(1, 0, 1),
      goal(1, 0, 2),
      goal(0, 1, 2),
      goal(0, 2, 2),
      goal(0, 3, 2),
    ]);
    expect(l.goals.map(g => g.behind)).toEqual([
      false,
      false,
      true,
      false,
      false,
    ]);
  });

  it('two equal or near final scores do not cover each other', () => {
    const apart = (a: number, b: number) => {
      const l = courseLadder([goal(0, a, b)]);
      return ((l.ends[1] - l.ends[0]) * l.height) / 100;
    };
    expect(apart(3, 3)).toBeGreaterThanOrEqual(27.9);
    expect(apart(12, 11)).toBeGreaterThanOrEqual(27.9);
    expect(apart(4, 0)).toBeGreaterThan(100);
  });

  it('a game of many goals has a name of room between the levels and few numbers aside', () => {
    const l = courseLadder([goal(0, 15, 3)]);
    expect(l.height / 15).toBeGreaterThanOrEqual(24);
    expect(l.ticks.map(t => t.score)).toEqual([0, 3, 6, 9, 12, 15]);
  });

  describe('roomForNames: the narrowest drawing where the names do not touch', () => {
    const room = (goals: ReturnType<typeof goal>[], width = 100) =>
      roomForNames(
        courseLadder(goals),
        goals.map(() => ({ width, lines: 1 })),
      );

    it('a name over its step ends before the next one on both sides', () => {
      // Half of the name and a gap in one of three steps
      expect(room([goal(0, 1, 0), goal(0, 2, 0)])).toBe(54 * 3);
    });

    it('two names on one level need the room of both', () => {
      // 1:0 and 1:1 stand on the level of one goal, side by side
      expect(room([goal(0, 1, 0), goal(1, 1, 1)])).toBe(108 * 3);
    });

    it('a name under its line has the room to the right edge', () => {
      expect(room([goal(0, 1, 0), goal(0, 2, 0), goal(1, 2, 1)], 10)).toBe(
        20 * 4,
      );
      expect(room([goal(0, 3, 0), goal(1, 3, 1)], 200)).toBe(210 * 3);
    });
  });
});
