import { toCheckText, type ToCheck } from './to-check';
import type { StepMark } from './wizard-steps';

export type WizardActionId =
  'back' | 'swap-captains' | 'swap-colours' | 'swap-squads' | 'next';

export interface WizardAction {
  id: WizardActionId;
  icon: string;
  /** The name of the button, also the title of its hint. */
  label: string;
  /** What the action does, said in the hint. */
  hint: string;
  disabled: boolean;
  tone: 'ghost' | 'primary' | 'danger' | 'ready';
  /** Why Next is closed, said in its hint. */
  waits?: string | null;
}

export interface WizardActionsInput {
  steps: readonly string[];
  step: number;
  next: number;
  /** The step before this one, and the number a step is shown with: a friendly game skips one (S10.228). */
  previous?: number;
  numberOf?: (step: number) => number;
  nextOpen: boolean;
  mark: StepMark;
  waitsFor: string | null;
  /** Somebody else holds the lease: the game can be read, not changed. */
  locked: boolean;
  /** The game has two teams whose sides can change. */
  swapEnabled: boolean;
}

/**
 * The toolbar of the step (S10.123): Back, the actions of the step, Next. The big buttons
 * that stood in the steps became icons, so the step keeps its room on a small screen.
 */
export function wizardActions(i: WizardActionsInput): WizardAction[] {
  const previous = i.previous ?? i.step - 1;
  const numberOf = i.numberOf ?? ((step: number) => step + 1);
  const back: WizardAction = {
    id: 'back',
    icon: 'arrowLeft',
    label: 'Back',
    hint:
      i.step === 0
        ? 'This is the first step'
        : `Returns to the step ${numberOf(previous)} · ${i.steps[previous]}`,
    disabled: i.step === 0,
    tone: 'ghost',
  };
  const own: WizardAction[] = [];
  if (i.step === 1) {
    own.push(
      {
        id: 'swap-captains',
        icon: 'swap-captains',
        label: 'Swap captains',
        hint: i.swapEnabled
          ? 'The captains change teams; the colours stay where they are'
          : 'Needs two teams in the game',
        disabled: i.locked || !i.swapEnabled,
        tone: 'ghost',
      },
      {
        id: 'swap-colours',
        icon: 'swap-colours',
        label: 'Swap colours',
        hint: 'Yellow and red change places; the captains, the players and the goals stay',
        disabled: i.locked,
        tone: 'ghost',
      },
    );
  }
  if (i.step === 2 && i.swapEnabled) {
    own.push({
      id: 'swap-squads',
      icon: 'swap-sides',
      label: 'Swap squads',
      hint: 'The players change sides, the colours stay; the goals follow the players',
      disabled: i.locked,
      tone: 'ghost',
    });
  }
  if (i.step >= i.steps.length - 1) return [back, ...own];

  const target = i.steps[i.next];
  const next: WizardAction = {
    id: 'next',
    icon: i.mark === 'error' ? 'warn' : 'arrowRight',
    label: `Next: ${target}`,
    hint:
      i.mark === 'error'
        ? `This step has a problem; you can still go on to ${target}`
        : `Goes on to the step ${numberOf(i.next)} · ${target}`,
    disabled: !i.nextOpen,
    tone: i.mark === 'error' ? 'danger' : i.mark === 'ok' ? 'ready' : 'primary',
    waits: i.nextOpen ? null : i.waitsFor,
  };
  return [back, ...own, next];
}

/** A check before publishing: done, still empty, or a broken rule. */
export type CheckState = 'ok' | 'pending' | 'error';

export interface WizardCheck {
  id: string;
  text: string;
  hint: string;
  state: CheckState;
  /** An optional item is listed, never waited for (the MVP before S26/27, the story). */
  optional: boolean;
  /** The step that fixes it. */
  step: number | null;
}

export interface ChecksStatus {
  state: CheckState;
  /** Broken rules among the required checks. */
  errors: number;
  /** Required checks still empty. */
  pending: number;
}

/**
 * The checks as one state for the toolbar (S10.146): a broken rule first, then what is still
 * empty, else done. The optional items do not count.
 */
export function checksStatus(
  checks: readonly Pick<WizardCheck, 'state' | 'optional'>[],
): ChecksStatus {
  const required = checks.filter(c => !c.optional);
  const errors = required.filter(c => c.state === 'error').length;
  const pending = required.filter(c => c.state === 'pending').length;
  return {
    state: errors ? 'error' : pending ? 'pending' : 'ok',
    errors,
    pending,
  };
}

export type WizardMenuId = 'todos' | 'note';

export interface WizardMenu {
  id: WizardMenuId;
  icon: string;
  /** The name of the button and the title of its panel. */
  label: string;
  hint: string;
  /** The open items on the icon; null shows none. */
  badge: number | null;
  /** There is text inside (the note). */
  dot: boolean;
  /** The frame of the icon: green done, amber open, red a problem; none for the note. */
  tone: 'ok' | 'open' | 'error' | null;
}

