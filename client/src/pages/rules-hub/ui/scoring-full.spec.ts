import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  RATING_SYSTEM_KEY,
  RatingSystemStore,
  type RatingSystemName,
} from '@shared/store/rating-system.store';
import { playerPointsBreakdown } from '@sfl/domain';
import { EXAMPLES, gameOf } from '@sfl/domain/halves-examples';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  KNOWN_ISSUES,
  OUTCOME_CASES,
  ScoringFullComponent,
} from './scoring-full';

function render(system: RatingSystemName) {
  localStorage.setItem(RATING_SYSTEM_KEY, system);
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(ScoringFullComponent);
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

describe('ScoringFullComponent (docs/specs/halves.md)', () => {
  beforeEach(() => localStorage.clear());

  it('every group has the same columns: action, W, D, L, points, ±, balance, description', () => {
    const { el } = render('Positional');
    const groups = [
      ...el.querySelectorAll('[data-testid="rules"] [data-group]'),
    ];
    expect(groups.map(g => g.getAttribute('data-group'))).toEqual([
      'new',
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
      'Баланс',
      'Описание',
    ];
    const head = (g: Element) =>
      [...g.querySelectorAll('table.rules > thead th')].map(th =>
        text(th.querySelector('.k-visually-hidden') ?? th),
      );
    const tiles = [
      ...groups[0].querySelectorAll('thead sfl-metric-tile [aria-hidden]'),
    ].map(text);
    expect(tiles).toEqual(['W', 'D', 'L', '±', 'Баланс']);
    expect(text(el.querySelector('[data-testid="legend"]'))).toContain(
      'бывший LR',
    );
    expect(groups.map(head)).toEqual(groups.map(() => HEAD));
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
      'H-08': '+1,5',
      'H-09': '+0,25',
      'H-10': '+3,5',
      'H-11': '−0,75',
      'H-12': '+3',
      // No positional system before S26/27 (S10.127): H-13…H-15 are ancient only
      'H-16': '−2,5',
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
      'H-16': '0',
      'H-15': '+1',
      'H-12': '+3',
      'H-13': '+1',
      'H-14': '0',
      absent: '0',
    });
    // A transfer by his halves in ANCIENT too (owner 2026-12-21): no question any more
    const h10 = ancient.querySelector('[data-case="H-10"]');
    expect(text(h10?.querySelector('[data-testid="case-pm"]') ?? null)).toBe(
      '+3',
    );
    expect(h10?.querySelector('sfl-rule-mark')).toBeNull();
    const h16 = ancient.querySelector('[data-case="H-16"]');
    expect(text(h16?.querySelector('[data-testid="case-pm"]') ?? null)).toBe(
      '−2',
    );
  });

  it('the forecast is explained with its formula and an example counted by the domain (S10.147)', () => {
    const { el } = render('Ancient');
    const card = el.querySelector('[data-testid="forecast"]')!;
    expect(card.textContent).toContain('Сила игрока');
    expect(card.textContent).toContain('D =');
    const expected = [
      ...card.querySelectorAll('[data-testid="forecast-expected"]'),
    ].map(e => parseInt(e.textContent!, 10));
    expect(expected[0] + expected[1]).toBe(100);
    // The rule of the owner, 2027-01-01 (S10.236)
    expect(card.querySelector('[data-testid="upset"]')!.textContent).toMatch(
      /37% или меньше[^]*25 процентных/,
    );
  });

  it('says where the strength is seen: STATS, the season and the career (S10.152)', () => {
    const { el } = render('Ancient');
    const note = el.querySelector('[data-testid="strength-in-stats"]')!;
    expect(note.querySelector('a')?.getAttribute('href')).toBe('/stats');
    expect(
      [...note.querySelectorAll('sfl-icon')].map(i => i.getAttribute('name')),
    ).toEqual(['season', 'career']);
  });

  it('puts the known issues first, the examples and the forecast last, no block «where numbers come from»', () => {
    const { el } = render('Positional');
    const cards = [...el.querySelectorAll('sfl-card')].map(
      c => c.getAttribute('data-testid') ?? '',
    );
    expect(cards).toEqual([
      'qp-02',
      'known-issues',
      'rules',
      'halves',
      'forecast',
    ]);
    expect(el.textContent).not.toContain('Откуда берутся числа');
  });

  it('the draw of the new system has no mark: the code follows it (M-02, S10.107)', () => {
    const { el } = render('Positional');
    expect(
      el.querySelector('[data-group="positions"] > sfl-rule-note'),
    ).toBeNull();
    expect(
      el.querySelector('[data-group="positions"] > p.group-note')?.textContent,
    ).toContain('Ничья');
  });

  it('groups the known issues by mark, no empty group: nothing waits for the owner (QP-02 decided)', () => {
    const { el } = render('Ancient');
    const groups = [...el.querySelectorAll('[data-issue-group]')];
    expect(groups.map(g => g.getAttribute('data-issue-group'))).toEqual([
      'warning',
      'note',
    ]);
    const ids = (g: Element) =>
      [...g.querySelectorAll('[data-issue]')].map(r =>
        r.getAttribute('data-issue'),
      );
    expect(ids(groups[0])).toEqual(['M-03']);
    expect(ids(groups[1])).toEqual([
      'M-01',
      'M-02',
      'M-04',
      'M-05',
      'M-06',
      'M-07',
      'M-08',
      'M-09',
      'M-10',
      'M-11',
    ]);
    expect(groups.flatMap(ids).sort()).toEqual(
      KNOWN_ISSUES.map(i => i.id).sort(),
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

  it('each question to the owner names its rating system (owner 2026-12-21)', () => {
    const { el } = render('Ancient');
    for (const issue of KNOWN_ISSUES) {
      const row = el.querySelector(`[data-issue="${issue.id}"]`);
      expect(text(row?.querySelector('[data-issue-system]') ?? null)).not.toBe(
        '',
      );
      if (issue.mark === 'question') {
        const questions = [
          ...(row?.querySelectorAll('[data-issue-questions] li') ?? []),
        ].map(li => text(li));
        expect(questions.length).toBeGreaterThan(0);
        expect(questions.every(q => q.startsWith('????!!!!!'))).toBe(true);
        expect(questions.every(q => /ANCIENT|POSITIONAL/.test(q))).toBe(true);
      }
    }
  });

  it('puts the decision QP-02 first: the outcome of a game by case, per system (owner 2026-12-21)', () => {
    const { el } = render('Ancient');
    const card = el.querySelector('[data-testid="qp-02"]')!;
    expect(card.getAttribute('state')).toBeNull();
    expect(text(card.querySelector('sfl-rule-note'))).not.toContain(
      '????!!!!!',
    );
    const head = [...card.querySelectorAll('[data-qp-matrix] thead th')].map(
      text,
    );
    expect(head).toEqual(['Случай', 'Пример', 'ANCIENT', 'POSITIONAL']);
    const row = (id: string) =>
      [...card.querySelectorAll(`[data-qp-case="${id}"] td`)].map(text);
    expect(row('К-2')).toEqual(['H-07', 'L', 'Травма']);
    expect(row('К-4')).toEqual(['H-08', 'D', 'W']);
    // The same cases are checked against the domain: halves-examples.test.ts, «QP-02 H-xx»
  });

  it('names the outcome the domain gives to the example of each case (S10.70)', () => {
    const LETTER = { I: 'Травма', '?': 'не публикуется' } as Record<
      string,
      string
    >;
    for (const c of OUTCOME_CASES.filter(o => EXAMPLES[o.example])) {
      const { ancient, positional } = playerPointsBreakdown(
        gameOf(EXAMPLES[c.example]),
        'p',
      );
      expect(
        [ancient, positional].map(s => LETTER[s.outcome] ?? s.outcome),
        c.id,
      ).toEqual([c.ancient, c.positional]);
    }
  });

  it('lists the decisions of the owner by system, the question of the transfer closed', () => {
    const { el } = render('Ancient');
    const ids = [...el.querySelectorAll('[data-decision]')].map(r =>
      r.getAttribute('data-decision'),
    );
    expect(ids).toEqual([
      'QA-01',
      'QA-02',
      'QA-03',
      'QP-01',
      'QP-03',
      'QP-02',
      '—',
      '—',
    ]);
    expect(text(el.querySelector('[data-decision="QA-01"]'))).toContain(
      '−1 − 1 = −2',
    );
  });
});
