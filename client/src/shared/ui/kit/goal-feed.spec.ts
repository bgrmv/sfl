import { type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { GoalFeedComponent, type GoalFeedRow } from './goal-feed';
import { PairedBarsComponent, ScoreStepsComponent } from './game-charts';

function render<T>(type: Type<T>, inputs: Record<string, unknown>) {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(type);
  for (const [k, v] of Object.entries(inputs))
    fixture.componentRef.setInput(k, v);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

const row = (n: number, over: Partial<GoalFeedRow> = {}): GoalFeedRow => ({
  n,
  half: null,
  side: 0,
  score: `${n} : 0`,
  team: 'Team Falcon',
  color: 'var(--sfl-team-yellow)',
  author: 'Falcon',
  authorId: 'f',
  number: 65,
  shirt: 'var(--sfl-team-yellow)',
  kind: 'goal',
  assists: [],
  assistLabel: '',
  assistDouble: false,
  moments: [],
  delta: '+1',
  ...over,
});

describe('sfl-goal-feed (S10.150)', () => {
  it('marks ×2 only at an assist before a header, with words for a screen reader', () => {
    const { el } = render(GoalFeedComponent, {
      goals: [
        row(1, { assists: [{ id: 'l', name: 'Lynx' }], assistLabel: 'assist' }),
        row(2, {
          kind: 'header',
          assists: [{ id: 'l', name: 'Lynx' }],
          assistLabel: 'assist',
          assistDouble: true,
        }),
      ],
    });
    const items = [...el.querySelectorAll('li')];
    expect(items.map(li => !!li.querySelector('[data-double]'))).toEqual([
      false,
      true,
    ]);
    expect(items[1].querySelector('[data-double]')?.textContent).toContain(
      'counts double',
    );
  });

  it('each team has its side; the author wears his own shirt, also at an own goal (S10.182)', () => {
    const { el } = render(GoalFeedComponent, {
      goals: [
        row(1),
        row(2, {
          side: 1,
          color: 'var(--sfl-team-red)',
          kind: 'own goal',
          shirt: 'var(--sfl-team-yellow)',
        }),
      ],
    });
    const items = [...el.querySelectorAll('li')];
    expect(items.map(li => li.getAttribute('data-side'))).toEqual(['0', '1']);
    expect(items[1].querySelector('path')?.style.fill).toBe(
      'var(--sfl-team-yellow)',
    );
    expect(items[1].querySelector('sfl-shirt text')?.textContent?.trim()).toBe(
      '65',
    );
  });

  it('the author links to his page', () => {
    const { el } = render(GoalFeedComponent, { goals: [row(1)] });
    expect(el.querySelector('li a')?.getAttribute('href')).toBe('/players/f');
  });

  it('with the halves the goals stand under them, an empty half says so', () => {
    const { el } = render(GoalFeedComponent, {
      goals: [row(1, { half: 1 })],
      halves: [
        { title: '1st half', a: 1, b: 0 },
        { title: '2nd half', a: 0, b: 0 },
      ],
    });
    const halves = [...el.querySelectorAll('section')];
    expect(halves.map(h => h.getAttribute('aria-label'))).toEqual([
      '1st half',
      '2nd half',
    ]);
    expect(halves[0].textContent).toContain('Falcon');
    expect(halves[1].textContent).toContain('No goals in this half.');
  });
});

describe('sfl-score-steps (S10.150)', () => {
  const inputs = {
    steps: [
      { a: 1, b: 0, text: 'Falcon' },
      { a: 1, b: 2, text: 'Tank, header' },
    ],
    aName: 'Team Falcon',
    bName: 'Team Tank',
    aColor: 'var(--sfl-team-yellow)',
    bColor: 'var(--sfl-team-red)',
  };

  it('draws a step line of each team from 0; the half-time only when it is known', () => {
    const { el, fixture } = render(ScoreStepsComponent, inputs);
    const paths = [...el.querySelectorAll('path')].map(p =>
      p.getAttribute('d'),
    );
    // Three equal parts of 600: the goals at 200 and 400, the score 2 at the top of 160
    expect(paths).toEqual([
      'M0 160H200V80H400V80H600',
      'M0 160H200V160H400V0H600',
    ]);
    expect(el.querySelector('[data-half-time]')).toBeNull();
    fixture.componentRef.setInput('breakAfter', 1);
    fixture.detectChanges();
    expect(el.querySelector<HTMLElement>('[data-half-time]')?.style.left).toBe(
      '50%',
    );
  });

  it('the field between the lines has the colour of the team that leads (S10.182)', () => {
    const { el } = render(ScoreStepsComponent, {
      ...inputs,
      steps: [
        { a: 1, b: 0, text: '' },
        { a: 1, b: 1, text: '' },
        { a: 1, b: 2, text: '' },
      ],
    });
    // A draw has no field: 1 : 0 is the first team, 1 : 2 the second
    expect(
      [...el.querySelectorAll('rect')].map(r =>
        r.style.getPropertyValue('--team'),
      ),
    ).toEqual(['var(--sfl-team-yellow)', 'var(--sfl-team-red)']);
  });

  it('the pointer names the goal under it', () => {
    const { el, fixture } = render(ScoreStepsComponent, inputs);
    const plot = el.querySelector<HTMLElement>('.plot')!;
    plot.getBoundingClientRect = () => ({ left: 0, width: 300 }) as DOMRect;
    plot.dispatchEvent(new MouseEvent('pointermove', { clientX: 210 }));
    fixture.detectChanges();
    expect(el.querySelector('.foot')?.textContent).toContain('1 : 2');
    expect(el.querySelector('.foot')?.textContent).toContain('Tank, header');
  });
});

describe('sfl-paired-bars (S10.150)', () => {
  it('the bars share one scale and a zero has no bar, only its number', () => {
    const { el } = render(PairedBarsComponent, {
      label: 'Goals by kind',
      rows: [
        { label: 'Goal', a: 4, b: 2 },
        { label: 'Header', a: 0, b: 1 },
      ],
      aName: 'A',
      bName: 'B',
      aColor: 'red',
      bColor: 'blue',
    });
    expect(
      [...el.querySelectorAll<HTMLElement>('.bar')].map(b => b.style.width),
    ).toEqual(['100%', '50%', '0%', '25%']);
    expect(el.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(
      'Goals by kind, A and B: Goal 4 and 2, Header 0 and 1',
    );
  });
});
