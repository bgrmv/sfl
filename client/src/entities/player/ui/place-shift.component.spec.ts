import { TestBed } from '@angular/core/testing';
import type { PlaceShift } from '@sfl/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PlaceShiftComponent } from './place-shift.component';
import { showLanguage } from '@shared/i18n/language';
import { loadTexts } from '@shared/i18n/texts';

function render(shift: PlaceShift | undefined) {
  const fixture = TestBed.createComponent(PlaceShiftComponent);
  fixture.componentRef.setInput('shift', shift);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return {
    text: el.textContent?.trim(),
    label: el.querySelector('[role="img"]')?.getAttribute('aria-label'),
  };
}

describe('PlaceShiftComponent: an arrow and a number, never the colour alone (S10.57)', () => {
  it.each([
    [2, '▲2', 'Up 2'],
    [-1, '▼1', 'Down 1'],
    [0, '–', 'Same place'],
    ['new', 'NEW', 'New in the table'],
  ] as const)('%s reads %s', (shift, text, label) => {
    expect(render(shift)).toEqual({ text, label });
  });

  it('shows nothing when there is no game to compare with', () => {
    expect(render(undefined)).toEqual({ text: '', label: undefined });
  });
});

describe('PlaceShiftComponent in Latvian (S10.211)', () => {
  beforeEach(async () => {
    showLanguage('lv');
    await loadTexts('lv');
  });
  afterEach(() => showLanguage('en'));

  it('says the move in words of the page', () => {
    expect(render('new')).toEqual({
      text: 'JAUN.',
      label: 'Pirmo reizi tabulā',
    });
    expect(render(-1).label).toBe('Uz leju par 1');
  });
});
