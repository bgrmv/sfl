import { describe, expect, it } from 'vitest';
import {
  defaultFriendlyDay,
  defaultGameDay,
  openSteps,
  wizardStepMarks,
  type WizardStepInput,
} from './wizard-steps';

const complete: WizardStepInput = {
  skipped: false,
  dated: true,
  badDate: false,
  linkProblem: null,
  captains: [1, 1],
  squads: [5, 5],
  withoutPosition: 0,
  goalkeeperProblems: 0,
  hasScoring: true,
  goals: 4,
  orderProblems: 0,
  story: true,
};

describe('wizardStepMarks: a mark per step, ok, error or none', () => {
  it('a complete game is ok on every step', () => {
    expect(wizardStepMarks(complete)).toEqual([
      'ok',
      'ok',
      'ok',
      'ok',
      'ok',
      'ok',
      'ok',
    ]);
  });

  it('the step Media stands before the review only when it is there, and nothing waits for it (S15.8)', () => {
    const marks = (media: boolean, skipped = false) =>
      wizardStepMarks({ ...complete, media, skipped });
    expect(marks(true).slice(-3)).toEqual(['ok', 'ok', 'ok']);
    expect(marks(false).slice(-3)).toEqual(['ok', 'none', 'ok']);
    expect(openSteps(marks(false), false)).toEqual(Array(8).fill(true));
    // A skipped week has no game to photograph
    expect(marks(true, true)[6]).toBe('none');
    expect(openSteps(marks(true, true), true)).toEqual([
      true,
      ...Array(6).fill(false),
      true,
    ]);
  });

  it('a new game has no marks at all', () => {
    expect(
      wizardStepMarks({
        ...complete,
        dated: false,
        captains: [0, 0],
        squads: [0, 0],
        goals: 0,
        story: false,
      }),
    ).toEqual(['none', 'none', 'none', 'none', 'none', 'none', 'none']);
  });

  it('a bad link or a date that is not a Saturday is an error of the first step', () => {
    expect(wizardStepMarks({ ...complete, linkProblem: 'x' })[0]).toBe('error');
    expect(
      wizardStepMarks({ ...complete, dated: false, badDate: true })[0],
    ).toBe('error');
  });

  it('two captains in one team is an error, one team without a captain is not done yet', () => {
    expect(wizardStepMarks({ ...complete, captains: [2, 1] })[1]).toBe('error');
    expect(wizardStepMarks({ ...complete, captains: [1, 0] })[1]).toBe('none');
  });

  it('the draft is done when both teams have more than the captain', () => {
    expect(wizardStepMarks({ ...complete, squads: [1, 5] })[2]).toBe('none');
  });

  it('a player without a position is not filled, not an error', () => {
    expect(wizardStepMarks({ ...complete, withoutPosition: 1 })[3]).toBe(
      'none',
    );
    expect(wizardStepMarks({ ...complete, withoutPosition: 1 })[6]).toBe(
      'none',
    );
  });

  it('a team without exactly one goalkeeper in a half is not filled yet (P-10, S10.130)', () => {
    const marks = wizardStepMarks({ ...complete, goalkeeperProblems: 1 });
    expect(marks[3]).toBe('none');
    expect(marks[6]).toBe('none');
  });

  it('MVP is optional: a game with goals and no MVP is done (owner 2026-12-18)', () => {
    expect(wizardStepMarks(complete)).toEqual([
      'ok',
      'ok',
      'ok',
      'ok',
      'ok',
      'ok',
      'ok',
    ]);
  });

  it('a game that ended 0:0 needs no MVP and no goal order', () => {
    const nil = { ...complete, hasScoring: false, goals: 0 };
    expect(wizardStepMarks(nil)).toEqual([
      'ok',
      'ok',
      'ok',
      'ok',
      'ok',
      'ok',
      'ok',
    ]);
    // nobody has a position yet: the statistics are not done, so the order is not either
    expect(wizardStepMarks({ ...nil, withoutPosition: 1 })[4]).toBe('none');
  });

  it('a problem of the goal order is an error; no goals yet is no mark', () => {
    expect(wizardStepMarks({ ...complete, orderProblems: 2 })[4]).toBe('error');
    expect(wizardStepMarks({ ...complete, goals: 0 })[4]).toBe('none'); // goals entered, order not placed
  });

  it('the review is an error while any step has one, no mark while a step is not done', () => {
    expect(wizardStepMarks({ ...complete, orderProblems: 1 })[6]).toBe('error');
  });

  it('a skipped week needs only the date: the squads steps carry no marks', () => {
    expect(
      wizardStepMarks({
        ...complete,
        skipped: true,
        captains: [0, 0],
        squads: [0, 0],
        goals: 0,
      }),
    ).toEqual(['ok', 'none', 'none', 'none', 'none', 'none', 'ok']);
  });
});

