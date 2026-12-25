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
import { AdminFeaturesPageComponent } from './admin-features.page';

const flag = (
  key: string,
  row: Partial<FeatureAudienceRow> = {},
): FeatureAudienceRow => ({
  key,
  enabled: true,
  audience: 'EVERYONE',
  changedAt: new Date().toISOString(),
  ...row,
});

/** What the server answers: every flag, the given ones moved. */
const audiences = (moved: FeatureAudienceRow[]): FeatureAudienceRow[] =>
  FEATURE_KEYS.map(key => moved.find(r => r.key === key) ?? flag(key));

function setup(
  set: unknown = vi.fn(),
  moved: FeatureAudienceRow[] = [],
  agreed = true,
) {
  const ask = vi.fn(() => ({ afterClosed: () => of(agreed) }));
  const reload = vi.fn();
  TestBed.resetTestingModule();
  TestBed.overrideComponent(AdminFeaturesPageComponent, {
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
  const fixture = TestBed.createComponent(AdminFeaturesPageComponent);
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
  const toggle = (key: string) =>
    row(key).querySelector<HTMLInputElement>('input[role=switch]')!;
  const turn = (key: string) => {
    toggle(key).click();
    fixture.detectChanges();
  };
  const names = () =>
    [...el.querySelectorAll('[data-flag]')].map(r =>
      r.getAttribute('data-flag'),
    );
  const show = (value: string) => {
    const by = el.querySelector<HTMLSelectElement>('select[aria-label=Show]')!;
    by.value = value;
    by.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const search = (text: string) => {
    const input = el.querySelector<HTMLInputElement>('input[type=search]')!;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  return {
    el,
    row,
    select,
    choose,
    toggle,
    turn,
    names,
    show,
    search,
    fixture,
    reload,
    ask,
  };
}

describe('AdminFeaturesPageComponent (S8.29, S10.171)', () => {
  it('lists every flag of the catalog once, each with its audience', () => {
    const { el, select } = setup(undefined, [
      flag('FF_PAGE_TAGS', { audience: 'MODERATOR' }),
    ]);

    expect(el.querySelectorAll('[data-flag]').length).toBe(FEATURE_KEYS.length);
    expect(select('FF_PAGE_TAGS').value).toBe('MODERATOR');
    expect([...select('FF_PAGE_TAGS').options].map(o => o.value)).toEqual([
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

  it('the switch says since when, and keeps who sees the feature', () => {
    const off = flag('FF_PAGE_TAGS', {
      enabled: false,
      audience: 'USER',
      changedAt: '2026-12-25T12:00:00.000Z',
    });
    const set = vi.fn(() => of({ ...off, enabled: true }));
    const { row, toggle, turn, select } = setup(set, [off]);
    expect(toggle('FF_PAGE_TAGS').checked).toBe(false);
    expect(row('FF_PAGE_TAGS').textContent).toContain('Off');
    expect(
      row('FF_PAGE_TAGS').querySelector('[data-since]')?.textContent,
    ).toMatch(/since\s+25 December 2026, \d\d:\d\d/);

    turn('FF_PAGE_TAGS');
    expect(set).toHaveBeenCalledWith('FF_PAGE_TAGS', { enabled: true });
    expect(toggle('FF_PAGE_TAGS').checked).toBe(true);
    expect(select('FF_PAGE_TAGS').value).toBe('USER');
  });

  it('made up data is asked about before the players see it', () => {
    const start = [flag('FF_VOTE_PAGE', { enabled: false })];
    const forAdmin = [flag('FF_VOTE_PAGE', { audience: 'ADMIN' })];
    const set = vi.fn((key: string, input: object) =>
      of({ ...forAdmin[0], ...input }),
    );
    const no = setup(set, start, false);
    no.turn('FF_VOTE_PAGE');
    expect(no.ask).toHaveBeenCalledOnce();
    expect(set).not.toHaveBeenCalled();
    expect(no.toggle('FF_VOTE_PAGE').checked).toBe(false);

    const yes = setup(set, forAdmin);
    yes.turn('FF_VOTE_PAGE');
    yes.turn('FF_VOTE_PAGE');
    expect(yes.ask).not.toHaveBeenCalled();
    yes.choose('FF_VOTE_PAGE', 'USER');
    expect(yes.ask).toHaveBeenCalledOnce();
    expect(set).toHaveBeenLastCalledWith('FF_VOTE_PAGE', { audience: 'USER' });
  });

  it('a flag on for everyone for three months can go: a badge and their number', () => {
    const changedAt = '2020-01-01T00:00:00.000Z';
    const { el, row, names } = setup(undefined, [
      flag('FF_PAGE_TAGS', { changedAt }),
      flag('FF_PAGE_GAMES', { changedAt, audience: 'USER' }),
      flag('FF_VOTE_PAGE', { changedAt }),
      flag('FF_ADMIN_PERMISSIONS', { changedAt }),
    ]);
    expect(row('FF_PAGE_TAGS').textContent).toContain('long active');
    expect(row('FF_PAGE_GAMES').textContent).not.toContain('long active');

    const badge = el.querySelector<HTMLButtonElement>('[data-long]')!;
    expect(badge.textContent).toContain('Long active (1)');
    badge.click();
    TestBed.tick();
    expect(names()).toEqual(['FF_PAGE_TAGS']);
  });

  it('shows what a guest or a role sees', () => {
    const { names, show } = setup(undefined, [
      flag('FF_PAGE_TAGS', { audience: 'MODERATOR' }),
      flag('FF_PAGE_GAMES', { enabled: false }),
    ]);
    show('guest');
    expect(names()).not.toContain('FF_PAGE_TAGS');
    expect(names()).toContain('FF_PAGE_STATS');
    show('moderator');
    expect(names()).toContain('FF_PAGE_TAGS');
    expect(names()).not.toContain('FF_PAGE_GAMES');
    show('off');
    expect(names()).toEqual(['FF_PAGE_GAMES']);
  });

  it('a choice is saved at once, the row waits, then the own site follows', () => {
    const answer = new Subject<FeatureAudienceRow>();
    const set = vi.fn(() => answer);
    const { select, choose, fixture, reload } = setup(set);

    choose('FF_PAGE_TAGS', 'ADMIN');
    expect(set).toHaveBeenCalledWith('FF_PAGE_TAGS', { audience: 'ADMIN' });
    expect(select('FF_PAGE_TAGS').disabled).toBe(true);
    expect(reload).not.toHaveBeenCalled();

    answer.next(flag('FF_PAGE_TAGS', { audience: 'ADMIN' }));
    answer.complete();
    fixture.detectChanges();
    expect(select('FF_PAGE_TAGS').disabled).toBe(false);
    expect(select('FF_PAGE_TAGS').value).toBe('ADMIN');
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
    const { row, select, toggle } = setup();

    expect(select('FF_ADMIN_PERMISSIONS').disabled).toBe(true);
    expect(toggle('FF_ADMIN_PERMISSIONS').disabled).toBe(true);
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
    const { el, names, search } = setup();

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
