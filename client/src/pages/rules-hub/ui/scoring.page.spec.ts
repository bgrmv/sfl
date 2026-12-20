import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  RATING_SYSTEM_KEY,
  RatingSystemStore,
  type RatingSystemName,
} from '@shared/store/rating-system.store';
import { beforeEach, describe, expect, it } from 'vitest';
import { KNOWN_ISSUES, ScoringPageComponent } from './scoring.page';

function render(system: RatingSystemName) {
  localStorage.setItem(RATING_SYSTEM_KEY, system);
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(ScoringPageComponent);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

const text = (el: Element | null) => el?.textContent?.trim() ?? '';
const cells = (el: HTMLElement, id: string) =>
  [...el.querySelectorAll(`[data-row="${id}"] td.res`)].map(text);
const totals = (el: HTMLElement) =>
  Object.fromEntries(
    [...el.querySelectorAll('[data-case]')].map(c => [
      c.getAttribute('data-case'),
      text(c.querySelector('[data-testid="case-total"]')),
    ]),
  );

describe('ScoringPageComponent (docs/specs/halves.md)', () => {
  beforeEach(() => localStorage.clear());

  it('every group has the same columns: action, W, D, L, points, ±, W−L, description', () => {
    const { el } = render('Positional');
    const groups = [
      ...el.querySelectorAll('[data-testid="rules"] [data-group]'),
    ];
    expect(groups.map(g => g.getAttribute('data-group'))).toEqual([
      'half',
      'positions',
      'states',
      'switched',
      'actions',
    ]);
    const HEAD = [
      'Действие',
      'Победа',
      'Ничья',
      'Поражение',
      'Очки',
      'Плюс-минус',
      'Баланс побед',
      'Описание',
    ];
    const head = (g: Element) =>
      [...g.querySelectorAll('table.rules > thead th')].map(th =>
        text(th.querySelector('.k-visually-hidden') ?? th),
      );
    const tiles = [
      ...groups[0].querySelectorAll('thead sfl-metric-tile [aria-hidden]'),
    ].map(text);
    expect(tiles).toEqual(['W', 'D', 'L', '±', 'W−L']);
    expect(text(el.querySelector('[data-testid="legend"]'))).toContain(
      'бывший LR',
    );
    expect(groups.map(head)).toEqual([HEAD, HEAD, HEAD, HEAD, HEAD]);
    expect(cells(el, 'pos-DEF')).toEqual(['+3', '+0,5', '−3']);
    expect(cells(el, 'goal-head')).toEqual(['+2', '+2', '+2']);
  });

  it('says what points are made of: bonus, goals, assists', () => {
    const formula = (system: RatingSystemName) =>
      text(render(system).el.querySelector('[data-testid="points-formula"]'));
    expect(formula('Positional')).toMatch(/бонус роли.*голы.*передачи/s);
    expect(formula('Ancient')).not.toContain('бонус роли');
    expect(formula('Ancient')).toMatch(/голы.*передачи/s);
  });

  it('the halves: a row per role, the states as a text over the result cells', () => {
    const { el } = render('Positional');
    const role = el.querySelector('[data-row="half-DEF"] th.action');
    expect(role?.classList).toContain('has-role');
    expect(text(role)).not.toContain('тайм');
    expect(cells(el, 'half-DEF')).toEqual(['+1,5', '+0,25', '−1,5']);
    expect(cells(el, 'half-FWD')).toEqual(['+0,5', '+0,25', '−0,5']);
    const span = el.querySelector('[data-row="change-position"] td.span');
    expect(span?.getAttribute('colspan')).toBe('3');
    expect(text(span)).toContain('по формуле');
    const formula = el.querySelector('[data-formula="change-position"]');
    expect(formula?.querySelector('td')?.getAttribute('colspan')).toBe('8');
    expect(text(formula?.querySelector('.formula') ?? null)).toMatch(
      /1-й тайм.*\+.*2-й тайм/s,
    );
    expect(
      [
        ...(formula?.querySelectorAll('[data-testid="formula-total"]') ?? []),
      ].map(text),
    ).toEqual(['+2', '+0,5', '−2']);
    const special = el.querySelector('[data-group="switched"]');
    expect(special?.classList).toContain('special');
    expect(text(special?.querySelector('.special-tag') ?? null)).toBe(
      'Особый случай',
    );
    expect(cells(el, 'injured-2')).toHaveLength(1);
    expect(cells(el, 'absent')).toEqual(['—', '—', '—']);
  });

  it('switches the system on the page, together with the header', () => {
    const { fixture, el } = render('Ancient');
    expect(el.querySelector('[data-row="pos-DEF"]')).toBeNull();
    expect(cells(el, 'any-position')).toEqual(['0', '0', '0']);

    const positional = [
      ...el.querySelectorAll('[data-testid="system-switch"] button'),
    ].find(b => text(b) === 'Positional') as HTMLButtonElement;
    positional.click();
    fixture.detectChanges();

    expect(TestBed.inject(RatingSystemStore).system()).toBe('Positional');
    expect(cells(el, 'pos-GK')).toEqual(['+4', '+0,5', '−4']);
  });

  it('gives every example of the spec its total, by category, in both systems', () => {
    const positional = render('Positional').el;
    expect(
      [...positional.querySelectorAll('[data-example-group]')].map(g =>
        g.getAttribute('data-example-group'),
      ),
    ).toEqual(['whole', 'position', 'injury', 'switched', 'actions', 'before']);
    expect(totals(positional)).toEqual({
      'H-01': '+4',
      'H-02': '−3',
      'H-03': '+1,5',
      'H-04': '+4',
      'H-05': '−3',
      'H-06': '+2',
      'H-07': '+1',
      'H-08': '+0,25',
      'H-09': '−1,5',
      'H-10': '+3,5',
      'H-11': '−0,75',
      'H-12': '+3',
      'H-13': '+4',
      'H-14': '+0,5',
      'H-15': '+1',
      absent: '0',
    });
    const ancient = render('Ancient').el;
    expect(totals(ancient)).toEqual({
      'H-01': '+1',
      'H-02': '0',
      'H-03': '+1',
      'H-04': '+2',
      'H-05': '0',
      'H-06': '0',
      'H-07': '+1',
      'H-08': '0',
      'H-09': '0',
      'H-10': '+1',
      'H-11': '0',
      'H-12': '+2',
      'H-13': '+1',
      'H-14': '0',
      'H-15': '+1',
      absent: '0',
    });
    const h10 = ancient.querySelector('[data-case="H-10"]');
    expect(text(h10?.querySelector('[data-testid="case-pm"]') ?? null)).toBe(
      '+1',
    );
    expect(text(h10?.querySelector('sfl-rule-mark') ?? null)).toContain(
      '????!!!!!',
    );
  });

  it('puts the known issues first and the examples last, no block «where numbers come from»', () => {
    const { el } = render('Positional');
    const cards = [...el.querySelectorAll('sfl-card')].map(
      c => c.getAttribute('data-testid') ?? '',
    );
    expect(cards).toEqual(['known-issues', 'rules', 'halves']);
    expect(el.textContent).not.toContain('Откуда берутся числа');
  });

  it('marks the rules the code does not follow yet', () => {
    const { el } = render('Positional');
    // A plate of its own above the table, not a row of it
    const note = el.querySelector(
      '[data-group="positions"] > sfl-rule-note.group-note',
    );
    expect(note?.getAttribute('role')).toBe('note');
    expect(note?.closest('table')).toBeNull();
    expect(text(note)).toContain('M-02');
    expect(text(note?.querySelector('sfl-rule-mark') ?? null)).toContain(
      'WARNING',
    );
  });

  it('groups the known issues by mark: questions, warnings, notes', () => {
    const { el } = render('Ancient');
    const groups = [...el.querySelectorAll('[data-issue-group]')];
    expect(groups.map(g => g.getAttribute('data-issue-group'))).toEqual([
      'question',
      'warning',
      'note',
    ]);
    const ids = (g: Element) =>
      [...g.querySelectorAll('[data-issue]')].map(r =>
        r.getAttribute('data-issue'),
      );
    expect(ids(groups[0])).toEqual(['M-04', 'M-08']);
    expect(ids(groups[1])).toEqual(['M-02', 'M-03', 'M-05']);
    expect(ids(groups[2])).toEqual(['M-01', 'M-06', 'M-07', 'M-09']);
    expect(groups.flatMap(ids).sort()).toEqual(
      KNOWN_ISSUES.map(i => i.id).sort(),
    );
    expect(text(groups[0].querySelector('h3 sfl-rule-mark'))).toContain(
      '????!!!!!',
    );
  });

  it('starts the section «Rules» with its tabs', () => {
    const { el } = render('Positional');
    const tabs = [...el.querySelectorAll('nav[aria-label="Rules"] a')];
    expect(tabs.map(text)).toEqual(['How points work', 'Codex', 'Symbols']);
  });

  it('is written in Russian', () => {
    const { el } = render('Ancient');
    expect(el.querySelector('[lang="ru"] h1')?.textContent).toContain(
      'Как начисляются очки',
    );
  });
});
