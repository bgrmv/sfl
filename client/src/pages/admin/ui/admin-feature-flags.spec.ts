import { TestBed } from '@angular/core/testing';
import type { FeatureAudienceRow } from '@sfl/schemas';
import { AuthService } from '@shared/auth/auth.service';
import { FEATURE_KEYS } from '@shared/config/feature-catalog';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { FeatureAudiencesService } from '../api/feature-audiences.service';
import { AdminFeatureFlagsComponent } from './admin-feature-flags';

function setup(set: unknown = vi.fn(), rows: FeatureAudienceRow[] = []) {
  const reload = vi.fn();
  TestBed.resetTestingModule();
  TestBed.overrideComponent(AdminFeatureFlagsComponent, {
    set: {
      providers: [
        {
          provide: FeatureAudiencesService,
          useValue: { list: vi.fn(() => of(rows)), set },
        },
      ],
    },
  });
  TestBed.configureTestingModule({
    providers: [{ provide: AuthService, useValue: { loadFeatures: reload } }],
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
  return { el, row, select, choose, search, fixture, reload };
}

describe('AdminFeatureFlagsComponent (S8.29)', () => {
  it('lists every flag of the catalog once, each with its audience', () => {
    const { el, select } = setup(undefined, [
      { key: 'FF_PAGE_TAGS', audience: 'MODERATOR' },
    ]);

    expect(el.querySelectorAll('[data-flag]').length).toBe(FEATURE_KEYS.length);
    expect(select('FF_PAGE_TAGS').value).toBe('MODERATOR');
    expect([...select('FF_PAGE_TAGS').options].map(o => o.value)).toEqual([
      '',
      'NOBODY',
      'ADMIN',
      'EDITOR',
      'MODERATOR',
      'USER',
      'EVERYONE',
    ]);
  });

  it('an untouched flag follows the release and says what the release has', () => {
    const { select } = setup();

    expect(select('FF_PAGE_GAMES').value).toBe('');
    expect(select('FF_PAGE_GAMES').options[0].text.trim()).toBe(
      'As released: everyone',
    );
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
    expect(row('FF_PAGE_TAGS').textContent).toContain('changed');
    expect(reload).toHaveBeenCalledOnce();
  });

  it('"As released" gives the flag back to the release', () => {
    const set = vi.fn(() => of({ key: 'FF_PAGE_TAGS', audience: null }));
    const { row, choose } = setup(set, [
      { key: 'FF_PAGE_TAGS', audience: 'NOBODY' },
    ]);

    choose('FF_PAGE_TAGS', '');
    expect(set).toHaveBeenCalledWith('FF_PAGE_TAGS', null);
    expect(row('FF_PAGE_TAGS').textContent).not.toContain('changed');
  });

  it('on a refusal the choice goes back and the reason is said', () => {
    const { el, select, choose } = setup(
      vi.fn(() => throwError(() => ({ error: { error: { message: 'No' } } }))),
    );
    choose('FF_PAGE_TAGS', 'USER');

    expect(select('FF_PAGE_TAGS').value).toBe('');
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