describe('the story step (S10.128): optional, before the review', () => {
  it('a written story is done, an empty one is no mark and leaves the review done', () => {
    expect(wizardStepMarks(complete)[5]).toBe('ok');
    const silent = wizardStepMarks({ ...complete, story: false });
    expect(silent[5]).toBe('none');
    expect(silent[6]).toBe('ok');
  });

  it('it opens with the review, a skipped week keeps it closed', () => {
    const open = openSteps(
      wizardStepMarks({ ...complete, story: false }),
      false,
    );
    expect([open[5], open[6]]).toEqual([true, true]);
    const skipped = openSteps(
      wizardStepMarks({ ...complete, skipped: true, squads: [0, 0] }),
      true,
    );
    expect([skipped[5], skipped[6]]).toEqual([false, true]);
  });
});

describe('openSteps: a step opens when the steps before it are done', () => {
  const marks = (i: Partial<WizardStepInput>) =>
    wizardStepMarks({ ...complete, ...i });

  it('a complete game opens every step', () => {
    expect(openSteps(marks({}), false)).toEqual([
      true,
      true,
      true,
      true,
      true,
      true,
      true,
    ]);
  });

  it('a new game opens only the game step; a date opens the captains', () => {
    const empty = {
      dated: false,
      captains: [0, 0],
      squads: [0, 0],
      goals: 0,
    };
    expect(openSteps(marks(empty), false)).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(openSteps(marks({ ...empty, dated: true }), false)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it('the captains open the draft, the squads the statistics and the rest', () => {
    expect(
      openSteps(marks({ squads: [1, 1], withoutPosition: 1, goals: 0 }), false),
    ).toEqual([true, true, true, false, false, false, false]);
    // The draft goes on without every position: only the publication needs them
    expect(openSteps(marks({ withoutPosition: 1, goals: 0 }), false)).toEqual([
      true,
      true,
      true,
      true,
      true,
      true,
      true,
    ]);
    // A game without goals has no order: the review opens all the same
    expect(openSteps(marks({ goals: 0 }), false)).toEqual([
      true,
      true,
      true,
      true,
      true,
      true,
      true,
    ]);
  });

  it('a problem of a step closes the steps after it', () => {
    expect(openSteps(marks({ captains: [2, 1] }), false)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it('a skipped week closes the steps 2 to 6; the review opens with the date', () => {
    const skipped = marks({ skipped: true, squads: [0, 0] });
    expect(openSteps(skipped, true)).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
    expect(openSteps(marks({ skipped: true, dated: false }), true)).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
  });
});

describe('defaultGameDay: where a new game starts', () => {
  const iso = (d: Date) => d.toISOString().slice(0, 10);

  it('without a recent season: the last Saturday up to today of the latest season', () => {
    expect(iso(defaultGameDay(new Date(2026, 10, 22), null))).toBe(
      '2026-11-21',
    );
    expect(iso(defaultGameDay(new Date(2026, 10, 21), null))).toBe(
      '2026-11-21',
    );
  });

  it('the season chosen last time: its first Saturday', () => {
    expect(iso(defaultGameDay(new Date(2026, 10, 22), 2015))).toBe(
      '2014-12-06',
    );
  });

  it('a recent season outside S11 and the latest one is ignored', () => {
    for (const recent of [2040, 1999, Number.NaN]) {
      expect(iso(defaultGameDay(new Date(2026, 10, 22), recent))).toBe(
        '2026-11-21',
      );
    }
  });

  it('the recent season equal to the latest one is the last Saturday, not the first', () => {
    expect(iso(defaultGameDay(new Date(2026, 10, 22), 2026))).toBe(
      '2026-11-21',
    );
  });
});

describe('a friendly game (S10.228)', () => {
  it('has no goal order to wait for', () => {
    const marks = wizardStepMarks({
      ...complete,
      noOrder: true,
      orderProblems: 4,
    });
    expect(marks[4]).toBe('ok');
    expect(openSteps(marks, false)).toEqual(Array(7).fill(true));
  });
});

describe('defaultFriendlyDay: where a new friendly game starts (S10.231)', () => {
  const iso = (d: Date) => d.toISOString().slice(0, 10);

  it.each([
    ['today', new Date(2026, 11, 30), 2027, '2026-12-30'],
    ['a Saturday: the day after', new Date(2026, 11, 26), null, '2026-12-27'],
    ['a past season: 31 December', new Date(2026, 11, 30), 2026, '2025-12-31'],
    ['31 December was a Saturday', new Date(2026, 11, 30), 2023, '2022-12-30'],
  ])('%s', (_, today, season, day) => {
    expect(iso(defaultFriendlyDay(today, season))).toBe(day);
  });
});
