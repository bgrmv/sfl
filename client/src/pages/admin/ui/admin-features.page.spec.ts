import { TestBed } from '@angular/core/testing';
import type { FeatureAudienceRow } from '@sfl/schemas';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { FeatureState } from '@shared/config/feature-state';
import { AuthService } from '@shared/auth/auth.service';
import { FEATURE_KEYS } from '@shared/config/feature-catalog';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { FEATURE_SECTIONS } from '../model/feature-tree';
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
  const click = (target: Element | null | undefined) => {
    (target as HTMLElement).click();
    fixture.detectChanges();
  };
  /** The line of a flag wherever it is: found by its name, with its details open. */
  const row = (key: string) => {
    const line = () => el.querySelector(`[data-flag="${key}"]`)!;
    if (!line()) search(key);
    const more = line().querySelector('[data-more]')!;
    if (more.getAttribute('aria-expanded') === 'false') click(more);
    return line();
  };
  /** Opens a section or a page of the tree by its title. */
  const open = (title: string) =>
    click(
      [...el.querySelectorAll('h2 button, h3 button')].find(b =>
        b.textContent?.trim().startsWith(title),
      ),
    );
  const titles = (level: string) =>
    [...el.querySelectorAll(`${level} button`)].map(b =>
      b.childNodes[0].textContent?.trim(),
    );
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
  const pick = (label: string, value: string) => {
    const by = el.querySelector<HTMLSelectElement>(
      `select[aria-label="${label}"]`,
    )!;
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
    open,
    titles,
    click,
    pick,
    search,
    fixture,
    reload,
    ask,
  };
}