export interface WizardMenusInput {
  step: number;
  /** What is left in the three sections of "To check". */
  left: ToCheck;
  /** Required items that break a rule, not only empty. */
  broken: number;
  note: string;
}

/**
 * The panels of the toolbar (S10.124): "To check" on every step, one menu for what the game needs
 * and for the questions and the comments (S10.157); the note of the staff on the steps 2 to 6 (on
 * the first step it is a field of the form). They open as menus over the toolbar instead of
 * floating windows.
 */
export function wizardMenus(i: WizardMenusInput): WizardMenu[] {
  const { total } = i.left;
  const menus: WizardMenu[] = [
    {
      id: 'todos',
      icon: 'checklist',
      label: total ? `To check · ${total} open` : 'To check · all done',
      hint: total
        ? `${toCheckText(i.left)}: the game is confirmed once all of it is closed`
        : 'What the game needs, the questions and the comments; open items stop the confirmation',
      badge: total || null,
      dot: false,
      tone: i.broken ? 'error' : total ? 'open' : 'ok',
    },
  ];
  if (i.step >= 1 && i.step <= 5) {
    menus.push({
      id: 'note',
      icon: 'notepad',
      label: 'Note',
      hint: 'The game as written down on the pitch, at hand while you fill the steps; only the staff sees it',
      badge: null,
      dot: !!i.note.trim(),
      tone: null,
    });
  }
  return menus;
}

export type SaveState =
  'readonly' | 'saving' | 'saved' | 'pending' | 'failed' | 'invalid' | 'new';

export interface SaveStatusInput {
  /** The game exists on the server. */
  created: boolean;
  /** Read only: somebody else holds the lease, the season is closed, or the person only checks. */
  busy: boolean;
  published: boolean;
  /** The person checks games but does not edit them (S10.157). */
  viewer?: boolean;
  /** The season is closed (S10.140): its games stay as they are. */
  closed?: boolean;
  saving: boolean;
  /** The game differs from what the server sent last. */
  changed: boolean;
  /** The server would accept the game as it is. */
  valid: boolean;
  /** The last save was refused or did not reach the server. */
  failed: boolean;
  /** The first problem that keeps the game from being saved. */
  problem: string | null;
  /** The step where that problem is fixed, when it can be opened. */
  problemStep: number | null;
  /** The goal order was changed and is not complete, so the server does not have it (S10.213). */
  orderWaits?: boolean;
}

export interface SaveStatus {
  state: SaveState;
  icon: string;
  label: string;
  hint: string;
  /** What a press does: save now, open the step with the problem, nothing. */
  action: 'save' | 'fix' | null;
}

/**
 * The state of the saving on the toolbar (S10.144): an icon for each state, the check only
 * once the server answered. The autosave stays (S10.142); a press saves without its pause.
 */
export function saveStatus(i: SaveStatusInput): SaveStatus {
  if (i.busy) {
    return {
      state: 'readonly',
      icon: 'eye',
      label: 'Read only',
      hint: i.closed
        ? 'The season is closed: open it again to change the game'
        : i.viewer
          ? 'You check this game: you can look, ask and confirm, not change it'
          : 'Another admin is editing the game: you can look, not change it',
      action: null,
    };
  }
  if (i.saving) {
    return {
      state: 'saving',
      icon: 'sync',
      label: 'Saving…',
      hint: 'The changes are on their way to the server',
      action: null,
    };
  }
  const fix = i.problemStep === null ? null : 'fix';
  if (!i.created) {
    return i.changed && i.valid
      ? {
          state: 'pending',
          icon: 'save',
          label: 'Create now',
          hint: 'The game is not created yet: press to create it and stay on this step',
          action: 'save',
        }
      : {
          state: 'new',
          icon: 'plus',
          label: 'Not created yet',
          hint:
            i.problem ??
            'Pick the Saturday: the game is created on the next step',
          action: i.valid ? null : fix,
        };
  }
  if (!i.changed && i.orderWaits) {
    return {
      state: 'invalid',
      icon: 'warn',
      label: 'Order not saved',
      hint: 'The goal order is saved once every goal and assist is placed; the rest is saved',
      action: fix,
    };
  }
  if (!i.changed) {
    return {
      state: 'saved',
      icon: 'check',
      label: 'Saved',
      hint: i.published
        ? 'The game is published; the server has every change of what is open'
        : 'The server has every change',
      action: null,
    };
  }
  if (!i.valid) {
    return {
      state: 'invalid',
      icon: 'warn',
      label: 'Cannot save yet',
      hint: `Fix it to save the changes: ${i.problem ?? 'the game has a problem'}`,
      action: fix,
    };
  }
  if (i.failed) {
    return {
      state: 'failed',
      icon: 'cloud-off',
      label: 'Save again',
      hint: 'The last save failed: press to try again',
      action: 'save',
    };
  }
  return {
    state: 'pending',
    icon: 'save',
    label: 'Save now',
    hint: 'Changes not saved yet: they are saved on their own in a few seconds, or press to save now',
    action: 'save',
  };
}
