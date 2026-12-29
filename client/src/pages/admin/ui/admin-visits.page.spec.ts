import { TestBed } from '@angular/core/testing';
import type { VisitsReport } from '@sfl/schemas';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { FeatureState } from '@shared/config/feature-state';
import { VisitsService } from '../api/visits.service';
import { AdminVisitsPageComponent } from './admin-visits.page';

const REPORT: VisitsReport = {
  sections: [
    { section: 'captains', opens: 8, seconds: 960 },
    { section: 'player', opens: 2, seconds: 30 },
  ],
  days: [
    { day: '2026-12-28', opens: 4 },
    { day: '2026-12-29', opens: 6 },
  ],
  people: { week: 5, month: 9 },
};

function setup(answer: ReturnType<VisitsService['report']> = of(REPORT)) {
  const api = { report: vi.fn(() => answer) };
  TestBed.configureTestingModule({
    providers: [{ provide: VisitsService, useValue: api }],
  });
  const fixture = TestBed.createComponent(AdminVisitsPageComponent);
  const draw = () => {
    fixture.detectChanges();
    fixture.detectChanges();
  };
  draw();
  const el = fixture.nativeElement as HTMLElement;
  const text = () => el.textContent!.replace(/\s+/g, ' ');
  return { api, el, text, draw };
}

describe('AdminVisitsPageComponent (S9.4)', () => {
  it('shows the openings, the time and the active people', () => {
    const { el } = setup();
    expect(
      [...el.querySelectorAll('.tiles .v')].map(v => v.textContent),
    ).toEqual(['10', '16 min 30 s', '5', '9']);
  });

  it('a row of a section: openings, the mean and the whole time', () => {
    const rows = [...setup().el.querySelectorAll('.sections tbody tr')].map(r =>
      [...r.children].map(c => c.textContent!.trim()),
    );
    expect(rows).toEqual([
      ['Captains', '8', '2 min', '16 min'],
      ["A player's page", '2', '15 s', '30 s'],
    ]);
  });

  it('a bar for each day, the pointed one is told in words', () => {
    const { el, draw } = setup();
    const bars = el.querySelectorAll('.bar');
    expect(bars).toHaveLength(2);
    expect(el.querySelector('.foot')!.textContent).toContain(
      '28 December 2026',
    );

    bars[1].dispatchEvent(new Event('pointerenter'));
    draw();
    expect(el.querySelector('.foot')!.textContent).toContain('6');
  });

  it('asks the chosen range', () => {
    const { api, el, draw } = setup();
    expect(api.report).toHaveBeenLastCalledWith('week');
    [...el.querySelectorAll<HTMLButtonElement>('sfl-segmented button')]
      .find(b => b.textContent!.trim() === '90 days')!
      .click();
    draw();
    expect(api.report).toHaveBeenLastCalledWith('quarter');
  });

  it('says that nothing is counted yet, and that the counting is off', () => {
    const empty = of({
      sections: [],
      days: [{ day: '2026-12-29', opens: 0 }],
      people: { week: 0, month: 0 },
    });
    const { text, draw } = setup(empty);
    expect(text()).toContain('No visits in this time');
    expect(text()).not.toContain('Counting is off');

    TestBed.inject(FeatureState).follow(
      of({ on: [], off: ['FF_PUBLIC_SHELL_VISITS'] }),
      'admin',
    );
    draw();
    expect(text()).toContain('Counting is off');
  });

  it('a failure is told', () => {
    const { el } = setup(throwError(() => new Error('no')));
    expect(el.querySelector('[role=alert]')!.textContent).toContain(
      'did not tell',
    );
  });
});