describe('AdminFeaturesPageComponent (S8.29, S10.171, S10.208)', () => {
  it('opens as a short tree: sections, then pages, then their flags (S10.208)', () => {
    const { el, names, open, titles } = setup();
    expect(names()).toEqual([]);
    expect(titles('h2')).toEqual(FEATURE_SECTIONS.map(s => s.title));

    open('People and statistics');
    expect(titles('h3')).toContain("A player's page");
    expect(names()).toEqual([]);

    open("A player's page");
    expect(names()[0]).toBe('FF_PUBLIC_PAGE_PLAYER');
    expect(names()).toContain('FF_PUBLIC_PLAYER_CHARTS');
    expect(names()).not.toContain('FF_PUBLIC_PAGE_GAMES');
    expect(el.textContent).toMatch(/\d+ of \d+ on/);

    // One page in the section: no second step
    open('Home');
    expect(names()).toContain('FF_PUBLIC_HOME_COMMENTS');
  });

  it('every flag of the catalog is in the tree once', () => {
    const { el, names, click } = setup();
    for (const level of ['h2', 'h3'])
      el.querySelectorAll(`${level} button`).forEach(click);
    expect(names().sort()).toEqual([...FEATURE_KEYS].sort());
  });

  it('another order is one list, each flag with its page', () => {
    const { el, names, pick } = setup(undefined, [
      flag('FF_PUBLIC_PAGE_TAGS', { changedAt: '2999-01-01T00:00:00.000Z' }),
    ]);
    pick('Sort', 'changed');
    expect(names()[0]).toBe('FF_PUBLIC_PAGE_TAGS');
    expect(names().length).toBe(FEATURE_KEYS.length);
    expect(el.querySelector('[data-page]')?.textContent).toBe('Public · Tags');
  });

  it('a feature that does not exist: says so and shows the closest', () => {
    const { el, names, search } = setup();
    search('комментарии на странице профиля игрока');
    expect(el.querySelector('[role=status]')?.textContent).toContain(
      'no such feature yet',
    );
    expect(names()).toContain('FF_PUBLIC_GAME_COMMENTS');
  });

  it('an open block of a closed page: nobody sees it', () => {
    const { row, open, el } = setup(undefined, [
      flag('FF_PUBLIC_PAGE_PLAYER', { enabled: false }),
    ]);
    expect(row('FF_PUBLIC_PLAYER_CHARTS').textContent).toContain(
      'the page is off',
    );
    expect(row('FF_PUBLIC_PAGE_PLAYER').textContent).not.toContain(
      'nobody sees it',
    );
    el.querySelector<HTMLElement>('[data-reset]')!.click();
    TestBed.tick();
    open('People and statistics');
    expect(el.textContent).toContain('page is off');
  });

  it('filters work together, and one button shows all again', () => {
    const { el, names, pick, click } = setup(undefined, [
      flag('FF_PUBLIC_PAGE_TAGS', { enabled: false }),
      flag('FF_PUBLIC_GAME_MVP', { enabled: false }),
    ]);
    pick('On or off', 'off');
    expect(names()).toEqual(['FF_PUBLIC_GAME_MVP', 'FF_PUBLIC_PAGE_TAGS']);
    pick('Kind', 'page');
    expect(names()).toEqual(['FF_PUBLIC_PAGE_TAGS']);
    click(el.querySelector('[data-reset]'));
    expect(names()).toEqual([]);
    expect(el.querySelectorAll('h2 button').length).toBe(
      FEATURE_SECTIONS.length,
    );
  });

  it('a filter with many flags keeps the tree and counts what is found', () => {
    const { el, pick, titles } = setup();
    pick('Kind', 'page');
    expect(titles('h2')).not.toContain('Home');
    expect(el.textContent).toMatch(/\d+ found/);
  });

  it('says what a flag is, where it hangs, and leads there', () => {
    const { row, select } = setup(undefined, [
      flag('FF_PUBLIC_COMPARE_SYSTEMS', { audience: 'MODERATOR' }),
    ]);

    const compare = row('FF_PUBLIC_COMPARE_SYSTEMS');
    expect(compare.querySelector('[data-where]')?.textContent).toContain(
      'Compare systems',
    );
    expect(compare.querySelector('a')?.getAttribute('href')).toBe(
      '/compare/systems',
    );
    expect(compare.textContent).toContain('Works only together with');
    expect(compare.textContent).toContain('Moderator and higher');
    expect(select('FF_PUBLIC_COMPARE_SYSTEMS').value).toBe('MODERATOR');
    expect(
      [...select('FF_PUBLIC_COMPARE_SYSTEMS').options].map(o => o.value),
    ).toEqual(['ADMIN', 'EDITOR', 'MODERATOR', 'USER', 'EVERYONE']);
    expect(row('FF_PUBLIC_PAGE_GAME').textContent).toContain('whole page');
    expect(row('FF_PUBLIC_GAME_MVP').querySelector('code')?.textContent).toBe(
      'FF_PUBLIC_GAME_MVP',
    );
    expect(row('FF_PUBLIC_DESIGN_FLIP_BOARD').textContent).toContain(
      'Not used',
    );
    expect(row('FF_PUBLIC_DESIGN_FLIP_BOARD').querySelector('a')).toBeNull();
  });

  it('the address of a page that is off is plain text', async () => {
    const { row, fixture } = setup();
    TestBed.inject(FeatureState).follow(
      of({ on: [], off: ['FF_PUBLIC_PAGE_TAGS'] }),
      'me',
    );
    await fixture.whenStable();

    expect(row('FF_PUBLIC_PAGE_TAGS').textContent).toContain('/tags');
    expect(row('FF_PUBLIC_PAGE_TAGS').querySelector('a[href]')).toBeNull();
  });

  it('the switch says since when, and keeps who sees the feature', () => {
    const off = flag('FF_PUBLIC_PAGE_TAGS', {
      enabled: false,
      audience: 'USER',
      changedAt: '2026-12-25T12:00:00.000Z',
    });
    const set = vi.fn(() => of({ ...off, enabled: true }));
    const { row, toggle, turn, select } = setup(set, [off]);
    expect(toggle('FF_PUBLIC_PAGE_TAGS').checked).toBe(false);
    expect(row('FF_PUBLIC_PAGE_TAGS').textContent).toContain('Off');
    expect(
      row('FF_PUBLIC_PAGE_TAGS').querySelector('[data-since]')?.textContent,
    ).toMatch(/since\s+25 December 2026, \d\d:\d\d/);

    turn('FF_PUBLIC_PAGE_TAGS');
    expect(set).toHaveBeenCalledWith('FF_PUBLIC_PAGE_TAGS', { enabled: true });
    expect(toggle('FF_PUBLIC_PAGE_TAGS').checked).toBe(true);
    expect(select('FF_PUBLIC_PAGE_TAGS').value).toBe('USER');
  });

  it('made up data is asked about before the players see it', () => {
    const start = [flag('FF_PUBLIC_VOTE_PAGE', { enabled: false })];
    const forAdmin = [flag('FF_PUBLIC_VOTE_PAGE', { audience: 'ADMIN' })];
    const set = vi.fn((key: string, input: object) =>
      of({ ...forAdmin[0], ...input }),
    );
    const no = setup(set, start, false);
    no.turn('FF_PUBLIC_VOTE_PAGE');
    expect(no.ask).toHaveBeenCalledOnce();
    expect(set).not.toHaveBeenCalled();
    expect(no.toggle('FF_PUBLIC_VOTE_PAGE').checked).toBe(false);

    const yes = setup(set, forAdmin);
    yes.turn('FF_PUBLIC_VOTE_PAGE');
    yes.turn('FF_PUBLIC_VOTE_PAGE');
    expect(yes.ask).not.toHaveBeenCalled();
    yes.choose('FF_PUBLIC_VOTE_PAGE', 'USER');
    expect(yes.ask).toHaveBeenCalledOnce();
    expect(set).toHaveBeenLastCalledWith('FF_PUBLIC_VOTE_PAGE', {
      audience: 'USER',
    });
  });

  it('a flag on for everyone for three months can go: a badge and their number', () => {
    const changedAt = '2020-01-01T00:00:00.000Z';
    const { el, row, names } = setup(undefined, [
      flag('FF_PUBLIC_PAGE_TAGS', { changedAt }),
      flag('FF_PUBLIC_PAGE_GAMES', { changedAt, audience: 'USER' }),
      flag('FF_PUBLIC_VOTE_PAGE', { changedAt }),
      flag('FF_ADMIN_PAGE_FEATURES', { changedAt }),
    ]);
    expect(row('FF_PUBLIC_PAGE_TAGS').textContent).toContain('long active');
    expect(row('FF_PUBLIC_PAGE_GAMES').textContent).not.toContain(
      'long active',
    );

    const badge = el.querySelector<HTMLButtonElement>('[data-long]')!;
    expect(badge.textContent).toContain('Long active (1)');
    badge.click();
    TestBed.tick();
    expect(names()).toEqual(['FF_PUBLIC_PAGE_TAGS']);
  });

  it('shows what a guest or a role sees', () => {
    const { names, pick } = setup(undefined, [
      flag('FF_PUBLIC_PAGE_TAGS', { audience: 'MODERATOR' }),
      flag('FF_PUBLIC_PAGE_GAMES', { enabled: false }),
    ]);
    pick('Sort', 'name');
    pick('Seen by', 'guest');
    expect(names()).not.toContain('FF_PUBLIC_PAGE_TAGS');
    expect(names()).toContain('FF_PUBLIC_PAGE_STATS');
    pick('Seen by', 'moderator');
    expect(names()).toContain('FF_PUBLIC_PAGE_TAGS');
    expect(names()).not.toContain('FF_PUBLIC_PAGE_GAMES');
    pick('Seen by', 'all');
    pick('On or off', 'off');
    expect(names()).toEqual(['FF_PUBLIC_PAGE_GAMES']);
  });

  it('a choice is saved at once, the row waits, then the own site follows', () => {
    const answer = new Subject<FeatureAudienceRow>();
    const set = vi.fn(() => answer);
    const { select, choose, fixture, reload } = setup(set);

    choose('FF_PUBLIC_PAGE_TAGS', 'ADMIN');
    expect(set).toHaveBeenCalledWith('FF_PUBLIC_PAGE_TAGS', {
      audience: 'ADMIN',
    });
    expect(select('FF_PUBLIC_PAGE_TAGS').disabled).toBe(true);
    expect(reload).not.toHaveBeenCalled();

    answer.next(flag('FF_PUBLIC_PAGE_TAGS', { audience: 'ADMIN' }));
    answer.complete();
    fixture.detectChanges();
    expect(select('FF_PUBLIC_PAGE_TAGS').disabled).toBe(false);
    expect(select('FF_PUBLIC_PAGE_TAGS').value).toBe('ADMIN');
    expect(reload).toHaveBeenCalledOnce();
  });

  it('on a refusal the choice goes back and the reason is said', () => {
    const { el, select, choose } = setup(
      vi.fn(() => throwError(() => ({ error: { error: { message: 'No' } } }))),
    );
    choose('FF_PUBLIC_PAGE_TAGS', 'USER');

    expect(select('FF_PUBLIC_PAGE_TAGS').value).toBe('EVERYONE');
    expect(el.querySelector('[role=alert]')).not.toBeNull();
  });

  it('the flag of this page cannot be moved', () => {
    const { row, select, toggle } = setup();

    expect(select('FF_ADMIN_PAGE_FEATURES').disabled).toBe(true);
    expect(toggle('FF_ADMIN_PAGE_FEATURES').disabled).toBe(true);
    expect(row('FF_ADMIN_PAGE_FEATURES').textContent).toContain(
      'nobody locks the admin out',
    );
  });

  it('Public and Admin stand apart and one tap leaves one of them (S10.217)', () => {
    const { el, titles, click, pick, names } = setup(undefined, [
      flag('FF_ADMIN_PAGE_TAGS', { enabled: false }),
      flag('FF_PUBLIC_PAGE_TAGS', { enabled: false }),
    ]);
    const areas = () =>
      [...el.querySelectorAll('[data-area]')].map(a =>
        a.getAttribute('data-area'),
      );
    const area = (label: string) =>
      click(
        [...el.querySelectorAll('sfl-segmented button')].find(
          b => b.textContent?.trim() === label,
        ),
      );
    expect(areas()).toEqual(['PUBLIC', 'ADMIN']);
    expect(el.querySelector('[data-area]')?.textContent).toMatch(
      /Public\s+\d+ of \d+ on/,
    );

    area('Admin');
    expect(titles('h2')).toEqual(['Admin']);
    pick('On or off', 'off');
    expect(names()).toEqual(['FF_ADMIN_PAGE_TAGS']);
    area('Public');
    expect(names()).toEqual(['FF_PUBLIC_PAGE_TAGS']);
    click(el.querySelector('[data-reset]'));
    expect(areas()).toEqual(['PUBLIC', 'ADMIN']);
  });

  it('a page that needs two flags says which one is still off (S10.217)', () => {
    const { row } = setup(undefined, [
      flag('FF_PUBLIC_PAGE_PLAYERS', { enabled: false }),
      flag('FF_PUBLIC_PLAYERS_RANKING', { enabled: false }),
    ]);
    expect(row('FF_PUBLIC_PAGE_PLAYERS').textContent).toMatch(
      /also needs “.+”, it is off/,
    );
  });

  it('first only the admin tries a feature, then everyone gets it (S10.217)', () => {
    const set = vi.fn((key: string, input: object) =>
      of({ ...flag(key), ...input }),
    );
    const { row, click, pick, names } = setup(set, [
      flag('FF_PUBLIC_PAGE_TAGS', { enabled: false }),
    ]);
    expect(row('FF_PUBLIC_PAGE_GAMES').querySelector('[data-try]')).toBeNull();
    expect(
      row('FF_PUBLIC_PAGE_GAMES').querySelector('[data-everyone]'),
    ).toBeNull();

    const button = (name: string) =>
      row('FF_PUBLIC_PAGE_TAGS').querySelector(name);
    click(button('[data-try]'));
    expect(set).toHaveBeenLastCalledWith('FF_PUBLIC_PAGE_TAGS', {
      enabled: true,
      audience: 'ADMIN',
    });
    expect(button('[data-try]')).toBeNull();
    pick('On or off', 'trial');
    expect(names()).toEqual(['FF_PUBLIC_PAGE_TAGS']);

    pick('On or off', 'all');
    click(button('[data-everyone]'));
    expect(set).toHaveBeenLastCalledWith('FF_PUBLIC_PAGE_TAGS', {
      enabled: true,
      audience: 'EVERYONE',
    });
    expect(button('[data-everyone]')).toBeNull();
  });

  it('warns about a block with made up data', () => {
    const { row } = setup();

    expect(row('FF_PUBLIC_VOTE_PAGE').textContent).toContain('made up data');
    expect(row('FF_PUBLIC_PAGE_GAMES').textContent).not.toContain(
      'made up data',
    );
  });

  it('the search finds a flag by its name and by what it is', () => {
    const { el, names, search } = setup();

    search('page tags');
    expect(names()).toContain('FF_PUBLIC_PAGE_TAGS');
    expect(names()).not.toContain('FF_PUBLIC_PAGE_GAMES');
    search('scoreboard');
    expect(names()).toContain('FF_PUBLIC_GAME_SCOREBOARD');
    search('zzz');
    expect(names()).toEqual([]);
    expect(el.textContent).toContain('No flag');
  });
});
