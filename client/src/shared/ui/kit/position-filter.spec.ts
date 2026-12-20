import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PositionFilterComponent } from './position-filter';

const COUNTS = { All: 9, GK: 1, DEF: 4, DS: 2, DD: 1, MID: 3, MH: 3, None: 1 };

function render(value: string, counts: Record<string, number> = COUNTS) {
  const fixture = TestBed.createComponent(PositionFilterComponent);
  fixture.componentRef.setInput('value', value);
  fixture.componentRef.setInput('counts', counts);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const emitted: string[] = [];
  fixture.componentInstance.changed.subscribe(v => emitted.push(v));
  const roles = () => [
    ...el.querySelectorAll<HTMLButtonElement>('.roles button'),
  ];
  const dirs = () => [
    ...el.querySelectorAll<HTMLButtonElement>('.dirs button'),
  ];
  const checked = (list: HTMLButtonElement[]) =>
    list
      .filter(b => b.getAttribute('aria-checked') === 'true')
      .map(b => b.dataset['key']);
  return { fixture, el, emitted, roles, dirs, checked };
}

describe('sfl-position-filter (S10.113)', () => {
  it('always shows the roles with the number of players of each', () => {
    const f = render('All');
    expect(f.roles().map(b => b.dataset['key'])).toEqual([
      'All',
      'GK',
      'DEF',
      'MID',
      'FWD',
      'None',
    ]);
    expect(
      f.roles().map(b => b.querySelector('.n')!.textContent!.trim()),
    ).toEqual(['9', '1', '4', '3', '0', '1']);
    expect(f.checked(f.roles())).toEqual(['All']);
  });

  it('keeps the row of the sides in place: a hint instead of buttons when the role has no sides', () => {
    for (const value of ['All', 'GK', 'None']) {
      const f = render(value);
      expect(f.el.querySelector('.dirs')).not.toBeNull();
      expect(f.dirs()).toEqual([]);
      expect(f.el.querySelector('.dirs')!.textContent).toContain('sea');
    }
  });

  it('shows the sides of the chosen role as tiles of the codes, from the sea to the dune', () => {
    const def = render('DEF');
    expect(def.dirs().map(b => b.dataset['key'])).toEqual([
      'DEF',
      'DS',
      'DC',
      'DD',
    ]);
    expect(
      def
        .dirs()
        .map(
          b =>
            b.querySelector('sfl-position-tile')?.getAttribute('data-code') ??
            null,
        ),
    ).toEqual([null, 'DS', 'DC', 'DD']);
    expect(def.checked(def.dirs())).toEqual(['DEF']);
    expect(
      render('MID')
        .dirs()
        .map(b => b.dataset['key']),
    ).toEqual(['MID', 'MS', 'MH', 'MC', 'MA', 'MD']);
  });

  it('marks the role of a chosen code and the code itself', () => {
    const f = render('DD');
    expect(f.checked(f.roles())).toEqual(['DEF']);
    expect(f.checked(f.dirs())).toEqual(['DD']);
  });

  it('turns off an option nobody matches, unless it is the chosen one', () => {
    const f = render('DEF');
    expect(f.roles().find(b => b.dataset['key'] === 'FWD')!.disabled).toBe(
      true,
    );
    expect(f.dirs().find(b => b.dataset['key'] === 'DC')!.disabled).toBe(true);
    expect(f.dirs().find(b => b.dataset['key'] === 'DS')!.disabled).toBe(false);
    const chosen = render('FD', { All: 0 });
    expect(chosen.dirs().find(b => b.dataset['key'] === 'FD')!.disabled).toBe(
      false,
    );
  });

  it('emits the role, the code, and steps back when the chosen one is pressed again', () => {
    const f = render('DEF');
    f.dirs()
      .find(b => b.dataset['key'] === 'DS')!
      .click();
    f.roles()
      .find(b => b.dataset['key'] === 'MID')!
      .click();
    f.roles()
      .find(b => b.dataset['key'] === 'DEF')!
      .click();
    const d = render('DS');
    d.dirs()
      .find(b => b.dataset['key'] === 'DS')!
      .click();
    d.dirs()
      .find(b => b.dataset['key'] === 'DEF')!
      .click();
    expect(f.emitted).toEqual(['DS', 'MID', 'All']);
    expect(d.emitted).toEqual(['DEF', 'DEF']);
  });

  it('names every option in words for a screen reader', () => {
    const f = render('DEF');
    expect(
      f
        .dirs()
        .find(b => b.dataset['key'] === 'DS')!
        .getAttribute('aria-label'),
    ).toBe('DS, Sea defender, 2 players');
    expect(
      f
        .roles()
        .find(b => b.dataset['key'] === 'GK')!
        .getAttribute('aria-label'),
    ).toBe('GK, Goalkeeper, 1 player');
    expect(f.el.querySelector('.roles')!.getAttribute('role')).toBe(
      'radiogroup',
    );
    expect(f.el.querySelector('.dirs')!.getAttribute('role')).toBe(
      'radiogroup',
    );
  });
});
