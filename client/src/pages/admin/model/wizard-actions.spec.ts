import { describe, expect, it } from 'vitest';
import {
  wizardActions,
  wizardMenus,
  type WizardActionsInput,
  type WizardMenusInput,
} from './wizard-actions';

const STEPS = [
  'Game',
  'Captains',
  'Draft',
  'Statistics',
  'Goal order',
  'Review',
] as const;

const base: WizardActionsInput = {
  steps: STEPS,
  step: 0,
  next: 1,
  nextOpen: true,
  mark: 'none',
  waitsFor: null,
  locked: false,
  swapEnabled: true,
};
const ids = (i: Partial<WizardActionsInput>) =>
  wizardActions({ ...base, ...i }).map(a => a.id);

describe('wizardActions: the toolbar of the step', () => {
  it('Back, the actions of the step, then Next', () => {
    expect(ids({ step: 0 })).toEqual(['back', 'next']);
    expect(ids({ step: 1, next: 2 })).toEqual([
      'back',
      'swap-captains',
      'swap-colours',
      'next',
    ]);
    expect(ids({ step: 2, next: 3 })).toEqual(['back', 'swap-squads', 'next']);
    expect(ids({ step: 3, next: 4 })).toEqual(['back', 'next']);
    expect(ids({ step: 4, next: 5 })).toEqual(['back', 'next']);
  });

  it('the review has no Next', () => {
    expect(ids({ step: 5, next: 5 })).toEqual(['back']);
  });

  it('a game without a swap has no Swap squads, and Swap captains is off', () => {
    expect(ids({ step: 2, next: 3, swapEnabled: false })).toEqual([
      'back',
      'next',
    ]);
    const caps = wizardActions({
      ...base,
      step: 1,
      next: 2,
      swapEnabled: false,
    });
    expect(caps.find(a => a.id === 'swap-captains')?.disabled).toBe(true);
    expect(caps.find(a => a.id === 'swap-colours')?.disabled).toBe(false);
  });

  it('Back is off on the first step', () => {
    const [back] = wizardActions(base);
    expect(back.disabled).toBe(true);
    expect(wizardActions({ ...base, step: 3, next: 4 })[0].disabled).toBe(
      false,
    );
  });

  it('Next names the step it opens and says what it waits for', () => {
    const next = wizardActions({ ...base, step: 2, next: 3 }).at(-1)!;
    expect(next.label).toBe('Next: Statistics');
    expect(next.disabled).toBe(false);

    const closed = wizardActions({
      ...base,
      step: 1,
      next: 2,
      nextOpen: false,
      waitsFor: 'Finish the step 2 · Captains first',
    }).at(-1)!;
    expect(closed.disabled).toBe(true);
    expect(closed.waits).toBe('Finish the step 2 · Captains first');
  });

  it('Next carries the mark of the step: danger with a warning, or ready', () => {
    const error = wizardActions({ ...base, mark: 'error' }).at(-1)!;
    expect(error.tone).toBe('danger');
    expect(error.icon).toBe('warn');
    const ok = wizardActions({ ...base, mark: 'ok' }).at(-1)!;
    expect(ok.tone).toBe('ready');
    expect(wizardActions(base).at(-1)!.tone).toBe('primary');
  });

  it('a locked game cannot be changed, but can be walked through', () => {
    const acts = wizardActions({ ...base, step: 1, next: 2, locked: true });
    expect(acts.find(a => a.id === 'swap-colours')?.disabled).toBe(true);
    expect(acts.find(a => a.id === 'swap-captains')?.disabled).toBe(true);
    expect(acts.find(a => a.id === 'back')?.disabled).toBe(false);
    expect(acts.find(a => a.id === 'next')?.disabled).toBe(false);
  });

  it('every action explains itself', () => {
    for (const step of [0, 1, 2, 3, 4, 5])
      for (const a of wizardActions({ ...base, step, next: step + 1 })) {
        expect(a.label).not.toBe('');
        expect(a.hint.length).toBeGreaterThan(10);
      }
  });
});

describe('wizardMenus: the panels of the toolbar (S10.124)', () => {
  const menus = (i: Partial<WizardMenusInput>) =>
    wizardMenus({ step: 0, todosOn: true, open: 0, note: '', ...i });

  it('To check on every step, the note on the steps 2 to 6 (the story included, S10.128)', () => {
    expect(menus({ step: 0 }).map(m => m.id)).toEqual(['todos']);
    for (const step of [1, 2, 3, 4, 5])
      expect(menus({ step }).map(m => m.id)).toEqual(['todos', 'note']);
    expect(menus({ step: 6 }).map(m => m.id)).toEqual(['todos']);
    expect(menus({ step: 2, todosOn: false }).map(m => m.id)).toEqual(['note']);
  });

  it('To check counts the open items and says so', () => {
    const [none] = menus({});
    expect(none).toMatchObject({ badge: null, tone: 'ok' });
    expect(none.label).toBe('To check · all done');
    const [two] = menus({ open: 2 });
    expect(two).toMatchObject({ badge: 2, tone: 'open' });
    expect(two.label).toBe('To check · 2 open');
  });

  it('the note has a dot when it holds text', () => {
    const note = (text: string) => menus({ step: 2, note: text })[1];
    expect(note('').dot).toBe(false);
    expect(note('A cold day.').dot).toBe(true);
    expect(note('').hint.length).toBeGreaterThan(10);
  });
});
