import { TestBed } from '@angular/core/testing';
import type { FeatureAudienceRow } from '@sfl/schemas';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { FeatureState } from '@shared/config/feature-state';
import { AuthService } from '@shared/auth/auth.service';
import { FEATURE_KEYS } from '@shared/config/feature-catalog';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { FeatureAudiencesService } from '../api/feature-audiences.service';
import { AdminFeatureFlagsComponent } from './admin-feature-flags';

/** What the server answers: every flag, the given ones moved. */
const audiences = (moved: FeatureAudienceRow[]): FeatureAudienceRow[] =>
  FEATURE_KEYS.map(
    key => moved.find(r => r.key === key) ?? { key, audience: 'EVERYONE' },
  );

function setup(
  set: unknown = vi.fn(),
  moved: FeatureAudienceRow[] = [],
  agreed = true,
) {
  const ask = vi.fn(() => ({ afterClosed: () => of(agreed) }));
  const reload = vi.fn();
  TestBed.resetTestingModule();
  TestBed.overrideComponent(AdminFeatureFlagsComponent, {
    set: {
      providers: [
        {
          provide: FeatureAudiencesService,
          useValue: { list: vi.fn(() => of(audiences(moved))), set },
        },
      ],
    },
  });
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: MatDialog, useValue: { open: ask } },
      { provide: AuthService, useValue: { loadFeatures: reload } },
    ],
  });
  const fixture = TestBed.createComponent(AdminFeatureFlagsComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const row = (key: string) => el.querySelector(`[data-flag="${key}"]`)!;
  const select = (key: string) =>
    row(key).querySelector<HTMLSelectElement>('select')!;
  const choose = (key: string, value: string) => {
    select(key).value = value;
    select(key).dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const search = (text: string) => {
    const input = el.querySelector<HTMLInputElement>('input[type=search]')!;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  return { el, row, select, choose, search, fixture, reload, ask };
}

describe('AdminFeatureFlagsComponent (S8.29)', () => {
  it('lists every flag of the catalog once, each with its audience', () => {
    const { el, select } = setup(undefined, [
      { key: 'FF_PAGE_TAGS', audience: 'MODERATOR' },
    ]);

    expect(el.querySelectorAll('[data-flag]').length).toBe(FEATURE_KEYS.length);
    expect(select('FF_PAGE_TAGS').value).toBe('MODERATOR');
    expect([...select('FF_PAGE_TAGS').options].map(o => o.value)).toEqual([
      'NOBODY',
      'ADMIN',
      'EDITOR',
      'MODERATOR',
      'USER',
      'EVERYONE',
    ]);
  });

  it('says what a flag is, where it hangs, and leads there', () => {
    const { row } = setup();

    const compare = row('FF_COMPARE_SYSTEMS');
    expect(compare.querySelector('[data-where]')?.textContent).toContain(
      'Compare systems',
    );
    expect(compare.querySelector('a')?.getAttribute('href')).toBe(
      '/compare/systems',
    );
    expect(compare.textContent).toContain('FF_PAGE_COMPARE_SYSTEMS');
    expect(row('FF_GAME_MVP').textContent).toContain('block');
    expect(row('FF_DESIGN_FLIP_BOARD').textContent).toContain('Not used');
    expect(row('FF_DESIGN_FLIP_BOARD').querySelector('a')).toBeNull();
  });

  it('the address of a page that is off is plain text', async () => {
    const { row, fixture } = setup();
    TestBed.inject(FeatureState).follow(
      of({ on: [], off: ['FF_PAGE_TAGS'] }),
      'me',
    );
    await fixture.whenStable();

    expect(row('FF_PAGE_TAGS').textContent).toContain('/tags');
    expect(row('FF_PAGE_TAGS').querySelector('a[href]')).toBeNull();
  });

  it('made up data is asked about before the players see it', () => {
    const set = vi.fn(() => of({ key: 'FF_VOTE_PAGE', audience: 'USER' }));
    const start: FeatureAudienceRow[] = [
      { key: 'FF_VOTE_PAGE', audience: 'NOBODY' },
    ];
    const no = setup(set, start, false);
    no.choose('FF_VOTE_PAGE', 'EVERYONE');
    expect(no.ask).toHaveBeenCalledOnce();
    expect(set).not.toHaveBeenCalled();
    expect(no.select('FF_VOTE_PAGE').value).toBe('NOBODY');

    const yes = setup(set, start);
    yes.choose('FF_VOTE_PAGE', 'ADMIN');
    expect(yes.ask).not.toHaveBeenCalled();
    yes.choose('FF_VOTE_PAGE', 'USER');
    expect(yes.ask).toHaveBeenCalledOnce();
    expect(set).toHaveBeenLastCalledWith('FF_VOTE_PAGE', 'USER');
  });

  it('a choice is saved at once, the row waits, then the own site follows', () => {
    const answer = new Subject<FeatureAudienceRow>();
    const set = vi.fn(() => answer);
    const { row, select, choose, fixture, reload } = setup(set);

    choose('FF_PAGE_TAGS', 'ADMIN');
    expect(set).toHaveBeenCalledWith('FF_PAGE_TAGS', 'ADMIN');
    expect(select('FF_PAGE_TAGS').disabled).toBe(true);
    expect(reload).not.toHaveBeenCalled();

    answer.next({ key: 'FF_PAGE_TAGS', audience: 'ADMIN' });
    answer.complete();
    fixture.detectChanges();
    expect(select('FF_PAGE_TAGS').disabled).toBe(false);
    expect(row('FF_PAGE_TAGS').textContent).toContain('At first: Everyone');
    expect(reload).toHaveBeenCalledOnce();
  });

  it('on a refusal the choice goes back and the reason is said', () => {
    const { el, select, choose } = setup(
      vi.fn(() => throwError(() => ({ error: { error: { message: 'No' } } }))),
    );
    choose('FF_PAGE_TAGS', 'USER');

    expect(select('FF_PAGE_TAGS').value).toBe('EVERYONE');
    expect(el.querySelector('[role=alert]')).not.toBeNull();
  });

  it('the flag of this page cannot be moved', () => {
    const { row, select } = setup();

    expect(select('FF_ADMIN_PERMISSIONS').disabled).toBe(true);
    expect(row('FF_ADMIN_PERMISSIONS').textContent).toContain(
      'nobody locks the admin out',
    );
  });

  it('warns about a block with made up data', () => {
    const { row } = setup();

    expect(row('FF_VOTE_PAGE').textContent).toContain('made up data');
    expect(row('FF_PAGE_GAMES').textContent).not.toContain('made up data');
  });

  it('the search finds a flag by its name and by what it is', () => {
    const { el, search } = setup();
    const names = () =>
      [...el.querySelectorAll('[data-flag]')].map(r =>
        r.getAttribute('data-flag'),
      );

    search('page tags');
    expect(names()).toContain('FF_PAGE_TAGS');
    expect(names()).not.toContain('FF_PAGE_GAMES');
    search('the map of the tags');
    expect(names()).toEqual(['FF_PAGE_TAGS']);
    search('zzz');
    expect(names()).toEqual([]);
    expect(el.textContent).toContain('No flag');
  });
});
