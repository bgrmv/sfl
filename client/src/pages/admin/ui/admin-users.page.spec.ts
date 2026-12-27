import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import type { AccessRequest, AdminUser } from '@sfl/schemas';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { UsersAdminService } from '../api/users-admin.service';
import { AdminUsersPageComponent } from './admin-users.page';

const row = (over: Partial<AdminUser> = {}): AdminUser => ({
  id: 'u1',
  name: 'Ivan',
  surname: 'Petrov',
  nickname: 'Lynx',
  surnameHidden: false,
  nicknameHidden: false,
  email: 'ivan@gmail.test',
  picture: null,
  lastSignInAt: '2026-12-01T10:00:00.000Z',
  roles: ['USER'],
  hasGoogle: true,
  blocked: null,
  state: 'active',
  stateAt: null,
  ...over,
});

function setup(
  list: AdminUser[],
  more: {
    requests?: AccessRequest[];
    approveRequest?: unknown;
    rejectRequest?: unknown;
    answer?: unknown;
    /** The roles of the signed-in person. */
    roles?: string[];
  } = {},
) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: AuthService,
        useValue: authStub(more.roles ?? ['ADMIN'], { id: 'me' }),
      },
      {
        provide: MatDialog,
        useValue: {
          open: vi.fn(() => ({ afterClosed: () => of(more.answer ?? false) })),
        },
      },
    ],
  });
  TestBed.overrideComponent(AdminUsersPageComponent, {
    set: {
      providers: [
        {
          provide: UsersAdminService,
          useValue: {
            list: vi.fn(() => of(list)),
            requests: vi.fn(() => of(more.requests ?? [])),
            approveRequest: more.approveRequest,
            rejectRequest: more.rejectRequest,
          },
        },
      ],
    },
  });
  const fixture = TestBed.createComponent(AdminUsersPageComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const press = (text: string) => {
    [...el.querySelectorAll<HTMLButtonElement>('button')]
      .find(b => b.textContent?.trim() === text)!
      .click();
    fixture.detectChanges();
  };
  const names = () =>
    [...el.querySelectorAll('tbody td:first-child a')].map(a =>
      a.textContent?.trim(),
    );
  return { el, press, names, fixture };
}

