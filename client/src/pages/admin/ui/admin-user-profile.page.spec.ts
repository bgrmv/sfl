import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import type { AdminUser, Profile } from '@sfl/schemas';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { PlayersService } from '@entities/player';
import { PlayerClaimsService } from '@entities/player-claim';
import { AuditService } from '../api/audit.service';
import { UsersAdminService } from '../api/users-admin.service';
import { AdminUserProfilePageComponent } from './admin-user-profile.page';

const profile = (over: Partial<Profile> = {}): Profile => ({
  id: 'u1',
  name: 'Ivan',
  surname: 'Petrov',
  surnameHidden: false,
  nickname: 'Lynx',
  nicknameHidden: false,
  email: 'ivan@gmail.test',
  roles: ['USER'],
  identities: [
    {
      provider: 'google',
      email: 'ivan@gmail.test',
      name: 'Ivan Petrov',
      picture: null,
      linkedAt: '2026-11-01T10:00:00.000Z',
      lastSignInAt: '2026-12-01T10:00:00.000Z',
    },
  ],
  player: { id: 'p1', displayName: 'Lynx', number: 7 },
  avatar: null,
  fanGames: 0,
  ...over,
});

const row = (over: Partial<AdminUser> = {}): AdminUser => ({
  id: 'u1',
  name: 'Ivan',
  surname: 'Petrov',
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
  options: {
    me?: string[];
    meId?: string;
    target?: Partial<Profile>;
    row?: Partial<AdminUser>;
    service?: Record<string, unknown>;
    history?: unknown[];
    answer?: unknown;
  } = {},
) {
  const service = {
    card: vi.fn(() => of(profile(options.target))),
    list: vi.fn(() => of([row(options.row)])),
    update: vi.fn((_id: string, input: object) =>
      of(profile({ ...options.target, ...input })),
    ),
    setRole: vi.fn((_id: string, role: string | null) =>
      of(row({ roles: role ? [role] : [] })),
    ),
    block: vi.fn(() =>
      of(row({ blocked: { at: '2026-12-10T10:00:00.000Z', reason: 'Spam' } })),
    ),
    unblock: vi.fn(() => of(row())),
    setState: vi.fn((_id: string, state: AdminUser['state']) =>
      of(
        row({
          state,
          stateAt: state === 'active' ? null : '2026-12-25T10:00:00.000Z',
        }),
      ),
    ),
    detachGoogle: vi.fn(() => of(null)),
    ...options.service,
  };
  const audit = { ofUser: vi.fn(() => of(options.history ?? [])) };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: AuthService,
        useValue: authStub(options.me ?? ['ADMIN'], {
          id: options.meId ?? 'me',
        }),
      },
      {
        provide: MatDialog,
        useValue: {
          open: vi.fn(() => ({
            afterClosed: () => of(options.answer ?? false),
          })),
        },
      },
    ],
  });
  const claims = { link: vi.fn(() => of({ userId: 'u-player' })) };
  TestBed.overrideComponent(AdminUserProfilePageComponent, {
    set: {
      providers: [
        { provide: UsersAdminService, useValue: service },
        { provide: AuditService, useValue: audit },
        { provide: PlayerClaimsService, useValue: claims },
        {
          provide: PlayersService,
          useValue: {
            find: () => of([{ id: 'p9', nickname: 'Falcon', number: 7 }]),
          },
        },
      ],
    },
  });
  const fixture = TestBed.createComponent(AdminUserProfilePageComponent);
  fixture.componentRef.setInput('id', 'u1');
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('button')].find(
      b => b.textContent?.trim() === text,
    );
  const input = (id: string) => el.querySelector<HTMLInputElement>(`#${id}`)!;
  const roleSelect = () => el.querySelector<HTMLSelectElement>('#user-role')!;
  return { el, fixture, service, audit, button, input, roleSelect };
}

