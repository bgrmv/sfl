import { describe, expect, it } from 'vitest';
import {
  checksStatus,
  saveStatus,
  wizardActions,
  wizardMenus,
  type CheckState,
  type ChecksStatus,
  type WizardCheck,
  type SaveStatusInput,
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
    wizardMenus({
      step: 0,
      todosOn: true,
      open: 0,
      note: '',
      checks: null,
      ...i,
    });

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

describe('checksStatus: the checks before publishing as one state (S10.146)', () => {
  const check = (
    state: CheckState,
    optional = false,
  ): Pick<WizardCheck, 'state' | 'optional'> => ({ state, optional });

  it('every required check done: ok, nothing to count', () => {
    expect(checksStatus([check('ok'), check('ok')])).toEqual({
      state: 'ok',
      errors: 0,
      pending: 0,
    });
  });

  it('something required still empty: pending, counted', () => {
    expect(
      checksStatus([check('ok'), check('pending'), check('pending')]),
    ).toEqual({ state: 'pending', errors: 0, pending: 2 });
  });

  it('a broken rule wins over what is still empty', () => {
    expect(checksStatus([check('pending'), check('error')])).toEqual({
      state: 'error',
      errors: 1,
      pending: 1,
    });
  });

  it('an optional item never changes the state', () => {
    expect(checksStatus([check('ok'), check('pending', true)]).state).toBe(
      'ok',
    );
  });
});

describe('wizardMenus: the checks menu (S10.146)', () => {
  const menus = (checks: ChecksStatus | null) =>
    wizardMenus({ step: 0, todosOn: true, open: 0, note: '', checks });

  it('stands first, on every step, once the checks are known', () => {
    expect(
      menus({ state: 'ok', errors: 0, pending: 0 }).map(m => m.id),
    ).toEqual(['checks', 'todos']);
    expect(menus(null).map(m => m.id)).toEqual(['todos']);
  });

  it('its icon, tone and badge follow the state', () => {
    const [ok] = menus({ state: 'ok', errors: 0, pending: 0 });
    expect(ok).toMatchObject({ icon: 'check-circle', tone: 'ok', badge: null });
    const [wait] = menus({ state: 'pending', errors: 0, pending: 2 });
    expect(wait).toMatchObject({ icon: 'hourglass', tone: 'open', badge: 2 });
    expect(wait.label).toBe('Checks · 2 to fill');
    const [bad] = menus({ state: 'error', errors: 1, pending: 3 });
    expect(bad).toMatchObject({ icon: 'warn', tone: 'error', badge: 1 });
    expect(bad.label).toBe('Checks · 1 problem');
  });
});

describe('saveStatus: the state of the saving on the toolbar (S10.144)', () => {
  const saved: SaveStatusInput = {
    created: true,
    busy: false,
    published: false,
    saving: false,
    changed: false,
    valid: true,
    failed: false,
    problem: null,
    problemStep: null,
  };
  const of = (i: Partial<SaveStatusInput>) => saveStatus({ ...saved, ...i });

  it('a game somebody else is editing is read only: an eye, nothing to press', () => {
    const s = of({ busy: true, changed: true });
    expect([s.state, s.icon, s.action]).toEqual(['readonly', 'eye', null]);
  });

  it('a published game is read only until its publication is revoked (S10.97)', () => {
    const s = of({ busy: true, published: true });
    expect(s.state).toBe('readonly');
    expect(s.hint).toContain('Revoke the publication');
  });

  it('a request on its way: saving, nothing to press', () => {
    const s = of({ saving: true, changed: true });
    expect([s.state, s.icon, s.action]).toEqual(['saving', 'sync', null]);
  });

  it('the server has every change: a check', () => {
    const s = of({});
    expect([s.state, s.icon, s.action]).toEqual(['saved', 'check', null]);
  });

  it('changes not saved yet: the icon asks to be pressed and saves at once', () => {
    const s = of({ changed: true });
    expect([s.state, s.icon, s.action]).toEqual(['pending', 'save', 'save']);
    expect(s.hint).toContain('in a few seconds');
  });

  it('the last save failed: press to try again', () => {
    const s = of({ changed: true, failed: true });
    expect([s.state, s.icon, s.action]).toEqual([
      'failed',
      'cloud-off',
      'save',
    ]);
  });

  it('changes the server would refuse: says why and opens the step with the problem', () => {
    const s = of({
      changed: true,
      valid: false,
      problem: 'Two MVPs',
      problemStep: 3,
    });
    expect([s.state, s.icon, s.action]).toEqual(['invalid', 'warn', 'fix']);
    expect(s.hint).toContain('Two MVPs');
    expect(of({ changed: true, valid: false }).action).toBeNull();
  });

  it('a new game: created by a press once it can be, else told how', () => {
    expect(of({ created: false, changed: true }).state).toBe('pending');
    expect(of({ created: false, changed: true }).label).toBe('Create now');
    const fresh = of({ created: false, changed: false });
    expect([fresh.state, fresh.action]).toEqual(['new', null]);
    expect(of({ created: false, changed: true, valid: false }).state).toBe(
      'new',
    );
  });
});
