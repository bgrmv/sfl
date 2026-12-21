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
  const back: WizardAction = {
    id: 'back',
    icon: 'arrowLeft',
    label: 'Back',
    hint:
      i.step === 0
        ? 'This is the first step'
        : `Returns to the step ${i.step} · ${i.steps[i.step - 1]}`,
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
        : `Goes on to the step ${i.next + 1} · ${target}`,
    disabled: !i.nextOpen,
    tone: i.mark === 'error' ? 'danger' : i.mark === 'ok' ? 'ready' : 'primary',
    waits: i.nextOpen ? null : i.waitsFor,
  };
  return [back, ...own, next];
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
  /** The frame of the icon: green done, amber open; none for the note. */
  tone: 'ok' | 'open' | null;
}

export interface WizardMenusInput {
  step: number;
  todosOn: boolean;
  /** Open items of the to-do list. */
  open: number;
  note: string;
}

/**
 * The panels of the toolbar (S10.124): the to-do list on every step, the note of the staff on
 * the steps 2 to 6 (on the first step it is a field of the form). They open as menus over the
 * toolbar instead of floating windows.
 */
export function wizardMenus(i: WizardMenusInput): WizardMenu[] {
  const menus: WizardMenu[] = [];
  if (i.todosOn) {
    menus.push({
      id: 'todos',
      icon: 'checklist',
      label: i.open ? `To check · ${i.open} open` : 'To check · all done',
      hint: 'Questions and comments for who checks the game; open items stop the confirmation',
      badge: i.open || null,
      dot: false,
      tone: i.open ? 'open' : 'ok',
    });
  }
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
