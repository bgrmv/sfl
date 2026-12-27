import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { BUILD_INFO } from '@shared/config/build-info';
import {
  RELEASE_NOTES,
  type ReleaseChange,
  type ReleaseNote,
} from '@shared/lib/release-notes';
import { FeatureState } from '@shared/config/feature-state';
import { of } from 'rxjs';
import { RELEASES_SOURCE } from '../model/releases-source';
import { ReleasesPageComponent } from './releases.page';

const change = (area: ReleaseChange['area'], text: string): ReleaseChange => ({
  kind: 'New',
  area,
  text,
  stories: [{ id: 'S10.1', path: 'E10-product-features/S10.1.md' }],
});

const releases: ReleaseNote[] = Array.from({ length: 12 }, (_, i) => ({
  version: `1.${12 - i}.0`,
  date: '2026-12-02',
  title: `Title ${12 - i}`,
  changes: [change(i === 0 ? 'Admin' : 'Players', `Change ${12 - i}`)],
}));

const early = [
  {
    date: '2024-04',
    title: 'Matches',
    lead: '',
    changes: [change('Players', 'Early change')],
  },
];

function render(next: typeof RELEASE_NOTES.next = []) {
  TestBed.configureTestingModule({
    providers: [
      { provide: RELEASES_SOURCE, useValue: { releases, early, next } },
    ],
  });
  TestBed.inject(FeatureState).follow(
    of({ on: [], off: ['FF_PUBLIC_RELEASES_FOR_PEOPLE'] }),
    'me',
  );
  const fixture = TestBed.createComponent(ReleasesPageComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const click = (name: string) => {
    [...el.querySelectorAll('button')]
      .find(b => b.textContent?.trim() === name)!
      .click();
    fixture.detectChanges();
  };
  return { el, click, text: () => el.textContent ?? '' };
}

describe('ReleasesPageComponent without FF_PUBLIC_RELEASES_FOR_PEOPLE', () => {
  it('leads every change to its story in the repository', () => {
    const link = render().el.querySelector<HTMLAnchorElement>('li a');
    expect(link?.textContent?.trim()).toBe('S10.1');
    expect(link?.href).toBe(
      'https://github.com/bgrmv/sfl/blob/main/docs/backlog/E10-product-features/S10.1.md',
    );
  });

  it('calls only the newest release current, also under a filter', () => {
    const { el, click, text } = render();
    expect(el.querySelectorAll('[data-current]').length).toBe(1);
    expect(el.querySelector('[data-current]')?.textContent).toContain('1.12.0');
    click('Players');
    expect(text()).toContain('1.11.0');
    expect(el.querySelector('[data-current]')).toBeNull();
  });

  it('opens older releases on demand and the early history after the last one', () => {
    const { click, text } = render();
    expect(text()).toContain('Change 3');
    expect(text()).not.toContain('Change 2');
    expect(text()).not.toContain('Early change');
    click('Older releases');
    expect(text()).toContain('Change 1');
    expect(text()).toContain('Early change');
    expect(text()).not.toContain('Older releases');
  });

  it('says so when an area has no changes', () => {
    const { click, text } = render();
    click('Design');
    expect(text()).toContain('No changes in this area yet');
  });

  it('shows the first five plans with their status', () => {
    const { text } = render(
      Array.from({ length: 6 }, (_, i) => ({
        title: `Plan ${i + 1}`,
        lead: 'Lead.',
        status: i === 0 ? ('in progress' as const) : ('planned' as const),
      })),
    );
    expect(text()).toContain('What is next');
    expect(text()).toContain('in progress');
    expect(text()).toContain('planned');
    expect(text()).toContain('Plan 5');
    expect(text()).not.toContain('Plan 6');
  });

  it('has no block of plans when nothing is planned', () => {
    expect(render().text()).not.toContain('What is next');
  });

  it('shows the version, the date and the commit of this build', () => {
    const build = [...render().el.querySelectorAll('section')].find(
      s => s.getAttribute('aria-label') === 'This build',
    );
    expect(build?.textContent).toContain(BUILD_INFO.version);
    expect(build?.textContent).toContain(BUILD_INFO.commit);
  });
});
