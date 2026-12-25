import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Permission } from '@sfl/schemas';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { PermissionsAdminService } from '../api/permissions-admin.service';
import { AdminFeatureFlagsComponent } from './admin-feature-flags';
import { AdminPermissionsPageComponent } from './admin-permissions.page';

const rows: Permission[] = [
  {
    key: 'games.edit',
    label: 'Wizard: create and edit games, the lease',
    min: 'EDITOR',
    default: 'EDITOR',
    fixed: false,
  },
  {
    key: 'permissions.manage',
    label: 'Roles and permissions',
    min: 'ADMIN',
    default: 'ADMIN',
    fixed: true,
  },
];

function setup(set: unknown = vi.fn()) {
  TestBed.resetTestingModule();
  TestBed.overrideComponent(AdminPermissionsPageComponent, {
    set: {
      providers: [
        {
          provide: PermissionsAdminService,
          useValue: { list: vi.fn(() => of(rows)), set },
        },
      ],
    },
  });
  // The section of the flags has a spec of its own (S8.29)
  TestBed.overrideComponent(AdminPermissionsPageComponent, {
    remove: { imports: [AdminFeatureFlagsComponent] },
    add: { schemas: [CUSTOM_ELEMENTS_SCHEMA] },
  });
  const fixture = TestBed.createComponent(AdminPermissionsPageComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const select = (index: number) =>
    el.querySelectorAll<HTMLSelectElement>('tbody select')[index];
  const choose = (index: number, value: string) => {
    select(index).value = value;
    select(index).dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  return { el, select, choose, fixture };
}

describe('AdminPermissionsPageComponent (S8.28)', () => {
  it('each action has one threshold: the lowest role it is open to', () => {
    const { el, select } = setup();

    expect(el.textContent).toContain('Wizard: create and edit games');
    expect(select(0).value).toBe('EDITOR');
    expect([...select(0).options].map(o => o.value)).toEqual([
      'ADMIN',
      'EDITOR',
      'MODERATOR',
      'USER',
    ]);
  });

  it('the features by role are on the same page (S8.29)', () => {
    expect(setup().el.querySelector('sfl-admin-feature-flags')).not.toBeNull();
  });

  it('a fixed action of the admin cannot be moved', () => {
    const { el, select } = setup();

    expect(select(1).disabled).toBe(true);
    expect(el.textContent).toContain('Stays with the admin');
  });

  it('a choice is saved at once, the row waits for the server, the change is marked', () => {
    const answer = new Subject<Permission>();
    const set = vi.fn(() => answer);
    const { el, select, choose, fixture } = setup(set);

    choose(0, 'ADMIN');
    expect(set).toHaveBeenCalledWith('games.edit', 'ADMIN');
    expect(select(0).disabled).toBe(true);

    answer.next({ ...rows[0], min: 'ADMIN' });
    answer.complete();
    fixture.detectChanges();

    expect(select(0).disabled).toBe(false);
    expect(el.textContent).toContain('changed');
  });

  it('on a refusal the choice goes back and the reason is said', () => {
    const set = vi.fn(() =>
      throwError(() => ({ error: { error: { message: 'No' } } })),
    );
    const { el, select, choose } = setup(set);

    choose(0, 'USER');

    expect(select(0).value).toBe('EDITOR');
    expect(el.querySelector('[role=alert]')).not.toBeNull();
  });

  it('the actions come in cards by area, so the section of each is clear (S10.105)', () => {
    const { el } = setup();

    const cards = [...el.querySelectorAll('sfl-card')];
    const titles = cards.map(c =>
      c.querySelector('h2, h3')?.textContent?.trim(),
    );
    expect(titles).toEqual(['Games', 'System']);
    expect(cards[0].textContent).toContain('Wizard: create and edit games');
    expect(cards[1].textContent).toContain('Roles and permissions');
  });

  it('the role is shown whole: the select is as wide as its longest name (S10.105)', () => {
    const { select } = setup();

    expect(select(0).classList).toContain('perm-select');
  });

  it('every card has the same columns, so they stand under each other (S10.105)', () => {
    const { el } = setup();

    const grids = [...el.querySelectorAll('table')].map(t =>
      [...t.querySelectorAll('col')].map(c => c.className).join(' '),
    );
    expect(grids.length).toBe(2);
    expect(new Set(grids).size).toBe(1);
    expect(el.querySelector('table')?.classList).toContain('perm-table');
  });
});
