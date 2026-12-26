import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { BUILD_INFO } from '@shared/config/build-info';
import {
  type ReleaseChange,
  type ReleaseNote,
  type ReleaseNotes,
} from '@shared/lib/release-notes';
import { RELEASES_SOURCE } from '../model/releases-source';
import { ReleasesPageComponent } from './releases.page';

const change = (
  text: string,
  area: ReleaseChange['area'] = 'Players',
  kind: ReleaseChange['kind'] = 'New',
): ReleaseChange => ({
  kind,
  area,
  text,
  stories: [{ id: 'S10.1', path: 'E10-product-features/S10.1.md' }],
});

const release = (
  version: string,
  date: string,
  ...changes: ReleaseChange[]
): ReleaseNote => ({ version, date, title: `Title ${version}`, changes });

/** A busy day of seventeen releases, a day of the staff only, two calm days. */
const releases = [
  ...Array.from({ length: 17 }, (_, i) =>
    release(`1.${40 - i}.0`, '2026-12-25', change(`News ${40 - i}`)),
  ),
  release(
    '1.20.0',
    '2026-12-24',
    change('A table of the admin', 'Admin'),
    change('Tests', undefined, 'Under the hood'),
  ),
  release(
    '1.19.0',
    '2026-12-23',
    change('A chart', 'Statistics'),
    change('A form of the admin', 'Admin'),
    change('Faster tests', undefined, 'Under the hood'),
  ),
  release('1.18.0', '2026-12-22', change('The oldest news')),
];

const early = [
  {
    date: '2024-04',
    title: 'Matches',
    lead: '',
    changes: [change('Early change')],
  },
];

async function render(next: ReleaseNotes['next'] = []) {
  TestBed.configureTestingModule({
    providers: [
      { provide: RELEASES_SOURCE, useValue: { releases, early, next } },
    ],
  });
  const fixture = TestBed.createComponent(ReleasesPageComponent);
  document.body.append(fixture.nativeElement as HTMLElement);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  return {
    el,
    text: () => el.textContent ?? '',
    versions: () =>
      [...el.querySelectorAll('[data-release]')].map(c =>
        c.getAttribute('data-release'),
      ),
    release: (version: string) =>
      el.querySelector(`[data-release="${version}"]`)!,
    click: async (name: RegExp) => {
      [...el.querySelectorAll('button')]
        .find(b => name.test(b.textContent ?? ''))!
        .click();
      await fixture.whenStable();
    },
    choose: async (area: string) => {
      const select = el.querySelector('select')!;
      select.value = area;
      select.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    },
  };
}

describe('What is new (S10.195)', () => {
  it('opens a busy day with its five newest releases, the rest by a button', async () => {
    const page = await render();
    const ofDay = () => page.versions().filter(v => v! >= '1.24.0').length;
    expect(ofDay()).toBe(5);

    await page.click(/12\s+more of/);
    expect(ofDay()).toBe(15);
    expect(document.activeElement?.id).toBe('release-1.35.0');

    await page.click(/2\s+more of/);
    expect(ofDay()).toBe(17);
    expect(document.activeElement?.id).toBe('release-1.25.0');
  });

  it('folds the work of organisers, the technical and the numbers of the stories', async () => {
    const card = (await render()).release('1.19.0');
    const fold = card.querySelector('details')!;

    expect(card.querySelector('.news')?.textContent).toContain('A chart');
    expect(card.querySelector('.news')?.textContent).not.toContain('admin');
    expect(fold.open).toBe(false);
    expect(fold.querySelector('summary')?.textContent).toBe(
      'More: 1 for organisers, 1 technical',
    );
    expect(fold.textContent).toContain('A form of the admin');
    expect(fold.querySelector('a')?.href).toBe(
      'https://github.com/bgrmv/sfl/blob/main/docs/backlog/E10-product-features/S10.1.md',
    );
    expect(card.querySelectorAll('a').length).toBe(1);
  });

  it('folds the releases with nothing for a visitor into one line of the day', async () => {
    const page = await render();
    expect(page.versions()).not.toContain('1.20.0');
    const quiet = page.el.querySelector<HTMLDetailsElement>('[data-quiet]')!;
    expect(quiet.open).toBe(false);
    expect(quiet.querySelector('summary')?.textContent).toMatch(
      /1 release for\s+organisers and technical/,
    );
    expect(quiet.textContent).toContain('A table of the admin');
  });

  it('opens earlier days on demand and the early history after the last one', async () => {
    const page = await render();
    expect(page.text()).not.toContain('The oldest news');
    expect(page.text()).not.toContain('Early change');

    await page.click(/Earlier days/);

    expect(page.text()).toContain('The oldest news');
    expect(page.text()).toContain('Early change');
    expect(page.text()).not.toContain('Earlier days');
    expect(document.activeElement?.id).toBe('day-2026-12-22');
  });

  it('shows one area, the admin too, and says so when it is empty', async () => {
    const page = await render();

    await page.choose('Admin');
    expect(page.versions()).toEqual(['1.20.0', '1.19.0']);
    expect(page.el.querySelector('.news')?.textContent).toContain(
      'A table of the admin',
    );

    await page.choose('Design');
    expect(page.text()).toContain('No changes in this area yet');

    await page.choose('');
    expect(page.versions()).toContain('1.40.0');
  });

  it('shows what comes next and the build on the site', async () => {
    const page = await render([
      { title: 'Plan 1', lead: 'Lead.', status: 'in progress' },
      { title: 'Plan 2', lead: 'Lead.', status: 'planned' },
    ]);
    expect(page.text()).toContain('Coming next');
    expect(page.text()).toContain('Plan 2');
    expect(page.text()).toContain('in progress');
    expect(page.text()).not.toContain('planned');
    expect(page.el.querySelector('[data-build]')?.textContent).toContain(
      BUILD_INFO.version,
    );
  });
});
