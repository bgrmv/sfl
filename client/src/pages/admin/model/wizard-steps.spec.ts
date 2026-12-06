import { describe, expect, it } from 'vitest';
import {
  defaultGameDay,
  gameLinkProblem,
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
  hasMvp: true,
  hasScoring: true,
  goals: 4,
  orderProblems: 0,
};

describe('gameLinkProblem: the link of a game leads to sport.kornatovsky.lv over https', () => {
  it.each([[''], ['  '], ['https://sport.kornatovsky.lv/2026/11/21/game-50/']])(
    '%j is fine',
    link => {
      expect(gameLinkProblem(link)).toBeNull();
    },
  );

  it.each([
    ['http://sport.kornatovsky.lv/x', 'https://'],
    ['sport.kornatovsky.lv/x', 'https://'],
    ['https://example.com/photos', 'sport.kornatovsky.lv'],
    ['https://sport.kornatovsky.lv.evil.com/x', 'sport.kornatovsky.lv'],
    ['https://', 'link'],
  ])('%j is refused, the message names %j', (link, word) => {
    expect(gameLinkProblem(link)).toContain(word);
  });
});

describe('wizardStepMarks: a mark per step, ok, error or none', () => {
  it('a complete game is ok on every step', () => {
    expect(wizardStepMarks(complete)).toEqual([
      'ok',
      'ok',
      'ok',
      'ok',
      'ok',
      'ok',
    ]);
  });

  it('a new game has no marks at all', () => {
    expect(
      wizardStepMarks({
        ...complete,
        dated: false,
        captains: [0, 0],
        squads: [0, 0],
        hasMvp: false,
        goals: 0,
      }),
    ).toEqual(['none', 'none', 'none', 'none', 'none', 'none']);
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

  it('a player without a position or no MVP yet is not filled, not an error', () => {
    expect(wizardStepMarks({ ...complete, withoutPosition: 1 })[3]).toBe(
      'none',
    );
    expect(wizardStepMarks({ ...complete, withoutPosition: 1 })[5]).toBe(
      'none',
    );
    expect(wizardStepMarks({ ...complete, hasMvp: false })[3]).toBe('none');
  });

  it('a game that ended 0:0 needs no MVP and no goal order', () => {
    const nil = { ...complete, hasMvp: false, hasScoring: false, goals: 0 };
    expect(wizardStepMarks(nil)).toEqual(['ok', 'ok', 'ok', 'ok', 'ok', 'ok']);
    // nobody has a position yet: the statistics are not done, so the order is not either
    expect(wizardStepMarks({ ...nil, withoutPosition: 1 })[4]).toBe('none');
  });

  it('a problem of the goal order is an error; no goals yet is no mark', () => {
    expect(wizardStepMarks({ ...complete, orderProblems: 2 })[4]).toBe('error');
    expect(wizardStepMarks({ ...complete, goals: 0 })[4]).toBe('none'); // goals entered, order not placed
  });

  it('the review is an error while any step has one, no mark while a step is not done', () => {
    expect(wizardStepMarks({ ...complete, orderProblems: 1 })[5]).toBe('error');
    expect(wizardStepMarks({ ...complete, hasMvp: false })[5]).toBe('none');
  });

  it('a skipped week needs only the date: the squads steps carry no marks', () => {
    expect(
      wizardStepMarks({
        ...complete,
        skipped: true,
        captains: [0, 0],
        squads: [0, 0],
        hasMvp: false,
        goals: 0,
      }),
    ).toEqual(['ok', 'none', 'none', 'none', 'none', 'ok']);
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
    ]);
  });

  it('a new game opens only the game step; a date opens the captains', () => {
    const empty = {
      dated: false,
      captains: [0, 0],
      squads: [0, 0],
      hasMvp: false,
      goals: 0,
    };
    expect(openSteps(marks(empty), false)).toEqual([
      true,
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
    ]);
  });

  it('the captains open the draft, the squads the statistics, the statistics the order and the review', () => {
    expect(
      openSteps(marks({ squads: [1, 1], hasMvp: false, goals: 0 }), false),
    ).toEqual([true, true, true, false, false, false]);
    expect(openSteps(marks({ hasMvp: false, goals: 0 }), false)).toEqual([
      true,
      true,
      true,
      true,
      false,
      false,
    ]);
    // A game without goals has no order: the review opens all the same
    expect(openSteps(marks({ goals: 0 }), false)).toEqual([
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
    ]);
  });

  it('a skipped week closes the steps 2 to 5; the review opens with the date', () => {
    const skipped = marks({ skipped: true, squads: [0, 0] });
    expect(openSteps(skipped, true)).toEqual([
      true,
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
