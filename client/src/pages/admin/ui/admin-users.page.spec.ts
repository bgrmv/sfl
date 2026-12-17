import { signal } from '@angular/core';
import { AuthService } from '@shared/auth/auth.service';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import type { AccessRequest, AdminUser } from '@sfl/schemas';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { UsersAdminService } from '../api/users-admin.service';
import { AdminUsersPageComponent } from './admin-users.page';

const row = (over: Partial<AdminUser> = {}): AdminUser => ({
  id: 'u1',
  name: 'Ivan',
  surname: 'Petrov',
  nickname: 'Lynx',
  roles: ['USER'],
  hasGoogle: false,
  blocked: null,
  ...over,
});

function setup(
  list: AdminUser[],
  setRoles = vi.fn(),
  more: {
    block?: unknown;
    unblock?: unknown;
    answer?: unknown;
    card?: unknown;
    requests?: AccessRequest[];
    approveRequest?: unknown;
    rejectRequest?: unknown;
    open?: ReturnType<typeof vi.fn>;
    /** The id of the signed-in admin. */
    me?: string;
  } = {},
) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      ...(more.me
        ? [
            {
              provide: AuthService,
              useValue: { user: signal({ id: more.me, roles: ['ADMIN'] }) },
            },
          ]
        : []),
      {
        provide: MatDialog,
        useValue: {
          open:
            more.open ??
            vi.fn(() => ({ afterClosed: () => of(more.answer ?? false) })),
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
            setRoles,
            block: more.block,
            unblock: more.unblock,
            card: more.card,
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
  const box = (index: number) =>
    el.querySelectorAll<HTMLInputElement>('tbody input[type=checkbox]')[index];
  const click = (input: HTMLInputElement, checked: boolean) => {
    input.checked = checked;
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const button = (text: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('button')].find(
      b => b.textContent?.trim() === text,
    );
  const press = (text: string) => {
    button(text)!.click();
    fixture.detectChanges();
  };
  return { el, box, click, button, press, fixture };
}

describe('AdminUsersPageComponent', () => {
  it('shows the roles of a person; there is no Save button', () => {
    const { el, box, button } = setup([row({ roles: ['MODERATOR', 'USER'] })]);

    expect(el.textContent).toContain('Lynx');
    // columns: Admin, Editor, Moderator, User (ADR 0030)
    expect([0, 1, 2, 3].map(i => box(i).checked)).toEqual([
      false,
      false,
      true,
      true,
    ]);
    expect(button('Save')).toBeUndefined();
  });

  it('a click on a role is saved at once; the answer of the server is shown', () => {
    const setRoles = vi.fn(() => of(row({ roles: ['ADMIN', 'USER'] })));
    const { box, click } = setup([row()], setRoles);

    click(box(0), true);

    expect(setRoles).toHaveBeenCalledWith('u1', ['USER', 'ADMIN']);
    expect(box(0).checked).toBe(true);
  });

  it('the row waits for the server', () => {
    const answer = new Subject<AdminUser>();
    const { box, click, fixture } = setup(
      [row()],
      vi.fn(() => answer),
    );

    click(box(0), true);
    expect(box(1).disabled).toBe(true);

    answer.next(row({ roles: ['ADMIN', 'USER'] }));
    answer.complete();
    fixture.detectChanges();
    expect(box(1).disabled).toBe(false);
  });

  it('on a refusal the box goes back and the reason is said', () => {
    const setRoles = vi.fn(() =>
      throwError(() => ({
        status: 400,
        code: 'BAD_REQUEST',
        message: 'The league needs at least one admin',
      })),
    );
    const { box, click, el } = setup([row({ roles: ['ADMIN'] })], setRoles);

    click(box(0), false);

    expect(box(0).checked).toBe(true);
    expect(el.querySelector('[role=alert]')?.textContent).toContain(
      'at least one admin',
    );
  });

  it('can leave a person with no role: the level of a guest', () => {
    const setRoles = vi.fn(() => of(row({ roles: [] })));
    const { box, click } = setup([row()], setRoles);

    click(box(3), false);

    expect(setRoles).toHaveBeenCalledWith('u1', []);
  });

  it('sorts by a click on a column header', () => {
    const { el, fixture } = setup([
      row({ id: 'a', nickname: 'Zed', roles: ['ADMIN'] }),
      row({ id: 'b', nickname: 'Amy', roles: ['USER'] }),
    ]);
    const names = () =>
      [...el.querySelectorAll('tbody .users-name')].map(b =>
        b.textContent?.trim(),
      );
    const header = (text: string) =>
      [...el.querySelectorAll<HTMLButtonElement>('thead th button')].find(b =>
        b.textContent?.includes(text),
      )!;

    // Without a sort: admins first
    expect(names()).toEqual(['Zed', 'Amy']);
    header('Person').click();
    fixture.detectChanges();
    expect(names()).toEqual(['Amy', 'Zed']);
    header('Person').click();
    fixture.detectChanges();
    expect(names()).toEqual(['Zed', 'Amy']);
  });

  it('marks a blocked person, the reason is the tooltip, and offers Unblock', () => {
    const { el, button } = setup([
      row({ blocked: { at: '2026-12-16T10:00:00.000Z', reason: 'spam' } }),
    ]);

    expect(el.querySelector('tbody')?.textContent).toContain('Blocked');
    expect(
      el.querySelector('tbody sfl-badge[title]')?.getAttribute('title'),
    ).toBe('Reason: spam');
    expect(button('Unblock')).toBeDefined();
    expect(button('Block')).toBeUndefined();
  });

  it('the own row offers no Block and no Reset of Google: the server refuses them (ADR 0030)', () => {
    const { button } = setup([row({ hasGoogle: true })], vi.fn(), { me: 'u1' });

    expect(button('Block')).toBeUndefined();
    expect(button('Reset')).toBeUndefined();
  });

  it('opens the own card as own: the address cannot be changed there', () => {
    const card = vi.fn(() => of({ id: 'u1', name: 'Ivan' }));
    const open = vi.fn(() => ({ afterClosed: () => of(undefined) }));
    const { press } = setup([row()], vi.fn(), { card, open, me: 'u1' });

    press('Edit');

    expect((open.mock.calls[0] as unknown[])[1]).toMatchObject({
      data: { self: true },
    });
  });

  it('filters the blocked accounts', () => {
    const { el, fixture } = setup([
      row(),
      row({
        id: 'u2',
        nickname: 'Fox',
        blocked: { at: '2026-12-16T10:00:00.000Z', reason: 'spam' },
      }),
    ]);
    const only = el.querySelector<HTMLInputElement>('#blocked-only')!;

    only.checked = true;
    only.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const rows = el.querySelectorAll('tbody tr');
    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain('Fox');
  });

  it('blocks with the reason given in the dialog', () => {
    const blocked = row({
      blocked: { at: '2026-12-16T10:00:00.000Z', reason: 'spam' },
    });
    const block = vi.fn(() => of(blocked));
    const { press, button } = setup([row()], vi.fn(), {
      block,
      answer: 'spam',
    });

    press('Block');

    expect(block).toHaveBeenCalledWith('u1', 'spam');
    expect(button('Unblock')).toBeDefined();
  });

  it('does not block when the dialog is cancelled', () => {
    const block = vi.fn();
    const { press } = setup([row()], vi.fn(), { block, answer: false });

    press('Block');

    expect(block).not.toHaveBeenCalled();
  });

  it('unblocks', () => {
    const unblock = vi.fn(() => of(row()));
    const { press, button } = setup(
      [row({ blocked: { at: '2026-12-16T10:00:00.000Z', reason: 'spam' } })],
      vi.fn(),
      { unblock, answer: true },
    );

    press('Unblock');

    expect(unblock).toHaveBeenCalledWith('u1');
    expect(button('Block')).toBeDefined();
  });

  it('has no invite: roles are given by the checkboxes, the address in the card (S10.94)', () => {
    const { el } = setup([row()], vi.fn());

    expect(el.textContent).not.toContain('Invite');
  });

  it('opens the card of an account with what the server said (S10.93)', () => {
    const profile = { id: 'u1', name: 'Ivan' };
    const card = vi.fn(() => of(profile));
    const open = vi.fn(() => ({ afterClosed: () => of(undefined) }));
    const { press } = setup([row()], vi.fn(), { card, open });

    press('Lynx');

    expect(card).toHaveBeenCalledWith('u1');
    press('Edit');
    expect(card).toHaveBeenCalledTimes(2);
    expect((open.mock.calls[0] as unknown[])[1]).toMatchObject({
      data: { profile },
    });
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

    it('lets a person in with the chosen role: the account joins the list', () => {
      const approveRequest = vi.fn(() =>
        of(row({ id: 'u9', name: 'Oleg', nickname: undefined })),
      );
      const { el, press, fixture } = setup([row()], vi.fn(), {
        requests: [request],
        approveRequest,
      });
      expect(el.textContent).toContain('oleg@gmail.test');

      const select = el.querySelector<HTMLSelectElement>(
        'select[aria-label="Role for Oleg"]',
      )!;
      select.value = 'MODERATOR';
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      press('Let in');

      expect(approveRequest).toHaveBeenCalledWith('r1', 'MODERATOR');
      expect(el.textContent).not.toContain('oleg@gmail.test');
      // The empty queue is not shown
      expect(el.textContent).not.toContain('Requests for access');
    });

    it('turns a request down after the confirmation', () => {
      const rejectRequest = vi.fn(() => of(null));
      const { el, press } = setup([row()], vi.fn(), {
        requests: [request],
        rejectRequest,
        answer: true,
      });

      press('Turn down');

      expect(rejectRequest).toHaveBeenCalledWith('r1');
      expect(el.textContent).not.toContain('oleg@gmail.test');
    });
  });
});