describe('the state of the account instead of deletion (S8.32)', () => {
  it('Archive asks first, then says since when; Bring back opens it again', () => {
    const { el, fixture, service, button } = setup({ answer: true });
    button('Archive')!.click();
    fixture.detectChanges();
    expect(service.setState).toHaveBeenCalledWith('u1', 'archived');
    expect(el.textContent).toContain('In the archive');
    expect(el.textContent).toContain('25 December 2026');
    expect(el.textContent).not.toContain('Can sign in');
    expect(button('Archive')).toBeUndefined();

    button('Bring back')!.click();
    fixture.detectChanges();
    expect(service.setState).toHaveBeenLastCalledWith('u1', 'active');
    expect(el.textContent).toContain('Can sign in');
  });

  it('Passed away puts the ribbon at the picture', () => {
    const { el, fixture, service, button } = setup({ answer: true });
    expect(el.querySelector('header sfl-avatar [data-memorial]')).toBeNull();
    button('Passed away')!.click();
    fixture.detectChanges();
    expect(service.setState).toHaveBeenCalledWith('u1', 'deceased');
    expect(
      el.querySelector('header sfl-avatar [data-memorial]'),
    ).not.toBeNull();
  });

  it('nothing is sent without the confirmation', () => {
    const { service, button } = setup({ answer: false });
    button('Archive')!.click();
    button('Passed away')!.click();
    expect(service.setState).not.toHaveBeenCalled();
  });

  it('an editor and the person himself have no such buttons', () => {
    for (const options of [{ me: ['EDITOR'] }, { meId: 'u1' }]) {
      const { button } = setup(options);
      expect(button('Archive')).toBeUndefined();
      expect(button('Passed away')).toBeUndefined();
    }
  });
});

