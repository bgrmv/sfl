import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import type { AccessRequest, AdminUser } from '@sfl/schemas';
import { of, throwError } from 'rxjs';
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
  } = {},
) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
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
  const save = () => press('Save');
  return { el, box, click, save, button, press, fixture };
}

describe('AdminUsersPageComponent', () => {
  it('shows the roles of a person and no Save button until something changes', () => {
    const { el, box, button } = setup([row({ roles: ['MODERATOR', 'USER'] })]);

    expect(el.textContent).toContain('Lynx');
    // columns: Admin, Moderator, User
    expect([0, 1, 2].map(i => box(i).checked)).toEqual([false, true, true]);
    expect(button('Save')).toBeUndefined();
  });

  it('saves the chosen roles and shows what the server answered', () => {
    const setRoles = vi.fn(() => of(row({ roles: ['ADMIN', 'USER'] })));
    const { box, click, save, button } = setup([row()], setRoles);

    click(box(0), true);
    save();

    expect(setRoles).toHaveBeenCalledWith('u1', ['USER', 'ADMIN']);
    expect(box(0).checked).toBe(true);
    expect(button('Save')).toBeUndefined();
  });

  it('says why the server refused', () => {
    const setRoles = vi.fn(() =>
      throwError(() => ({
        status: 400,
        code: 'BAD_REQUEST',
        message: 'The league needs at least one admin',
      })),
    );
    const { box, click, save, el } = setup(
      [row({ roles: ['ADMIN'] })],
      setRoles,
    );

    click(box(0), false);
    save();

    expect(el.querySelector('[role=alert]')?.textContent).toContain(
      'at least one admin',
    );
  });

  it('can leave a person with no role: the level of a guest', () => {
    const setRoles = vi.fn(() => of(row({ roles: [] })));
    const { box, click, save } = setup([row()], setRoles);

    click(box(2), false);
    save();

    expect(setRoles).toHaveBeenCalledWith('u1', []);
  });

  it('marks a blocked person with the reason and offers Unblock', () => {
    const { el, button } = setup([
      row({ blocked: { at: '2026-12-16T10:00:00.000Z', reason: 'spam' } }),
    ]);

    expect(el.querySelector('tbody')?.textContent).toContain('Blocked');
    expect(el.querySelector('tbody')?.textContent).toContain('spam');
    expect(button('Unblock')).toBeDefined();
    expect(button('Block')).toBeUndefined();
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

  it('invites a person: the new account joins the list (S10.93)', () => {
    const open = vi.fn(() => ({
      afterClosed: () =>
        of(row({ id: 'u2', name: 'Mod', nickname: undefined })),
    }));
    const { el, press } = setup([row()], vi.fn(), { open });

    press('Invite a person');

    expect(open.mock.calls[0]).toBeDefined();
    expect((open.mock.calls[0] as unknown[])[1]).toMatchObject({
      data: { mode: 'invite' },
    });
    expect(el.textContent).toContain('Mod');
  });

  it('opens the card of an account with what the server said (S10.93)', () => {
    const profile = { id: 'u1', name: 'Ivan' };
    const card = vi.fn(() => of(profile));
    const open = vi.fn(() => ({ afterClosed: () => of(undefined) }));
    const { press } = setup([row()], vi.fn(), { card, open });

    press('Lynx');

    expect(card).toHaveBeenCalledWith('u1');
    expect((open.mock.calls[0] as unknown[])[1]).toMatchObject({
      data: { mode: 'card', profile },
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
      expect(el.textContent).toContain('Requests for access · 0');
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