describe('AdminUsersPageComponent (S10.96)', () => {
  it('a row shows the person, the address, one role badge and the last sign-in; no role checkboxes', () => {
    const { el } = setup([row({ roles: ['MODERATOR', 'USER'] })]);

    expect(el.textContent).toContain('Ivan Petrov');
    expect(el.textContent).toContain('ivan@gmail.test');
    expect(el.querySelector('tbody sfl-role-badge')?.textContent?.trim()).toBe(
      'Moderator',
    );
    expect(el.textContent).toContain('1 December 2026');
    expect(el.querySelector('tbody input[type=checkbox]')).toBeNull();
  });

  it('says what the person hid on the site and leaves only such people (S10.218)', () => {
    const { el, press, names } = setup([
      row(),
      row({ id: 'u2', name: 'Olga', nicknameHidden: true }),
      row({ id: 'u3', name: 'Zane', surnameHidden: true }),
    ]);
    expect(el.textContent).toContain('Nickname hidden');
    expect(el.textContent).toContain('Surname hidden');

    press('Hidden names');
    expect(names()).toEqual(['Olga Petrov', 'Zane Petrov']);
  });

  it('the name opens the profile', () => {
    const { el } = setup([row()]);

    expect(el.querySelector('tbody a')?.getAttribute('href')).toBe(
      '/admin/users/u1',
    );
  });

  it('marks a blocked person and one who has not signed in yet', () => {
    const { el } = setup([
      row({ blocked: { at: 'x', reason: 'Spam' }, lastSignInAt: null }),
    ]);

    expect(el.textContent).toContain('Blocked');
    expect(el.textContent).toContain('Not signed in yet');
  });

  it('the state instead of deletion: a badge, the ribbon and the filter Closed (S8.32)', () => {
    const { el, press, names } = setup([
      row({ id: 'a', name: 'Arch', surname: '', state: 'archived' }),
      row({ id: 'b', name: 'Late', surname: '', state: 'deceased' }),
      row({ id: 'c', name: 'Live', surname: '' }),
    ]);
    expect(el.textContent).toContain('In the archive');
    expect(el.textContent).toContain('Passed away');
    expect(
      el.querySelectorAll('tbody sfl-avatar [data-memorial]'),
    ).toHaveLength(1);
    press('Closed');
    expect(names()).toEqual(['Arch', 'Late']);
  });

  it('higher roles first, then by name', () => {
    const { names } = setup([
      row({ id: 'a', name: 'Zed', surname: '', roles: ['USER'] }),
      row({ id: 'b', name: 'Amy', surname: '', roles: ['USER'] }),
      row({ id: 'c', name: 'Max', surname: '', roles: ['EDITOR'] }),
    ]);

    expect(names()).toEqual(['Max', 'Amy', 'Zed']);
  });

  it('filters: Staff is Moderator and above, Blocked, No Google', () => {
    const { press, names } = setup([
      row({ id: 'a', name: 'User', surname: '', roles: ['USER'] }),
      row({ id: 'b', name: 'Mod', surname: '', roles: ['MODERATOR'] }),
      row({
        id: 'c',
        name: 'Gone',
        surname: '',
        blocked: { at: 'x', reason: 'r' },
        hasGoogle: false,
      }),
    ]);

    press('Staff');
    expect(names()).toEqual(['Mod']);
    press('Blocked');
    expect(names()).toEqual(['Gone']);
    press('No Google');
    expect(names()).toEqual(['Gone']);
    press('All');
    expect(names()).toHaveLength(3);
  });

  it('searches by the name and by the address', () => {
    const { el, names, fixture } = setup([
      row({ id: 'a', name: 'Ivan', email: 'ivan@gmail.test' }),
      row({ id: 'b', name: 'Oleg', surname: '', email: 'owl@gmail.test' }),
    ]);
    const search = el.querySelector<HTMLInputElement>('#q')!;

    search.value = 'owl@';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(names()).toEqual(['Oleg']);
  });

  describe('requests for access (S8.26)', () => {
    const request: AccessRequest = {
      id: 'r1',
      name: 'Oleg',
      surname: 'Sidorov',
      nickname: 'Owl',
      email: 'oleg@gmail.test',
      createdAt: '2026-12-16T10:00:00.000Z',
    };

    it('are a tab with their count', () => {
      const { el, press } = setup([row()], { requests: [request] });

      expect(el.textContent).not.toContain('oleg@gmail.test');
      press('Requests (1)');
      expect(el.textContent).toContain('oleg@gmail.test');
    });

    it('lets a person in with the chosen role: the account joins the list', () => {
      const approveRequest = vi.fn(() =>
        of(row({ id: 'u9', name: 'Oleg', surname: 'Sidorov' })),
      );
      const { el, press, fixture, names } = setup([row()], {
        requests: [request],
        approveRequest,
      });
      press('Requests (1)');

      const select = el.querySelector<HTMLSelectElement>(
        'select[aria-label="Role for Oleg"]',
      )!;
      select.value = 'MODERATOR';
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      press('Let in');

      expect(approveRequest).toHaveBeenCalledWith('r1', 'MODERATOR');
      expect(el.textContent).not.toContain('oleg@gmail.test');
      press('Accounts');
      expect(names()).toContain('Oleg Sidorov');
    });

    it('turns a request down after the confirmation', () => {
      const rejectRequest = vi.fn(() => of(null));
      const { el, press } = setup([row()], {
        requests: [request],
        rejectRequest,
        answer: true,
      });
      press('Requests (1)');

      press('Turn down');

      expect(rejectRequest).toHaveBeenCalledWith('r1');
      expect(el.textContent).not.toContain('oleg@gmail.test');
    });

    it('an editor gives only roles below his own; a moderator sees no requests', () => {
      const { el, press } = setup([row()], {
        requests: [request],
        roles: ['EDITOR'],
      });
      press('Requests (1)');
      const options = [
        ...el.querySelectorAll<HTMLOptionElement>(
          'select[aria-label="Role for Oleg"] option',
        ),
      ].map(o => o.value);
      expect(options).toEqual(['MODERATOR', 'USER']);

      const moderator = setup([row()], {
        requests: [request],
        roles: ['MODERATOR'],
      });
      expect(moderator.el.textContent).not.toContain('Requests');
    });
  });
});