describe('AdminUserProfilePageComponent (S10.96)', () => {
  it('shows the person, the role, Google, the player', () => {
    const { el } = setup();

    expect(el.querySelector('h1')?.textContent).toContain('Ivan Petrov');
    expect(el.querySelector('header sfl-role-badge')?.textContent).toContain(
      'User',
    );
    expect(el.textContent).toContain('ivan@gmail.test');
    expect(el.textContent).toContain('Lynx');
    expect(el.textContent).toContain('№ 7');
  });

  it('a fan carries the scarf beside the role, not as a role (S10.141)', () => {
    const { el } = setup({ target: { fanGames: 7 } });
    expect(
      el.querySelector('header [data-fan-badge]')?.textContent?.trim(),
    ).toBe('Fan · 7 games');
    expect(setup().el.querySelector('[data-fan-badge]')).toBeNull();
  });

  it('the admin saves the name and the address with Save', () => {
    const { input, button, fixture, service } = setup();

    const name = input('user-name');
    name.value = 'Ivan Jr';
    name.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    button('Save')!.click();

    expect(service.update).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ name: 'Ivan Jr', email: 'ivan@gmail.test' }),
    );
  });

  it('hides the surname on the site at the request of the person (S10.168)', () => {
    const { input, button, fixture, service } = setup();
    expect(input('user-surname-hidden').checked).toBe(false);

    input('user-surname-hidden').click();
    fixture.detectChanges();
    button('Save')!.click();

    expect(service.update).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ surname: 'Petrov', surnameHidden: true }),
    );
  });

  it('hides the nickname on the site at the request of the person (S10.218)', () => {
    const { input, button, fixture, service } = setup();
    expect(input('user-nickname-hidden').checked).toBe(false);

    input('user-nickname-hidden').click();
    fixture.detectChanges();
    button('Save')!.click();

    expect(service.update).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ nickname: 'Lynx', nicknameHidden: true }),
    );
  });

  it('the role is one choice of the roles below the own, saved at once', () => {
    const { roleSelect, fixture, service } = setup({ me: ['EDITOR'] });

    const options = [...roleSelect().options].map(o => o.value);
    expect(options).toEqual(['MODERATOR', 'USER', 'NONE']);

    roleSelect().value = 'MODERATOR';
    roleSelect().dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(service.setRole).toHaveBeenCalledWith('u1', 'MODERATOR');
  });

  it('No role leaves the level of a guest', () => {
    const { roleSelect, fixture, service } = setup();

    roleSelect().value = 'NONE';
    roleSelect().dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(service.setRole).toHaveBeenCalledWith('u1', null);
  });

  it('on a refusal the role goes back and the reason is said', () => {
    const { roleSelect, fixture, el } = setup({
      service: {
        setRole: vi.fn(() =>
          throwError(() => ({
            error: { error: { message: 'Not below you' } },
          })),
        ),
      },
    });

    roleSelect().value = 'EDITOR';
    roleSelect().dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(roleSelect().value).toBe('USER');
    expect(el.querySelector('[role=alert]')).not.toBeNull();
  });

  it('a moderator gives a role and blocks, but the card is read-only', () => {
    const { input, button, roleSelect } = setup({ me: ['MODERATOR'] });

    expect(input('user-name').disabled).toBe(true);
    expect(input('user-email').disabled).toBe(true);
    expect(button('Save')).toBeUndefined();
    expect(roleSelect().disabled).toBe(false);
    expect(button('Block')).toBeDefined();
    expect(button('Unlink Google')).toBeUndefined();
  });

  it('a person at the own level or above is only looked at, with the reason', () => {
    const { el, input, roleSelect, button } = setup({
      me: ['EDITOR'],
      target: { roles: ['ADMIN'] },
    });

    expect(el.textContent).toContain('at your level or above');
    expect(input('user-name').disabled).toBe(true);
    expect(roleSelect().disabled).toBe(true);
    expect(button('Block')).toBeUndefined();
  });

  it('the own profile: the name yes, the address, the role and blocking no', () => {
    const { el, input, roleSelect, button } = setup({
      meId: 'u1',
      target: { roles: ['ADMIN'] },
    });

    expect(el.textContent).toContain('This is you');
    expect(input('user-name').disabled).toBe(false);
    expect(input('user-email').disabled).toBe(true);
    expect(roleSelect().disabled).toBe(true);
    expect(button('Block')).toBeUndefined();
    expect(button('Unlink Google')).toBeUndefined();
  });

  it('blocks with the reason given in the dialog, and offers Unblock after it', () => {
    const { button, fixture, service, el } = setup({ answer: 'Spam' });

    button('Block')!.click();
    fixture.detectChanges();

    expect(service.block).toHaveBeenCalledWith('u1', 'Spam');
    expect(el.textContent).toContain('Blocked: Spam');
    expect(button('Unblock')).toBeDefined();
  });

  it('History is the log of the person, for the admin only', () => {
    const entry = {
      id: 'a1',
      actor: 'Ivan',
      method: 'POST',
      route: '/rest/games',
      status: 201,
      at: '2026-12-02T10:00:00.000Z',
    };
    const admin = setup({ history: [entry] });
    expect(admin.audit.ofUser).toHaveBeenCalledWith('u1');
    expect(admin.el.textContent).toContain('POST /rest/games');

    const editor = setup({ me: ['EDITOR'], history: [entry] });
    expect(editor.audit.ofUser).not.toHaveBeenCalled();
    expect(editor.el.textContent).not.toContain('History');
  });

  it('Save and Save address stay closed while a field is wrong (S10.106)', () => {
    const { fixture, button, input } = setup();
    const type = (id: string, value: string) => {
      input(id).value = value;
      input(id).dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };

    expect(button('Save')!.disabled).toBe(false);
    type('user-name', ' ');
    expect(button('Save')!.disabled).toBe(true);
    type('user-name', 'Ivan');
    type('user-email', 'not an address');
    expect(button('Save address')!.disabled).toBe(true);
    type('user-email', '');
    expect(button('Save address')!.disabled).toBe(false);
  });
});
